import { NextResponse } from "next/server";
import { db, getLessonScheduleStatus, isAllowedForClass } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/security";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "student") {
      return NextResponse.json({ error: "Chỉ sinh viên mới ghi nhận tiến độ học." }, { status: 403 });
    }
    const { id } = await context.params;
    const [student, lesson] = await Promise.all([
      db.findUserById(session.userId),
      db.getLessonById(id),
    ]);
    if (!student || !lesson || !isAllowedForClass(lesson.targetClass, student.className)) {
      return NextResponse.json({ error: "Không có quyền truy cập bài giảng này." }, { status: 403 });
    }
    if (getLessonScheduleStatus(lesson) !== "open") {
      return NextResponse.json(
        { error: "Ngoài thời hạn học của bài giảng này." },
        { status: 403 }
      );
    }
    const body = await request.json();

    const progress = await db.updateContentProgress(session.userId, id, {
      watchedSeconds:
        body.watchedSeconds !== undefined ? Number(body.watchedSeconds) : undefined,
      viewedSlides: Array.isArray(body.viewedSlides)
        ? body.viewedSlides.map(Number)
        : undefined,
      completedContent:
        body.completedContent !== undefined ? Boolean(body.completedContent) : undefined,
    });

    return NextResponse.json({ ok: true, progress });
  } catch (err) {
    console.error("[POST /api/lessons/[id]/progress]", err);
    return NextResponse.json({ error: "Không thể lưu tiến độ học tập." }, { status: 500 });
  }
}
