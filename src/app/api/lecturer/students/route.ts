import { NextResponse } from "next/server";
import { db, generateId, toPublicUser } from "@/lib/db";
import {
  DEFAULT_STUDENT_PASSWORD,
  getSessionFromCookies,
  hashPassword,
  isValidStudentEmail,
  STUDENT_EMAIL_SUFFIX,
} from "@/lib/security";
import { buildAttendanceReport } from "@/lib/google-sheet";

export async function GET(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json(
        { error: "Truy cập bị từ chối: chỉ dành cho giảng viên." },
        { status: 403 }
      );
    }

    const url = new URL(request.url);
    const search = (url.searchParams.get("search") || "").trim().toLowerCase();
    const classFilter = url.searchParams.get("className") || "all";

    const [students, report, classrooms] = await Promise.all([
      db.listStudents(),
      buildAttendanceReport(),
      db.listClassrooms(),
    ]);

    const rowMap = new Map(report.rows.map((r) => [r.email.toLowerCase(), r]));
    const classes = Array.from(
      new Set([
        ...classrooms.map((c) => c.name),
        ...students.map((s) => s.className).filter(Boolean),
      ])
    ).sort((a, b) => a.localeCompare(b, "vi"));

    const merged = students
      .map((st) => ({
        ...st,
        attendance: rowMap.get(st.email.toLowerCase()) || null,
      }))
      .filter((st) => {
        if (classFilter !== "all" && st.className !== classFilter) return false;
        if (search) {
          const hay = `${st.fullName} ${st.email} ${st.studentCode} ${st.className}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });

    return NextResponse.json({ students: merged, classes });
  } catch (err) {
    console.error("[GET /api/lecturer/students]", err);
    return NextResponse.json({ error: "Không thể tải danh sách sinh viên." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json({ error: "Không có quyền thực hiện." }, { status: 403 });
    }

    const body = await request.json();

    // Reset password back to 123456
    if (body.action === "reset_password" && body.studentId) {
      const target = await db.findUserById(String(body.studentId));
      if (!target || target.role !== "student") {
        return NextResponse.json({ error: "Không tìm thấy sinh viên." }, { status: 404 });
      }
      await db.updateUserPassword(
        target.id,
        hashPassword(DEFAULT_STUDENT_PASSWORD),
        true
      );
      return NextResponse.json({
        ok: true,
        message: `Đã đặt lại mật khẩu mặc định (${DEFAULT_STUDENT_PASSWORD}) cho ${target.email}.`,
      });
    }

    // Bulk import or single creation
    const incoming: Array<{
      email: string;
      fullName?: string;
      studentCode?: string;
      className?: string;
    }> = Array.isArray(body.students)
      ? body.students
      : [
          {
            email: body.email,
            fullName: body.fullName,
            studentCode: body.studentCode,
            className: body.className,
          },
        ];

    const created = [];
    const skipped: Array<{ email: string; reason: string }> = [];

    for (const item of incoming) {
      const email = String(item.email || "").trim().toLowerCase();
      if (!email) continue;
      if (!isValidStudentEmail(email)) {
        skipped.push({
          email,
          reason: `Email phải có đuôi ${STUDENT_EMAIL_SUFFIX}`,
        });
        continue;
      }
      const exists = await db.findUserByEmail(email);
      if (exists) {
        skipped.push({ email, reason: "Email đã tồn tại trong hệ thống" });
        continue;
      }
      const code = String(item.studentCode || email.split("@")[0]).trim().toUpperCase();
      const fullName = String(item.fullName || `Sinh viên ${code}`).trim();
      const className = String(item.className || "CTUMP").trim();
      await db.ensureClassroomExists(className);
      const user = await db.createUser({
        id: generateId("usr"),
        email,
        fullName,
        studentCode: code,
        className,
        role: "student",
        passwordHash: hashPassword(DEFAULT_STUDENT_PASSWORD),
        mustChangePassword: true,
        createdAt: new Date().toISOString(),
        lastLoginAt: null,
      });
      created.push(toPublicUser(user));
    }

    return NextResponse.json({
      ok: true,
      createdCount: created.length,
      skippedCount: skipped.length,
      created,
      skipped,
    });
  } catch (err) {
    console.error("[POST /api/lecturer/students]", err);
    return NextResponse.json({ error: "Không thể thêm sinh viên." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json({ error: "Không có quyền chỉnh sửa." }, { status: 403 });
    }

    const body = await request.json();
    const studentId = String(body.studentId || body.id || "").trim();
    if (!studentId) {
      return NextResponse.json({ error: "Thiếu mã sinh viên cần chỉnh sửa." }, { status: 400 });
    }

    const target = await db.findUserById(studentId);
    if (!target || target.role !== "student") {
      return NextResponse.json({ error: "Không tìm thấy sinh viên." }, { status: 404 });
    }

    const fullName =
      body.fullName !== undefined ? String(body.fullName).trim() : target.fullName;
    const className =
      body.className !== undefined ? String(body.className).trim() : target.className;
    const studentCode =
      body.studentCode !== undefined
        ? String(body.studentCode).trim().toUpperCase()
        : target.studentCode;
    const email =
      body.email !== undefined ? String(body.email).trim().toLowerCase() : target.email;

    if (!fullName || fullName.length < 2) {
      return NextResponse.json({ error: "Họ và tên sinh viên không được để trống." }, { status: 400 });
    }
    if (!className) {
      return NextResponse.json({ error: "Vui lòng chọn hoặc nhập tên lớp học." }, { status: 400 });
    }
    if (!isValidStudentEmail(email)) {
      return NextResponse.json(
        { error: `Email sinh viên phải có đuôi ${STUDENT_EMAIL_SUFFIX}.` },
        { status: 400 }
      );
    }

    if (email !== target.email.toLowerCase()) {
      const duplicate = await db.findUserByEmail(email);
      if (duplicate && duplicate.id !== target.id) {
        return NextResponse.json(
          { error: `Email "${email}" đã thuộc về một tài khoản khác.` },
          { status: 409 }
        );
      }
    }

    let passwordHash: string | undefined;
    let mustChangePassword: boolean | undefined;
    const newPassword =
      body.newPassword !== undefined ? String(body.newPassword).trim() : "";

    if (newPassword) {
      if (newPassword.length < 6) {
        return NextResponse.json(
          { error: "Mật khẩu mới phải có ít nhất 6 ký tự." },
          { status: 400 }
        );
      }
      passwordHash = hashPassword(newPassword);
      mustChangePassword =
        body.mustChangePassword !== undefined
          ? Boolean(body.mustChangePassword)
          : newPassword === DEFAULT_STUDENT_PASSWORD;
    } else if (body.mustChangePassword !== undefined) {
      mustChangePassword = Boolean(body.mustChangePassword);
    }

    const updated = await db.updateStudent(studentId, {
      fullName,
      className,
      studentCode,
      email,
      passwordHash,
      mustChangePassword,
    });

    if (!updated) {
      return NextResponse.json({ error: "Không thể cập nhật sinh viên." }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      student: toPublicUser(updated),
      message: newPassword
        ? `Đã cập nhật thông tin & mã hóa mật khẩu mới (scrypt) cho ${updated.fullName} (${updated.className}).`
        : `Đã cập nhật thông tin sinh viên ${updated.fullName} (${updated.className}).`,
    });
  } catch (err) {
    console.error("[PATCH /api/lecturer/students]", err);
    return NextResponse.json({ error: "Không thể chỉnh sửa thông tin sinh viên." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json({ error: "Không có quyền xóa." }, { status: 403 });
    }
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Thiếu mã sinh viên cần xóa." }, { status: 400 });
    }
    await db.deleteStudent(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/lecturer/students]", err);
    return NextResponse.json({ error: "Không thể xóa sinh viên." }, { status: 500 });
  }
}
