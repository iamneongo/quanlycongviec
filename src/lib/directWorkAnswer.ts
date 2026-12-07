import type { StaffUser } from "@/types/board";
import type { AssistantReference, AssistantSnapshot, WorkItem } from "@/types/assistant";
import { workStats } from "@/lib/workAssistant";
import { formatDateKeyVN } from "@/lib/taskMetrics";
import { normalizeQuestion, policyReply } from "@/lib/assistantPolicy";

const safe=(value:string)=>value.replace(/[\r\n*`#<>]/g," ").trim();
type State="open"|"pending"|"accepted"|"completed"|"overdue"|"soon";
export function directWorkAnswer(actor:StaffUser,snapshot:AssistantSnapshot,question:string):{answer:string;references:AssistantReference[]}|null {
  const q=normalizeQuestion(question);
  if(policyReply(actor,question))return null;
  if(/huong dan|cach lam|goi y|giai thich|soan |phan tich|so sanh|checklist|mo ta|lich su|tai lieu|noi dung file|du an|cong trinh|\bgroup\b|tuan|thang|nam truoc|hom qua|hom nay|ngay mai|\d{1,2}[/-]\d{1,2}/.test(q))return null;
  // 'Unfinished OR unaccepted' must not discard the unfinished half of the question.
  // Receipt alone cannot establish whether actual work has started or finished.
  const unresolvedOrPending=/(?:chua (?:xu ly|hoan thanh|hoan tat|xong)).{0,25}(?:hoac|hay).{0,25}chua nhan|chua nhan.{0,25}(?:hoac|hay).{0,25}chua (?:xu ly|hoan thanh|hoan tat|xong)/.test(q);
  const pending=/chua nhan/.test(q)&&!unresolvedOrPending,accepted=/da nhan/.test(q),overdue=/qua han|tre han/.test(q);
  const completed=/(?:da |viec )hoan (?:thanh|tat)|da xong/.test(q)&&!/chua hoan|can hoan|chua xong/.test(q);
  const soon=/sap.{0,15}han|den han/.test(q);
  const states:State[]=[];
  if(pending)states.push("pending");if(accepted)states.push("accepted");if(completed)states.push("completed");if(overdue)states.push("overdue");if(soon)states.push("soon");
  // A multi-condition question needs interpretation, never silently choose one condition.
  if(states.length>1)return null;
  if(!states.length&&!unresolvedOrPending&&!/duoc giao|dang (lam|giu)|dang co.*(viec|task)|(?:toi|minh).*(?:viec|task).*(?:can|hoan thanh|xu ly)|thong ke|tong hop|tinh hinh|bao nhieu (viec|task)|(?:viec|task) (?:toi|minh) (?:dang|duoc)|con.*(viec|task)|uu tien/.test(q))return null;
  const state=states[0]??"open";
  const named=(snapshot.members??[]).filter(member=>q.includes(normalizeQuestion(member.name))).sort((a,b)=>b.name.length-a.name.length);
  if(named.length>1)return null;
  const member=actor.role==="admin"?named[0]:undefined;
  const department=actor.role==="admin"?snapshot.departments?.find(dept=>q.includes(normalizeQuestion(dept.name))):undefined;
  if(actor.role==="admin"&&!member&&(/\bai\b|cac thanh vien|moi nguoi|nhan su|phong ban/.test(q)||department)){
    if(state==="accepted"||state==="completed"||state==="soon")return null;
    let members=snapshot.members.filter(person=>!department||person.departmentId===department.id);
    if(state==="pending")members=members.filter(person=>person.stats.pending>0);
    if(state==="overdue")members=members.filter(person=>person.stats.overdue>0);
    members.sort((a,b)=>b.stats.overdue-a.stats.overdue||b.stats.pending-a.stats.pending||b.stats.assigned-a.stats.assigned);
    const list=members.slice(0,8).map(person=>`- **${safe(person.name)}**: ${person.stats.assigned} việc đang mở · ${person.stats.pending} chưa nhận · ${person.stats.overdue} quá hạn.`);
    return {answer:`### ${department?safe(department.name):"Tình hình thành viên"}\n${list.length?list.join("\n"):"Không có thành viên nào có việc phù hợp với câu hỏi."}${members.length>8?`\n\nCòn ${members.length-8} thành viên khác. Hãy hỏi theo tên để xem chi tiết.`:""}`,references:[]};
  }
  // 'Tôi muốn xem ...' is not the subject 'việc của tôi'.
  const self=/\b(?:toi|minh) (?:co|con|dang|da|chua|can|nen|duoc)\b|(?:cua|cho) (?:toi|minh)\b|(?:viec|task) (?:toi|minh)\b|ban than/.test(q);
  if(!member&&!self)return null;
  const userId=member?.id??actor.id,subject=member?safe(member.name):"Bạn";
  const kind=/viec nhanh/.test(q)?"quick":/outsource/.test(q)?"outsource":undefined;
  const mine=snapshot.items.filter(item=>item.recipients.some(person=>person.id===userId)&&(!kind||item.boardKind===kind));
  const stats=workStats(mine,userId),today=formatDateKeyVN(Date.now()),soonDate=formatDateKeyVN(Date.now()+3*86400000);
  const items=mine.filter(item=>{
    const person=item.recipients.find(person=>person.id===userId)!;
    if(state==="completed")return item.completed;
    if(item.completed)return false;
    if(state==="pending")return !person.acceptedAt&&!person.rejectedAt&&!person.unknown;
    if(state==="accepted")return Boolean(person.acceptedAt);
    if(state==="overdue")return item.overdue;
    if(state==="soon")return Boolean(item.dueDate&&item.dueDate>=today&&item.dueDate<=soonDate);
    return true;
  }).sort((a,b)=>Number(b.overdue)-Number(a.overdue)||(a.dueDate??"9999").localeCompare(b.dueDate??"9999"));
  const full=/tat ca|toan bo|day du/.test(q),limit=full?30:3,picked=items.slice(0,limit);
  const lines:Record<State,string>={
    open:`${subject} đang được giao **${stats.assigned} việc chưa hoàn tất**.`,
    pending:`${subject} còn **${stats.pending} việc chưa nhận**.`,
    accepted:`${subject} có **${stats.accepted} việc đã nhận, chưa hoàn tất**.`,
    completed:`${subject} có **${stats.completed} việc đã hoàn tất** trong dữ liệu hiện có.`,
    overdue:`${subject} có **${stats.overdue} việc quá hạn**.`,
    soon:`${subject} có **${stats.soon} việc đến hạn trong 3 ngày tới**, gồm hôm nay.`,
  };
  const bullets=state==="open"?[`- **${stats.accepted}** việc đã nhận · **${stats.pending}** việc chưa nhận.`,`- **${stats.overdue}** việc quá hạn · **${stats.soon}** việc đến hạn trong 3 ngày.`]:[];
  if(stats.rejected)bullets.push(`- **${stats.rejected}** việc đã từ chối nhận, chờ người giao xử lý.`);
  const status=(item:WorkItem)=>item.recipients.find(p=>p.id===userId)?.rejectedAt?"đã từ chối nhận":item.completed?"đã hoàn tất":item.overdue?"đã quá hạn":item.dueDate?`hạn ${item.dueDate.split("-").reverse().join("/")}`:"chưa đặt hạn";
  bullets.push(...picked.map(item=>`- **${safe(item.title)}** — ${status(item)}.`));
  const legacy=stats.unknown&&["open","pending","accepted"].includes(state)?`${stats.unknown} việc cũ chưa đủ thông tin xác định ai đã nhận; mình không tính những việc này là chưa nhận.`:"";
  const more=items.length>limit?`Đang hiển thị ${limit}/${items.length} việc.${full?" Hãy hỏi phạm vi hẹp hơn để xem tiếp.":" Bạn có thể yêu cầu liệt kê tất cả."}`:"";
  if(kind)bullets.unshift(`Chỉ tính ${kind==="quick"?"việc nhanh":"việc outsource"}.`);
  const clarification=unresolvedOrPending?"Mình tính việc chưa hoàn tất để bạn không bỏ sót; xác nhận đã nhận chưa cho biết công việc đã bắt đầu hay xử lý xong.":"";
  return {answer:[lines[state],bullets.join("\n"),more,legacy,clarification].filter(Boolean).join("\n\n"),references:picked.map(({id,kind,title,boardTitle,url})=>({id,kind,title,boardTitle,url}))};
}
