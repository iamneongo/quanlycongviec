import { randomUUID } from "node:crypto";
import { PoolClient } from "pg";
import { getPool } from "@/lib/db";
import { ensureQuickTasks, QuickTaskError } from "@/lib/quickTasks";
import { StaffUser } from "@/types/board";
import { QuickAttachment, QuickConversation, QuickMessage, QuickTask } from "@/types/quickTask";

export async function requireQuickParticipant(client: PoolClient, actorId: string, taskId: string): Promise<QuickTask> {
  const result=await client.query<QuickTask>(`SELECT q.id,q.title,q.creator_id AS "creatorId",c.name AS "creatorName",
    q.assignee_id AS "assigneeId",a.name AS "assigneeName",q.due_date AS "dueDate",q.completed_at AS "completedAt",
    q.created_at AS "createdAt",q.converted_board_id AS "convertedBoardId",q.converted_task_id AS "convertedTaskId"
    FROM quick_tasks q JOIN users c ON c.id=q.creator_id JOIN users a ON a.id=q.assignee_id
    WHERE q.id=$1 AND (q.creator_id=$2 OR q.assignee_id=$2)`,[taskId,actorId]);
  if(!result.rows[0])throw new QuickTaskError("Không tìm thấy việc hoặc bạn không có quyền xem trao đổi.",404);
  return result.rows[0];
}

export async function checkQuickParticipant(actorId:string,taskId:string) {
  const client=await getPool().connect();
  try {await ensureQuickTasks(client);await requireQuickParticipant(client,actorId,taskId);}finally{client.release();}
}

const messageSelect=`SELECT m.id,m.seq::text,m.task_id AS "taskId",m.sender_id AS "senderId",u.name AS "senderName",
  m.body,m.attachments,m.created_at AS "createdAt" FROM quick_task_messages m JOIN users u ON u.id=m.sender_id`;

export async function getQuickConversation(actor:StaffUser,taskId:string,cursor?:{before?:string;after?:string}):Promise<QuickConversation> {
  const client=await getPool().connect();
  try {
    await ensureQuickTasks(client);const task=await requireQuickParticipant(client,actor.id,taskId);
    const after=cursor?.after;const before=cursor?.before;const boundary=after??before;
    const result=await client.query<QuickMessage>(`${messageSelect} WHERE m.task_id=$1 ${boundary?`AND m.seq ${after?">":"<"} $2::bigint`:""}
      ORDER BY m.seq ${after?"ASC":"DESC"} LIMIT 51`,boundary?[taskId,boundary]:[taskId]);
    const messages=result.rows.slice(0,50);
    if(!after)messages.reverse();
    return{task,messages,hasMore:result.rows.length>50};
  }finally{client.release();}
}

export async function sendQuickMessage(actor:StaffUser,taskId:string,input:{id:string;body:string;attachments:QuickAttachment[]}) {
  const client=await getPool().connect();
  try {
    await ensureQuickTasks(client);await client.query("BEGIN");
    // Serialize messages per conversation so sequence cursors cannot skip a late commit.
    await client.query("SELECT id FROM quick_tasks WHERE id=$1 FOR UPDATE",[taskId]);
    const task=await requireQuickParticipant(client,actor.id,taskId);
    const inserted=await client.query(`INSERT INTO quick_task_messages(id,task_id,sender_id,body,attachments)
      VALUES($1,$2,$3,$4,$5::jsonb) ON CONFLICT(id) DO NOTHING RETURNING id`,[input.id,taskId,actor.id,input.body,JSON.stringify(input.attachments)]);
    const message=(await client.query<QuickMessage>(`${messageSelect} WHERE m.id=$1`,[input.id])).rows[0];
    if(!message||message.taskId!==taskId||message.senderId!==actor.id||message.body!==input.body||(message.attachments.length!==input.attachments.length||message.attachments.some((file,index)=>{const other=input.attachments[index];return file.url!==other.url||file.name!==other.name||file.size!==other.size||file.type!==other.type;})))throw new QuickTaskError("Mã tin nhắn đã được sử dụng.",409);
    const recipient=task.creatorId===actor.id?task.assigneeId:task.creatorId;
    if(inserted.rowCount&&recipient!==actor.id){
      await client.query(`INSERT INTO notifications(id,recipient_user_id,recipient_name,actor_name,type,title,message,task_id)
        SELECT $1,id,name,$3,'quick_message',$4,$5,$6 FROM users WHERE id=$2`,[randomUUID(),recipient,actor.name,`Trao đổi: ${task.title}`,`${actor.name}: ${input.body.slice(0,160)||"Đã gửi tài liệu đính kèm"}`,taskId]);
    }
    await client.query("COMMIT");return message;
  }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
}

export async function markQuickConversationRead(actor:StaffUser,taskId:string,seq:string) {
  const client=await getPool().connect();
  try {
    await ensureQuickTasks(client);await client.query("BEGIN");await requireQuickParticipant(client,actor.id,taskId);
    // Only acknowledge a sequence belonging to this conversation, never future messages.
    const exists=await client.query("SELECT id FROM quick_task_messages WHERE task_id=$1 AND seq=$2::bigint",[taskId,seq]);
    if(!exists.rowCount)throw new QuickTaskError("Mốc đọc không hợp lệ.");
    await client.query(`INSERT INTO quick_task_reads(task_id,user_id,last_read_seq) VALUES($1,$2,$3::bigint)
      ON CONFLICT(task_id,user_id) DO UPDATE SET last_read_seq=GREATEST(quick_task_reads.last_read_seq,EXCLUDED.last_read_seq)`,[taskId,actor.id,seq]);
    await client.query("COMMIT");
  }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
}
