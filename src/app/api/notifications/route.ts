import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import {
  createNotificationsInDb,
  getUserByIdFromDb,
  listNotificationsForUser,
  markNotificationsReadInDb,
} from "@/lib/db";
import { NotificationType } from "@/types/board";

export async function GET() {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ notifications: [] });
    }
    const user = await getUserByIdFromDb(userId);
    if (!user) {
      return NextResponse.json({ notifications: [] });
    }
    const notifications = await listNotificationsForUser(user);
    return NextResponse.json({ notifications });
  } catch (err) {
    console.error("GET /api/notifications error:", err);
    return NextResponse.json({ notifications: [] }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }
    const actor = await getUserByIdFromDb(userId);
    if (!actor) {
      return NextResponse.json({ error: "Không tìm thấy phiên." }, { status: 401 });
    }

    const body = (await request.json()) as {
      items?: {
        recipientName: string;
        type: NotificationType;
        title: string;
        message: string;
        boardId?: string;
        taskId?: string;
      }[];
    };

    const items = (body.items ?? []).map((item) => ({
      ...item,
      actorName: actor.name,
    }));

    const created = await createNotificationsInDb(items);
    return NextResponse.json({ notifications: created }, { status: 201 });
  } catch (err) {
    console.error("POST /api/notifications error:", err);
    return NextResponse.json(
      { error: "Không thể tạo thông báo." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }
    const user = await getUserByIdFromDb(userId);
    if (!user) {
      return NextResponse.json({ error: "Không tìm thấy phiên." }, { status: 401 });
    }

    const body = (await request.json()) as { id?: string; markAll?: boolean };
    await markNotificationsReadInDb(user, body.markAll ? undefined : body.id);
    const notifications = await listNotificationsForUser(user);
    return NextResponse.json({ notifications });
  } catch (err) {
    console.error("PATCH /api/notifications error:", err);
    return NextResponse.json(
      { error: "Không thể cập nhật thông báo." },
      { status: 500 }
    );
  }
}
