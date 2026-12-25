import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/security";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json(
        { error: "Chỉ giảng viên mới được xem bảng giám sát phòng thi." },
        { status: 403 }
      );
    }
    const { id } = await context.params;
    const exam = await db.getExamById(id);
    if (!exam) {
      return NextResponse.json({ error: "Không tìm thấy kỳ thi." }, { status: 404 });
    }

    const url = new URL(request.url);
    const search = (url.searchParams.get("search") || "").trim().toLowerCase();
    const onlyWarned = url.searchParams.get("onlyWarned") === "true";

    const submissions = await db.listExamSubmissionsByExam(id);
    const filtered = submissions.filter((s) => {
      if (onlyWarned && !s.warning60sTriggered && s.leaveCount === 0) return false;
      if (search) {
        const hay = `${s.studentCode} ${s.studentName} ${s.studentEmail} ${s.className}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    return NextResponse.json({
      exam,
      submissions: filtered,
      summary: {
        totalStarted: submissions.length,
        inProgress: submissions.filter((s) => s.status === "in_progress").length,
        submitted: submissions.filter((s) => s.status !== "in_progress").length,
        warning60sCount: submissions.filter((s) => s.warning60sTriggered).length,
        anyLeaveCount: submissions.filter((s) => s.leaveCount > 0).length,
      },
    });
  } catch (err) {
    console.error("[GET /api/exams/[id]]", err);
    return NextResponse.json({ error: "Không thể tải bảng giám sát thi." }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromCookies();
  if (!session || session.role !== "lecturer") {
    return NextResponse.json({ error: "Không có quyền cập nhật." }, { status: 403 });
  }
  const { id } = await context.params;
  const exam = await db.getExamById(id);
  if (!exam) {
    return NextResponse.json({ error: "Không tìm thấy kỳ thi." }, { status: 404 });
  }
  const body = await request.json();
  const updated = await db.updateExam({
    ...exam,
    status: ["draft", "open", "closed"].includes(body.status) ? body.status : exam.status,
    maxAttempts:
      body.maxAttempts !== undefined
        ? Math.max(1, Math.min(10, Math.floor(Number(body.maxAttempts))))
        : exam.maxAttempts ?? 1,
    scoringPolicy: ["highest", "latest", "average"].includes(String(body.scoringPolicy || ""))
      ? body.scoringPolicy
      : exam.scoringPolicy ?? "highest",
    targetClass:
      body.targetClass !== undefined
        ? String(body.targetClass || "all").trim() || "all"
        : exam.targetClass || "all",
    awayWarningSeconds:
      body.awayWarningSeconds !== undefined
        ? Math.max(10, Math.min(300, Number(body.awayWarningSeconds)))
        : exam.awayWarningSeconds,
    updatedAt: new Date().toISOString(),
  });
  return NextResponse.json({ ok: true, exam: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromCookies();
  if (!session || session.role !== "lecturer") {
    return NextResponse.json({ error: "Không có quyền xóa." }, { status: 403 });
  }
  const { id } = await context.params;
  await db.deleteExam(id);
  return NextResponse.json({ ok: true });
}
