import { NextResponse } from "next/server";
import { requireUser } from "@/lib/apiAuth";
import { getPool } from "@/lib/db";
import { readAssignment } from "@/lib/assignmentStore";
import { respondToAssignment, AssistantError, loadAssistantSnapshot } from "@/lib/workAssistant";

export async function GET(request:Request) {
  try {
    const auth=await requireUser();if(auth.error)return auth.error;
    const params=new URL(request.url).searchParams,kind=params.get("kind"),id=params.get("id");
    if(!id||(kind!=="task"&&kind!=="quick"))return NextResponse.json({error:"Mã công việc không hợp lệ."},{status:400});
    const snapshot=await loadAssistantSnapshot(auth.user);
    const item=snapshot.items.find(item=>item.id===id&&item.kind===kind);
    if(!item)return NextResponse.json({error:"Không tìm thấy công việc."},{status:404});
    const client=await getPool().connect();
    try{return NextResponse.json({assignment:await readAssignment(client,kind,id),completed:item.completed});}finally{client.release();}
  }catch(error){return failure(error);}
}

export async function POST(request:Request) {
  try {
    const auth=await requireUser();if(auth.error)return auth.error;
    const body=await request.json();
    if(!body||(body.kind!=="task"&&body.kind!=="quick")||typeof body.id!=="string"||typeof body.roundId!=="string")return NextResponse.json({error:"Yêu cầu không hợp lệ."},{status:400});
    if(body.action!==undefined&&body.action!=="accept"&&body.action!=="reject")return NextResponse.json({error:"Thao tác không hợp lệ."},{status:400});
    if(body.reason!==undefined&&typeof body.reason!=="string")return NextResponse.json({error:"Lý do không hợp lệ."},{status:400});
    return NextResponse.json({assignment:await respondToAssignment(auth.user,body.kind,body.id,body.roundId,body.action??"accept",body.reason??"")});
  }catch(error){return failure(error);}
}
function failure(error:unknown){return NextResponse.json({error:error instanceof AssistantError?error.message:"Không thể cập nhật nhận việc. Hãy thử lại."},{status:error instanceof AssistantError?error.status:500});}
