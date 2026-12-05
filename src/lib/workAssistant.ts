import { getPool, loadWorkspaceFromDb } from "@/lib/db";
import { ensureQuickTasks, selectQuickTask } from "@/lib/quickTasks";
import { assignmentSpec, ensureAssignmentTables, readAssignment, syncAssignment } from "@/lib/assignmentStore";
import { formatDateKeyVN, isTaskDone, isTaskVisibleToUser } from "@/lib/taskMetrics";
import type { StaffUser, Task } from "@/types/board";
import type { QuickTask } from "@/types/quickTask";
import type { AssistantSnapshot, WorkItem, WorkStats } from "@/types/assistant";

export class AssistantError extends Error { constructor(message:string,public status=400){super(message);} }

export function workStats(items:WorkItem[], userId:string):WorkStats {
  const mine=items.filter(item=>item.recipients.some(person=>person.id===userId));
  const open=mine.filter(item=>!item.completed), today=formatDateKeyVN(Date.now());
  const soon=formatDateKeyVN(Date.now()+3*86400000);
  return {assigned:open.length,completed:mine.length-open.length,
    pending:open.filter(item=>item.recipients.some(p=>p.id===userId&&!p.acceptedAt&&!p.unknown)).length,
    accepted:open.filter(item=>item.recipients.some(p=>p.id===userId&&p.acceptedAt)).length,
    unknown:open.filter(item=>item.recipients.some(p=>p.id===userId&&p.unknown&&!p.acceptedAt)).length,
    overdue:open.filter(item=>item.overdue).length,
    soon:open.filter(item=>item.dueDate&&item.dueDate>=today&&item.dueDate<=soon).length};
}

const plain=(value:string)=>value.replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim().slice(0,4000);

export async function loadAssistantSnapshot(actor:StaffUser):Promise<AssistantSnapshot> {
  const client=await getPool().connect();
  try {
    await ensureAssignmentTables(client);await ensureQuickTasks(client);
    await client.query("BEGIN");
    await client.query("SELECT revision FROM workspace_meta WHERE id=TRUE FOR UPDATE");
    const workspace=await loadWorkspaceFromDb(client);
    const items:WorkItem[]=[],today=formatDateKeyVN(Date.now());
    for(const board of workspace.boards) for(const task of board.tasks) {
      if(!isTaskVisibleToUser(task,actor))continue;
      const spec=assignmentSpec(task,workspace.users);
      await syncAssignment(client,"task",task.id,spec.signature,spec.people,true,spec.acceptedAt);
      const assignment=await readAssignment(client,"task",task.id);
      const completed=isTaskDone(task,board);
      items.push({id:task.id,kind:"task",title:task.title,boardTitle:board.title,boardKind:board.kind??"construction",
        url:`/?board=${encodeURIComponent(board.id)}&task=${encodeURIComponent(task.id)}`,
        completed,dueDate:task.dueDate??null,overdue:!completed&&Boolean(task.dueDate&&task.dueDate<today),
        status:board.columns.find(column=>column.id===task.columnId)?.title??"Chưa xác định",
        description:plain(task.description??""),checklist:task.subtasks.map(({title,completed})=>({title,completed})),
        files:(task.documents??[]).map(file=>file.name),lastActivity:task.history?.at(-1)?.createdAt??task.createdAt,
        history:(task.history??[]).slice(-30).map(({action,actor,detail,createdAt})=>({action,actor,detail:plain(detail),createdAt})),
        recipients:assignment?.recipients??[]});
    }
    const quick=(await client.query<QuickTask>(`${selectQuickTask} WHERE q.deleted_at IS NULL AND q.converted_task_id IS NULL
      AND ($1::boolean OR q.creator_id=$2 OR $2=ANY(q.assignee_ids))`,[actor.role==="admin",actor.id])).rows;
    for(const task of quick) {
      const people=task.assignees??[{id:task.assigneeId,name:task.assigneeName}];
      const signature=JSON.stringify(people.map(p=>p.id).sort());
      await syncAssignment(client,"quick",task.id,signature,people,true);
      const assignment=await readAssignment(client,"quick",task.id);
      items.push({id:task.id,kind:"quick",title:task.title,boardTitle:"Việc nhanh",boardKind:"quick",
        url:`/quick-tasks?task=${encodeURIComponent(task.id)}`,completed:Boolean(task.completedAt),dueDate:task.dueDate,
        overdue:!task.completedAt&&Boolean(task.dueDate&&task.dueDate<today),status:task.completedAt?"Hoàn tất":"Cần xử lý",
        description:"",checklist:[],files:[],history:[],lastActivity:task.completedAt??task.createdAt,recipients:assignment?.recipients??[]});
    }
    // Only attachment names cross the AI boundary; never bodies or file contents.
    const quickIds=items.filter(item=>item.kind==="quick").map(item=>item.id);
    if(quickIds.length){
      const metadata=await client.query<{task_id:string;names:string[];last_at:string}>(`SELECT task_id,
        ARRAY(SELECT DISTINCT attachment->>'name' FROM quick_task_messages m2 CROSS JOIN LATERAL jsonb_array_elements(m2.attachments) attachment WHERE m2.task_id=m.task_id) AS names,
        max(created_at)::text AS last_at FROM quick_task_messages m WHERE task_id=ANY($1::text[]) GROUP BY task_id`,[quickIds]);
      for(const row of metadata.rows){const item=items.find(item=>item.kind==="quick"&&item.id===row.task_id)!;item.files=row.names;item.lastActivity=row.last_at;}
    }
    await client.query("COMMIT");
    return {at:new Date().toISOString(),items,stats:workStats(items,actor.id),departments:actor.role==="admin"?workspace.departments.map(({id,name})=>({id,name})):[],
      members:actor.role==="admin"?workspace.users.filter(user=>user.active).map(user=>({id:user.id,name:user.name,departmentId:user.departmentId,stats:workStats(items,user.id)})):[]};
  } catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
}

export async function acceptAssignment(actor:StaffUser,kind:"task"|"quick",taskId:string,roundId:string) {
  // Bootstrap old assignments first; the write below checks the current round again under lock.
  await loadAssistantSnapshot(actor);
  const client=await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT revision FROM workspace_meta WHERE id=TRUE FOR UPDATE");
    const table=kind==="task"?"tasks":"quick_tasks";
    const row=(await client.query(`SELECT * FROM ${table} WHERE id=$1 FOR UPDATE`,[taskId])).rows[0];
    if(!row||row.deleted_at||row.completed_at)throw new AssistantError("Việc đã hoàn tất hoặc không còn tồn tại.",409);
    if(kind==="task") {
      const board=(await client.query("SELECT columns FROM boards WHERE id=$1",[row.board_id])).rows[0];
      if(board?.columns?.at(-1)?.id===row.column_id)throw new AssistantError("Việc đã hoàn tất.",409);
    }
    const assignment=await readAssignment(client,kind,taskId);
    if(!assignment||assignment.roundId!==roundId)throw new AssistantError("Người nhận hoặc chặng đã thay đổi. Hãy tải lại.",409);
    const person=assignment.recipients.find(p=>p.id===actor.id);
    if(!person)throw new AssistantError("Bạn chỉ có thể nhận phần việc được giao cho chính mình.",403);
    if(!person.acceptedAt) {
      const now=new Date().toISOString();person.acceptedAt=now;person.unknown=false;
      await client.query("UPDATE work_assignments SET recipients=$3::jsonb,updated_at=NOW() WHERE kind=$1 AND task_id=$2",[kind,taskId,JSON.stringify(assignment.recipients)]);
      if(kind==="task") {
        const handoffs:NonNullable<Task["handoffs"]>=row.handoffs??[];
        const step=handoffs.at(-1);
        if(step&&!step.completedAt&&!step.acceptedAt)step.acceptedAt=now;
        await client.query(`UPDATE tasks SET handoffs=$2::jsonb,history=history||$3::jsonb WHERE id=$1`,[taskId,JSON.stringify(handoffs),JSON.stringify([{id:crypto.randomUUID(),action:"accepted",actor:actor.name,detail:"Đã xác nhận nhận phần việc của mình",stepCode:step?.stepCode??"Khởi tạo",createdAt:now}])]);
        await client.query("UPDATE workspace_meta SET revision=revision+1 WHERE id=TRUE");
      }
    }
    await client.query("COMMIT");return assignment;
  }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
}
