import { NextResponse } from "next/server";
import { db, generateId, isAllowedForClass } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/security";
import type { Exam, ExamQuestion } from "@/lib/types";

export async function GET() {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }
    const user = await db.findUserById(session.userId);
    if (!user || user.mustChangePassword) {
      return NextResponse.json({ error: "Cần đổi mật khẩu trước." }, { status: 403 });
    }

    if (user.role === "lecturer") {
      const [exams, allSubs] = await Promise.all([
        db.listExams(false),
        db.listAllExamSubmissions(),
      ]);
      const enriched = exams.map((ex) => {
        const subs = allSubs.filter((s) => s.examId === ex.id);
        return {
          ...ex,
          questionCount: ex.questions.length,
          stats: {
            totalStarted: subs.length,
            inProgressCount: subs.filter((s) => s.status === "in_progress").length,
            submittedCount: subs.filter((s) => s.status !== "in_progress").length,
            warning60sCount: subs.filter((s) => s.warning60sTriggered).length,
          },
        };
      });
      return NextResponse.json({ exams: enriched });
    }

    // STUDENT VIEW: Strict class isolation + ONLY open exams + THIS student's own submission!
    const [allOpenExams, mySubs] = await Promise.all([
      db.listExams(true),
      db.listExamSubmissionsByStudent(user.id),
    ]);
    const exams = allOpenExams.filter((ex) => isAllowedForClass(ex.targetClass, user.className));

    const visible = exams.map((ex) => {
      const mySub = mySubs.find((s) => s.examId === ex.id) || null;
      return {
        id: ex.id,
        title: ex.title,
        description: ex.description,
        durationMinutes: ex.durationMinutes,
        maxScore: ex.maxScore,
        maxAttempts: ex.maxAttempts ?? 1,
        scoringPolicy: ex.scoringPolicy ?? "highest",
        awayWarningSeconds: ex.awayWarningSeconds,
        maxAwayWarnings: ex.maxAwayWarnings,
        autoSubmitOnMaxWarnings: ex.autoSubmitOnMaxWarnings,
        status: ex.status,
        requiresAccessCode: Boolean(ex.accessCode),
        questionCount: ex.questions.length,
        mySubmission: mySub,
      };
    });

    return NextResponse.json({ exams: visible });
  } catch (err) {
    console.error("[GET /api/exams]", err);
    return NextResponse.json({ error: "Không thể tải danh sách kỳ thi." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json({ error: "Chỉ giảng viên mới được tạo bài kiểm tra." }, { status: 403 });
    }

    const body = await request.json();
    const title = String(body.title || "").trim();
    const description = String(body.description || "").trim();
    const durationMinutes = Math.max(5, Math.min(180, Number(body.durationMinutes || 30)));
    const maxScore = Math.max(1, Math.min(100, Number(body.maxScore || 10)));
    const maxAttempts = Math.max(1, Math.min(10, Math.floor(Number(body.maxAttempts || 1))));
    const scoringPolicy = ["highest", "latest", "average"].includes(String(body.scoringPolicy || ""))
      ? (String(body.scoringPolicy) as Exam["scoringPolicy"])
      : "highest";
    const awayWarningSeconds = Math.max(10, Math.min(300, Number(body.awayWarningSeconds || 60)));
    const maxAwayWarnings = Math.max(1, Math.min(10, Number(body.maxAwayWarnings || 3)));
    const accessCode = String(body.accessCode || "").trim().toUpperCase();

    if (!title) {
      return NextResponse.json({ error: "Vui lòng nhập tiêu đề bài kiểm tra." }, { status: 400 });
    }

    const rawQs = Array.isArray(body.questions) ? body.questions : [];
    const validQs = rawQs.filter(
      (q: ExamQuestion) => q.prompt?.trim() && Array.isArray(q.options) && q.options.filter(Boolean).length >= 2
    );
    if (validQs.length === 0) {
      return NextResponse.json(
        { error: "Vui lòng nhập ít nhất 1 câu hỏi cho đề kiểm tra." },
        { status: 400 }
      );
    }

    // Tự động chia đều điểm theo thang điểm 10 (hoặc thang điểm giảng viên chọn) chính xác tới 4 chữ số thập phân
    const perPoint = Math.round((maxScore / validQs.length) * 10000) / 10000;
    const questions: ExamQuestion[] = validQs.map((q: ExamQuestion, idx: number) => ({
      id: generateId("exq"),
      orderIndex: idx + 1,
      prompt: String(q.prompt).trim(),
      options: q.options.map((o) => String(o || "").trim()),
      correctOptionIndex: Math.max(0, Math.min(q.options.length - 1, Number(q.correctOptionIndex || 0))),
      points: body.autoDividePoints === false && q.points ? Number(q.points) : perPoint,
    }));

    const now = new Date().toISOString();
    const exam: Exam = {
      id: generateId("exam"),
      title,
      description,
      durationMinutes,
      maxScore,
      maxAttempts,
      scoringPolicy,
      shuffleQuestions: body.shuffleQuestions !== false,
      shuffleOptions: body.shuffleOptions !== false,
      awayWarningSeconds,
      maxAwayWarnings,
      autoSubmitOnMaxWarnings: Boolean(body.autoSubmitOnMaxWarnings),
      status: body.status === "draft" ? "draft" : "open",
      targetClass: String(body.targetClass || "all").trim() || "all",
      accessCode,
      questions,
      createdBy: session.userId,
      createdAt: now,
      updatedAt: now,
    };

    await db.createExam(exam);
    return NextResponse.json({ ok: true, exam }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/exams]", err);
    return NextResponse.json({ error: "Không thể tạo bài kiểm tra." }, { status: 500 });
  }
}
