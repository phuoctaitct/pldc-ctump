import { NextResponse } from "next/server";
import { db, generateId } from "@/lib/db";
import {
  DEFAULT_STUDENT_PASSWORD,
  getSessionFromCookies,
  hashPassword,
  isValidStudentEmail,
  STUDENT_EMAIL_SUFFIX,
} from "@/lib/security";
import { parseCsvStudents, parseXlsxStudents } from "@/lib/student-roster-parser";

export async function POST(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json(
        { error: "Chỉ giảng viên mới được tải lên danh sách sinh viên." },
        { status: 403 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const overrideClassName = String(formData.get("overrideClassName") || "").trim();
    if (!file || file.size === 0) {
      return NextResponse.json(
        { error: "Vui lòng chọn tệp danh sách sinh viên (.xlsx hoặc .csv)." },
        { status: 400 }
      );
    }
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Kích thước tệp tối đa 10MB." },
        { status: 400 }
      );
    }

    const lowerName = file.name.toLowerCase();
    let parsedRows = [];

    if (lowerName.endsWith(".xlsx")) {
      const buf = Buffer.from(await file.arrayBuffer());
      parsedRows = await parseXlsxStudents(buf);
    } else if (lowerName.endsWith(".csv") || lowerName.endsWith(".txt")) {
      const text = await file.text();
      parsedRows = parseCsvStudents(text);
    } else {
      return NextResponse.json(
        { error: "Định dạng không hỗ trợ. Vui lòng dùng tệp Excel (.xlsx) hoặc CSV (.csv)." },
        { status: 400 }
      );
    }

    if (parsedRows.length === 0) {
      return NextResponse.json(
        { error: "Không đọc được dòng sinh viên hợp lệ nào trong tệp đã tải lên." },
        { status: 400 }
      );
    }

    // Pre-compute hash once per batch? No, unique salt per user is fast enough (~30ms each? Wait: for 400 students, scrypt N=16384 takes ~25ms x 400 = 10s; still fast, let's check!)
    // Actually per-user unique salt is crucial for security; 400 students takes ~6-8s in Node 24!
    let createdCount = 0;
    const skipped: Array<{ email: string; reason: string }> = [];
    const now = new Date().toISOString();

    for (const row of parsedRows) {
      const email = row.email.trim().toLowerCase();
      if (!isValidStudentEmail(email)) {
        skipped.push({
          email: email || row.studentCode,
          reason: `Email phải có đuôi ${STUDENT_EMAIL_SUFFIX}`,
        });
        continue;
      }
      const existing = await db.findUserByEmail(email);
      if (existing) {
        skipped.push({ email, reason: "Đã tồn tại trong hệ thống" });
        continue;
      }
      const targetClassName =
        overrideClassName && overrideClassName !== "auto"
          ? overrideClassName
          : row.className;
      await db.ensureClassroomExists(targetClassName);
      await db.createUser({
        id: generateId("usr"),
        email,
        fullName: row.fullName,
        studentCode: row.studentCode,
        className: targetClassName,
        role: "student",
        passwordHash: hashPassword(DEFAULT_STUDENT_PASSWORD),
        mustChangePassword: true,
        createdAt: now,
        lastLoginAt: null,
      });
      createdCount += 1;
    }

    return NextResponse.json({
      ok: true,
      totalRows: parsedRows.length,
      createdCount,
      skippedCount: skipped.length,
      skipped: skipped.slice(0, 30),
    });
  } catch (err) {
    console.error("[POST /api/lecturer/students/upload]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Không thể xử lý tệp danh sách sinh viên.",
      },
      { status: 500 }
    );
  }
}
