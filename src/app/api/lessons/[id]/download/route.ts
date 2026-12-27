import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/security";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromCookies();
  if (!session || session.role !== "lecturer") {
    return NextResponse.json(
      { error: "Tệp bài giảng gốc PPTX được bảo vệ bản quyền — chỉ giảng viên được tải xuống." },
      { status: 403 }
    );
  }
  const { id } = await context.params;
  const lesson = await db.getLessonById(id, true);
  if (!lesson || !lesson.pptxFileData) {
    return NextResponse.json({ error: "Bài giảng này chưa có tệp PPTX gốc để tải." }, { status: 404 });
  }
  const buffer = Buffer.from(lesson.pptxFileData, "base64");
  const fileName = encodeURIComponent(lesson.pptxFileName || "Bai_giang_CTUMP.pptx");
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "Content-Disposition": `attachment; filename*=UTF-8''${fileName}`,
      "Cache-Control": "private, no-store",
    },
  });
}
