import type { AssistantReference, AssistantSnapshot } from "@/types/assistant";

// URLs and labels always come from the authorized snapshot, never model-generated links.
export function replyReferences(snapshot:AssistantSnapshot, ids:Set<string>, answer:string):AssistantReference[] {
  return snapshot.items.filter(item=>ids.has(item.id)&&answer.toLocaleLowerCase("vi").includes(item.title.toLocaleLowerCase("vi")))
    .slice(0,8).map(({id,kind,title,boardTitle,url})=>({id,kind,title,boardTitle,url}));
}
export function refreshReferences(snapshot:AssistantSnapshot,references:AssistantReference[]=[]):AssistantReference[]{
  return references.flatMap(reference=>{
    const item=snapshot.items.find(item=>item.id===reference.id&&item.kind===reference.kind);
    return item?[{id:item.id,kind:item.kind,title:item.title,boardTitle:item.boardTitle,url:item.url}]:[];
  });
}
