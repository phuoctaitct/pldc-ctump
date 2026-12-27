import { NextResponse } from "next/server";
import { db, generateId, isAllowedForClass } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/security";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "student") {
      return NextResponse.json({ error: "Chỉ sinh viên mới được tham gia trò chơi." }, { status: 403 });
    }
    const student = await db.findUserById(session.userId);
    if (!student || student.mustChangePassword) {
      return NextResponse.json({ error: "Tài khoản chưa đủ điều kiện." }, { status: 403 });
    }

    const { id } = await context.params;
    if(id.startsWith("law-"))return NextResponse.json({error:"Vui lòng dùng phòng QR theo buổi."},{status:403});
    const game = await db.getGameById(id);
    if (!game || game.status !== "active") {
      return NextResponse.json({ error: "Phòng trò chơi không tồn tại hoặc đã kết thúc." }, { status: 404 });
    }
    if (!isAllowedForClass(game.targetClass, student.className)) {
      return NextResponse.json(
        { error: "Phòng trò chơi này chỉ dành cho lớp học khác." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const answers: Array<{
      questionId: string;
      selectedOptionIndex: number | null;
      remainingSeconds?: number;
    }> = Array.isArray(body.answers) ? body.answers : [];

    let correctCount = 0;
    let totalScore = 0;
    let streak = 0;

    const breakdown = game.questions.map((q) => {
      const ans = answers.find((a) => a.questionId === q.id);
      const isCorrect =
        ans !== undefined &&
        ans.selectedOptionIndex !== null &&
        ans.selectedOptionIndex === q.correctOptionIndex;

      if (isCorrect) {
        correctCount += 1;
        streak += 1;
        const speedBonus = Math.min(50, Math.max(0, Math.round((ans?.remainingSeconds || 0) * 3)));
        const streakBonus = Math.min(40, (streak - 1) * 15);
        totalScore += 100 + speedBonus + streakBonus;
      } else {
        streak = 0;
      }

      return {
        questionId: q.id,
        isCorrect,
        correctOptionIndex: q.correctOptionIndex,
        explanation: q.explanation || "",
      };
    });

    const totalQuestions = game.questions.length;
    const ratio = totalQuestions > 0 ? correctCount / totalQuestions : 0;
    // Quy đổi điểm thưởng chuyên cần theo tỷ lệ đúng (đạt >= 50% nhận tỉ lệ điểm thưởng, đúng >= 80% nhận trọn điểm thưởng!)
    const bonusPointsAwarded =
      ratio >= 0.8
        ? game.bonusPoints
        : ratio >= 0.5
          ? Math.round(game.bonusPoints * ratio * 100) / 100
          : 0;

    const submission = await db.upsertGameSubmission({
      id: generateId("gsub"),
      gameId: game.id,
      studentId: student.id,
      studentCode: student.studentCode,
      studentName: student.fullName,
      className: student.className,
      score: totalScore,
      correctCount,
      totalQuestions,
      bonusPointsAwarded,
      source: "self_play",
      submittedAt: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      submission,
      breakdown,
    });
  } catch (err) {
    console.error("[POST /api/games/[id]/play]", err);
    return NextResponse.json({ error: "Không thể ghi nhận kết quả trò chơi." }, { status: 500 });
  }
}
