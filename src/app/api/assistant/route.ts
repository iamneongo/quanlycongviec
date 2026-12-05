import { NextResponse } from "next/server";
import { requireUser } from "@/lib/apiAuth";
import { aiEnabled, chatHistory } from "@/lib/assistantStore";
import { answerWorkQuestion, snapshotScope } from "@/lib/openRouterAssistant";
import { AssistantError, loadAssistantSnapshot } from "@/lib/workAssistant";

export async function GET(){
  try{const auth=await requireUser();if(auth.error)return auth.error;
    const snapshot=await loadAssistantSnapshot(auth.user);
    return NextResponse.json({snapshot,enabled:aiEnabled()&&Boolean(process.env.OPENROUTER_API_KEY),messages:await chatHistory(auth.user.id,snapshotScope(auth.user,snapshot))});
  }catch(error){return failure(error);}
}
export async function POST(request:Request){
  try{const auth=await requireUser();if(auth.error)return auth.error;
    if(Number(request.headers.get("content-length"))>12000)return NextResponse.json({error:"Câu hỏi quá dài."},{status:400});
    const body=await request.json();
    if(typeof body?.question!=="string"||!body.question.trim()||body.question.length>2000)return NextResponse.json({error:"Nhập câu hỏi tối đa 2.000 ký tự."},{status:400});
    const snapshot=await loadAssistantSnapshot(auth.user);
    return NextResponse.json({...await answerWorkQuestion(auth.user,snapshot,body.question.trim(),request.signal),snapshot});
  }catch(error){return failure(error);}
}
function failure(error:unknown){return NextResponse.json({error:error instanceof AssistantError?error.message:"Không thể tải trợ lý. Hãy thử lại."},{status:error instanceof AssistantError?error.status:500});}
