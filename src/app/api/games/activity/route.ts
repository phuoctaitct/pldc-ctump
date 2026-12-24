import { NextResponse } from "next/server";
import { db, generateId } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/security";

const ACTIVITY_META = {
  treasure_3d: {
    gameId: "game_builtin_treasure3d",
    pinCode: "MMCL3D",
    title: "Truy Tìm Kho Báu 3D — Mật Mã Công Lý CTUMP",
    description: "Trò chơi truy tìm kho báu 3D sân trường CTUMP giải mã vật chứng pháp lý.",
  },
  millionaire: {
    gameId: "game_builtin_millionaire",
    pinCode: "ALTP10",
    title: "Ai Là Triệu Phú Pháp Lý CTUMP",
    description: "Trò chơi ghế nóng 10 mốc câu hỏi Pháp luật Đại cương kèm 3 quyền trợ giúp.",
  },
  mock_trial_3d: {
    gameId: "game_builtin_mocktrial3d",
    pinCode: "PTHD3D",
    title: "Phiên Tòa Học Đường 3D — Trước Vành Móng Ngựa",
    description: "Giả lập phòng xử án dân sự 3D tranh luận quyền hình ảnh & thù lao (Điều 32 BLDS 2015).",
  },
  doctor_24h_3d: {
    gameId: "game_builtin_doctor24h3d",
    pinCode: "BS24H3D",
    title: "24 Giờ Làm Bác Sĩ 3D — Ca Trực Bệnh Viện CTUMP",
    description: "Giả lập 24 giờ trực lâm sàng trong bệnh viện 3D xử lý tình huống y đức & pháp luật y tế.",
  },
} as const;

type ActivityKey = keyof typeof ACTIVITY_META;

export async function POST(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }
    const actor = await db.findUserById(session.userId);
    if (!actor || actor.mustChangePassword) {
      return NextResponse.json({ error: "Tài khoản chưa đủ điều kiện." }, { status: 403 });
    }

    const body = await request.json();
    const rawKey = String(body.activityKey || "treasure_3d");
    const activityKey: ActivityKey =
      rawKey in ACTIVITY_META ? (rawKey as ActivityKey) : "treasure_3d";
    const meta = ACTIVITY_META[activityKey];

    const score = Math.max(0, Number(body.score || 0));
    const correctCount = Math.max(0, Number(body.correctCount || 0));
    const totalQuestions = Math.max(1, Number(body.totalQuestions || 4));
    const requestedBonus = Math.max(0, Math.min(3, Number(body.bonusPoints || 1)));

    let builtinGame = await db.getGameById(meta.gameId);
    if (!builtinGame) {
      const now = new Date().toISOString();
      builtinGame = await db.createGame({
        id: meta.gameId,
        pinCode: meta.pinCode,
        title: meta.title,
        description: meta.description,
        mode: "live_quiz",
        targetClass: "all",
        status: "active",
        bonusPoints: 1.0,
        timePerQuestionSeconds: 90,
        questions: [],
        pickedStudentIds: [],
        createdBy: "usr_lecturer_01",
        createdAt: now,
        updatedAt: now,
      });
    }

    let targetStudentIds: string[] = [];
    if (actor.role === "student") {
      targetStudentIds = [actor.id];
    } else if (actor.role === "lecturer") {
      if (Array.isArray(body.studentIds)) {
        targetStudentIds = body.studentIds.map(String).filter(Boolean);
      } else if (body.studentId) {
        targetStudentIds = [String(body.studentId)];
      }
    }

    if (targetStudentIds.length === 0) {
      return NextResponse.json(
        { error: "Vui lòng chọn ít nhất 1 sinh viên để cộng điểm thưởng chuyên cần." },
        { status: 400 }
      );
    }

    const awarded = [];
    for (const sid of targetStudentIds) {
      const st = await db.findUserById(sid);
      if (!st || st.role !== "student") continue;
      const sub = await db.upsertGameSubmission({
        id: generateId("gsub"),
        gameId: meta.gameId,
        studentId: st.id,
        studentCode: st.studentCode,
        studentName: st.fullName,
        className: st.className,
        score,
        correctCount,
        totalQuestions,
        bonusPointsAwarded: requestedBonus,
        source: actor.role === "lecturer" ? "lecturer_award" : "self_play",
        submittedAt: new Date().toISOString(),
      });
      awarded.push(sub);
    }

    return NextResponse.json({
      ok: true,
      awardedCount: awarded.length,
      bonusPointsAwarded: requestedBonus,
      message:
        actor.role === "student"
          ? `Chúc mừng! Bạn đã được cộng +${requestedBonus} điểm thưởng chuyên cần từ "${meta.title}"!`
          : `Đã cộng +${requestedBonus} điểm thưởng chuyên cần cho ${awarded.length} sinh viên!`,
      submissions: awarded,
    });
  } catch (err) {
    console.error("[POST /api/games/activity]", err);
    return NextResponse.json(
      { error: "Không thể lưu điểm thưởng trò chơi." },
      { status: 500 }
    );
  }
}
