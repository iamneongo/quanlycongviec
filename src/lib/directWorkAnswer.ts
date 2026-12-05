import type { StaffUser } from "@/types/board";
import type { AssistantReference, AssistantSnapshot, WorkItem } from "@/types/assistant";
import { workStats } from "@/lib/workAssistant";

const normalize=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d").replace(/Đ/g,"D").toLowerCase();
const safe=(value:string)=>value.replace(/[\r\n*`#<>]/g," ").trim();
export function directWorkAnswer(actor:StaffUser,snapshot:AssistantSnapshot,question:string):{answer:string;references:AssistantReference[]}|null {
  const q=normalize(question);
  // Deliberately limited to factual current-work queries. Advice stays with the model.
  if(/huong dan|cach lam|giai thich|soan |phan tich|checklist|mo ta|lich su|tai lieu|noi dung file|du an|cong trinh|\bgroup\b|tuan truoc|thang truoc|tuan nay|thang nay|hom qua|\d{2}\/\d{2}/.test(q))return null;
  if(!/chua nhan|qua han|tre han|duoc giao|dang (lam|giu)|dang co.*(viec|task)|(?:toi|minh).*(?:viec|task).*(?:can|hoan thanh|xu ly)|thong ke|tong hop|tinh hinh|bao nhieu (viec|task)|con.*(viec|task)|uu tien|sap.*han/.test(q))return null;
  const member=actor.role==="admin"?snapshot.members.filter(member=>q.includes(normalize(member.name))).sort((a,b)=>b.name.length-a.name.length)[0]:undefined;
  const department=actor.role==="admin"?snapshot.departments?.find(dept=>q.includes(normalize(dept.name))):undefined;
  if(actor.role==="admin"&&!member&&(/\bai\b|cac thanh vien|moi nguoi|nhan su|phong ban/.test(q)||department)){
    let members=snapshot.members.filter(person=>!department||person.departmentId===department.id);
    if(/chua nhan/.test(q))members=members.filter(person=>person.stats.pending>0);
    if(/qua han|tre han/.test(q))members=members.filter(person=>person.stats.overdue>0);
    members.sort((a,b)=>b.stats.overdue-a.stats.overdue||b.stats.pending-a.stats.pending||b.stats.assigned-a.stats.assigned);
    const list=members.slice(0,8).map(person=>`- **${safe(person.name)}**: ${person.stats.assigned} việc đang mở · ${person.stats.pending} chưa nhận · ${person.stats.overdue} quá hạn.`);
    return {answer:`### ${department?safe(department.name):"Tình hình thành viên"}\n${list.length?list.join("\n"):"Không có thành viên nào có việc phù hợp với câu hỏi."}${members.length>8?`\n\nCòn ${members.length-8} thành viên khác. Hãy hỏi theo tên để xem chi tiết.`:""}`,references:[]};
  }
  if(!member&&!/\btoi\b|\bminh\b|ban than/.test(q))return null;
  const userId=member?.id??actor.id,subject=member?safe(member.name):"Bạn";
  const mine=snapshot.items.filter(item=>item.recipients.some(person=>person.id===userId));
  const stats=workStats(mine,userId);
  let items=mine.filter(item=>!item.completed);
  const pendingOnly=/chua nhan/.test(q),overdueOnly=/qua han|tre han/.test(q);
  if(pendingOnly)items=items.filter(item=>item.recipients.some(person=>person.id===userId&&!person.acceptedAt&&!person.unknown));
  if(overdueOnly)items=items.filter(item=>item.overdue);
  items.sort((a,b)=>Number(b.overdue)-Number(a.overdue)||(a.dueDate??"9999").localeCompare(b.dueDate??"9999"));
  const picked=items.slice(0,3);
  const line=pendingOnly?`${subject} còn **${stats.pending} việc chưa nhận**.`:overdueOnly?`${subject} có **${stats.overdue} việc quá hạn**.`:`${subject} đang được giao **${stats.assigned} việc chưa hoàn tất**.`;
  const bullets=pendingOnly||overdueOnly?[]:[`- **${stats.accepted}** việc đã nhận · **${stats.pending}** việc chưa nhận.`,`- **${stats.overdue}** việc quá hạn · **${stats.soon}** việc đến hạn trong 3 ngày.`];
  const status=(item:WorkItem)=>item.overdue?"đã quá hạn":item.dueDate?`hạn ${item.dueDate.split("-").reverse().join("/")}`:"chưa đặt hạn";
  if(picked.length)bullets.push(...picked.map(item=>`- **${safe(item.title)}** — ${status(item)}.`));
  const legacy=stats.unknown?`\n\n${stats.unknown} việc cũ chưa đủ thông tin xác định ai đã nhận; mình không tính những việc này là chưa nhận.`:"";
  return {answer:`${line}\n\n${bullets.join("\n")}${legacy}`,references:picked.map(({id,kind,title,boardTitle,url})=>({id,kind,title,boardTitle,url}))};
}
