"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, FileText, Loader2, Paperclip, Send, X, Trash2 } from "lucide-react";
import { QuickAttachment, QuickConversation, QuickMessage, QuickTask } from "@/types/quickTask";
import { useWorkspace } from "@/components/WorkspaceProvider";
import AssignmentReceipt from "@/components/AssignmentReceipt";
import FilePreviewModal from "@/components/FilePreviewModal";
import type { DocumentItem } from "@/types/board";

function mergeMessages(current: QuickMessage[], incoming: QuickMessage[]) {
  const messages=new Map(current.map(message=>[message.id,message]));
  for(const message of incoming)messages.set(message.id,message);
  return [...messages.values()].sort((a,b)=>BigInt(a.seq)<BigInt(b.seq)?-1:1);
}

function uploadAttachment(file:File,taskId:string,onProgress:(percent:number,processing:boolean)=>void):Promise<QuickAttachment>{
  return new Promise((resolve,reject)=>{
    const xhr=new XMLHttpRequest();const data=new FormData();data.append("file",file);
    xhr.open("POST",`/api/upload?quickTaskId=${encodeURIComponent(taskId)}`);
    xhr.upload.onprogress=event=>{if(event.lengthComputable)onProgress(Math.round(event.loaded/event.total*100),event.loaded===event.total);};
    xhr.onerror=()=>reject(new Error(`Không tải được ${file.name}. Vui lòng thử lại.`));
    xhr.onload=()=>{try{const result=JSON.parse(xhr.responseText);if(xhr.status<200||xhr.status>=300||!result.url)throw new Error(result.error||`Không tải được ${file.name}`);resolve({name:result.name,url:result.url,size:result.size,type:result.type});}catch(e){reject(e);}};
    xhr.send(data);
  });
}

export default function QuickTaskConversation({taskId,onClose,onRead,onToggle,onDelete}:{
  taskId:string;onClose:()=>void;onRead:()=>void;
  onToggle:(task:QuickTask)=>Promise<QuickTask|undefined>;
  onDelete?:(task:QuickTask)=>Promise<void>;
}){
  const {currentUser,confirm}=useWorkspace();
  const [conversation,setConversation]=useState<QuickConversation|null>(null);
  const [error,setError]=useState("");
  const [body,setBody]=useState("");
  const [files,setFiles]=useState<QuickAttachment[]>([]);
  const [previewDoc,setPreviewDoc]=useState<DocumentItem|null>(null);
  const [sending,setSending]=useState(false);
  const [uploading,setUploading]=useState<{name:string;percent:number;processing:boolean}|null>(null);
  const [loadingOlder,setLoadingOlder]=useState(false);
  const [toggling,setToggling]=useState(false);
  const [retry,setRetry]=useState(0);
  const panelRef=useRef<HTMLDivElement>(null);
  const scrollRef=useRef<HTMLDivElement>(null);
  const composerRef=useRef<HTMLTextAreaElement>(null);
  const fileRef=useRef<HTMLInputElement>(null);
  const newestRef=useRef<string|null>(null);
  const readRef=useRef<string|null>(null);
  const nearBottomRef=useRef(true);
  const submission=useRef<{key:string;id:string}|null>(null);
  const live=useRef(true);
  const initialFocus=useRef<Element|null>(null);
  const requestClose=useCallback(async()=>{
    if(sending||uploading)return;
    if((body.trim()||files.length)&&!await confirm({title:"Đóng trao đổi?",description:"Tin nhắn đang soạn chưa gửi sẽ bị bỏ.",confirmText:"Bỏ bản nháp",variant:"primary"}))return;
    onClose();
  },[sending,uploading,body,files.length,confirm,onClose]);

  useEffect(()=>{
    live.current=true;initialFocus.current=document.activeElement;
    panelRef.current?.focus();
    return()=>{live.current=false;if(initialFocus.current instanceof HTMLElement)initialFocus.current.focus();};
  },[]);
  useEffect(()=>{
    const handleKey=(event:KeyboardEvent)=>{
      if(previewDoc)return;
      if(event.key==="Escape"){event.preventDefault();void requestClose();}
      if(event.key==="Tab"){
        const nodes=panelRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],textarea:not([disabled]),input:not([disabled]):not([type="file"])');
        if(!nodes?.length)return;const first=nodes[0];const last=nodes[nodes.length-1];
        if(event.shiftKey&&(document.activeElement===first||document.activeElement===panelRef.current)){event.preventDefault();last.focus();}
        else if(!event.shiftKey&&(document.activeElement===last||document.activeElement===panelRef.current)){event.preventDefault();first.focus();}
      }
    };
    document.addEventListener("keydown",handleKey);return()=>document.removeEventListener("keydown",handleKey);
  },[requestClose,previewDoc]);

  useEffect(()=>{
    const controller=new AbortController();let fetching=false;
    const poll=async()=>{
      if(fetching||document.visibilityState==="hidden")return;fetching=true;
      try{
        const after=newestRef.current;
        const response=await fetch(`/api/quick-tasks/${encodeURIComponent(taskId)}/messages${after?`?after=${after}`:""}`,{cache:"no-store",signal:controller.signal});
        const data:QuickConversation&{error?:string}=await response.json();if(!response.ok)throw new Error(data.error);
        if(controller.signal.aborted)return;
        if(data.messages.length)newestRef.current=data.messages[data.messages.length-1].seq;
        setConversation(previous=>previous?{...previous,task:data.task,messages:mergeMessages(previous.messages,data.messages)}:data);
        const seq=newestRef.current;
        if(seq&&seq!==readRef.current&&nearBottomRef.current&&document.hasFocus()){
          const read=await fetch(`/api/quick-tasks/${encodeURIComponent(taskId)}/messages`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({seq}),signal:controller.signal});
          if(read.ok&&!controller.signal.aborted){readRef.current=seq;onRead();}
        }
      }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Không tải được trao đổi.");}finally{fetching=false;}
    };
    const timer=setTimeout(()=>void poll(),0);const interval=setInterval(()=>void poll(),3000);
    const focus=()=>void poll();window.addEventListener("focus",focus);document.addEventListener("visibilitychange",focus);
    return()=>{controller.abort();clearTimeout(timer);clearInterval(interval);window.removeEventListener("focus",focus);document.removeEventListener("visibilitychange",focus);};
  },[taskId,onRead,retry]);

  const lastSeq=conversation?.messages.at(-1)?.seq;
  useEffect(()=>{if(nearBottomRef.current&&scrollRef.current)scrollRef.current.scrollTop=scrollRef.current.scrollHeight;},[lastSeq]);
  const older=async()=>{
    const before=conversation?.messages[0]?.seq;if(!before||loadingOlder)return;setLoadingOlder(true);
    try{
      const response=await fetch(`/api/quick-tasks/${encodeURIComponent(taskId)}/messages?before=${before}`,{cache:"no-store"});const data=await response.json();if(!response.ok)throw new Error(data.error);
      if(!live.current)return;
      const container=scrollRef.current;const height=container?.scrollHeight??0;const top=container?.scrollTop??0;
      setConversation(previous=>previous?{...previous,messages:mergeMessages(previous.messages,data.messages),hasMore:data.hasMore}:data);
      requestAnimationFrame(()=>{if(container)container.scrollTop=top+container.scrollHeight-height;});
    }catch(e){if(live.current)setError(e instanceof Error?e.message:"Không tải được tin trước.");}finally{if(live.current)setLoadingOlder(false);}
  };
  const send=async()=>{
    if(sending||uploading||(!body.trim()&&!files.length))return;setSending(true);setError("");
    const key=JSON.stringify([body.trim(),files]);if(submission.current?.key!==key)submission.current={key,id:`msg-${crypto.randomUUID()}`};
    try{
      const response=await fetch(`/api/quick-tasks/${encodeURIComponent(taskId)}/messages`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:submission.current.id,body:body.trim(),attachments:files})});
      const data=await response.json();if(!response.ok)throw new Error(data.error);if(!live.current)return;
      nearBottomRef.current=true;setConversation(previous=>previous?{...previous,messages:mergeMessages(previous.messages,[data.message])}:previous);
      setBody("");setFiles([]);submission.current=null;onRead();composerRef.current?.focus();
    }catch(e){if(live.current)setError(`Tin chưa gửi. Bấm Gửi để thử lại; bản nháp vẫn được giữ. ${e instanceof Error?e.message:""}`);}finally{if(live.current)setSending(false);}
  };
  const upload=async(selected:FileList|null)=>{
    if(!selected?.length||uploading)return;const list=Array.from(selected);setError("");
    try{for(const file of list){setUploading({name:file.name,percent:0,processing:false});const result=await uploadAttachment(file,taskId,(percent,processing)=>{if(live.current)setUploading({name:file.name,percent,processing});});if(!live.current)return;setFiles(previous=>[...previous,result]);}}
    catch(e){if(live.current)setError(e instanceof Error?e.message:"Không tải được tài liệu.");}finally{if(live.current){setUploading(null);if(fileRef.current)fileRef.current.value="";}}
  };
  const task=conversation?.task;
  return <><div inert={previewDoc ? true : undefined} className="fixed inset-0 z-[110] flex justify-end bg-black/25" onClick={()=>void requestClose()}>
    <div ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="quick-conversation-title" onClick={e=>e.stopPropagation()} className="flex h-full w-full max-w-[540px] flex-col bg-[var(--background)] shadow-xl outline-none">
      <div className="flex items-start justify-between gap-3 border-b border-[var(--notion-border)] px-5 py-4">
        <div className="min-w-0"><h2 id="quick-conversation-title" className="break-words text-[17px] font-semibold">{task?.title??"Trao đổi việc nhanh"}</h2>{task&&<><p className="mt-1 text-[12px] text-[var(--notion-muted)]">{task.creatorName} → {(task.assignees??[{name:task.assigneeName}]).map(user=>user.name).join(", ")}</p><p className="mt-1 text-[11px] text-[var(--notion-muted)]">{task.completedAt?"Đã xong":"Cần xử lý"}{task.dueDate?` · Hạn ${task.dueDate.split("-").reverse().join("/")}`:""}</p></>}</div>
        <button type="button" aria-label="Đóng trao đổi" disabled={sending||Boolean(uploading)} onClick={()=>void requestClose()} className="rounded p-1 hover:bg-[var(--notion-hover)] disabled:opacity-40"><X className="h-4 w-4" /></button>
      </div>
      {task&&<div className="px-5 py-2"><AssignmentReceipt kind="quick" id={task.id} version={task.completedAt??"open"}/></div>}
      {task&&task.creatorId===currentUser?.id&&onDelete&&<button type="button" disabled={sending||Boolean(uploading)} onClick={()=>void onDelete(task)} className="mx-5 my-2 inline-flex items-center gap-1 self-start rounded px-2 py-1 text-[12px] text-[var(--notion-muted)] hover:bg-[var(--notion-hover)]"><Trash2 size={13}/>Chuyển vào thùng rác</button>}
      {task&&!task.convertedTaskId&&<div className="flex items-center justify-between border-b border-[var(--notion-border)] px-5 py-2 text-[12px]"><span className="text-[var(--notion-muted)]">Trao đổi cùng người giao / nhận</span><button type="button" disabled={toggling} onClick={async()=>{setToggling(true);try{const updated=await onToggle(task);if(updated)setConversation(previous=>previous?{...previous,task:updated}:previous);}finally{setToggling(false);}}} className="inline-flex items-center gap-1 rounded px-2 py-1 text-[#2383e2] hover:bg-[var(--notion-hover)]">{toggling?<Loader2 className="h-3.5 w-3.5 animate-spin" />:<Check className="h-3.5 w-3.5" />}{task.completedAt?"Mở lại":"Xong"}</button></div>}
      {task?.convertedTaskId&&<Link href={`/?board=${encodeURIComponent(task.convertedBoardId!)}&task=${encodeURIComponent(task.convertedTaskId)}`} className="px-5 py-2 text-[12px] text-[#2383e2]">Việc đã chuyển vào bảng · Mở task</Link>}
      {error&&<div role="alert" className="px-5 py-2 text-[12px] text-red-600">{error} <button type="button" onClick={()=>{setError("");setRetry(n=>n+1);}} className="underline">Thử lại</button></div>}
      <div ref={scrollRef} onScroll={()=>{const box=scrollRef.current;if(box)nearBottomRef.current=box.scrollHeight-box.scrollTop-box.clientHeight<100;}} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {!conversation&&!error&&<p role="status" className="text-[13px] text-[var(--notion-muted)]">Đang tải trao đổi…</p>}
        {conversation?.hasMore&&<button type="button" disabled={loadingOlder} onClick={()=>void older()} className="w-full py-1 text-[12px] text-[#2383e2]">{loadingOlder?"Đang tải…":"Xem tin trước"}</button>}
        {conversation&&conversation.messages.length===0&&<p className="py-8 text-center text-[13px] text-[var(--notion-muted)]">Cần làm rõ điều gì? Gửi tin nhắn đầu tiên ở dưới.</p>}
        {conversation?.messages.map(message=><article key={message.id} className={`max-w-[94%] ${message.senderId===currentUser?.id?"ml-auto":"mr-auto"}`}>
          <p className="mb-1 text-[11px] text-[var(--notion-muted)]">{message.senderName} · {new Date(message.createdAt).toLocaleString("vi-VN",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"})}</p>
          <div className={`rounded-lg px-3 py-2 text-[13px] ${message.senderId===currentUser?.id?"bg-[var(--notion-hover)]":"border border-[var(--notion-border)]"}`}>
            {message.body&&<p className="whitespace-pre-wrap break-words">{message.body}</p>}
            {message.attachments.map((file,index)=><button key={`${file.url}-${index}`} type="button" title="Xem trước tài liệu" onClick={()=>setPreviewDoc({...file,id:`${message.id}-${index}`,uploadedBy:message.senderName,uploadedAt:message.createdAt})} className="mt-1 flex max-w-full items-start gap-2 break-all text-left text-[#2383e2] underline underline-offset-2"><FileText className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span className="min-w-0">{file.name}</span></button>)}
          </div>
        </article>)}
      </div>
      <form onSubmit={e=>{e.preventDefault();void send();}} className="shrink-0 space-y-2 border-t border-[var(--notion-border)] p-4">
        {files.length>0&&<ul className="max-h-24 overflow-y-auto text-[12px]">{files.map((file,index)=><li key={`${file.url}-${index}`} className="flex items-center gap-2 py-1"><Paperclip className="h-3 w-3 shrink-0" /><span className="min-w-0 flex-1 truncate">{file.name}</span><button type="button" disabled={sending} aria-label={`Bỏ file ${file.name}`} onClick={()=>setFiles(previous=>previous.filter((_,i)=>i!==index))}><X className="h-3.5 w-3.5" /></button></li>)}</ul>}
        {uploading&&<div role="status" className="text-[12px] text-[#2383e2]"><p className="truncate">{uploading.processing?"Đang xử lý":"Đang tải"}: {uploading.name} · {uploading.percent}%</p><progress aria-label="Tiến độ tải file trao đổi" value={uploading.percent} max={100} className="mt-1 h-1.5 w-full accent-[#2383e2]" /></div>}
        <textarea ref={composerRef} aria-label="Tin nhắn trao đổi" placeholder="Nhắn để làm rõ công việc…" rows={2} maxLength={10000} disabled={!task||sending} value={body} onChange={e=>setBody(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send();}}} className="w-full resize-none rounded-md border border-[var(--notion-border)] bg-transparent px-3 py-2 text-[13px] outline-none focus:border-[#2383e2] disabled:opacity-50" />
        <div className="flex items-center justify-between gap-2"><input ref={fileRef} type="file" multiple className="hidden" onChange={e=>void upload(e.target.files)} /><button type="button" disabled={!task||sending||Boolean(uploading)} onClick={()=>fileRef.current?.click()} className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-[12px] hover:bg-[var(--notion-hover)] disabled:opacity-50"><Paperclip className="h-3.5 w-3.5" />Đính kèm</button><span className="hidden text-[10px] text-[var(--notion-muted)] sm:inline">Enter gửi · Shift+Enter xuống dòng</span><button type="submit" disabled={!task||sending||Boolean(uploading)||(!body.trim()&&!files.length)} className="inline-flex items-center gap-1.5 rounded-md bg-[#2383e2] px-3 py-1.5 text-[12px] font-medium text-white disabled:opacity-50">{sending?<Loader2 className="h-3.5 w-3.5 animate-spin" />:<Send className="h-3.5 w-3.5" />}Gửi</button></div>
      </form>
    </div>
  </div><FilePreviewModal key={previewDoc?.id??"closed"} doc={previewDoc} onClose={()=>setPreviewDoc(null)} zIndex={120} /></>;
}
