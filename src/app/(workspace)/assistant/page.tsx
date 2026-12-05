"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, Bot, Loader2, LockKeyhole, Menu, RefreshCw } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import AssistantReply from "@/components/AssistantReply";
import type { AssistantMessage } from "@/types/assistant";
import type { StaffUser } from "@/types/board";

export default function AssistantPage(){
  const {currentUser}=useWorkspace();
  // Account changes unmount history, drafts and outstanding requests immediately.
  return currentUser?<PrivateChat key={currentUser.id} user={currentUser}/>:null;
}

function PrivateChat({user}:{user:StaffUser}){
  const {sidebarCollapsed,setSidebarCollapsed}=useWorkspace();
  const [messages,setMessages]=useState<AssistantMessage[]>([]);
  const [enabled,setEnabled]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
  const [error,setError]=useState(""),[question,setQuestion]=useState("");
  const active=useRef(true),abortRef=useRef<AbortController|null>(null),endRef=useRef<HTMLDivElement>(null);
  const load=useCallback(async(signal?:AbortSignal)=>{
    try{
      const response=await fetch("/api/assistant",{cache:"no-store",signal});
      const data=await response.json();if(!response.ok)throw new Error(data.error);
      if(!active.current||signal?.aborted)return;
      if(data.viewerId!==user.id){setMessages([]);setEnabled(false);throw new Error("Tài khoản đã thay đổi. Hãy tải lại trang để mở đúng cuộc trò chuyện.");}
      setMessages(data.messages);setEnabled(data.enabled);setError("");
    }catch(error){if(active.current&&!signal?.aborted)setError(error instanceof Error?error.message:"Không tải được cuộc trò chuyện.");}
    finally{if(active.current&&!signal?.aborted)setLoading(false);}
  },[user.id]);
  useEffect(()=>{
    active.current=true;const controller=new AbortController();
    void Promise.resolve().then(()=>load(controller.signal));
    return()=>{active.current=false;controller.abort();abortRef.current?.abort();};
  },[load]);
  useEffect(()=>{endRef.current?.scrollIntoView({block:"nearest"});},[messages,busy]);
  async function ask(value:string){
    if(busy||!value.trim())return;
    const controller=new AbortController();abortRef.current=controller;
    setBusy(true);setError("");setQuestion("");
    const pending:AssistantMessage={id:crypto.randomUUID(),role:"user",content:value.trim(),createdAt:new Date().toISOString()};
    setMessages(previous=>[...previous,pending]);
    try{
      const response=await fetch("/api/assistant",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({question:value.trim()}),signal:controller.signal});
      const data=await response.json();if(!response.ok)throw new Error(data.error);
      if(!active.current||controller.signal.aborted)return;
      if(data.viewerId!==user.id){setMessages([]);setEnabled(false);throw new Error("Tài khoản đã thay đổi. Hãy tải lại trang để tiếp tục.");}
      setMessages(previous=>[...previous,{id:crypto.randomUUID(),role:"assistant",content:data.answer,createdAt:data.at,references:data.references,source:data.source}]);
    }catch(error){
      if(active.current){setMessages(previous=>previous.filter(message=>message.id!==pending.id));setQuestion(value);setError(controller.signal.aborted?"Đã dừng trả lời. Bạn có thể chỉnh câu hỏi rồi gửi lại.":error instanceof Error?error.message:"Không gửi được câu hỏi.");}
    }finally{if(active.current){setBusy(false);abortRef.current=null;}}
  }
  const prompts=user.role==="admin"?["Ai còn việc chưa nhận?","Ai đang có việc quá hạn?","Tình hình công việc của các thành viên hiện tại?"]:["Tôi còn việc nào chưa nhận?","Tôi đang được giao bao nhiêu việc?","Tôi nên ưu tiên việc nào hôm nay?"];
  return <main className="flex min-h-0 min-w-0 flex-1 flex-col">
    <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--notion-border)] px-4 py-4 sm:px-7">
      <div className="flex min-w-0 items-center gap-3">
        {sidebarCollapsed&&<button type="button" aria-label="Mở thanh bên" onClick={()=>setSidebarCollapsed(false)} className="rounded p-2 hover:bg-[var(--notion-hover)]"><Menu size={18}/></button>}
        <Bot size={22} className="shrink-0 text-[#2383e2]"/>
        <div className="min-w-0"><h1 className="text-lg font-semibold sm:text-xl">Trợ lý công việc</h1><p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--notion-muted)]"><LockKeyhole size={12} className="shrink-0"/><span className="truncate">Cuộc trò chuyện riêng của {user.name}</span></p></div>
      </div>
      <button type="button" title="Tải lại cuộc trò chuyện" aria-label="Tải lại cuộc trò chuyện" disabled={busy||loading} onClick={()=>void load()} className="rounded-md p-2 hover:bg-[var(--notion-hover)] disabled:opacity-50"><RefreshCw size={16}/></button>
    </header>
    <section aria-label="Trò chuyện với trợ lý" className="flex min-h-0 flex-1 flex-col">
      <div role="log" aria-label="Nội dung trò chuyện" aria-busy={busy||loading} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-6 sm:px-7">
        <div className="mx-auto max-w-3xl space-y-8">
          {loading?<p role="status" className="text-sm text-[var(--notion-muted)]">Đang mở cuộc trò chuyện của bạn…</p>:!messages.length&&<div className="py-6 sm:py-12"><h2 className="text-xl font-semibold">Hôm nay bạn cần nắm việc gì?</h2><p className="mt-3 max-w-lg text-sm leading-7 text-[var(--notion-muted)]">Hỏi một câu ngắn về việc được giao, hạn chót hoặc người đang xử lý. Trợ lý sẽ tóm tắt điều cần chú ý và đưa bạn tới công việc liên quan.</p></div>}
          {messages.map(message=><article key={message.id} className={message.role==="user"?"ml-auto w-fit max-w-[90%] rounded-xl bg-[var(--notion-hover)] px-4 py-3":"max-w-[72ch]"}>
            {message.role==="user"?<p className="whitespace-pre-wrap break-words text-sm leading-7">{message.content}</p>:<><div className="mb-3 flex items-center gap-2 text-xs font-medium text-[var(--notion-muted)]"><Bot size={15} className="text-[#2383e2]"/>Trợ lý công việc</div><AssistantReply message={message}/></>}
          </article>)}
          {busy&&<p role="status" className="flex items-center gap-2 text-sm text-[var(--notion-muted)]"><Loader2 size={16} className="animate-spin"/>Đang kiểm tra và tổng hợp công việc…</p>}
          <div ref={endRef}/>
        </div>
      </div>
      <div className="shrink-0 border-t border-[var(--notion-border)] px-4 pb-3 pt-3 sm:px-7 sm:pt-4">
        <div className="mx-auto max-w-3xl">
          {!enabled&&!loading&&<p className="mb-3 text-sm text-[var(--notion-muted)]">Trợ lý đang tạm tắt. Vui lòng thử lại sau.</p>}
          {!messages.length&&<div className="mb-4 flex flex-wrap gap-2">{prompts.map(prompt=><button key={prompt} type="button" disabled={!enabled||busy||loading} onClick={()=>void ask(prompt)} className="rounded-lg border border-[var(--notion-border)] px-3 py-2 text-left text-xs hover:bg-[var(--notion-hover)] disabled:opacity-50">{prompt}</button>)}</div>}
          {error&&<p role="alert" className="mb-3 text-sm text-red-600">{error}</p>}
          <form onSubmit={event=>{event.preventDefault();void ask(question);}} className="flex items-end gap-2 rounded-xl border border-[var(--notion-border)] p-2 focus-within:border-[#2383e2]">
            <textarea aria-label="Câu hỏi về công việc" value={question} onChange={event=>setQuestion(event.target.value)} maxLength={2000} rows={2} disabled={!enabled||busy||loading} placeholder="Hỏi về công việc…" className="min-w-0 flex-1 resize-none bg-transparent px-2 py-1 text-sm leading-6 outline-none placeholder:text-[var(--notion-muted)] disabled:opacity-60"/>
            {busy?<button type="button" onClick={()=>abortRef.current?.abort()} className="rounded-md px-3 py-2 text-sm hover:bg-[var(--notion-hover)]">Dừng</button>:<button type="submit" aria-label="Gửi câu hỏi" disabled={!enabled||loading||!question.trim()} className="rounded-lg bg-[#2383e2] p-2 text-white hover:bg-[#1b6ec2] disabled:opacity-40"><ArrowUp size={18}/></button>}
          </form>
          <p className="mt-2 text-center text-[11px] leading-5 text-[var(--notion-muted)]">Chỉ dùng dữ liệu bạn được phép xem. AI tư vấn; bạn xác nhận thay đổi trong công việc.</p>
        </div>
      </div>
    </section>
  </main>;
}
