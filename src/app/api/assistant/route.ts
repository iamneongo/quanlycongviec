import { NextResponse } from "next/server";
import { requireUser } from "@/lib/apiAuth";
import { aiEnabled, chatHistory } from "@/lib/assistantStore";
import { answerWorkQuestion, snapshotScope } from "@/lib/openRouterAssistant";
import { AssistantError, loadAssistantSnapshot } from "@/lib/workAssistant";
import { refreshReferences } from "@/lib/assistantReferences";

const privateJson=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store, max-age=0","Vary":"Cookie"}});

export async function GET(){
  try{const auth=await requireUser();if(auth.error)return auth.error;
    const snapshot=await loadAssistantSnapshot(auth.user);
    const sessionId=snapshotScope(auth.user,snapshot);
    const messages=(await chatHistory(auth.user.id,sessionId)).map(message=>({...message,references:refreshReferences(snapshot,message.references)}));
    return privateJson({viewerId:auth.user.id,sessionId,enabled:aiEnabled(),messages});
  }catch(error){return failure(error);}
}
export async function POST(request:Request){
  try{const auth=await requireUser();if(auth.error)return auth.error;
    if(Number(request.headers.get("content-length"))>12000)return NextResponse.json({error:"Câu hỏi quá dài."},{status:400});
    const body=await request.json();
    if(typeof body?.question!=="string"||!body.question.trim()||body.question.length>2000)return NextResponse.json({error:"Nhập câu hỏi tối đa 2.000 ký tự."},{status:400});
    const snapshot=await loadAssistantSnapshot(auth.user);
    return privateJson({...await answerWorkQuestion(auth.user,snapshot,body.question.trim(),request.signal),viewerId:auth.user.id,sessionId:snapshotScope(auth.user,snapshot)});
  }catch(error){return failure(error);}
}
function failure(error:unknown){return privateJson({error:error instanceof AssistantError?error.message:"Không thể tải trợ lý. Hãy thử lại."},error instanceof AssistantError?error.status:500);}
