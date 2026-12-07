"use client";
import { useEffect, useRef, useState } from "react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import type { Assignment } from "@/lib/assignmentStore";

export default function AssignmentReceipt({kind,id,version}:{kind:"task"|"quick";id:string;version?:string}) {
  const {currentUser,refreshWorkspace,confirm,syncStatus}=useWorkspace();
  const [data,setData]=useState<{assignment:Assignment;completed:boolean}|null>(null);
  const [error,setError]=useState("");const [busy,setBusy]=useState(false);
  const requestVersionRef=useRef(0);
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
  async function accept(){
    if(!data||!await confirm({title:"Nhận phần việc của bạn?",description:"Ghi nhận bạn đã nhận công việc này.",confirmText:"Nhận việc",variant:"primary"}))return;
    setBusy(true);setError("");
    try {
      const response=await fetch("/api/assignments",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind,id,roundId:data.assignment.roundId})});
      const result=await response.json();if(!response.ok)throw new Error(result.error);
      // Invalidate polls started before this write. A late old response must
      // never replace the accepted state with a pending receipt.
      requestVersionRef.current+=1;
      setData({...data,assignment:result.assignment});if(kind==="task")await refreshWorkspace();
    }catch(error){setError(error instanceof Error?error.message:"Không thể nhận việc.");}finally{setBusy(false);}
  }
  if(!data&&!error)return <span role="status" className="text-xs text-[var(--notion-muted)]">Đang tải xác nhận…</span>;
  return <div className="flex max-w-full flex-wrap items-center gap-2 text-[13px]">
    {data&&<span title={data.assignment.recipients.map(p=>`${p.name}: ${p.acceptedAt?"Đã nhận":p.unknown?"Chưa xác định":"Chưa nhận"}`).join("\n")}>
      Đã nhận {data.assignment.recipients.filter(p=>p.acceptedAt).length}/{data.assignment.recipients.length}
    </span>}
    {person&&!person.acceptedAt&&!data?.completed&&<span className="text-[var(--foreground)]">Bạn được giao việc này</span>}
    {person?.acceptedAt&&<span role="status" className="font-medium text-[#195444] dark:text-[#8bcbb1]">Bạn đã nhận việc</span>}
    {data?.completed&&<span className="text-[var(--notion-muted)]">Việc đã hoàn tất</span>}
    {person&&!person.acceptedAt&&!data?.completed&&<button type="button" disabled={busy} onClick={()=>void accept()} className="min-h-10 rounded-md bg-[#195444] px-4 py-2 font-semibold text-white hover:bg-[#144336] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#195444] disabled:opacity-50">{busy?"Đang lưu…":"Nhận việc"}</button>}
    {person?.unknown&&!person.acceptedAt&&<span className="text-[var(--notion-muted)]">Dữ liệu cũ: chưa xác định theo từng người</span>}
    {error&&<span role="alert" className="text-red-600">{error}</span>}
  </div>;
}
