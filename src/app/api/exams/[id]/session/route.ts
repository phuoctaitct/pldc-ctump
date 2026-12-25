import crypto from "crypto";
import { NextResponse } from "next/server";
import { db, generateId, isAllowedForClass } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/security";
import type {
  Exam,
  ExamAttemptRecord,
  ExamQuestion,
  ExamScoringPolicy,
  ExamSubmission,
  ExamViolationEvent,
} from "@/lib/types";

/**
 * Deterministic seeded PRNG so each of 400 students gets a unique shuffled question & option order
 * per attemptNumber — consistent across browser refresh within the same attempt,
 * and freshly reshuffled on every retake!
 */
function seededShuffle<T>(items: T[], seedStr: string): T[] {
  const arr = [...items];
  let hash = crypto.createHash("sha256").update(seedStr).digest();
  for (let i = arr.length - 1; i > 0; i--) {
    const num = hash.readUInt32BE((i * 4) % (hash.length - 4));
    const j = num % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
    if (i % 7 === 0) hash = crypto.createHash("sha256").update(hash).digest();
  }
  return arr;
}

function buildStudentExamPayload(exam: Exam, studentId: string, attemptNumber = 1) {
  const attemptSalt = attemptNumber > 1 ? `:attempt:${attemptNumber}` : "";
  const baseQuestions = exam.shuffleQuestions
    ? seededShuffle(exam.questions, `${exam.id}:${studentId}${attemptSalt}:q`)
    : [...exam.questions];

  return baseQuestions.map((q: ExamQuestion, idx: number) => {
    const indexedOpts = q.options.map((text, originalIndex) => ({
      text,
      originalIndex,
    }));
    const orderedOpts = exam.shuffleOptions
      ? seededShuffle(indexedOpts, `${exam.id}:${studentId}${attemptSalt}:${q.id}:opt`)
      : indexedOpts;

    return {
      id: q.id,
      displayIndex: idx + 1,
      prompt: q.prompt,
      points: q.points,
      options: orderedOpts, // Client submits originalIndex directly; correctOptionIndex is NEVER sent!
    };
  });
}

function gradeAnswers(exam: Exam, answers: Record<string, number>) {
  let correctCount = 0;
  let rawPointSum = 0;
  let totalPointsPool = 0;
  for (const q of exam.questions) {
    totalPointsPool += q.points;
    const picked = answers[q.id];
    if (picked !== undefined && Number(picked) === q.correctOptionIndex) {
      correctCount += 1;
      rawPointSum += q.points;
    }
  }
  const scaledScore =
    totalPointsPool > 0
      ? (rawPointSum / totalPointsPool) * exam.maxScore
      : exam.questions.length > 0
        ? (correctCount / exam.questions.length) * exam.maxScore
        : 0;
  return {
    correctCount,
    score: Math.min(exam.maxScore, Math.round(scaledScore * 100) / 100),
    totalQuestions: exam.questions.length,
  };
}

function computeOfficialScore(
  history: ExamAttemptRecord[],
  policy: ExamScoringPolicy = "highest"
): { score: number; correctCount: number } {
  if (history.length === 0) return { score: 0, correctCount: 0 };
  if (policy === "latest") {
    const last = history[history.length - 1];
    return { score: last.score, correctCount: last.correctCount };
  }
  if (policy === "average") {
    const avg = history.reduce((acc, h) => acc + h.score, 0) / history.length;
    const avgCorrect = Math.round(
      history.reduce((acc, h) => acc + h.correctCount, 0) / history.length
    );
    return { score: Math.round(avg * 100) / 100, correctCount: avgCorrect };
  }
  // Default: "highest"
  let best = history[0];
  for (const h of history) {
    if (h.score > best.score || (h.score === best.score && h.correctCount > best.correctCount)) {
      best = h;
    }
  }
  return { score: best.score, correctCount: best.correctCount };
}

function normalizeHistoryWithLegacy(sub: ExamSubmission): ExamAttemptRecord[] {
  const existing = Array.isArray(sub.attemptHistory) ? [...sub.attemptHistory] : [];
  if (sub.status !== "in_progress" && existing.length === 0) {
    // Preserve legacy single-attempt submission cleanly before adding new attempts
    existing.push({
      attemptNumber: sub.attemptNumber || 1,
      startedAt: sub.startedAt,
      submittedAt: sub.submittedAt || sub.lastSyncedAt,
      status: sub.status === "force_submitted" ? "force_submitted" : "submitted",
      score: sub.score,
      correctCount: sub.correctCount,
      totalQuestions: sub.totalQuestions,
      leaveCount: sub.leaveCount,
      totalAwaySeconds: sub.totalAwaySeconds,
      warning60sTriggered: sub.warning60sTriggered,
      warningCount: sub.warningCount,
    });
  }
  return existing;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "student") {
      return NextResponse.json(
        { error: "Chỉ sinh viên mới được làm bài kiểm tra." },
        { status: 403 }
      );
    }
    const student = await db.findUserById(session.userId);
    if (!student || student.mustChangePassword) {
      return NextResponse.json(
        { error: "Tài khoản chưa đủ điều kiện làm bài." },
        { status: 403 }
      );
    }

    const { id: examId } = await context.params;
    const exam = await db.getExamById(examId);
    if (!exam || exam.status !== "open") {
      return NextResponse.json(
        { error: "Bài kiểm tra chưa mở hoặc đã đóng." },
        { status: 404 }
      );
    }
    if (!isAllowedForClass(exam.targetClass, student.className)) {
      return NextResponse.json(
        { error: "Bài kiểm tra này dành riêng cho lớp học khác." },
        { status: 403 }
      );
    }

    const maxAttempts = Math.max(1, Math.min(10, Number(exam.maxAttempts || 1)));
    const scoringPolicy: ExamScoringPolicy = exam.scoringPolicy || "highest";

    const body = await request.json();
    const action = String(body.action || "start");
    const now = new Date();
    const nowIso = now.toISOString();

    let sub = await db.getExamSubmission(examId, student.id);

    // 1. START / RESUME / RETAKE EXAM
    if (action === "start" || action === "retake") {
      if (action === "retake") {
        if (!sub) {
          return NextResponse.json(
            { error: "Bạn chưa làm lượt đầu tiên của bài kiểm tra này." },
            { status: 400 }
          );
        }
        if (sub.status === "in_progress") {
          return NextResponse.json(
            { error: "Bạn đang có một lượt làm bài chưa nộp. Vui lòng hoàn thành lượt hiện tại." },
            { status: 400 }
          );
        }
        // Anti-cheating safeguard: block self-retake if prior attempt was force-submitted for max away warnings
        if (
          exam.autoSubmitOnMaxWarnings &&
          sub.status === "force_submitted" &&
          sub.warningCount >= exam.maxAwayWarnings
        ) {
          return NextResponse.json(
            {
              error:
                "Lượt thi trước bị thu bài tự động do vượt ngưỡng cảnh báo rời màn hình. Vui lòng liên hệ giảng viên.",
            },
            { status: 403 }
          );
        }

        const preservedHistory = normalizeHistoryWithLegacy(sub);
        const completedAttempts = Math.max(sub.attemptNumber || 1, preservedHistory.length);
        if (completedAttempts >= maxAttempts) {
          return NextResponse.json(
            {
              error: `Bạn đã dùng hết ${completedAttempts}/${maxAttempts} lượt làm bài cho kỳ thi này.`,
            },
            { status: 403 }
          );
        }

        if (
          exam.accessCode &&
          String(body.accessCode || "").trim().toUpperCase() !== exam.accessCode.toUpperCase()
        ) {
          return NextResponse.json(
            { error: "Mã phòng thi không chính xác. Vui lòng hỏi giảng viên trông thi." },
            { status: 403 }
          );
        }

        const nextAttemptNumber = completedAttempts + 1;
        const deadline = new Date(now.getTime() + exam.durationMinutes * 60 * 1000);
        sub = await db.upsertExamSubmission({
          ...sub,
          startedAt: nowIso,
          deadlineAt: deadline.toISOString(),
          submittedAt: null,
          status: "in_progress",
          answers: {},
          leaveCount: 0,
          totalAwaySeconds: 0,
          maxSingleAwaySeconds: 0,
          warning60sTriggered: false,
          warningCount: 0,
          violations: [],
          attemptNumber: nextAttemptNumber,
          attemptHistory: preservedHistory,
          lastSyncedAt: nowIso,
        });
      } else if (!sub) {
        if (
          exam.accessCode &&
          String(body.accessCode || "").trim().toUpperCase() !== exam.accessCode.toUpperCase()
        ) {
          return NextResponse.json(
            { error: "Mã phòng thi không chính xác. Vui lòng hỏi giảng viên trông thi." },
            { status: 403 }
          );
        }
        const deadline = new Date(now.getTime() + exam.durationMinutes * 60 * 1000);
        sub = await db.upsertExamSubmission({
          id: generateId("exsub"),
          examId: exam.id,
          studentId: student.id,
          studentCode: student.studentCode,
          studentName: student.fullName,
          studentEmail: student.email,
          className: student.className,
          startedAt: nowIso,
          deadlineAt: deadline.toISOString(),
          submittedAt: null,
          status: "in_progress",
          answers: {},
          score: 0,
          correctCount: 0,
          totalQuestions: exam.questions.length,
          leaveCount: 0,
          totalAwaySeconds: 0,
          maxSingleAwaySeconds: 0,
          warning60sTriggered: false,
          warningCount: 0,
          violations: [],
          attemptNumber: 1,
          attemptHistory: [],
          lastSyncedAt: nowIso,
        });
      }

      const remainingSeconds = Math.max(
        0,
        Math.floor((new Date(sub.deadlineAt).getTime() - now.getTime()) / 1000)
      );

      // Auto-finalize if server deadline already elapsed while in_progress
      if (sub.status === "in_progress" && remainingSeconds <= 0) {
        const graded = gradeAnswers(exam, sub.answers);
        const curAttemptNum = sub.attemptNumber || 1;
        const attemptRecord: ExamAttemptRecord = {
          attemptNumber: curAttemptNum,
          startedAt: sub.startedAt,
          submittedAt: nowIso,
          status: "force_submitted",
          score: graded.score,
          correctCount: graded.correctCount,
          totalQuestions: graded.totalQuestions,
          leaveCount: sub.leaveCount,
          totalAwaySeconds: sub.totalAwaySeconds,
          warning60sTriggered: sub.warning60sTriggered,
          warningCount: sub.warningCount,
        };
        const updatedHistory = [
          ...(sub.attemptHistory || []).filter((h) => h.attemptNumber !== curAttemptNum),
          attemptRecord,
        ].sort((a, b) => a.attemptNumber - b.attemptNumber);
        const official = computeOfficialScore(updatedHistory, scoringPolicy);

        sub = await db.upsertExamSubmission({
          ...sub,
          status: "force_submitted",
          submittedAt: nowIso,
          score: official.score,
          correctCount: official.correctCount,
          attemptHistory: updatedHistory,
          warning60sTriggered:
            sub.warning60sTriggered || updatedHistory.some((h) => h.warning60sTriggered),
          lastSyncedAt: nowIso,
        });
      }

      const curAttemptNum = sub.attemptNumber || 1;

      return NextResponse.json({
        ok: true,
        exam: {
          id: exam.id,
          title: exam.title,
          description: exam.description,
          durationMinutes: exam.durationMinutes,
          maxScore: exam.maxScore,
          maxAttempts,
          scoringPolicy,
          awayWarningSeconds: exam.awayWarningSeconds,
          maxAwayWarnings: exam.maxAwayWarnings,
          autoSubmitOnMaxWarnings: exam.autoSubmitOnMaxWarnings,
        },
        questions: buildStudentExamPayload(exam, student.id, curAttemptNum),
        submission: sub,
        remainingSeconds,
        serverTime: nowIso,
      });
    }

    if (!sub) {
      return NextResponse.json({ error: "Phiên làm bài chưa được khởi tạo." }, { status: 400 });
    }
    if (sub.status !== "in_progress") {
      return NextResponse.json({ ok: true, submission: sub, alreadySubmitted: true });
    }

    const incomingAnswers: Record<string, number> =
      body.answers && typeof body.answers === "object" ? body.answers : {};
    const mergedAnswers: Record<string, number> = { ...sub.answers };
    for (const [qId, optIdx] of Object.entries(incomingAnswers)) {
      if (Number.isInteger(Number(optIdx))) {
        mergedAnswers[qId] = Number(optIdx);
      }
    }

    const newEvents: ExamViolationEvent[] = Array.isArray(body.newViolations)
      ? body.newViolations.slice(0, 20)
      : [];
    const mergedViolations = [...sub.violations, ...newEvents].slice(-100);
    const leaveCount = Math.max(sub.leaveCount, Number(body.leaveCount || 0));
    const totalAwaySeconds = Math.max(sub.totalAwaySeconds, Number(body.totalAwaySeconds || 0));
    const maxSingleAwaySeconds = Math.max(
      sub.maxSingleAwaySeconds,
      Number(body.maxSingleAwaySeconds || 0)
    );
    const warning60sTriggered =
      sub.warning60sTriggered ||
      Boolean(body.warning60sTriggered) ||
      totalAwaySeconds >= exam.awayWarningSeconds ||
      maxSingleAwaySeconds >= exam.awayWarningSeconds;
    const warningCount = Math.max(
      sub.warningCount,
      Number(body.warningCount || 0),
      warning60sTriggered ? 1 : 0
    );

    const remainingSeconds = Math.max(
      0,
      Math.floor((new Date(sub.deadlineAt).getTime() - now.getTime()) / 1000)
    );

    const shouldFinalize =
      action === "submit" ||
      action === "force_submit" ||
      remainingSeconds <= 0 ||
      (exam.autoSubmitOnMaxWarnings && warningCount >= exam.maxAwayWarnings);

    if (shouldFinalize) {
      const graded = gradeAnswers(exam, mergedAnswers);
      const curAttemptNum = sub.attemptNumber || 1;
      const attemptStatus: "submitted" | "force_submitted" =
        action === "force_submit" ||
        remainingSeconds <= 0 ||
        (exam.autoSubmitOnMaxWarnings && warningCount >= exam.maxAwayWarnings)
          ? "force_submitted"
          : "submitted";

      const attemptRecord: ExamAttemptRecord = {
        attemptNumber: curAttemptNum,
        startedAt: sub.startedAt,
        submittedAt: nowIso,
        status: attemptStatus,
        score: graded.score,
        correctCount: graded.correctCount,
        totalQuestions: graded.totalQuestions,
        leaveCount,
        totalAwaySeconds,
        warning60sTriggered,
        warningCount,
      };

      const updatedHistory = [
        ...(sub.attemptHistory || []).filter((h) => h.attemptNumber !== curAttemptNum),
        attemptRecord,
      ].sort((a, b) => a.attemptNumber - b.attemptNumber);

      const official = computeOfficialScore(updatedHistory, scoringPolicy);

      const finalSub: ExamSubmission = await db.upsertExamSubmission({
        ...sub,
        answers: mergedAnswers,
        leaveCount,
        totalAwaySeconds,
        maxSingleAwaySeconds,
        warning60sTriggered:
          warning60sTriggered || updatedHistory.some((h) => h.warning60sTriggered),
        warningCount,
        violations: mergedViolations,
        score: official.score,
        correctCount: official.correctCount,
        totalQuestions: graded.totalQuestions,
        status: attemptStatus,
        submittedAt: nowIso,
        attemptNumber: curAttemptNum,
        attemptHistory: updatedHistory,
        lastSyncedAt: nowIso,
      });

      return NextResponse.json({
        ok: true,
        latestAttempt: attemptRecord,
        submission: finalSub,
      });
    }

    // Background sync
    const synced = await db.upsertExamSubmission({
      ...sub,
      answers: mergedAnswers,
      leaveCount,
      totalAwaySeconds,
      maxSingleAwaySeconds,
      warning60sTriggered,
      warningCount,
      violations: mergedViolations,
      lastSyncedAt: nowIso,
    });

    return NextResponse.json({
      ok: true,
      submission: synced,
      remainingSeconds,
    });
  } catch (err) {
    console.error("[POST /api/exams/[id]/session]", err);
    return NextResponse.json({ error: "Lỗi xử lý phiên làm bài kiểm tra." }, { status: 500 });
  }
}
