import { NextResponse } from "next/server";
import { db, generateId } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/security";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json({ error: "Chỉ giảng viên được phép điều khiển trò chơi." }, { status: 403 });
    }
    const { id } = await context.params;
    if(id.startsWith("law-"))return NextResponse.json({error:"Vui lòng dùng phòng QR theo buổi."},{status:403});
  if(id.startsWith("law-"))return NextResponse.json({error:"Điểm phòng học được bảo lưu."},{status:403});
    const game = await db.getGameById(id);
    if (!game) {
      return NextResponse.json({ error: "Không tìm thấy trò chơi." }, { status: 404 });
    }

    const body = await request.json();

    // Award attendance bonus directly to a student picked in Offline Lucky Wheel
    if (body.action === "award_student" && body.studentId) {
      const student = await db.findUserById(String(body.studentId));
      if (!student || student.role !== "student") {
        return NextResponse.json({ error: "Không tìm thấy sinh viên." }, { status: 404 });
      }
      const awardedPoints = Math.max(0, Number(body.bonusPoints ?? game.bonusPoints));
      const isCorrect = Boolean(body.isCorrect);

      const pickedSet = Array.from(new Set([...game.pickedStudentIds, student.id]));
      await db.updateGame({
        ...game,
        pickedStudentIds: pickedSet,
        updatedAt: new Date().toISOString(),
      });

      const sub = await db.upsertGameSubmission({
        id: generateId("gsub"),
        gameId: game.id,
        studentId: student.id,
        studentCode: student.studentCode,
        studentName: student.fullName,
        className: student.className,
        score: isCorrect ? 100 : 20,
        correctCount: isCorrect ? 1 : 0,
        totalQuestions: 1,
        bonusPointsAwarded: isCorrect ? awardedPoints : 0,
        source: "lecturer_award",
        submittedAt: new Date().toISOString(),
      });

      return NextResponse.json({
        ok: true,
        message: isCorrect
          ? `Đã cộng +${awardedPoints} điểm thưởng chuyên cần cho ${student.fullName} (${student.studentCode})!`
          : `Đã ghi nhận lượt gọi tên của ${student.fullName} (chưa cộng điểm thưởng).`,
        submission: sub,
      });
    }

    // Batch award multiple picked students (1..10 per round)
    if (body.action === "award_batch" && Array.isArray(body.studentIds)) {
      const ids: string[] = body.studentIds.map(String);
      const awardedPoints = Math.max(0, Number(body.bonusPoints ?? game.bonusPoints));
      const isCorrect = Boolean(body.isCorrect);

      const newPickedIds = new Set(game.pickedStudentIds);
      let count = 0;

      for (const sid of ids) {
        const student = await db.findUserById(sid);
        if (!student || student.role !== "student") continue;
        newPickedIds.add(student.id);
        await db.upsertGameSubmission({
          id: generateId("gsub"),
          gameId: game.id,
          studentId: student.id,
          studentCode: student.studentCode,
          studentName: student.fullName,
          className: student.className,
          score: isCorrect ? 100 : 20,
          correctCount: isCorrect ? 1 : 0,
          totalQuestions: 1,
          bonusPointsAwarded: isCorrect ? awardedPoints : 0,
          source: "lecturer_award",
          submittedAt: new Date().toISOString(),
        });
        count += 1;
      }

      await db.updateGame({
        ...game,
        pickedStudentIds: Array.from(newPickedIds),
        updatedAt: new Date().toISOString(),
      });

      return NextResponse.json({
        ok: true,
        count,
        message: isCorrect
          ? `Đã cộng +${awardedPoints} điểm thưởng chuyên cần cho ${count} sinh viên!`
          : `Đã ghi nhận lượt gọi tên của ${count} sinh viên.`,
      });
    }

    if (body.action === "reset_wheel") {
      const updated = await db.updateGame({
        ...game,
        pickedStudentIds: [],
        updatedAt: new Date().toISOString(),
      });
      return NextResponse.json({ ok: true, game: updated });
    }

    const updated = await db.updateGame({
      ...game,
      status: body.status === "finished" ? "finished" : body.status === "active" ? "active" : game.status,
      bonusPoints: body.bonusPoints !== undefined ? Number(body.bonusPoints) : game.bonusPoints,
      updatedAt: new Date().toISOString(),
    });
    return NextResponse.json({ ok: true, game: updated });
  } catch (err) {
    console.error("[PATCH /api/games/[id]]", err);
    return NextResponse.json({ error: "Không thể cập nhật trò chơi." }, { status: 500 });
  }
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
    if(id.startsWith("law-"))return NextResponse.json({error:"Vui lòng dùng phòng QR theo buổi."},{status:403});
  if(id.startsWith("law-"))return NextResponse.json({error:"Điểm phòng học được bảo lưu."},{status:403});
  await db.deleteGame(id);
  return NextResponse.json({ ok: true });
}
