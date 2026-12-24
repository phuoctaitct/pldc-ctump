import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/security";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json(
        { error: "Chỉ giảng viên mới có quyền trả lời câu hỏi." },
        { status: 403 }
      );
    }
    const lecturer = await db.findUserById(session.userId);
    const { id } = await context.params;
    const body = await request.json();
    const answer = String(body.answer || "").trim();
    if (!answer) {
      return NextResponse.json({ error: "Vui lòng nhập nội dung phản hồi." }, { status: 400 });
    }

    const updated = await db.answerQna(id, answer, lecturer?.fullName || "Giảng viên CTUMP");
    if (!updated) {
      return NextResponse.json({ error: "Không tìm thấy câu hỏi." }, { status: 404 });
    }
    return NextResponse.json({ ok: true, item: updated });
  } catch (err) {
    console.error("[PATCH /api/qna/[id]]", err);
    return NextResponse.json({ error: "Không thể lưu câu trả lời." }, { status: 500 });
  }
}
