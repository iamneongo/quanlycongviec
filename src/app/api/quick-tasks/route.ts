import { NextResponse } from "next/server";
import { requireUser } from "@/lib/apiAuth";
import { createQuickTask, listQuickTasks, QuickTaskError, updateQuickTask, trashQuickTask } from "@/lib/quickTasks";

function failure(error: unknown) {
  if (error instanceof QuickTaskError) return NextResponse.json({error:error.message},{status:error.status});
  if (error instanceof SyntaxError) return NextResponse.json({error:"Dữ liệu không hợp lệ."},{status:400});
  console.error("Quick tasks error:",error);
  return NextResponse.json({error:"Không thể xử lý việc nhanh. Vui lòng thử lại."},{status:500});
}

export async function DELETE(request:Request) {
  try{const auth=await requireUser();if(auth.error)return auth.error;const body=await request.json();if(typeof body?.id!=="string")return NextResponse.json({error:"Mã việc không hợp lệ."},{status:400});await trashQuickTask(auth.user,body.id);return NextResponse.json({ok:true});}catch(error){return failure(error);}
}

export async function GET(request: Request) {
  try { const auth=await requireUser(); if(auth.error) return auth.error;
    return NextResponse.json(await listQuickTasks(auth.user,new URL(request.url).searchParams));
  } catch(error) {return failure(error);}
}

export async function POST(request: Request) {
  try { const auth=await requireUser(); if(auth.error) return auth.error;
    const body=await request.json();
    if (!body || typeof body.id!=="string" || !/^quick-[0-9a-f-]{36}$/.test(body.id) || typeof body.title!=="string" || !body.title.trim() || body.title.trim().length>500 || (body.assigneeIds!==undefined&&!Array.isArray(body.assigneeIds)) || !(Array.isArray(body.assigneeIds) ? body.assigneeIds.length>0 && body.assigneeIds.every((id:unknown)=>typeof id==="string"&&id.length>0) : typeof body.assigneeId==="string"&&body.assigneeId.length>0) ||
      (body.dueDate && (typeof body.dueDate!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.dueDate) || Number.isNaN(Date.parse(body.dueDate)) || new Date(body.dueDate).toISOString().slice(0,10)!==body.dueDate))) {
      return NextResponse.json({error:"Nhập nội dung việc (tối đa 500 ký tự), người nhận và ngày hợp lệ."},{status:400});
    }
    return NextResponse.json({task:await createQuickTask(auth.user,{id:body.id,title:body.title.trim(),assigneeId:body.assigneeId,assigneeIds:body.assigneeIds,dueDate:body.dueDate})},{status:201});
  } catch(error) {return failure(error);}
}

export async function PATCH(request: Request) {
  try { const auth=await requireUser(); if(auth.error) return auth.error;
    const body=await request.json();
    if (!body || typeof body.id!=="string" || !["done","reopen"].includes(body.action)) return NextResponse.json({error:"Thao tác không hợp lệ."},{status:400});
    return NextResponse.json({task:await updateQuickTask(auth.user,body.id,body.action)});
  } catch(error) {return failure(error);}
}
