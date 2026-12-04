import { NextResponse } from "next/server";
import { requireUser } from "@/lib/apiAuth";
import { QuickTaskError } from "@/lib/quickTasks";
import { getQuickConversation, markQuickConversationRead, sendQuickMessage } from "@/lib/quickMessages";
import { QuickAttachment } from "@/types/quickTask";

const validSeq=(value:unknown):value is string=>typeof value==="string"&&/^[1-9]\d{0,18}$/.test(value)&&BigInt(value)<=BigInt("9223372036854775807");
function failure(error:unknown){
  if(error instanceof QuickTaskError)return NextResponse.json({error:error.message},{status:error.status});
  if(error instanceof SyntaxError)return NextResponse.json({error:"Dữ liệu không hợp lệ."},{status:400});
  console.error("Quick messages error",error);return NextResponse.json({error:"Không thể tải hoặc gửi trao đổi. Vui lòng thử lại."},{status:500});
}
type Context={params:Promise<{id:string}>};
export async function GET(request:Request,context:Context){
  try{const auth=await requireUser();if(auth.error)return auth.error;const{id}=await context.params;
    const query=new URL(request.url).searchParams;const before=query.get("before")??undefined;const after=query.get("after")??undefined;
    if((before&&!validSeq(before))||(after&&!validSeq(after))||(before&&after))return NextResponse.json({error:"Mốc tin nhắn không hợp lệ."},{status:400});
    return NextResponse.json(await getQuickConversation(auth.user,id,{before,after}));
  }catch(error){return failure(error);}
}
export async function POST(request:Request,context:Context){
  try{const auth=await requireUser();if(auth.error)return auth.error;const{id}=await context.params;const body=await request.json();
    if(!body||typeof body.id!=="string"||!/^msg-[0-9a-f-]{36}$/.test(body.id)||typeof body.body!=="string"||body.body.trim().length>10000||!Array.isArray(body.attachments)||(!body.body.trim()&&!body.attachments.length)||body.attachments.some((file:QuickAttachment)=>!file||typeof file.name!=="string"||!file.name.trim()||typeof file.url!=="string"||!/^\/uploads\/[a-zA-Z0-9._-]+$/.test(file.url)||!Number.isSafeInteger(file.size)||file.size<0||!["pdf","doc","sheet","file"].includes(file.type)))return NextResponse.json({error:"Nhập tin nhắn (tối đa 10.000 ký tự) hoặc đính kèm file hợp lệ."},{status:400});
    return NextResponse.json({message:await sendQuickMessage(auth.user,id,{id:body.id,body:body.body.trim(),attachments:body.attachments})},{status:201});
  }catch(error){return failure(error);}
}
export async function PATCH(request:Request,context:Context){
  try{const auth=await requireUser();if(auth.error)return auth.error;const{id}=await context.params;const body=await request.json();
    if(!body||!validSeq(body.seq))return NextResponse.json({error:"Mốc đọc không hợp lệ."},{status:400});
    await markQuickConversationRead(auth.user,id,body.seq);return NextResponse.json({ok:true});
  }catch(error){return failure(error);}
}
