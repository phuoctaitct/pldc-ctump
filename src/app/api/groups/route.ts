import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/security";
import type { ClassGroupConfig, ClassGroupMember, ClassGroupSummary, PublicUser } from "@/lib/types";

interface CohortOption {
  name: string;
  label: string;
  memberClasses: string[];
  studentCount: number;
}

function buildCohortOptions(
  allStudents: PublicUser[],
  configs: ClassGroupConfig[]
): CohortOption[] {
  const rawClasses = Array.from(
    new Set(allStudents.map((s) => s.className).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, "vi"));

  const mergedSubClasses = new Set<string>();
  const options: CohortOption[] = [];

  // 1. Add merged large cohorts first (e.g. "245311A" = KTYS K50 + PHCN K52 + TL K52)
  for (const cfg of configs) {
    const members = (cfg.memberClasses || []).filter(Boolean);
    if (members.length > 1) {
      const memberLowers = new Set(members.map((m) => m.toLowerCase()));
      const cnt = allStudents.filter((s) => memberLowers.has(s.className.toLowerCase())).length;
      if (cnt > 0 || cfg.className.toLowerCase() === "245311a") {
        members.forEach((m) => mergedSubClasses.add(m.toLowerCase()));
        options.push({
          name: cfg.className,
          label: `${cfg.className} (Gộp: ${members.join(" + ")})`,
          memberClasses: members,
          studentCount: cnt,
        });
      }
    }
  }

  // 2. Add any standalone classes not belonging to any merged cohort (future classes stay isolated!)
  for (const cls of rawClasses) {
    if (mergedSubClasses.has(cls.toLowerCase())) continue;
    const cnt = allStudents.filter((s) => s.className.toLowerCase() === cls.toLowerCase()).length;
    options.push({
      name: cls,
      label: cls,
      memberClasses: [cls],
      studentCount: cnt,
    });
  }

  return options;
}

function buildClassGroupsPayload(
  cohortName: string,
  memberClasses: string[],
  groupCount: number,
  locked: boolean,
  cohortStudents: PublicUser[],
  viewerRole: "student" | "lecturer",
  viewerUser: PublicUser
) {
  const groups: ClassGroupSummary[] = [];

  for (let num = 1; num <= groupCount; num++) {
    const rawMembers = cohortStudents
      .filter((s) => s.groupNumber === num)
      .sort(
        (a, b) =>
          a.className.localeCompare(b.className, "vi") ||
          a.studentCode.localeCompare(b.studentCode)
      );

    // Tally leader nominations strictly from members currently inside this group
    const memberIds = new Set(rawMembers.map((m) => m.id));
    const voteCounts = new Map<string, number>();
    for (const m of rawMembers) {
      if (m.leaderNomineeId && memberIds.has(m.leaderNomineeId)) {
        voteCounts.set(m.leaderNomineeId, (voteCounts.get(m.leaderNomineeId) || 0) + 1);
      }
    }

    const officialLeader = rawMembers.find((m) => m.isGroupLeader) || null;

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
          className: m.className,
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
      ? cohortStudents
          .filter((s) => !s.groupNumber || s.groupNumber < 1 || s.groupNumber > groupCount)
          .sort(
            (a, b) =>
              a.className.localeCompare(b.className, "vi") ||
              a.studentCode.localeCompare(b.studentCode)
          )
          .map((s) => ({
            id: s.id,
            fullName: s.fullName,
            studentCode: s.studentCode,
            className: s.className,
            email: s.email,
          }))
      : undefined;

  return {
    className: cohortName,
    memberClasses,
    groupCount,
    locked,
    totalStudents: cohortStudents.length,
    assignedCount: cohortStudents.filter(
      (s) => s.groupNumber && s.groupNumber >= 1 && s.groupNumber <= groupCount
    ).length,
    ...(viewerRole === "student"
      ? {
          myClassName: viewerUser.className,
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
 * - Student: Automatically resolves to their large course cohort (e.g., KTYS K50 / PHCN K52 / TL K52 -> 245311A).
 *   Students in the same large cohort share groups together, while any future separate course class stays isolated!
 * - Lecturer: Returns unified cohorts (245311A first) + full member rosters + unassigned list.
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

  const [allStudents, allConfigs] = await Promise.all([
    db.listStudents(),
    db.listClassGroupConfigs(),
  ]);

  const rawClasses = Array.from(
    new Set(allStudents.map((s) => s.className).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, "vi"));
  const cohortOptions = buildCohortOptions(allStudents, allConfigs);

  let cohort: ClassGroupConfig & { memberClasses: string[] };
  if (viewer.role === "student") {
    // STRICT COHORT ISOLATION: Students can ONLY see their own cohort (e.g. 245311A for KTYS K50/PHCN K52/TL K52)
    cohort = await db.resolveGroupCohort(viewer.className);
  } else {
    const targetName =
      requestedClass && requestedClass !== "all"
        ? requestedClass
        : cohortOptions[0]?.name || "245311A";
    cohort = await db.resolveGroupCohort(targetName);
  }

  const memberLowers = new Set(cohort.memberClasses.map((m) => m.toLowerCase()));
  const cohortStudents = allStudents.filter((s) => memberLowers.has(s.className.toLowerCase()));

  const payload = buildClassGroupsPayload(
    cohort.className,
    cohort.memberClasses,
    cohort.groupCount,
    cohort.locked,
    cohortStudents,
    viewer.role,
    viewer
  );

  return NextResponse.json({
    ...payload,
    ...(viewer.role === "lecturer"
      ? {
          classes: cohortOptions.map((o) => o.name),
          cohortOptions,
          rawClasses,
        }
      : {}),
  });
}

/**
 * POST /api/groups (Student self-service actions)
 * - action: "join" { groupNumber: 1..groupCount } -> Join exactly 1 group in own large cohort (e.g. 245311A)
 * - action: "nominate_leader" { nomineeId: string } -> Propose a teammate (from any sub-class in same group!) as Nhóm trưởng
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
  const cohort = await db.resolveGroupCohort(student.className);
  const memberLowers = new Set(cohort.memberClasses.map((m) => m.toLowerCase()));

  if (action === "join") {
    if (cohort.locked) {
      return NextResponse.json(
        {
          error:
            "Giảng viên đã khóa danh sách nhóm của lớp học phần. Vui lòng liên hệ giảng viên nếu cần thay đổi.",
        },
        { status: 403 }
      );
    }
    const groupNumber = Number(body.groupNumber);
    if (!Number.isInteger(groupNumber) || groupNumber < 1 || groupNumber > cohort.groupCount) {
      return NextResponse.json(
        { error: `Vui lòng chọn nhóm hợp lệ từ Nhóm 1 đến Nhóm ${cohort.groupCount}.` },
        { status: 400 }
      );
    }

    const updated = await db.setStudentGroup(student.id, groupNumber);
    const allStudents = await db.listStudents();
    const cohortStudents = allStudents.filter((s) => memberLowers.has(s.className.toLowerCase()));

    return NextResponse.json({
      ok: true,
      message: `Bạn đã đăng ký vào Nhóm ${groupNumber} (Lớp học phần ${cohort.className}). Mỗi sinh viên chỉ thuộc 1 nhóm duy nhất.`,
      data: buildClassGroupsPayload(
        cohort.className,
        cohort.memberClasses,
        cohort.groupCount,
        cohort.locked,
        cohortStudents,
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
      !memberLowers.has(nominee.className.toLowerCase()) ||
      nominee.groupNumber !== student.groupNumber
    ) {
      return NextResponse.json(
        { error: "Chỉ có thể đề xuất thành viên đang ở cùng nhóm với bạn làm Nhóm trưởng." },
        { status: 400 }
      );
    }

    const updated = await db.nominateGroupLeader(student.id, nominee.id);
    const allStudents = await db.listStudents();
    const cohortStudents = allStudents.filter((s) => memberLowers.has(s.className.toLowerCase()));

    return NextResponse.json({
      ok: true,
      message: `Đã ghi nhận đề xuất "${nominee.fullName}" làm Nhóm trưởng Nhóm ${student.groupNumber}!`,
      data: buildClassGroupsPayload(
        cohort.className,
        cohort.memberClasses,
        cohort.groupCount,
        cohort.locked,
        cohortStudents,
        "student",
        updated || student
      ),
    });
  }

  return NextResponse.json({ error: "Thao tác không hợp lệ." }, { status: 400 });
}

/**
 * PUT /api/groups (Lecturer management actions)
 * - action: "config" { className, groupCount, locked, memberClasses? }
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
    const memberClasses = Array.isArray(body.memberClasses)
      ? body.memberClasses.map((x: unknown) => String(x || "").trim()).filter(Boolean)
      : undefined;
    const saved = await db.upsertClassGroupConfig(className, groupCount, locked, memberClasses);
    const subLabel =
      saved.memberClasses.length > 1 ? ` (gộp ${saved.memberClasses.join(" + ")})` : "";
    message = `Đã cập nhật lớp ${saved.className}${subLabel}: ${groupCount} nhóm (${locked ? "Đã khóa đổi nhóm" : "Đang mở cho sinh viên chọn nhóm"}).`;
  } else if (action === "set_leader") {
    const groupNumber = Number(body.groupNumber);
    const studentId = body.studentId ? String(body.studentId) : null;
    const cohort = await db.resolveGroupCohort(className);
    const memberLowers = new Set(cohort.memberClasses.map((m) => m.toLowerCase()));
    if (!Number.isInteger(groupNumber) || groupNumber < 1 || groupNumber > 12) {
      return NextResponse.json({ error: "Số nhóm không hợp lệ." }, { status: 400 });
    }
    if (studentId) {
      const target = await db.findUserById(studentId);
      if (
        !target ||
        !memberLowers.has(target.className.toLowerCase()) ||
        target.groupNumber !== groupNumber
      ) {
        return NextResponse.json(
          { error: "Sinh viên này không thuộc nhóm được chọn." },
          { status: 400 }
        );
      }
      await db.setOfficialGroupLeader(cohort.className, groupNumber, studentId);
      message = `Đã xác nhận ${target.fullName} (${target.className}) làm Nhóm trưởng chính thức của Nhóm ${groupNumber}!`;
    } else {
      await db.setOfficialGroupLeader(cohort.className, groupNumber, null);
      message = `Đã bỏ chỉ định Nhóm trưởng chính thức của Nhóm ${groupNumber}.`;
    }
  } else if (action === "assign_student") {
    const studentId = String(body.studentId || "").trim();
    const rawGroup = body.groupNumber;
    const groupNumber =
      rawGroup === null || rawGroup === "" || rawGroup === undefined ? null : Number(rawGroup);
    const cohort = await db.resolveGroupCohort(className);
    if (
      groupNumber !== null &&
      (!Number.isInteger(groupNumber) || groupNumber < 1 || groupNumber > cohort.groupCount)
    ) {
      return NextResponse.json(
        { error: `Số nhóm phải từ 1 đến ${cohort.groupCount}.` },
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
        ? `Đã xếp ${target.fullName} (${target.className}) vào Nhóm ${groupNumber} — ${cohort.className}.`
        : `Đã gỡ ${target.fullName} khỏi nhóm.`;
  } else {
    return NextResponse.json({ error: "Thao tác không hợp lệ." }, { status: 400 });
  }

  const [allStudents, allConfigs, cohort] = await Promise.all([
    db.listStudents(),
    db.listClassGroupConfigs(),
    db.resolveGroupCohort(className),
  ]);
  const memberLowers = new Set(cohort.memberClasses.map((m) => m.toLowerCase()));
  const cohortStudents = allStudents.filter((s) => memberLowers.has(s.className.toLowerCase()));
  const cohortOptions = buildCohortOptions(allStudents, allConfigs);
  const rawClasses = Array.from(
    new Set(allStudents.map((s) => s.className).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, "vi"));

  return NextResponse.json({
    ok: true,
    message,
    data: {
      ...buildClassGroupsPayload(
        cohort.className,
        cohort.memberClasses,
        cohort.groupCount,
        cohort.locked,
        cohortStudents,
        "lecturer",
        lecturer
      ),
      classes: cohortOptions.map((o) => o.name),
      cohortOptions,
      rawClasses,
    },
  });
}
