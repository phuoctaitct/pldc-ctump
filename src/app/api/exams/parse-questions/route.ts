import { NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/security";
import {
  parseCsvQuestions,
  parseJsonQuestions,
  parseTextQuestions,
  parseXlsxQuestions,
} from "@/lib/exam-question-parser";

export async function POST(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json(
        { error: "Chỉ giảng viên mới được tải lên ngân hàng câu hỏi thi." },
        { status: 403 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const maxScore = Math.max(1, Math.min(100, Number(formData.get("maxScore") || 10)));

    if (!file || file.size === 0) {
      return NextResponse.json(
        { error: "Vui lòng chọn tệp câu hỏi (.xlsx, .csv, .txt hoặc .json)." },
        { status: 400 }
      );
    }
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Kích thước tệp tối đa 10MB." },
        { status: 400 }
      );
    }

    const lower = file.name.toLowerCase();
    let questions = [];

    if (lower.endsWith(".xlsx")) {
      const buf = Buffer.from(await file.arrayBuffer());
      questions = await parseXlsxQuestions(buf);
    } else if (lower.endsWith(".csv")) {
      questions = parseCsvQuestions(await file.text());
    } else if (lower.endsWith(".txt")) {
      const text = await file.text();
      questions = parseTextQuestions(text);
      if (questions.length === 0) {
        questions = parseCsvQuestions(text);
      }
    } else if (lower.endsWith(".json")) {
      questions = parseJsonQuestions(await file.text());
    } else {
      return NextResponse.json(
        { error: "Định dạng chưa hỗ trợ. Vui lòng dùng .xlsx, .csv, .txt hoặc .json." },
        { status: 400 }
      );
    }

    if (questions.length === 0) {
      return NextResponse.json(
        {
          error:
            "Không đọc được câu hỏi hợp lệ nào. Vui lòng kiểm tra cấu trúc cột theo file mẫu.",
        },
        { status: 400 }
      );
    }

    const pointsPerQuestion = Math.round((maxScore / questions.length) * 10000) / 10000;

    return NextResponse.json({
      ok: true,
      count: questions.length,
      maxScore,
      pointsPerQuestion,
      questions,
    });
  } catch (err) {
    console.error("[POST /api/exams/parse-questions]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Không thể phân tích tệp câu hỏi thi.",
      },
      { status: 500 }
    );
  }
}
