import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  GOOGLE_APPS_SCRIPT_TEMPLATE,
  pushAttendanceToGoogleSheet,
} from "@/lib/google-sheet";
import { getSessionFromCookies } from "@/lib/security";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session || session.role !== "lecturer") {
    return NextResponse.json({ error: "Chỉ giảng viên mới được cấu hình." }, { status: 403 });
  }
  const settings = await db.getSettings();
  return NextResponse.json({
    settings,
    appsScriptTemplate: GOOGLE_APPS_SCRIPT_TEMPLATE,
  });
}

export async function PUT(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json({ error: "Không có quyền cấu hình." }, { status: 403 });
    }
    const body = await request.json();
    const webhookUrl = String(body.googleSheetWebhookUrl || "").trim();
    if (webhookUrl && !webhookUrl.startsWith("https://script.google.com/")) {
      return NextResponse.json(
        {
          error:
            "URL Google Apps Script phải bắt đầu bằng https://script.google.com/...",
        },
        { status: 400 }
      );
    }

    const updated = await db.updateSettings({
      googleSheetWebhookUrl: webhookUrl,
      googleSheetAutoSync: Boolean(body.googleSheetAutoSync),
      courseName: body.courseName ? String(body.courseName).trim() : undefined,
      academicYear: body.academicYear ? String(body.academicYear).trim() : undefined,
      semester: body.semester ? String(body.semester).trim() : undefined,
      defaultPenaltyPoints:
        body.defaultPenaltyPoints !== undefined
          ? Number(body.defaultPenaltyPoints)
          : undefined,
      defaultQuestionTimeSeconds:
        body.defaultQuestionTimeSeconds !== undefined
          ? Math.max(5, Math.min(30, Number(body.defaultQuestionTimeSeconds)))
          : undefined,
    });

    return NextResponse.json({ ok: true, settings: updated });
  } catch (err) {
    console.error("[PUT /api/lecturer/google-sheet]", err);
    return NextResponse.json({ error: "Không thể lưu cài đặt." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json({ error: "Chỉ giảng viên được phép đồng bộ." }, { status: 403 });
    }
    const body = await request.json().catch(() => ({}));
    const result = await pushAttendanceToGoogleSheet(body.webhookUrl, { force: true });
    return NextResponse.json(result);
  } catch (err) {
    console.error("[POST /api/lecturer/google-sheet]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Đồng bộ Google Sheet thất bại. Kiểm tra lại đường link Apps Script.",
      },
      { status: 400 }
    );
  }
}
