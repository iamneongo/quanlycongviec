"use client";
import { useEffect, useRef, useState } from "react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import type { Assignment } from "@/lib/assignmentStore";

type ReceiptData={assignment:Assignment;completed:boolean};
type ReceiptEvent=ReceiptData&{kind:"task"|"quick";id:string};

export default function AssignmentReceipt({kind,id,version}:{kind:"task"|"quick";id:string;version?:string}) {
  const {currentUser,refreshWorkspace,confirm,syncStatus}=useWorkspace();
  const [data,setData]=useState<ReceiptData|null>(null);
  const [error,setError]=useState("");const [busy,setBusy]=useState(false);
  const [rejecting,setRejecting]=useState(false);const [reason,setReason]=useState("");
  const requestVersionRef=useRef(0);
  useEffect(()=>{
    const update=(event:Event)=>{
      const detail=(event as CustomEvent<ReceiptEvent>).detail;
      if(detail.kind!==kind||detail.id!==id)return;
      requestVersionRef.current+=1;setData(detail);setError("");setRejecting(false);setReason("");
    };
    window.addEventListener("assignment-response-updated",update);
    return()=>window.removeEventListener("assignment-response-updated",update);
  },[kind,id]);
  useEffect(()=>{
    if(kind==="task"&&(syncStatus==="loading"||syncStatus==="saving"))return;
    const controller=new AbortController();
    const load=()=>{
      const requestVersion=++requestVersionRef.current;
      return fetch(`/api/assignments?kind=${kind}&id=${encodeURIComponent(id)}`,{signal:controller.signal,cache:"no-store"})
        .then(async response=>{const body=await response.json();if(!response.ok)throw new Error(body.error);if(!controller.signal.aborted&&requestVersion===requestVersionRef.current){setData(body);setError("");}})
        .catch(error=>{if(!controller.signal.aborted&&requestVersion===requestVersionRef.current)setError(error.message);});
    };
    void load();const timer=setInterval(()=>{if(document.visibilityState==="visible")void load();},30000);
    return()=>{controller.abort();clearInterval(timer);};
  },[kind,id,version,syncStatus]);
  const person=data?.assignment?.recipients.find(person=>person.id===currentUser?.id);
  const pending=Boolean(person&&!person.acceptedAt&&!person.rejectedAt&&!data?.completed);
  async function respond(action:"accept"|"reject"){
    if(!data||!pending||busy)return;
    const rejectionReason=reason.trim();
    if(action==="reject"&&!rejectionReason){setError("Nhập lý do từ chối trước khi xác nhận.");return;}
    if(!await confirm({title:action==="accept"?"Nhận phần việc của bạn?":"Từ chối nhận việc?",
      description:action==="accept"?"Ghi nhận bạn đã nhận công việc này và thông báo cho người giao cùng các bên liên quan.":`Lý do: ${rejectionReason}. Người giao và các bên liên quan sẽ nhận thông báo. Người giao cần giao lại nếu bạn muốn nhận ở lượt mới.`,
      confirmText:action==="accept"?"Nhận việc":"Từ chối nhận việc",variant:action==="accept"?"primary":"danger"}))return;
    setBusy(true);setError("");
    try {
      const response=await fetch("/api/assignments",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind,id,roundId:data.assignment.roundId,action,...(action==="reject"?{reason:rejectionReason}:{})})});
      const result=await response.json();if(!response.ok)throw new Error(result.error);
      requestVersionRef.current+=1;
      const next={...data,assignment:result.assignment};setData(next);setRejecting(false);setReason("");
      window.dispatchEvent(new CustomEvent<ReceiptEvent>("assignment-response-updated",{detail:{...next,kind,id}}));
      if(kind==="task")await refreshWorkspace();
    }catch(error){setError(error instanceof Error?error.message:"Không thể cập nhật phản hồi.");}finally{setBusy(false);}
  }
  if(!data&&!error)return <span role="status" className="text-xs text-[var(--notion-muted)]">Đang tải xác nhận…</span>;
  const rejected=data?.assignment.recipients.filter(p=>p.rejectedAt).length??0;
  return <div className="max-w-full space-y-2 text-[13px]">
    <div className="flex flex-wrap items-center gap-2">
      {data&&<span>Đã nhận {data.assignment.recipients.filter(p=>p.acceptedAt).length}/{data.assignment.recipients.length}{rejected>0?` · Từ chối ${rejected}`:""}</span>}
      {pending&&<span className="text-[var(--foreground)]">Bạn được giao việc này</span>}
      {person?.acceptedAt&&<span role="status" className="font-medium text-[#195444] dark:text-[#8bcbb1]">Bạn đã nhận việc</span>}
      {person?.rejectedAt&&<span role="status" className="font-medium text-[#b83743] dark:text-red-300">Bạn đã từ chối việc</span>}
      {data?.completed&&<span className="text-[var(--notion-muted)]">Việc đã hoàn tất</span>}
      {pending&&<>
        <button type="button" disabled={busy} onClick={()=>void respond("accept")} className="min-h-10 rounded-md bg-[#195444] px-4 py-2 font-semibold text-white hover:bg-[#144336] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#195444] disabled:opacity-50">{busy?"Đang lưu…":"Nhận việc"}</button>
        <button type="button" disabled={busy} onClick={()=>{setRejecting(true);setError("");}} className="min-h-10 rounded-md border border-[var(--notion-border)] px-3 py-2 font-medium text-[#b83743] hover:bg-[var(--notion-hover)] disabled:opacity-50">Từ chối</button>
      </>}
    </div>
    {person?.rejectedAt&&<p className="break-words text-[var(--notion-muted)]">Lý do: {person.rejectionReason}</p>}
    {pending&&rejecting&&<div className="space-y-2">
      <label className="block font-medium">Lý do từ chối
        <textarea aria-label="Lý do từ chối" value={reason} maxLength={1000} disabled={busy} onChange={e=>setReason(e.target.value)} rows={3} className="mt-1 block w-full rounded-md border border-[var(--notion-border)] bg-[var(--background)] p-2 text-[var(--foreground)] outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#2383e2]"/>
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy||!reason.trim()} onClick={()=>void respond("reject")} className="min-h-10 rounded-md bg-[#b83743] px-3 py-2 font-medium text-white disabled:opacity-50">Xác nhận từ chối</button>
        <button type="button" disabled={busy} onClick={()=>{setRejecting(false);setReason("");setError("");}} className="min-h-10 rounded-md border border-[var(--notion-border)] px-3 py-2">Hủy</button>
      </div>
    </div>}
    {data&&data.assignment.recipients.length>0&&<details className="text-xs text-[var(--notion-muted)]">
      <summary className="cursor-pointer py-1">Chi tiết người nhận</summary>
      <ul className="mt-1 space-y-1">{data.assignment.recipients.map(p=><li key={p.id} className="break-words">{p.name}: {p.rejectedAt?`Đã từ chối — ${p.rejectionReason}`:p.acceptedAt?"Đã nhận":p.unknown?"Chưa xác định":"Chưa phản hồi"}</li>)}</ul>
    </details>}
    {error&&<span role="alert" className="block text-red-600">{error}</span>}
  </div>;
}
