import { NextResponse } from "next/server";
import { db, generateId } from "@/lib/db";
import { getSessionFromCookies, maskStudentCode } from "@/lib/security";

export async function GET(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }
    const user = await db.findUserById(session.userId);
    if (!user || user.mustChangePassword) {
      return NextResponse.json({ error: "Cần hoàn tất đổi mật khẩu trước." }, { status: 403 });
    }

    // Touch heartbeat automatically on poll so online list stays accurate
    await db.touchUserPresence(user.id);

    const url = new URL(request.url);
    let room = (url.searchParams.get("room") || (user.role === "student" ? user.className : "all")).trim();

    // STRICT MULTI-CLASS ISOLATION:
    // Students can ONLY ever access their own class room OR their private 1-1 DM with lecturer!
    // A student can NEVER access "all" (cross-class room) or any other class's room!
    if (room.startsWith("dm:")) {
      const targetStudentId = room.slice(3);
      if (user.role === "student" && targetStudentId !== user.id) {
        room = `dm:${user.id}`;
      }
    } else if (user.role === "student") {
      room = user.className;
    }

    const [messages, allOnline, classrooms, allStudents] = await Promise.all([
      user.role === "student" && !room.startsWith("dm:")
        ? db.listChatMessagesForStudentClass(user.className, 80)
        : db.listChatMessages(room, 80),
      db.listOnlineMembers(180),
      user.role === "lecturer" ? db.listClassrooms() : Promise.resolve([]),
      user.role === "lecturer" ? db.listStudents() : Promise.resolve([]),
    ]);

    const classes =
      user.role === "lecturer"
        ? Array.from(
            new Set([
              ...classrooms.map((c) => c.name),
              ...allStudents.map((s) => s.className).filter(Boolean),
            ])
          ).sort((a, b) => a.localeCompare(b, "vi"))
        : user.className
          ? [user.className]
          : [];

    // Online members: lecturer sees all online students; students ONLY see lecturer + classmates in THEIR OWN class (with classmate MSSV masked!)
    const onlineMembers =
      user.role === "lecturer"
        ? allOnline
        : allOnline
            .filter(
              (m) => m.role === "lecturer" || m.className === user.className || m.id === user.id
            )
            .map((m) => ({
              ...m,
              studentCode:
                m.role === "lecturer"
                  ? "Giảng viên"
                  : m.id === user.id
                    ? m.studentCode
                    : maskStudentCode(m.studentCode),
            }));

    // Mask classmates' MSSV in chat messages for student privacy
    const safeMessages =
      user.role === "lecturer"
        ? messages
        : messages.map((msg) => ({
            ...msg,
            senderCode:
              msg.senderRole === "lecturer"
                ? "Giảng viên"
                : msg.senderId === user.id
                  ? msg.senderCode
                  : maskStudentCode(msg.senderCode),
          }));

    return NextResponse.json({
      room,
      messages: safeMessages,
      onlineMembers,
      classes,
      onlineCount: onlineMembers.length,
    });
  } catch (err) {
    console.error("[GET /api/chat]", err);
    return NextResponse.json({ error: "Không thể tải phòng trò chuyện." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }
    const user = await db.findUserById(session.userId);
    if (!user || user.mustChangePassword) {
      return NextResponse.json({ error: "Cần hoàn tất đổi mật khẩu trước." }, { status: 403 });
    }

    await db.touchUserPresence(user.id);

    const body = await request.json();
    // Heartbeat-only ping
    if (body.heartbeatOnly) {
      const online = await db.listOnlineMembers(180);
      const visibleCount =
        user.role === "lecturer"
          ? online.length
          : online.filter(
              (m) => m.role === "lecturer" || m.className === user.className || m.id === user.id
            ).length;
      return NextResponse.json({ ok: true, onlineCount: visibleCount });
    }

    const content = String(body.content || "").trim().slice(0, 1000);
    if (!content) {
      return NextResponse.json({ error: "Vui lòng nhập nội dung tin nhắn." }, { status: 400 });
    }

    let room = String(body.room || (user.role === "student" ? user.className : "all")).trim();
    if (room.startsWith("dm:")) {
      const targetStudentId = room.slice(3);
      if (user.role === "student" && targetStudentId !== user.id) {
        return NextResponse.json({ error: "Không có quyền nhắn vào hội thoại khác." }, { status: 403 });
      }
    } else if (user.role === "student") {
      // Students ALWAYS post strictly into their own class channel — never cross-class "all" or another class
      if (room !== user.className) {
        return NextResponse.json(
          { error: "Bạn chỉ được nhắn tin trong lớp học của mình hoặc nhắn riêng Giảng viên." },
          { status: 403 }
        );
      }
    }

    const created = await db.createChatMessage({
      id: generateId("msg"),
      room,
      senderId: user.id,
      senderName: user.fullName,
      senderCode: user.studentCode,
      senderClass: user.role === "lecturer" ? "Giảng viên" : user.className,
      senderRole: user.role,
      content,
      pinned: false,
      createdAt: new Date().toISOString(),
    });

    return NextResponse.json({ ok: true, message: created }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/chat]", err);
    return NextResponse.json({ error: "Không thể gửi tin nhắn." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const session = await getSessionFromCookies();
  if (!session || session.role !== "lecturer") {
    return NextResponse.json({ error: "Chỉ giảng viên được ghim tin nhắn." }, { status: 403 });
  }
  const body = await request.json();
  if (!body.messageId) {
    return NextResponse.json({ error: "Thiếu mã tin nhắn." }, { status: 400 });
  }
  await db.togglePinChatMessage(String(body.messageId));
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const session = await getSessionFromCookies();
  if (!session || session.role !== "lecturer") {
    return NextResponse.json({ error: "Chỉ giảng viên được xóa tin nhắn." }, { status: 403 });
  }
  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Thiếu mã tin nhắn." }, { status: 400 });
  }
  await db.deleteChatMessage(id);
  return NextResponse.json({ ok: true });
}
