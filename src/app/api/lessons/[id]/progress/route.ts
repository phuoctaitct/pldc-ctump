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
      db.getLessonMetaById(id),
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

    let safeWatchedSeconds =
      body.watchedSeconds !== undefined ? Math.max(0, Math.floor(Number(body.watchedSeconds) || 0)) : undefined;

    // Anti-tamper: never allow a forged progress POST to record watchedSeconds past an unanswered video checkpoint
    if (lesson.type === "youtube" && safeWatchedSeconds !== undefined) {
      const [allQuestions, myAttempts] = await Promise.all([
        db.listQuestionsByLesson(id),
        db.listStudentAttempts(session.userId, id),
      ]);
      const answeredIds = new Set(myAttempts.map((a) => a.questionId));
      const earliestUnanswered = allQuestions
        .filter((q) => q.triggerTimeSeconds !== null && !answeredIds.has(q.id))
        .sort((a, b) => (a.triggerTimeSeconds ?? 0) - (b.triggerTimeSeconds ?? 0))[0];
      if (earliestUnanswered && earliestUnanswered.triggerTimeSeconds !== null) {
        safeWatchedSeconds = Math.min(safeWatchedSeconds, Math.max(0, earliestUnanswered.triggerTimeSeconds - 1));
      }
    }

    const progress = await db.updateContentProgress(session.userId, id, {
      watchedSeconds: safeWatchedSeconds,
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
