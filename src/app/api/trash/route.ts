import { requireUser } from "@/lib/apiAuth";
import { listTrash, restoreTrash, trashFailure } from "@/lib/trash";

export async function GET() {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  try {
    return Response.json({ items: await listTrash(auth.user) });
  } catch (error) {
    return trashFailure(error);
  }
}
export async function POST(request: Request) {
  const auth = await requireUser();
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    if (typeof body?.id !== "string")
      return Response.json({ error: "Mã mục không hợp lệ." }, { status: 400 });
    await restoreTrash(auth.user, body.id);
    return Response.json({ ok: true });
  } catch (error) {
    return trashFailure(error);
  }
}
