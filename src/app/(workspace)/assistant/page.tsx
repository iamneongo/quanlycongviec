"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUp, Bot, ExternalLink, Loader2, Menu, RefreshCw } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import CustomSelect from "@/components/CustomSelect";
import type { AssistantMessage, AssistantSnapshot } from "@/types/assistant";

type Filter="open"|"pending"|"accepted"|"unknown"|"overdue"|"completed";
const labels:Record<Filter,string>={open:"Được giao",pending:"Chưa nhận",accepted:"Đã nhận",unknown:"Chưa xác định",overdue:"Quá hạn",completed:"Hoàn tất"};

export default function AssistantPage(){
  const {currentUser,sidebarCollapsed,setSidebarCollapsed}=useWorkspace();
  const [snapshot,setSnapshot]=useState<AssistantSnapshot|null>(null);
  const [messages,setMessages]=useState<AssistantMessage[]>([]);
  const [enabled,setEnabled]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
  const [error,setError]=useState(""),[question,setQuestion]=useState(""),[memberId,setMemberId]=useState("");
  const [filter,setFilter]=useState<Filter>("open"),[search,setSearch]=useState("");
  const [page,setPage]=useState(1);
  const abortRef=useRef<AbortController|null>(null),endRef=useRef<HTMLDivElement>(null);
  const load=useCallback(async(signal?:AbortSignal)=>{
    try{const response=await fetch("/api/assistant",{cache:"no-store",signal});const data=await response.json();if(!response.ok)throw new Error(data.error);
      setSnapshot(data.snapshot);setMessages(data.messages);setEnabled(data.enabled);setError("");
    }catch(error){if(!signal?.aborted)setError(error instanceof Error?error.message:"Không tải được trợ lý.");}finally{if(!signal?.aborted)setLoading(false);}
  },[]);
  useEffect(()=>{const controller=new AbortController();void Promise.resolve().then(()=>load(controller.signal));return()=>{controller.abort();abortRef.current?.abort();};},[load]);
  useEffect(()=>{endRef.current?.scrollIntoView({block:"nearest"});},[messages,busy]);
  async function ask(value:string){
    if(busy||!value.trim())return;
    const controller=new AbortController();abortRef.current=controller;
    setBusy(true);setError("");setQuestion("");
    const pending:AssistantMessage={id:crypto.randomUUID(),role:"user",content:value.trim(),createdAt:new Date().toISOString()};
    setMessages(previous=>[...previous,pending]);
    try{const response=await fetch("/api/assistant",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question:value.trim()}),signal:controller.signal});
      const data=await response.json();if(!response.ok)throw new Error(data.error);
      setSnapshot(data.snapshot);setMessages(previous=>[...previous,{id:crypto.randomUUID(),role:"assistant",content:data.answer,createdAt:data.at}]);
    }catch(error){setQuestion(value);setError(controller.signal.aborted?"Đã dừng chờ trả lời. Bạn có thể gửi lại câu hỏi.":error instanceof Error?error.message:"Không gửi được câu hỏi.");}finally{setBusy(false);abortRef.current=null;}
  }
  const selectedId=memberId||currentUser?.id||"";
  const stats=snapshot?.members.find(member=>member.id===selectedId)?.stats??snapshot?.stats;
  const items=(snapshot?.items??[]).filter(item=>{
    const person=item.recipients.find(p=>p.id===selectedId);
    if(!person||!`${item.title} ${item.boardTitle}`.toLocaleLowerCase("vi").includes(search.toLocaleLowerCase("vi")))return false;
    if(filter==="completed")return item.completed;
    if(item.completed)return false;
    return filter==="open"||filter==="overdue"&&item.overdue||filter==="pending"&&!person.acceptedAt&&!person.unknown||filter==="accepted"&&Boolean(person.acceptedAt)||filter==="unknown"&&person.unknown&&!person.acceptedAt;
  });
  const prompts=currentUser?.role==="admin"?["Tình hình công việc của các thành viên hiện tại?","Ai còn việc chưa nhận?","Có những việc nào quá hạn?"]:["Tôi còn bao nhiêu việc chưa nhận?","Tổng hợp các việc tôi đang được giao","Tôi nên ưu tiên việc nào hôm nay?"];
  return <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--notion-border)] px-4 py-4 sm:px-7">
      <div className="flex items-center gap-3">{sidebarCollapsed&&<button type="button" aria-label="Mở thanh bên" onClick={()=>setSidebarCollapsed(false)} className="rounded p-2 hover:bg-[var(--notion-hover)]"><Menu size={18}/></button>}
        <Bot size={22} className="text-[#2383e2]"/><div><h1 className="text-xl font-semibold">Trợ lý công việc</h1><p className="mt-1 text-xs text-[var(--notion-muted)]">Hỏi tình hình, nhắc việc chưa nhận và gợi ý cách xử lý.</p></div></div>
      <button type="button" disabled={busy||loading} onClick={()=>void load()} className="flex items-center gap-2 rounded-md px-3 py-2 text-xs hover:bg-[var(--notion-hover)] disabled:opacity-50"><RefreshCw size={14}/>Cập nhật</button>
    </header>
    {loading?<div role="status" className="p-8 text-sm">Đang tải công việc…</div>:<div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px]">
      <section aria-label="Trò chuyện với trợ lý" className="flex min-h-[480px] min-w-0 flex-col p-4 sm:p-7">
        {!enabled&&<p className="mb-4 rounded-lg bg-[var(--notion-hover)] p-3 text-sm">AI chưa được bật. Bạn vẫn có thể xem thống kê và mở công việc bên cạnh.</p>}
        <div className="min-h-[180px] max-h-[52dvh] flex-1 space-y-5 overflow-y-auto lg:min-h-0 lg:max-h-[calc(100dvh-330px)]">
          {!messages.length&&<div className="py-5"><h2 className="text-lg font-semibold">Nắm việc cần làm, bắt đầu từ đây</h2><p className="mt-2 max-w-lg text-sm leading-6 text-[var(--notion-muted)]">Trợ lý chỉ dùng công việc bạn được phép xem. Muốn được gợi ý cách làm, hãy nêu tên công việc cụ thể.</p></div>}
          {messages.map(message=><article key={message.id} className={message.role==="user"?"ml-auto max-w-[90%] rounded-lg bg-[var(--notion-hover)] px-4 py-3":"max-w-[70ch] py-1"}><p className="mb-1 text-xs font-medium text-[var(--notion-muted)]">{message.role==="user"?"Bạn":"Trợ lý"}</p><p className="whitespace-pre-wrap break-words text-sm leading-7">{message.content}</p></article>)}
          {busy&&<p role="status" className="flex items-center gap-2 text-sm text-[var(--notion-muted)]"><Loader2 size={16} className="animate-spin"/>Đang kiểm tra công việc và soạn trả lời…</p>}<div ref={endRef}/>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">{prompts.map(prompt=><button key={prompt} type="button" disabled={!enabled||busy} onClick={()=>void ask(prompt)} className="rounded-md border border-[var(--notion-border)] px-3 py-2 text-left text-xs hover:bg-[var(--notion-hover)] disabled:opacity-50">{prompt}</button>)}</div>
        {error&&<p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
        <form onSubmit={event=>{event.preventDefault();void ask(question);}} className="mt-4 flex items-end gap-2 rounded-xl border border-[var(--notion-border)] p-2 focus-within:border-[#2383e2]">
          <textarea aria-label="Câu hỏi về công việc" value={question} onChange={event=>setQuestion(event.target.value)} maxLength={2000} rows={2} disabled={!enabled||busy} placeholder="Hỏi về công việc hiện tại…" className="min-w-0 flex-1 resize-none bg-transparent px-2 py-1 text-sm outline-none placeholder:text-[var(--notion-muted)] disabled:opacity-60"/>
          {busy?<button type="button" onClick={()=>abortRef.current?.abort()} className="rounded-md px-3 py-2 text-sm hover:bg-[var(--notion-hover)]">Dừng</button>:<button type="submit" aria-label="Gửi câu hỏi" disabled={!enabled||!question.trim()} className="rounded-lg bg-[#2383e2] p-2 text-white hover:bg-[#1b6ec2] disabled:opacity-40"><ArrowUp size={18}/></button>}
        </form><p className="mt-2 text-[11px] leading-5 text-[var(--notion-muted)]">AI chỉ tư vấn; thao tác trong công việc để cập nhật. Nội dung hỏi đáp lưu riêng 30 ngày. Không đọc nội dung file hay tin nhắn.</p>
      </section>
      <aside aria-label="Thống kê và công việc" className="min-w-0 border-t border-[var(--notion-border)] p-4 sm:p-6 lg:overflow-y-auto lg:border-t-0 lg:border-l">
        <h2 className="mb-3 text-sm font-semibold">{currentUser?.role==="admin"?"Theo dõi thành viên":"Công việc của bạn"}</h2>
        {currentUser?.role==="admin"&&<CustomSelect value={selectedId} onChange={value=>{setMemberId(value);setPage(1);}} options={(snapshot?.members??[]).map(member=>({value:member.id,label:member.name}))} searchable searchPlaceholder="Tìm thành viên…" title="Thành viên cần theo dõi"/>}
        {stats&&<><div className="my-4 flex flex-wrap gap-x-5 gap-y-2 text-sm"><span><strong>{stats.assigned}</strong> việc được giao</span><span className={stats.pending?"text-[#b45309]":""}><strong>{stats.pending}</strong> chưa nhận</span><span><strong>{stats.accepted}</strong> đã nhận</span><span className={stats.overdue?"text-red-600":""}><strong>{stats.overdue}</strong> quá hạn</span><span><strong>{stats.soon}</strong> đến hạn trong 3 ngày</span></div>
          {stats.pending>0&&<p className="mb-3 text-sm text-[#b45309]">Còn {stats.pending} việc được giao nhưng chưa nhận.</p>}
          {stats.unknown>0&&<p className="mb-3 text-xs leading-5 text-[var(--notion-muted)]">{stats.unknown} việc cũ chưa xác định được xác nhận của từng người.</p>}</>}
        <div className="flex flex-wrap gap-1" aria-label="Lọc công việc">{(Object.keys(labels) as Filter[]).map(key=><button key={key} type="button" aria-pressed={filter===key} onClick={()=>{setFilter(key);setPage(1);}} className={`rounded-md px-2 py-1.5 text-xs ${filter===key?"bg-[#2383e2] text-white":"hover:bg-[var(--notion-hover)]"}`}>{labels[key]}</button>)}</div>
        <input aria-label="Tìm công việc" value={search} onChange={event=>{setSearch(event.target.value);setPage(1);}} placeholder="Tìm công việc…" className="my-3 w-full rounded-md border border-[var(--notion-border)] bg-transparent px-3 py-2 text-sm outline-none focus:border-[#2383e2]"/>
        <div className="divide-y divide-[var(--notion-border)]">{items.slice(0,page*10).map(item=>{const person=item.recipients.find(p=>p.id===selectedId);return <Link key={`${item.kind}:${item.id}`} href={item.url} className="block rounded-md px-1 py-3 hover:bg-[var(--notion-hover)]"><span className="flex items-start justify-between gap-2 text-sm font-medium"><span className="min-w-0 break-words">{item.title}</span><ExternalLink size={13} className="mt-1 shrink-0 text-[var(--notion-muted)]"/></span><p className="mt-1 break-words text-xs leading-5 text-[var(--notion-muted)]">{item.boardTitle} · {item.completed?"Hoàn tất":person?.acceptedAt?"Đã nhận":person?.unknown?"Chưa xác định":"Chưa nhận"}</p>{item.dueDate&&<p className={`mt-1 text-xs ${item.overdue?"text-red-600":"text-[var(--notion-muted)]"}`}>{item.overdue?"Quá hạn":"Hạn"} {item.dueDate.split("-").reverse().join("/")}</p>}</Link>;})}</div>
        {!items.length&&<p className="py-6 text-sm text-[var(--notion-muted)]">Không có công việc trong mục này.</p>}
        {items.length>page*10&&<button type="button" onClick={()=>setPage(value=>value+1)} className="mt-3 text-sm text-[#2383e2]">Xem thêm ({items.length-page*10})</button>}
        {snapshot&&<p className="mt-5 text-[11px] text-[var(--notion-muted)]">Cập nhật lúc {new Date(snapshot.at).toLocaleTimeString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",hour:"2-digit",minute:"2-digit"})}. Đã nhận không có nghĩa đang thao tác.</p>}
      </aside>
    </div>}
  </main>;
}
