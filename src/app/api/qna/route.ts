import { NextResponse } from "next/server";
import { db, generateId } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/security";

export async function GET(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }
    const user = await db.findUserById(session.userId);
    if (!user || user.mustChangePassword) {
      return NextResponse.json({ error: "Cần đổi mật khẩu trước." }, { status: 403 });
    }

    const url = new URL(request.url);
    const search = (url.searchParams.get("search") || "").trim().toLowerCase();
    const status = url.searchParams.get("status") || "all";

    // STRICT PRIVACY: Student ONLY sees their OWN questions, NEVER another student's!
    const items =
      user.role === "lecturer"
        ? await db.listAllQna()
        : await db.listQnaForStudent(user.id);

    const filtered = items.filter((item) => {
      if (status !== "all" && item.status !== status) return false;
      if (search) {
        const hay =
          `${item.subject} ${item.content} ${item.lessonTitle || ""} ${item.answer || ""} ${user.role === "lecturer" ? `${item.studentName} ${item.studentEmail} ${item.studentCode}` : ""}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    return NextResponse.json({ items: filtered });
  } catch (err) {
    console.error("[GET /api/qna]", err);
    return NextResponse.json({ error: "Không thể tải danh sách câu hỏi." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "student") {
      return NextResponse.json({ error: "Chỉ sinh viên gửi câu hỏi ở mục này." }, { status: 403 });
    }
    const student = await db.findUserById(session.userId);
    if (!student || student.mustChangePassword) {
      return NextResponse.json({ error: "Tài khoản chưa đủ điều kiện." }, { status: 403 });
    }

    const body = await request.json();
    const subject = String(body.subject || "").trim();
    const content = String(body.content || "").trim();
    const lessonId = body.lessonId ? String(body.lessonId) : null;

    if (!subject || !content) {
      return NextResponse.json(
        { error: "Vui lòng nhập tiêu đề và nội dung câu hỏi cho giảng viên." },
        { status: 400 }
      );
    }

    let lessonTitle: string | null = null;
    if (lessonId) {
      const lesson = await db.getLessonMetaById(lessonId);
      lessonTitle = lesson?.title || null;
    }

    const created = await db.createQna({
      id: generateId("qna"),
      studentId: student.id,
      studentEmail: student.email,
      studentName: student.fullName,
      studentCode: student.studentCode,
      lessonId,
      lessonTitle,
      subject,
      content,
      status: "pending",
      answer: null,
      answeredBy: null,
      answeredAt: null,
      createdAt: new Date().toISOString(),
    });

    return NextResponse.json({ ok: true, item: created }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/qna]", err);
    return NextResponse.json({ error: "Không thể gửi câu hỏi." }, { status: 500 });
  }
}
