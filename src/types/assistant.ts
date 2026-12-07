export interface WorkItem {
  id: string; kind: "task" | "quick"; title: string; boardTitle: string; boardKind: string;
  url: string; completed: boolean; dueDate: string | null; overdue: boolean;
  status: string; description: string; checklist: {title:string;completed:boolean}[];
  files: string[]; lastActivity: string | null;
  history: {action:string;actor:string;detail:string;createdAt:string}[];
  recipients: {id:string;name:string;acceptedAt:string|null;rejectedAt?:string|null;rejectionReason?:string;unknown:boolean}[];
}
export interface WorkStats { assigned:number; rejected?:number; pending:number; accepted:number; unknown:number; overdue:number; soon:number; completed:number }
export interface AssistantSnapshot { at:string; stats:WorkStats; items:WorkItem[]; departments:{id:string;name:string}[]; members:{id:string;name:string;departmentId?:string;stats:WorkStats}[] }
export interface AssistantReference { id:string; kind:"task"|"quick"; title:string; boardTitle:string; url:string }
export interface AssistantMessage { id:string; role:"user"|"assistant"; content:string; createdAt:string; references?:AssistantReference[]; source?:"ai"|"workspace" }
