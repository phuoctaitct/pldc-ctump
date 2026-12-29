import { NextResponse } from "next/server";
import { db, generateId } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/security";
import { pushAttendanceToGoogleSheet } from "@/lib/google-sheet";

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
    description: "Trò chơi ghế nóng Pháp luật Đại cương (Chương 2 Bài 1 & Tổng hợp) kèm 3 quyền trợ giúp.",
  },
  millionaire_team: {
    gameId: "game_builtin_millionaire_team",
    pinCode: "ALTPN6",
    title: "Ai Là Triệu Phú Đấu Nhóm — Chương 2 Bài 1 (Luật Hiến pháp)",
    description: "Thi đấu đối kháng giữa các nhóm lớp học (20 câu Chương 2 - Bài 1) và cộng điểm cho toàn bộ thành viên nhóm thắng.",
  },
  kahoot_team_bonus: {
    gameId: "game_builtin_kahoot_team",
    pinCode: "KHTEAM",
    title: "Thưởng Tổ Vô Địch — Đấu Trường Kahoot CTUMP",
    description: "Điểm thưởng cộng thêm cho toàn bộ thành viên Tổ/Nhóm chiến thắng Đấu Trường Kahoot.",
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
  justice_arena_3d: {
    gameId: "game_builtin_justice_arena_3d",
    pinCode: "DTCL3D",
    title: "Đấu Trường Công Lý 3D — Đối Kháng Pháp Luật CTUMP",
    description: "Trò chơi đối kháng 3D theo nhóm: đặt cược điểm, tranh đoạt vật phẩm và trả lời câu hỏi Pháp luật đại cương.",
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
    const seenIds = new Set<string>();
    for (const sid of targetStudentIds) {
      if (seenIds.has(sid)) continue;
      seenIds.add(sid);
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

    // Auto-sync to Google Sheet if configured
    const settings = await db.getSettings();
    let sheetSynced = false;
    if (settings.googleSheetAutoSync && settings.googleSheetWebhookUrl) {
      try {
        await pushAttendanceToGoogleSheet();
        sheetSynced = true;
      } catch (sheetErr) {
        console.warn("[POST /api/games/activity] Auto-sync Google Sheet warning:", sheetErr);
      }
    }

    const teamLabel = typeof body.teamLabel === "string" ? body.teamLabel.trim() : "";

    return NextResponse.json({
      ok: true,
      awardedCount: awarded.length,
      bonusPointsAwarded: requestedBonus,
      sheetSynced,
      message:
        actor.role === "student"
          ? `Chúc mừng! Bạn đã được cộng +${requestedBonus} điểm thưởng chuyên cần từ "${meta.title}"!`
          : teamLabel
            ? `Đã cộng +${requestedBonus} điểm thưởng chuyên cần cho toàn bộ ${awarded.length} thành viên ${teamLabel}!${sheetSynced ? " (Đã tự động đồng bộ Google Sheet)" : ""}`
            : `Đã cộng +${requestedBonus} điểm thưởng chuyên cần cho ${awarded.length} sinh viên!${sheetSynced ? " (Đã tự động đồng bộ Google Sheet)" : ""}`,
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
