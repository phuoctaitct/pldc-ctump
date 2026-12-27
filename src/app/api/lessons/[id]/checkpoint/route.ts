import { NextResponse } from "next/server";
import { db, getLessonScheduleStatus, isAllowedForClass } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/security";

/**
 * On-demand blind checkpoint fetcher for YouTube lessons.
 * Students NEVER receive video timestamps or upcoming questions in GET /api/lessons/[id].
 * A question is delivered ONLY when the student genuinely reaches that timestamp in order.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "student") {
      return NextResponse.json({ error: "Chỉ sinh viên mới được phép mở câu hỏi." }, { status: 403 });
    }

    const { id: lessonId } = await context.params;
    const [student, lesson] = await Promise.all([
      db.findUserById(session.userId),
      db.getLessonMetaById(lessonId),
    ]);

    if (!student || student.mustChangePassword) {
      return NextResponse.json(
        { error: "Vui lòng hoàn tất đổi mật khẩu trước khi học." },
        { status: 403 }
      );
    }
    if (!lesson || !lesson.published || lesson.type !== "youtube") {
      return NextResponse.json({ error: "Không tìm thấy bài giảng video." }, { status: 404 });
    }
    if (!isAllowedForClass(lesson.targetClass, student.className)) {
      return NextResponse.json(
        { error: "Bài giảng này thuộc lớp học khác." },
        { status: 403 }
      );
    }
    if (getLessonScheduleStatus(lesson) !== "open") {
      return NextResponse.json(
        { error: "Ngoài thời hạn học của bài giảng này." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const questionId = String(body.questionId || "").trim();
    const currentTimeSec = Number(body.currentTimeSec);

    if (!questionId || !Number.isFinite(currentTimeSec) || currentTimeSec < 0) {
      return NextResponse.json({ error: "Dữ liệu mốc câu hỏi không hợp lệ." }, { status: 400 });
    }

    const [allQuestions, existingAttempts] = await Promise.all([
      db.listQuestionsByLesson(lessonId),
      db.listStudentAttempts(student.id, lessonId),
    ]);

    const question = allQuestions.find((q) => q.id === questionId);
    if (!question) {
      return NextResponse.json({ error: "Không tìm thấy câu hỏi." }, { status: 404 });
    }

    const answeredIds = new Set(existingAttempts.map((a) => a.questionId));
    if (answeredIds.has(question.id)) {
      return NextResponse.json({ ok: true, alreadyAnswered: true });
    }

    const triggerSec = question.triggerTimeSeconds ?? 0;

    // Anti-peek: Reject requests whose reported playback time hasn't reached the checkpoint yet
    if (currentTimeSec < triggerSec - 2) {
      return NextResponse.json(
        { error: "Chưa đến thời điểm hiển thị câu hỏi này. Vui lòng tiếp tục nghe giảng." },
        { status: 403 }
      );
    }

    // Strict chronological order: Cannot unlock a later checkpoint while an earlier one is unanswered
    const earlierUnanswered = allQuestions.find(
      (q) =>
        q.id !== question.id &&
        q.triggerTimeSeconds !== null &&
        q.triggerTimeSeconds < triggerSec &&
        !answeredIds.has(q.id)
    );
    if (earlierUnanswered) {
      return NextResponse.json(
        { error: "Vui lòng hoàn thành câu hỏi trước đó trong bài giảng." },
        { status: 403 }
      );
    }

    // Deliver ONLY this single sanitized question (NEVER send triggerTimeSeconds, correctOptionIndex, or explanation!)
    return NextResponse.json({
      ok: true,
      question: {
        id: question.id,
        lessonId: question.lessonId,
        orderIndex: question.orderIndex,
        prompt: question.prompt,
        options: question.options,
        timeLimitSeconds: question.timeLimitSeconds,
        points: question.points,
        penaltyPoints: question.penaltyPoints,
        correctOptionIndex: -1,
        explanation: "",
        triggerTimeSeconds: null,
      },
    });
  } catch (err) {
    console.error("[POST /api/lessons/[id]/checkpoint]", err);
    return NextResponse.json({ error: "Không thể tải câu hỏi." }, { status: 500 });
  }
}
