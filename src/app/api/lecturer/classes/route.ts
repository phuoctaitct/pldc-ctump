import { NextResponse } from "next/server";
import { db, generateId } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/security";

export async function GET() {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json({ error: "Chỉ giảng viên mới được quản lý lớp học." }, { status: 403 });
    }

    const [classrooms, students, lessons, exams, games] = await Promise.all([
      db.listClassrooms(),
      db.listStudents(),
      db.listLessons(true),
      db.listExams(false),
      db.listGames(),
    ]);

    const enriched = classrooms.map((cls) => ({
      ...cls,
      studentCount: students.filter((s) => s.className === cls.name).length,
      lessonCount: lessons.filter((l) => l.targetClass === cls.name).length,
      examCount: exams.filter((e) => e.targetClass === cls.name).length,
      gameCount: games.filter((g) => g.targetClass === cls.name).length,
    }));

    return NextResponse.json({ classrooms: enriched });
  } catch (err) {
    console.error("[GET /api/lecturer/classes]", err);
    return NextResponse.json({ error: "Không thể tải danh sách lớp học." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json({ error: "Chỉ giảng viên mới được tạo lớp học." }, { status: 403 });
    }

    const body = await request.json();
    const name = String(body.name || "").trim();
    const academicYear = String(body.academicYear || "2026 - 2027").trim() || "2026 - 2027";
    const description = String(body.description || "").trim();

    if (!name || name.length < 2) {
      return NextResponse.json({ error: "Vui lòng nhập tên lớp hợp lệ (ít nhất 2 ký tự)." }, { status: 400 });
    }
    if (name.toLowerCase() === "all" || name.toLowerCase().startsWith("dm:")) {
      return NextResponse.json({ error: "Tên lớp không hợp lệ." }, { status: 400 });
    }

    const existing = await db.listClassrooms();
    if (existing.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      return NextResponse.json({ error: `Lớp "${name}" đã tồn tại trong hệ thống.` }, { status: 409 });
    }

    const created = await db.createClassroom({
      id: generateId("cls"),
      name,
      academicYear,
      description: description || `Lớp học phần Pháp luật Đại cương (${name})`,
      createdAt: new Date().toISOString(),
    });

    return NextResponse.json(
      {
        ok: true,
        classroom: created,
        message: `Đã tạo lớp mới "${created.name}" (dữ liệu hoàn toàn tách biệt với các lớp khác)!`,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[POST /api/lecturer/classes]", err);
    return NextResponse.json({ error: "Không thể tạo lớp mới." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json({ error: "Chỉ giảng viên mới được sửa lớp học." }, { status: 403 });
    }

    const body = await request.json();
    const oldName = String(body.oldName || "").trim();
    const newName = String(body.newName || oldName).trim();
    const academicYear = body.academicYear !== undefined ? String(body.academicYear).trim() : undefined;
    const description = body.description !== undefined ? String(body.description).trim() : undefined;

    if (!oldName || !newName || newName.length < 2) {
      return NextResponse.json({ error: "Tên lớp mới phải có ít nhất 2 ký tự." }, { status: 400 });
    }

    const existing = await db.listClassrooms();
    if (
      oldName.toLowerCase() !== newName.toLowerCase() &&
      existing.some((c) => c.name.toLowerCase() === newName.toLowerCase())
    ) {
      return NextResponse.json({ error: `Tên lớp "${newName}" đã tồn tại.` }, { status: 409 });
    }

    await db.renameClassroom(oldName, newName, academicYear, description);
    return NextResponse.json({
      ok: true,
      message:
        oldName === newName
          ? `Đã cập nhật thông tin lớp "${newName}".`
          : `Đã đổi tên lớp "${oldName}" thành "${newName}" và đồng bộ toàn bộ sinh viên & dữ liệu của lớp!`,
    });
  } catch (err) {
    console.error("[PATCH /api/lecturer/classes]", err);
    return NextResponse.json({ error: "Không thể cập nhật thông tin lớp." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json({ error: "Chỉ giảng viên mới được xóa lớp." }, { status: 403 });
    }

    const url = new URL(request.url);
    const name = (url.searchParams.get("name") || "").trim();
    if (!name) {
      return NextResponse.json({ error: "Thiếu tên lớp cần xóa." }, { status: 400 });
    }

    const students = await db.listStudents();
    const count = students.filter((s) => s.className === name).length;
    if (count > 0) {
      return NextResponse.json(
        {
          error: `Không thể xóa lớp "${name}" vì vẫn còn ${count} sinh viên. Vui lòng chuyển lớp hoặc xóa sinh viên trước để bảo toàn dữ liệu.`,
        },
        { status: 400 }
      );
    }

    await db.deleteClassroom(name);
    return NextResponse.json({ ok: true, message: `Đã xóa lớp trống "${name}".` });
  } catch (err) {
    console.error("[DELETE /api/lecturer/classes]", err);
    return NextResponse.json({ error: "Không thể xóa lớp học." }, { status: 500 });
  }
}
