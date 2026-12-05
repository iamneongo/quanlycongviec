import { Fragment } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { AssistantMessage, AssistantReference } from "@/types/assistant";

function LinkedText({text,references}:{text:string;references:AssistantReference[]}){
  if(!references.length)return text;
  const names=references.map(reference=>reference.title).filter(Boolean).sort((a,b)=>b.length-a.length);
  const pattern=new RegExp(`(${names.map(name=>name.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("|")})`,"g");
  return <>{text.split(pattern).map((part,index)=>{
    const reference=references.find(reference=>reference.title===part);
    return reference?<Link key={index} href={reference.url} title={`Mở công việc · ${reference.boardTitle}`} className="text-[#2383e2] underline decoration-[#2383e2]/40 underline-offset-4 hover:decoration-[#2383e2]">{part}</Link>:<Fragment key={index}>{part}</Fragment>;
  })}</>;
}

function Inline({text,references}:{text:string;references:AssistantReference[]}){
  // Navigation comes only from server-verified references, never generated URLs.
  const clean=text.replace(/\[([^\]]+)\]\([^)]*\)/g,"$1");
  return <>{clean.split(/(\*\*[^*\n]+\*\*)/g).map((part,index)=>part.startsWith("**")&&part.endsWith("**")?<strong key={index} className="font-semibold text-[var(--foreground)]"><LinkedText text={part.slice(2,-2)} references={references}/></strong>:<LinkedText key={index} text={part} references={references}/>)}</>;
}

export function AnswerText({content,references=[]}:{content:string;references?:AssistantReference[]}){
  const lines=content.split("\n"),blocks:React.ReactNode[]=[];
  for(let i=0;i<lines.length;i++){
    const line=lines[i].trim();if(!line)continue;
    if(/^#{1,4}\s/.test(line)){blocks.push(<h3 key={i} className="pt-3 text-[15px] font-semibold first:pt-0"><Inline text={line.replace(/^#{1,4}\s+/,"")} references={references}/></h3>);continue;}
    if(/^(?:[-*•]\s+|\d+[.)]\s+)/.test(line)){
      const ordered=/^\d/.test(line),start=i,items=[];
      while(i<lines.length&&new RegExp(ordered?"^\\d+[.)]\\s+":"^[-*•]\\s+").test(lines[i].trim())){
        items.push(<li key={i} className="pl-1"><Inline text={lines[i].trim().replace(/^(?:[-*•]\s+|\d+[.)]\s+)/,"")} references={references}/></li>);i++;
      }i--;
      blocks.push(ordered?<ol key={start} className="list-decimal space-y-2 pl-5 marker:text-[var(--notion-muted)]">{items}</ol>:<ul key={start} className="list-disc space-y-2 pl-5 marker:text-[var(--notion-muted)]">{items}</ul>);continue;
    }
    blocks.push(<p key={i}><Inline text={line} references={references}/></p>);
  }
  return <div className="space-y-3 break-words text-sm leading-7 [overflow-wrap:anywhere]">{blocks}</div>;
}

export default function AssistantReply({message}:{message:AssistantMessage}){
  const long=message.content.length>1600;
  const references=message.references??[];
  const inline=references.filter(reference=>message.content.includes(reference.title)&&references.filter(other=>other.title===reference.title).length===1);
  const remaining=references.filter(reference=>!inline.includes(reference));
  return <>
    {long?<><AnswerText references={inline} content={message.content.slice(0,message.content.lastIndexOf("\n",450)>0?message.content.lastIndexOf("\n",450):450)+"…"}/><details className="mt-3"><summary className="cursor-pointer text-xs font-medium text-[#2383e2] focus-visible:outline-2 focus-visible:outline-offset-4">Xem toàn bộ câu trả lời</summary><div className="mt-4"><AnswerText content={message.content} references={inline}/></div></details></>:<AnswerText content={message.content} references={inline}/>}
    {Boolean(remaining.length)&&<div className="mt-4 divide-y divide-[var(--notion-border)] border-y border-[var(--notion-border)]">
      {remaining.map(reference=><Link key={`${reference.kind}:${reference.id}`} href={reference.url} className="flex items-center justify-between gap-3 rounded px-1 py-3 text-sm hover:bg-[var(--notion-hover)] focus-visible:outline-2 focus-visible:outline-[#2383e2]">
        <span className="min-w-0"><span className="block break-words font-medium">{reference.title}</span><span className="mt-0.5 block text-xs text-[var(--notion-muted)]">{reference.boardTitle}</span></span><ArrowUpRight size={16} className="shrink-0 text-[#2383e2]"/>
      </Link>)}
    </div>}
    {message.source==="workspace"&&<p className="mt-3 text-[11px] text-[var(--notion-muted)]">Tổng hợp trực tiếp từ dữ liệu công việc</p>}
  </>;
}
