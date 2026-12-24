import { NextResponse } from "next/server";
import { db, generateId } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/security";
import {
  parseCsvQuestions,
  parseJsonQuestions,
  parseTextQuestions,
  parseXlsxQuestions,
} from "@/lib/exam-question-parser";
import type { ClassroomGame, GameQuestion } from "@/lib/types";

function generatePinCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "CT";
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

/**
 * Upload bộ 10–15 câu hỏi (hoặc nhiều hơn) từ tệp Excel (.xlsx), CSV (.csv), Word (.txt) hoặc JSON
 * để nạp thẳng vào hệ thống 8 trò chơi gọi tên trên lớp & phòng PIN.
 */
export async function POST(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json(
        { error: "Chỉ giảng viên mới được tải lên bộ câu hỏi trò chơi." },
        { status: 403 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const titleInput = String(formData.get("title") || "").trim();
    const targetClass = String(formData.get("targetClass") || "all").trim() || "all";
    const bonusPoints = Math.max(0.25, Math.min(5, Number(formData.get("bonusPoints") || 1)));
    const timePerQuestionSeconds = Math.max(
      5,
      Math.min(60, Number(formData.get("timePerQuestionSeconds") || 15))
    );

    if (!file || file.size === 0) {
      return NextResponse.json(
        { error: "Vui lòng chọn tệp câu hỏi (.xlsx, .csv, .txt hoặc .json)." },
        { status: 400 }
      );
    }
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "Kích thước tệp tối đa 10MB." }, { status: 400 });
    }

    const lower = file.name.toLowerCase();
    let parsed = [];
    if (lower.endsWith(".xlsx")) {
      parsed = await parseXlsxQuestions(Buffer.from(await file.arrayBuffer()));
    } else if (lower.endsWith(".csv")) {
      parsed = parseCsvQuestions(await file.text());
    } else if (lower.endsWith(".txt")) {
      const txt = await file.text();
      parsed = parseTextQuestions(txt);
      if (parsed.length === 0) parsed = parseCsvQuestions(txt);
    } else if (lower.endsWith(".json")) {
      parsed = parseJsonQuestions(await file.text());
    } else {
      return NextResponse.json(
        { error: "Định dạng không hỗ trợ. Vui lòng dùng .xlsx, .csv, .txt hoặc .json." },
        { status: 400 }
      );
    }

    if (parsed.length === 0) {
      return NextResponse.json(
        {
          error:
            "Không đọc được câu hỏi hợp lệ nào trong tệp. Vui lòng tải file mẫu để kiểm tra định dạng.",
        },
        { status: 400 }
      );
    }

    const questions: GameQuestion[] = parsed.map((q) => ({
      id: generateId("gq"),
      prompt: q.prompt,
      options: q.options.filter(Boolean),
      correctOptionIndex: q.correctOptionIndex,
      explanation: "",
      timeSeconds: timePerQuestionSeconds,
    }));

    const now = new Date().toISOString();
    const defaultTitle =
      titleInput ||
      `Bộ câu hỏi buổi học (${new Date().toLocaleDateString("vi-VN")}) — ${questions.length} câu`;

    const game: ClassroomGame = {
      id: generateId("game"),
      pinCode: generatePinCode(),
      title: defaultTitle,
      description: `Tải lên từ tệp "${file.name}" (${questions.length} câu hỏi dùng cho 8 trò chơi gọi tên trên lớp & phòng PIN).`,
      mode: "live_quiz",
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

    return NextResponse.json(
      {
        ok: true,
        count: questions.length,
        game,
        message: `Đã tải lên thành công ${questions.length} câu hỏi vào bộ "${game.title}" (PIN: ${game.pinCode})!`,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[POST /api/games/upload-questions]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Không thể phân tích tệp câu hỏi trò chơi.",
      },
      { status: 500 }
    );
  }
}
