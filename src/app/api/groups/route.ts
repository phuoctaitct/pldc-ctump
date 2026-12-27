import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/security";
import type { ClassGroupMember, ClassGroupSummary, PublicUser } from "@/lib/types";

function buildClassGroupsPayload(
  className: string,
  groupCount: number,
  locked: boolean,
  allClassStudents: PublicUser[],
  viewerRole: "student" | "lecturer",
  viewerUser: PublicUser
) {
  const groups: ClassGroupSummary[] = [];

  for (let num = 1; num <= groupCount; num++) {
    const rawMembers = allClassStudents
      .filter((s) => s.groupNumber === num)
      .sort((a, b) => a.studentCode.localeCompare(b.studentCode));

    // Tally leader nominations strictly from members currently inside this group
    const memberIds = new Set(rawMembers.map((m) => m.id));
    const voteCounts = new Map<string, number>();
    for (const m of rawMembers) {
      if (m.leaderNomineeId && memberIds.has(m.leaderNomineeId)) {
        voteCounts.set(m.leaderNomineeId, (voteCounts.get(m.leaderNomineeId) || 0) + 1);
      }
    }

    const officialLeader = rawMembers.find((m) => m.isGroupLeader) || null;

    // Pick highest-voted nominee (ties broken by studentCode ascending)
    let proposedLeader: PublicUser | null = null;
    let proposedVotes = 0;
    for (const m of rawMembers) {
      const votes = voteCounts.get(m.id) || 0;
      if (votes > proposedVotes) {
        proposedVotes = votes;
        proposedLeader = m;
      }
    }

    const isViewerGroup = viewerRole === "student" && viewerUser.groupNumber === num;
    const includeMembers = viewerRole === "lecturer" || isViewerGroup;

    const members: ClassGroupMember[] | undefined = includeMembers
      ? rawMembers.map((m) => ({
          id: m.id,
          fullName: m.fullName,
          studentCode: m.studentCode,
          ...(viewerRole === "lecturer" ? { email: m.email } : {}),
          isGroupLeader: Boolean(m.isGroupLeader),
          ...(viewerRole === "lecturer" || m.id === viewerUser.id
            ? { leaderNomineeId: m.leaderNomineeId || null }
            : {}),
          nominationVotes: voteCounts.get(m.id) || 0,
        }))
      : undefined;

    groups.push({
      groupNumber: num,
      memberCount: rawMembers.length,
      officialLeaderId: officialLeader?.id || null,
      officialLeaderName: officialLeader?.fullName || null,
      proposedLeaderId: proposedLeader?.id || null,
      proposedLeaderName: proposedLeader?.fullName || null,
      proposedVotes,
      ...(members ? { members } : {}),
    });
  }

  const unassigned =
    viewerRole === "lecturer"
      ? allClassStudents
          .filter((s) => !s.groupNumber || s.groupNumber < 1 || s.groupNumber > groupCount)
          .sort((a, b) => a.studentCode.localeCompare(b.studentCode))
          .map((s) => ({
            id: s.id,
            fullName: s.fullName,
            studentCode: s.studentCode,
            email: s.email,
          }))
      : undefined;

  return {
    className,
    groupCount,
    locked,
    totalStudents: allClassStudents.length,
    assignedCount: allClassStudents.filter(
      (s) => s.groupNumber && s.groupNumber >= 1 && s.groupNumber <= groupCount
    ).length,
    ...(viewerRole === "student"
      ? {
          myGroupNumber: viewerUser.groupNumber ?? null,
          myIsGroupLeader: Boolean(viewerUser.isGroupLeader),
          myLeaderNomineeId: viewerUser.leaderNomineeId ?? null,
        }
      : {}),
    groups,
    ...(unassigned ? { unassigned } : {}),
  };
}

/**
 * GET /api/groups?className=...
 * - Student: Strictly isolated to own className. Shows group counts + leader names;
 *   only reveals teammate list inside their OWN joined group (zero grades/emails).
 * - Lecturer: Full roster per group + unassigned students + configuration for selected class.
 */
export async function GET(req: Request) {
  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }

  const viewer = await db.findUserById(session.userId);
  if (!viewer) {
    return NextResponse.json({ error: "Tài khoản không tồn tại." }, { status: 401 });
  }

  const url = new URL(req.url);
  const requestedClass = String(url.searchParams.get("className") || "").trim();

  const allStudents = await db.listStudents();
  const availableClasses = Array.from(
    new Set(allStudents.map((s) => s.className).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, "vi"));

  let targetClass: string;
  if (viewer.role === "student") {
    // STRICT CLASS ISOLATION: Students can NEVER inspect another class's groups!
    targetClass = viewer.className;
  } else {
    targetClass =
      requestedClass && requestedClass !== "all"
        ? requestedClass
        : availableClasses[0] || "KTYS K50";
  }

  const config = await db.getClassGroupConfig(targetClass);
  const classStudents = allStudents.filter(
    (s) => s.className.toLowerCase() === targetClass.toLowerCase()
  );

  const payload = buildClassGroupsPayload(
    targetClass,
    config.groupCount,
    config.locked,
    classStudents,
    viewer.role,
    viewer
  );

  return NextResponse.json({
    ...payload,
    ...(viewer.role === "lecturer" ? { classes: availableClasses } : {}),
  });
}

/**
 * POST /api/groups (Student self-service actions)
 * - action: "join" { groupNumber: 1..groupCount } -> Join exactly 1 group in own class
 * - action: "nominate_leader" { nomineeId: string } -> Propose a teammate (or self) as Nhóm trưởng
 */
export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session || session.role !== "student") {
    return NextResponse.json(
      { error: "Chỉ sinh viên mới có thể thực hiện chọn nhóm hoặc đề xuất nhóm trưởng." },
      { status: 403 }
    );
  }

  const student = await db.findUserById(session.userId);
  if (!student || student.role !== "student") {
    return NextResponse.json({ error: "Không tìm thấy tài khoản sinh viên." }, { status: 404 });
  }

  const body = await req.json();
  const action = String(body.action || "");
  const config = await db.getClassGroupConfig(student.className);

  if (action === "join") {
    if (config.locked) {
      return NextResponse.json(
        { error: "Giảng viên đã khóa danh sách nhóm của lớp. Vui lòng liên hệ giảng viên nếu cần thay đổi." },
        { status: 403 }
      );
    }
    const groupNumber = Number(body.groupNumber);
    if (!Number.isInteger(groupNumber) || groupNumber < 1 || groupNumber > config.groupCount) {
      return NextResponse.json(
        { error: `Vui lòng chọn nhóm hợp lệ từ Nhóm 1 đến Nhóm ${config.groupCount}.` },
        { status: 400 }
      );
    }

    const updated = await db.setStudentGroup(student.id, groupNumber);
    const allStudents = await db.listStudents();
    const classStudents = allStudents.filter(
      (s) => s.className.toLowerCase() === student.className.toLowerCase()
    );

    return NextResponse.json({
      ok: true,
      message: `Bạn đã đăng ký vào Nhóm ${groupNumber} (${student.className}). Mỗi sinh viên chỉ thuộc 1 nhóm duy nhất.`,
      data: buildClassGroupsPayload(
        student.className,
        config.groupCount,
        config.locked,
        classStudents,
        "student",
        updated || student
      ),
    });
  }

  if (action === "nominate_leader") {
    if (!student.groupNumber) {
      return NextResponse.json(
        { error: "Bạn cần chọn nhóm trước khi đề xuất Nhóm trưởng." },
        { status: 400 }
      );
    }

    const nomineeId = String(body.nomineeId || "").trim();
    if (!nomineeId) {
      return NextResponse.json({ error: "Thiếu thành viên được đề xuất." }, { status: 400 });
    }

    const nominee = await db.findUserById(nomineeId);
    if (
      !nominee ||
      nominee.role !== "student" ||
      nominee.className.toLowerCase() !== student.className.toLowerCase() ||
      nominee.groupNumber !== student.groupNumber
    ) {
      return NextResponse.json(
        { error: "Chỉ có thể đề xuất thành viên đang ở cùng nhóm với bạn làm Nhóm trưởng." },
        { status: 400 }
      );
    }

    const updated = await db.nominateGroupLeader(student.id, nominee.id);
    const allStudents = await db.listStudents();
    const classStudents = allStudents.filter(
      (s) => s.className.toLowerCase() === student.className.toLowerCase()
    );

    return NextResponse.json({
      ok: true,
      message: `Đã ghi nhận đề xuất "${nominee.fullName}" làm Nhóm trưởng Nhóm ${student.groupNumber}!`,
      data: buildClassGroupsPayload(
        student.className,
        config.groupCount,
        config.locked,
        classStudents,
        "student",
        updated || student
      ),
    });
  }

  return NextResponse.json({ error: "Thao tác không hợp lệ." }, { status: 400 });
}

/**
 * PUT /api/groups (Lecturer management actions)
 * - action: "config" { className, groupCount, locked }
 * - action: "set_leader" { className, groupNumber, studentId | null }
 * - action: "assign_student" { className, studentId, groupNumber | null }
 */
export async function PUT(req: Request) {
  const session = await getSessionFromCookies();
  if (!session || session.role !== "lecturer") {
    return NextResponse.json({ error: "Chỉ giảng viên được phép quản lý nhóm." }, { status: 403 });
  }

  const lecturer = await db.findUserById(session.userId);
  if (!lecturer) {
    return NextResponse.json({ error: "Tài khoản giảng viên không tồn tại." }, { status: 401 });
  }

  const body = await req.json();
  const action = String(body.action || "");
  const className = String(body.className || "").trim();

  if (!className) {
    return NextResponse.json({ error: "Vui lòng chọn lớp học." }, { status: 400 });
  }

  let message = "Đã cập nhật cấu hình nhóm.";

  if (action === "config") {
    const groupCount = Math.max(2, Math.min(12, Math.floor(Number(body.groupCount) || 6)));
    const locked = Boolean(body.locked);
    await db.upsertClassGroupConfig(className, groupCount, locked);
    message = `Đã cập nhật lớp ${className}: ${groupCount} nhóm (${locked ? "Đã khóa đổi nhóm" : "Đang mở cho sinh viên chọn nhóm"}).`;
  } else if (action === "set_leader") {
    const groupNumber = Number(body.groupNumber);
    const studentId = body.studentId ? String(body.studentId) : null;
    if (!Number.isInteger(groupNumber) || groupNumber < 1 || groupNumber > 12) {
      return NextResponse.json({ error: "Số nhóm không hợp lệ." }, { status: 400 });
    }
    if (studentId) {
      const target = await db.findUserById(studentId);
      if (
        !target ||
        target.className.toLowerCase() !== className.toLowerCase() ||
        target.groupNumber !== groupNumber
      ) {
        return NextResponse.json(
          { error: "Sinh viên này không thuộc nhóm được chọn." },
          { status: 400 }
        );
      }
      await db.setOfficialGroupLeader(className, groupNumber, studentId);
      message = `Đã xác nhận ${target.fullName} làm Nhóm trưởng chính thức của Nhóm ${groupNumber}!`;
    } else {
      await db.setOfficialGroupLeader(className, groupNumber, null);
      message = `Đã bỏ chỉ định Nhóm trưởng chính thức của Nhóm ${groupNumber}.`;
    }
  } else if (action === "assign_student") {
    const studentId = String(body.studentId || "").trim();
    const rawGroup = body.groupNumber;
    const groupNumber =
      rawGroup === null || rawGroup === "" || rawGroup === undefined ? null : Number(rawGroup);
    const config = await db.getClassGroupConfig(className);
    if (
      groupNumber !== null &&
      (!Number.isInteger(groupNumber) || groupNumber < 1 || groupNumber > config.groupCount)
    ) {
      return NextResponse.json(
        { error: `Số nhóm phải từ 1 đến ${config.groupCount}.` },
        { status: 400 }
      );
    }
    const target = await db.findUserById(studentId);
    if (!target || target.role !== "student") {
      return NextResponse.json({ error: "Không tìm thấy sinh viên." }, { status: 404 });
    }
    await db.setStudentGroup(studentId, groupNumber);
    message =
      groupNumber !== null
        ? `Đã xếp ${target.fullName} vào Nhóm ${groupNumber}.`
        : `Đã gỡ ${target.fullName} khỏi nhóm.`;
  } else {
    return NextResponse.json({ error: "Thao tác không hợp lệ." }, { status: 400 });
  }

  const config = await db.getClassGroupConfig(className);
  const allStudents = await db.listStudents();
  const classStudents = allStudents.filter(
    (s) => s.className.toLowerCase() === className.toLowerCase()
  );

  return NextResponse.json({
    ok: true,
    message,
    data: buildClassGroupsPayload(
      className,
      config.groupCount,
      config.locked,
      classStudents,
      "lecturer",
      lecturer
    ),
  });
}
