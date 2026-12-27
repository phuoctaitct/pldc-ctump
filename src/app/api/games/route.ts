import { NextResponse } from "next/server";
import { db, generateId, isAllowedForClass } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/security";
import type { ClassroomGame, ClassroomGameMode, GameQuestion } from "@/lib/types";

function generatePinCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "CT";
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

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

    const url = new URL(request.url);
    const pin = (url.searchParams.get("pin") || "").trim().toUpperCase();

    if (user.role === "lecturer") {
      const [games, allSubs] = await Promise.all([
        db.listGames(),
        db.listAllGameSubmissions(),
      ]);
      const enriched = games.filter(g=>!g.id.startsWith("law-")).map((g) => {
        const subs = allSubs
          .filter((s) => s.gameId === g.id)
          .sort((a, b) => b.score - a.score || a.submittedAt.localeCompare(b.submittedAt));
        return {
          ...g,
          participantCount: subs.length,
          submissions: subs,
        };
      });
      return NextResponse.json({ games: enriched });
    }

    // STUDENT VIEW: Strict privacy — ONLY returns active games & THIS student's own submission!
    const [games, mySubs] = await Promise.all([
      pin ? db.getGameByPin(pin).then((g) => (g ? [g] : [])) : db.listGames(),
      db.listGameSubmissionsByStudent(user.id),
    ]);

    const visibleGames = games.filter(g=>!g.id.startsWith("law-"))
      .filter(
        (g) =>
          isAllowedForClass(g.targetClass, user.className) &&
          (g.status === "active" || mySubs.some((s) => s.gameId === g.id))
      )
      .map((g) => {
        const mySub = mySubs.find((s) => s.gameId === g.id) || null;
        const { createdBy: _omitCreator, ...safeGame } = g;
        void _omitCreator;
        return {
          ...safeGame,
          pickedStudentIds: [], // Privacy: never expose other students' IDs
          questions: g.questions.map((q) =>
            mySub ? q : { ...q, correctOptionIndex: -1, explanation: "" }
          ),
          mySubmission: mySub,
        };
      });

    return NextResponse.json({ games: visibleGames });
  } catch (err) {
    console.error("[GET /api/games]", err);
    return NextResponse.json({ error: "Không thể tải danh sách trò chơi." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json(
        { error: "Chỉ giảng viên mới được tạo trò chơi lớp học." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const title = String(body.title || "").trim();
    const description = String(body.description || "").trim();
    const mode: ClassroomGameMode = ["lucky_wheel", "live_quiz", "true_false_blitz"].includes(
      body.mode
    )
      ? body.mode
      : "live_quiz";
    const targetClass = String(body.targetClass || "all").trim() || "all";
    const bonusPoints = Math.max(0.25, Math.min(10, Number(body.bonusPoints || 1)));
    const timePerQuestionSeconds = Math.max(
      5,
      Math.min(60, Number(body.timePerQuestionSeconds || 15))
    );
    const pinCode = String(body.pinCode || generatePinCode())
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 8) || generatePinCode();

    if (!title) {
      return NextResponse.json({ error: "Vui lòng nhập tên trò chơi." }, { status: 400 });
    }

    const rawQuestions = Array.isArray(body.questions) ? body.questions : [];
    const questions: GameQuestion[] = rawQuestions
      .filter((q: GameQuestion) => q.prompt?.trim() && Array.isArray(q.options))
      .map((q: GameQuestion) => ({
        id: generateId("gq"),
        prompt: String(q.prompt).trim(),
        options: q.options.map((o) => String(o || "").trim()).filter(Boolean),
        correctOptionIndex: Math.max(0, Number(q.correctOptionIndex || 0)),
        explanation: String(q.explanation || "").trim(),
        timeSeconds: Math.max(5, Math.min(60, Number(q.timeSeconds || timePerQuestionSeconds))),
      }));

    if (mode !== "lucky_wheel" && questions.length === 0) {
      return NextResponse.json(
        { error: "Vui lòng nhập ít nhất 1 câu hỏi cho trò chơi." },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const game: ClassroomGame = {
      id: generateId("game"),
      pinCode,
      title,
      description,
      mode,
      targetClass,
      status: "active",
      bonusPoints,
      timePerQuestionSeconds,
      questions,
      pickedStudentIds: [],
      createdBy: session.userId,
      createdAt: now,
      updatedAt: now,
    };

    await db.createGame(game);
    return NextResponse.json({ ok: true, game }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/games]", err);
    return NextResponse.json({ error: "Không thể tạo trò chơi mới." }, { status: 500 });
  }
}
