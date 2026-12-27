import crypto from "crypto";
import { NextResponse } from "next/server";
import { hashCheckpointSecond } from "@/lib/checkpoint-hash";
import { db, getLessonScheduleStatus, isAllowedForClass } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/security";

/**
 * Starts a new watch & retake attempt for an interactive video/lesson when
 * allowed by the lecturer (`attemptNumber < maxAttempts`).
 * Always preserves the student's highest historical score in `attemptHistory`!
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "student") {
      return NextResponse.json(
        { error: "Chỉ sinh viên đăng nhập mới được phép thực hiện lượt xem & làm lại." },
        { status: 403 }
      );
    }

    const { id: lessonId } = await context.params;
    const [student, lesson] = await Promise.all([
      db.findUserById(session.userId),
      db.getLessonMetaById(lessonId),
    ]);

    if (!student || student.role !== "student" || student.mustChangePassword || !lesson?.published) {
      return NextResponse.json({ error: "Không tìm thấy bài giảng." }, { status: 404 });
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
              : "Đã hết thời hạn làm lại bài giảng này.",
        },
        { status: 403 }
      );
    }

    const progress = await db.startLessonRetry(student.id, lessonId);
    const questions = await db.listQuestionsByLesson(lessonId);

    // Issue fresh per-session blind SHA-256 checkpoint hashes for YouTube lessons (zero plaintext timestamps!)
    const checkpointHashes =
      lesson.type === "youtube"
        ? questions
            .filter((q) => q.triggerTimeSeconds !== null)
            .sort((a, b) => (a.triggerTimeSeconds ?? 0) - (b.triggerTimeSeconds ?? 0))
            .map((q) => {
              const salt = crypto.randomBytes(4).toString("hex");
              return {
                questionId: q.id,
                salt,
                hash: hashCheckpointSecond(salt, Math.floor(q.triggerTimeSeconds ?? 0)),
              };
            })
        : [];

    return NextResponse.json({
      ok: true,
      progress,
      checkpointHashes,
      totalQuestionCount: questions.length,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Không thể khởi tạo lượt xem & làm lại.";
    const isClientRule =
      msg.includes("hết") || msg.includes("hoàn thành") || msg.includes("Không tìm thấy");
    return NextResponse.json({ error: msg }, { status: isClientRule ? 400 : 500 });
  }
}
