import { NextResponse } from "next/server";
import { db, generateId, getLessonScheduleStatus, isAllowedForClass } from "@/lib/db";
import { pushAttendanceToGoogleSheet } from "@/lib/google-sheet";
import { getSessionFromCookies } from "@/lib/security";
import type { Attempt, AttemptStatus } from "@/lib/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "student") {
      return NextResponse.json(
        { error: "Chỉ sinh viên đăng nhập hợp lệ mới có thể làm bài kiểm tra." },
        { status: 403 }
      );
    }

    const { id: lessonId } = await context.params;
    const [student, lesson] = await Promise.all([
      db.findUserById(session.userId),
      db.getLessonMetaById(lessonId),
    ]);
    if (!student || student.role !== "student" || student.mustChangePassword || !lesson?.published) {
      return NextResponse.json({ error: "Bài giảng không tồn tại." }, { status: 404 });
    }
    if (!isAllowedForClass(lesson.targetClass, student.className)) {
      return NextResponse.json(
        { error: "Bài giảng này thuộc lớp học khác." },
        { status: 403 }
      );
    }
    const sched = getLessonScheduleStatus(lesson);
    if (sched !== "open") {
      return NextResponse.json(
        {
          error:
            sched === "upcoming"
              ? "Bài giảng chưa đến thời hạn mở học."
              : "Đã hết thời hạn làm bài cho bài giảng này.",
        },
        { status: 403 }
      );
    }
    const body = await request.json();
    const questionId = String(body.questionId || "");
    const timedOut = Boolean(body.timedOut);
    const skipped = Boolean(body.skipped);
    const selectedOptionIndex =
      body.selectedOptionIndex === null || body.selectedOptionIndex === undefined
        ? null
        : Number(body.selectedOptionIndex);
    const responseTimeMs = Math.max(0, Number(body.responseTimeMs || 0));

    const question = await db.getQuestionById(questionId);
    if (!question || question.lessonId !== lessonId) {
      return NextResponse.json({ error: "Câu hỏi không tồn tại trong bài giảng này." }, { status: 404 });
    }

    if (
      !Number.isFinite(responseTimeMs) ||
      responseTimeMs > 2147483647 ||
      (selectedOptionIndex !== null &&
        (!Number.isInteger(selectedOptionIndex) ||
          selectedOptionIndex < 0 ||
          selectedOptionIndex >= question.options.length))
    ) {
      return NextResponse.json({ error: "Dữ liệu trả lời không hợp lệ." }, { status: 400 });
    }

    // Prevent re-answering to manipulate attendance scores
    const existingAttempts = await db.listStudentAttempts(session.userId, lessonId);
    const already = existingAttempts.find((a) => a.questionId === questionId);
    if (body.practice === true && !already) {
      return NextResponse.json(
        { error: "Cần hoàn thành câu hỏi trước khi luyện tập." },
        { status: 409 }
      );
    }
    if (already) {
      const progress = await db.getStudentLessonProgress(session.userId, lessonId);
      return NextResponse.json({
        ok: true,
        alreadyAnswered: true,
        attempt: already,
        correctOptionIndex: question.correctOptionIndex,
        explanation: question.explanation || "",
        progress,
      });
    }

    // Strict chronological order for YouTube video checkpoints (prevents out-of-order API submission)
    if (lesson.type === "youtube" && question.triggerTimeSeconds !== null) {
      const allLessonQuestions = await db.listQuestionsByLesson(lessonId);
      const answeredIds = new Set(existingAttempts.map((a) => a.questionId));
      const earlierUnanswered = allLessonQuestions.find(
        (q) =>
          q.id !== question.id &&
          q.triggerTimeSeconds !== null &&
          q.triggerTimeSeconds < (question.triggerTimeSeconds ?? 0) &&
          !answeredIds.has(q.id)
      );
      if (earlierUnanswered) {
        return NextResponse.json(
          { error: "Vui lòng hoàn thành câu hỏi trước đó trong video." },
          { status: 403 }
        );
      }
    }

    let status: AttemptStatus;
    let isCorrect = false;
    let scoreDelta = 0;

    if (timedOut || skipped || selectedOptionIndex === null) {
      status = timedOut ? "timed_out" : "skipped";
      isCorrect = false;
      // Không làm bài hoặc hết giờ -> trừ điểm chuyên cần!
      scoreDelta = -Math.abs(question.penaltyPoints);
    } else if (selectedOptionIndex === question.correctOptionIndex) {
      status = "answered_correct";
      isCorrect = true;
      scoreDelta = Math.abs(question.points);
    } else {
      status = "answered_wrong";
      isCorrect = false;
      // Có tham gia trả lời nhưng chọn sai: 0 điểm cho câu này (không cộng điểm câu)
      scoreDelta = 0;
    }

    const attempt: Attempt = {
      id: generateId("att"),
      studentId: session.userId,
      lessonId,
      questionId,
      selectedOptionIndex: status === "timed_out" || status === "skipped" ? null : selectedOptionIndex,
      isCorrect,
      status,
      scoreDelta,
      responseTimeMs,
      answeredAt: new Date().toISOString(),
    };

    const result = await db.upsertAttemptAndRecalculateProgress(attempt);

    // Optional background auto-sync to Google Sheet when student finishes a lesson
    if (result.progress.completedQuiz) {
      const settings = await db.getSettings();
      if (settings.googleSheetAutoSync && settings.googleSheetWebhookUrl) {
        pushAttendanceToGoogleSheet().catch((syncErr) => {
          console.warn("[auto-sync Google Sheet failed]", syncErr);
        });
      }
    }

    return NextResponse.json({
      ok: true,
      attempt: result.attempt,
      correctOptionIndex: question.correctOptionIndex,
      explanation: question.explanation || "",
      progress: result.progress,
    });
  } catch (err) {
    console.error("[POST /api/lessons/[id]/attempt]", err);
    return NextResponse.json({ error: "Không thể chấm điểm câu trả lời." }, { status: 500 });
  }
}
