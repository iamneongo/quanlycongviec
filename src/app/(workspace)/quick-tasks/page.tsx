"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Loader2, Menu, MessageCircle, Search, Zap } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import QuickTaskConversation from "@/components/QuickTaskConversation";
import CustomSelect from "@/components/CustomSelect";
import { QuickTask, QuickTaskList } from "@/types/quickTask";
import { useLinkedTaskSelection } from "@/lib/useLinkedTaskSelection";

function dayKey(offset=0) { const date=new Date(); date.setDate(date.getDate()+offset); return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`; }

export default function QuickTasksPage() {
  return <Suspense fallback={<div className="p-6 text-sm text-[var(--notion-muted)]">Đang mở việc nhanh…</div>}><QuickTasksContent /></Suspense>;
}

function QuickTasksContent() {
  const {currentUser,users,sidebarCollapsed,setSidebarCollapsed,confirm}=useWorkspace();
  const [title,setTitle]=useState("");
  const [assignees,setAssignees]=useState<string[]|null>(null);
  const recipients=assignees ?? (currentUser?.id ? [currentUser.id] : []);
  const onlyMe=recipients.length===1&&recipients[0]===currentUser?.id;
  const [dueDate,setDueDate]=useState("");
  const [showDue,setShowDue]=useState(false);
  const [view,setView]=useState<"mine"|"sent">("mine");
  const [status,setStatus]=useState<"open"|"done">("open");
  const [query,setQuery]=useState("");
  const [page,setPage]=useState(0);
  const [focusId,setFocusId]=useLinkedTaskSelection(false);
  const [conversationId,setConversationId]=useLinkedTaskSelection();
  const [data,setData]=useState<QuickTaskList>({tasks:[],total:0,openCount:0});
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [saving,setSaving]=useState(false);
  const [pending,setPending]=useState<Set<string>>(new Set());
  const [undo,setUndo]=useState<QuickTask|null>(null);
  const [message,setMessage]=useState("");
  const [version,setVersion]=useState(0);
  const titleRef=useRef<HTMLInputElement>(null);
  const submission=useRef<{key:string;id:string}|null>(null);
  const inFlight=useRef(new Set<string>());
  const loadedFilter=useRef("");
  const reload=useCallback(()=>setVersion((n)=>n+1),[]);

  useEffect(()=>{const open=(event:Event)=>{setFocusId((event as CustomEvent<string>).detail);setConversationId((event as CustomEvent<string>).detail);setPage(0);};window.addEventListener("open-quick-task",open);return()=>window.removeEventListener("open-quick-task",open);},[setFocusId,setConversationId]);
  useEffect(()=>{
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      const filterKey=JSON.stringify([view,status,query,page,focusId]);
      if(loadedFilter.current!==filterKey)setLoading(true);
      try {
        const params=new URLSearchParams({view,status,q:query,page:String(page)}); if(focusId) params.set("id",focusId);
        const response=await fetch(`/api/quick-tasks?${params}`,{cache:"no-store",signal:controller.signal});
        const result=await response.json(); if(!response.ok)throw new Error(result.error);
        setData(result);loadedFilter.current=filterKey;setError("");
      } catch(e) {if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Không tải được danh sách.");}
      finally {if(!controller.signal.aborted)setLoading(false);}
    },query?250:0);
    return()=>{clearTimeout(timer);controller.abort();};
  },[view,status,query,page,focusId,version]);
  useEffect(()=>{const timer=setInterval(reload,30000);const refresh=()=>reload();window.addEventListener("focus",refresh);return()=>{clearInterval(timer);window.removeEventListener("focus",refresh);};},[reload]);

  const create=async(e:React.FormEvent)=>{
    e.preventDefault();if(saving || !title.trim())return;setSaving(true);setError("");
    const key=JSON.stringify([title.trim(),[...recipients].sort(),dueDate]);
    if(submission.current?.key!==key)submission.current={key,id:`quick-${crypto.randomUUID()}`};
    try {
      const response=await fetch("/api/quick-tasks",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:submission.current.id,title:title.trim(),assigneeIds:recipients,dueDate:dueDate||null})});
      const result=await response.json();if(!response.ok)throw new Error(result.error);
      setTitle("");submission.current=null;setFocusId(null);setPage(0);setStatus("open");setView(onlyMe?"mine":"sent");setQuery("");setMessage(onlyMe?"Đã thêm việc cho bạn.":"Đã giao việc và gửi thông báo.");reload();titleRef.current?.focus();
    }catch(e){setError(e instanceof Error?e.message:"Không giao được việc.");}finally{setSaving(false);}
  };

  const act=async(task:QuickTask,action:"done"|"reopen")=>{
    if(inFlight.current.has(task.id))return;inFlight.current.add(task.id);setPending(new Set(inFlight.current));setError("");
    try{
      if(action==="done"&&!await confirm({title:"Hoàn thành việc này?",description:`Xác nhận hoàn thành "${task.title}"? Việc sẽ chuyển sang mục Hoàn tất cho tất cả người được giao.`,confirmText:"Xác nhận hoàn thành",cancelText:"Hủy",variant:"primary"}))return;
      const response=await fetch("/api/quick-tasks",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:task.id,action})});
      const result=await response.json();if(!response.ok)throw new Error(result.error);
      setData(previous=>({...previous,tasks:previous.tasks.filter(item=>item.id!==task.id),total:Math.max(0,previous.total-1)}));
      if(data.tasks.length===1&&page>0)setPage(previous=>previous-1);
      if(action==="done"){setUndo(task);setMessage(`Đã chuyển sang Hoàn tất: ${task.title}`);}else{setUndo(null);setMessage("Đã chuyển về Đang xử lý.");}
      if(focusId)setFocusId(null);
      reload();
      return result.task as QuickTask;
    }catch(e){setError(e instanceof Error?e.message:"Không cập nhật được việc.");}finally{inFlight.current.delete(task.id);setPending(new Set(inFlight.current));}
  };
  const changeView=(next:"mine"|"sent")=>{setView(next);setPage(0);setFocusId(null);};
  const remove=async(task:QuickTask)=>{
    if(task.creatorId!==currentUser?.id||inFlight.current.has(task.id))return;
    if(!await confirm({title:"Chuyển việc vào thùng rác?",description:`“${task.title}” cùng trao đổi và tài liệu sẽ được giữ trong 30 ngày để khôi phục.`,confirmText:"Chuyển vào thùng rác",cancelText:"Hủy",variant:"danger"}))return;
    inFlight.current.add(task.id);
    try{const response=await fetch("/api/quick-tasks",{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:task.id})});const data=await response.json();if(!response.ok)throw new Error(data.error);setConversationId(null);setFocusId(null);setUndo(null);setMessage("Đã chuyển việc vào Thùng rác. Có thể khôi phục trong 30 ngày.");reload();}catch(error){setError(error instanceof Error?error.message:"Không thể xóa việc.");}finally{inFlight.current.delete(task.id);}
  };
  const changeStatus=(next:"open"|"done")=>{setStatus(next);setPage(0);setFocusId(null);};
  return <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">
    <header className="flex items-center gap-3 border-b border-[var(--notion-border)] px-6 py-3">
      {sidebarCollapsed && <button type="button" aria-label="Mở thanh bên" onClick={()=>setSidebarCollapsed(false)}><Menu className="h-5 w-5" /></button>}
      <Zap className="h-4 w-4 text-[#d9730d]" /><span className="text-[13px] font-medium">Việc nhanh</span>
    </header>
    <div className="mx-auto w-full max-w-4xl px-5 py-6 sm:px-8">
      <h1 className="text-2xl font-bold">Việc nhanh</h1>
      <p className="mt-1 text-[13px] text-[var(--notion-muted)]">Việc nhỏ xử lý tại đây, không thêm vào board công trình.</p>
      <form onSubmit={create} className="mt-5 rounded-lg border border-[var(--notion-border)] bg-[var(--notion-card)] p-3">
        <input ref={titleRef} autoFocus required maxLength={500} aria-label="Việc cần làm" placeholder="Cần làm gì? Nhập việc rồi nhấn Enter…" value={title} onChange={(e)=>setTitle(e.target.value)} className="w-full bg-transparent px-1 py-2 text-[15px] outline-none focus-visible:ring-1 focus-visible:ring-[#2383e2]" />
        <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-[var(--notion-border)] pt-2">
          <span className="text-[12px] text-[var(--notion-muted)]">Giao cho</span>
          <CustomSelect value={recipients[0]??""} onChange={()=>{}} multipleValues={recipients} onMultiChange={setAssignees} searchable title="Người nhận việc nhanh" searchPlaceholder="Tìm người nhận…" options={users.filter(u=>u.active).map(u=>({value:u.id,label:u.id===currentUser?.id?`${u.name} (Tôi)`:u.name}))} className="min-w-36 max-w-full text-[12px]" />
          <button type="button" onClick={()=>setShowDue(!showDue)} className="rounded px-2 py-1 text-[12px] text-[var(--notion-muted)] hover:bg-[var(--notion-hover)]">{dueDate?`Hạn ${dueDate.split("-").reverse().join("/")}`:"+ Hạn (tùy chọn)"}</button>
          <button type="submit" disabled={saving||!title.trim()||!recipients.length} className="ml-auto inline-flex items-center gap-1 rounded-md bg-[#2383e2] px-3 py-1.5 text-[13px] font-medium text-white disabled:opacity-50">{saving&&<Loader2 className="h-3.5 w-3.5 animate-spin" />}{onlyMe?"Thêm việc":"Giao việc"}</button>
        </div>
        {showDue&&<div className="mt-2 flex flex-wrap items-center gap-2 text-[12px]"><button type="button" onClick={()=>setDueDate(dayKey())} className="rounded border border-[var(--notion-border)] px-2 py-1">Hôm nay</button><button type="button" onClick={()=>setDueDate(dayKey(1))} className="rounded border border-[var(--notion-border)] px-2 py-1">Ngày mai</button><input type="date" lang="vi" aria-label="Hạn việc nhanh" value={dueDate} onChange={(e)=>setDueDate(e.target.value)} className="rounded border border-[var(--notion-border)] bg-transparent px-2 py-1" /><button type="button" onClick={()=>{setDueDate("");setShowDue(false);}}>Bỏ hạn</button></div>}
      </form>
      {message&&<div role="status" className="mt-3 flex flex-wrap items-center gap-2 text-[12px] text-[var(--foreground)]"><span className="min-w-0 truncate">{message}</span>{undo&&status==="open"&&<button type="button" onClick={()=>{changeStatus("done");setQuery("");}} className="shrink-0 text-[#2383e2] underline">Xem Hoàn tất</button>}{undo&&<button type="button" disabled={pending.has(undo.id)} onClick={()=>void act(undo,"reopen")} className="shrink-0 text-[#2383e2] underline">Hoàn tác</button>}<button type="button" aria-label="Đóng thông báo" onClick={()=>{setMessage("");setUndo(null);}} className="ml-auto">×</button></div>}
      {error&&<div role="alert" className="mt-3 text-[13px] text-red-600">{error} <button type="button" onClick={reload} className="underline">Tải lại</button></div>}
      <div role="group" aria-label="Trạng thái việc nhanh" className="mt-6 flex gap-5 border-b border-[var(--notion-border)]">
        {(["open","done"] as const).map(next=><button key={next} type="button" aria-pressed={status===next} onClick={()=>changeStatus(next)} className={`border-b-2 px-1 py-3 text-[14px] outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#2383e2] ${status===next?"border-[#2383e2] font-semibold text-[#2383e2]":"border-transparent text-[var(--notion-muted)] hover:text-[var(--foreground)]"}`}>{next==="open"?"Đang xử lý":"Hoàn tất"}</button>)}
      </div>
      <div role="group" aria-label="Người giao và nhận việc" className="mt-3 flex flex-wrap items-center gap-2">
        {(["mine","sent"] as const).map(v=><button key={v} type="button" aria-pressed={view===v} onClick={()=>changeView(v)} className={`rounded-md px-3 py-1.5 text-[13px] ${view===v?"bg-[var(--notion-hover)] font-semibold":"text-[var(--notion-muted)]"}`}>{v==="mine"?"Giao cho tôi":"Tôi đã giao"}</button>)}
      </div>
      <div className="my-3 flex items-center gap-2"><Search className="h-3.5 w-3.5 text-[var(--notion-muted)]" /><input aria-label="Tìm việc nhanh" placeholder="Tìm việc…" value={query} onChange={(e)=>{setQuery(e.target.value);setPage(0);setFocusId(null);}} className="min-w-0 flex-1 bg-transparent py-1 text-[13px] outline-none" /><span className="text-[11px] text-[var(--notion-muted)]">{data.total} việc</span></div>
      {focusId&&<div className="mb-2 flex justify-between text-[12px] text-[var(--notion-muted)]">Việc từ thông báo<button type="button" onClick={()=>setFocusId(null)} className="text-[#2383e2]">Xem danh sách</button></div>}
      {loading?<div role="status" className="py-8 text-center text-[13px] text-[var(--notion-muted)]">Đang tải việc…</div>:data.tasks.length===0?<div className="py-10 text-center"><Check className="mx-auto h-6 w-6 text-[var(--notion-muted)]" /><p className="mt-2 text-[14px] font-medium">{focusId?"Việc không còn trong danh sách này":query?"Không tìm thấy việc phù hợp":status==="done"?"Chưa có việc hoàn tất":"Không có việc cần xử lý"}</p><p className="mt-1 text-[12px] text-[var(--notion-muted)]">{focusId?"Bạn có thể không còn quyền xem việc này.":status==="done"?"Việc được xác nhận hoàn thành sẽ xuất hiện tại đây.":"Nhập một việc ở trên để bắt đầu."}</p></div>:<ul className="divide-y divide-[var(--notion-border)]">{data.tasks.map(task=><li key={task.id} className="py-3">
        <div className="flex items-start gap-3">
          <button type="button" aria-label={task.completedAt?`Mở lại: ${task.title}`:`Xong: ${task.title}`} title={task.completedAt?"Mở lại việc":"Bấm để hoàn thành ngay"} disabled={pending.has(task.id)||Boolean(task.convertedTaskId)} onClick={()=>void act(task,task.completedAt?"reopen":"done")} className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--notion-border)] hover:border-[#2383e2] hover:text-[#2383e2] disabled:opacity-50 ${task.completedAt?"bg-[var(--notion-hover)]":""}`}>{pending.has(task.id)?<Loader2 className="h-3.5 w-3.5 animate-spin" />:<Check className="h-3.5 w-3.5" />}</button>
          <div className="min-w-0 flex-1"><button type="button" onClick={()=>setConversationId(task.id)} title="Mở trao đổi việc nhanh" className={`block w-full break-words text-left text-[14px] hover:text-[#2383e2] hover:underline ${task.completedAt?"text-[var(--notion-muted)] line-through":""}`}>{task.title}</button><p className="mt-0.5 text-[11px] text-[var(--notion-muted)]">{view==="sent"?`Giao cho ${(task.assignees??[{name:task.assigneeName}]).map(user=>user.name).join(", ")}`:`Từ ${task.creatorName}`}{task.dueDate&&<span className={!task.completedAt&&task.dueDate<dayKey()?"ml-2 text-red-600":"ml-2"}>Hạn {task.dueDate.split("-").reverse().join("/")}</span>}{task.completedAt&&<span className="ml-2">Xong {new Date(task.completedAt).toLocaleDateString("vi-VN")}</span>}</p>
            <button type="button" onClick={()=>setConversationId(task.id)} aria-label={`Trao đổi: ${task.title}${task.unreadCount ? `, ${task.unreadCount} tin chưa đọc` : ""}`} className="mt-1 inline-flex items-center gap-1 rounded px-1 py-0.5 text-[11px] text-[var(--notion-muted)] hover:bg-[var(--notion-hover)] hover:text-[#2383e2]"><MessageCircle className="h-3 w-3" />{task.messageCount ? task.messageCount : "Trao đổi"}{Boolean(task.unreadCount)&&<span className="rounded bg-[#2383e2] px-1.5 text-white">{task.unreadCount} mới</span>}</button>
            {task.convertedTaskId?<Link href={`/?board=${encodeURIComponent(task.convertedBoardId!)}&task=${encodeURIComponent(task.convertedTaskId)}`} className="text-[12px] text-[#2383e2]">Mở công việc trong bảng</Link>:null}
          </div>
          {!task.completedAt&&<button type="button" disabled={pending.has(task.id)||Boolean(task.convertedTaskId)} onClick={()=>void act(task,"done")} className="shrink-0 rounded px-2 py-1 text-[12px] font-medium text-[#2383e2] hover:bg-[var(--notion-hover)] disabled:opacity-50">Xong</button>}
        </div>
      </li>)}</ul>}
      {data.total>30&&<div className="mt-3 flex items-center justify-between text-[12px]"><button type="button" disabled={page===0||loading} onClick={()=>setPage(p=>p-1)} className="disabled:opacity-40">Trang trước</button><span>{page+1} / {Math.ceil(data.total/30)}</span><button type="button" disabled={(page+1)*30>=data.total||loading} onClick={()=>setPage(p=>p+1)} className="disabled:opacity-40">Trang sau</button></div>}
    </div>
    {conversationId&&<QuickTaskConversation key={conversationId} taskId={conversationId} onClose={()=>{setConversationId(null);reload();}} onRead={reload} onToggle={task=>act(task,task.completedAt?"reopen":"done")} onDelete={remove} />}
  </main>;
}
