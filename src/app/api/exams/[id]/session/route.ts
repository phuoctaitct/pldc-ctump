import crypto from "crypto";
import { NextResponse } from "next/server";
import { db, generateId, isAllowedForClass } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/security";
import type { Exam, ExamQuestion, ExamSubmission, ExamViolationEvent } from "@/lib/types";

/**
 * Deterministic seeded PRNG so each of 400 students gets a unique shuffled question & option order
 * that stays consistent even if they refresh the browser!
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

function buildStudentExamPayload(exam: Exam, studentId: string) {
  const baseQuestions = exam.shuffleQuestions
    ? seededShuffle(exam.questions, `${exam.id}:${studentId}:q`)
    : [...exam.questions];

  return baseQuestions.map((q: ExamQuestion, idx: number) => {
    const indexedOpts = q.options.map((text, originalIndex) => ({
      text,
      originalIndex,
    }));
    const orderedOpts = exam.shuffleOptions
      ? seededShuffle(indexedOpts, `${exam.id}:${studentId}:${q.id}:opt`)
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
  // Chuẩn hóa tỷ lệ đúng trên thang điểm 10 (tránh sai số làm tròn kiểu 9.99/10 khi chia 30 câu)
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

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "student") {
      return NextResponse.json({ error: "Chỉ sinh viên mới được làm bài kiểm tra." }, { status: 403 });
    }
    const student = await db.findUserById(session.userId);
    if (!student || student.mustChangePassword) {
      return NextResponse.json({ error: "Tài khoản chưa đủ điều kiện làm bài." }, { status: 403 });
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

    const body = await request.json();
    const action = String(body.action || "start");
    const now = new Date();
    const nowIso = now.toISOString();

    let sub = await db.getExamSubmission(examId, student.id);

    // 1. START OR RESUME EXAM (1 single request loads the entire shuffled exam paper for 400+ concurrency)
    if (action === "start") {
      if (!sub) {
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
          lastSyncedAt: nowIso,
        });
      }

      const remainingSeconds = Math.max(
        0,
        Math.floor((new Date(sub.deadlineAt).getTime() - now.getTime()) / 1000)
      );

      // Auto-finalize if server deadline already elapsed
      if (sub.status === "in_progress" && remainingSeconds <= 0) {
        const graded = gradeAnswers(exam, sub.answers);
        sub = await db.upsertExamSubmission({
          ...sub,
          status: "force_submitted",
          submittedAt: nowIso,
          score: graded.score,
          correctCount: graded.correctCount,
          lastSyncedAt: nowIso,
        });
      }

      return NextResponse.json({
        ok: true,
        exam: {
          id: exam.id,
          title: exam.title,
          description: exam.description,
          durationMinutes: exam.durationMinutes,
          maxScore: exam.maxScore,
          awayWarningSeconds: exam.awayWarningSeconds,
          maxAwayWarnings: exam.maxAwayWarnings,
          autoSubmitOnMaxWarnings: exam.autoSubmitOnMaxWarnings,
        },
        questions: buildStudentExamPayload(exam, student.id),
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

    // Merge incoming answers cleanly
    const incomingAnswers: Record<string, number> =
      body.answers && typeof body.answers === "object" ? body.answers : {};
    const mergedAnswers: Record<string, number> = { ...sub.answers };
    for (const [qId, optIdx] of Object.entries(incomingAnswers)) {
      if (Number.isInteger(Number(optIdx))) {
        mergedAnswers[qId] = Number(optIdx);
      }
    }

    // Merge incoming anti-leave proctoring telemetry & 60s warning flags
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
      const finalSub: ExamSubmission = await db.upsertExamSubmission({
        ...sub,
        answers: mergedAnswers,
        leaveCount,
        totalAwaySeconds,
        maxSingleAwaySeconds,
        warning60sTriggered,
        warningCount,
        violations: mergedViolations,
        score: graded.score,
        correctCount: graded.correctCount,
        totalQuestions: graded.totalQuestions,
        status:
          action === "force_submit" || remainingSeconds <= 0
            ? "force_submitted"
            : "submitted",
        submittedAt: nowIso,
        lastSyncedAt: nowIso,
      });

      return NextResponse.json({
        ok: true,
        submission: finalSub,
      });
    }

    // Lightweight background sync (keeps 400 concurrent students safe against network drops)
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
