import { NextResponse } from "next/server";
import { db, generateId } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/security";

export const maxDuration = 60;

interface BackupLessonEntry {
  lessonId: string;
  status: "completed" | "in_progress";
  correct: number;
  wrong: number;
  missed: number;
  penalty: number;
  score: number;
  watchedSeconds: number;
}

interface BackupStudentRecord {
  studentCode: string;
  email?: string;
  fullName?: string;
  className?: string;
  gameBonusPoints: number;
  lastActiveAt: string;
  lessons: BackupLessonEntry[];
}

const ARCHIVE_GAME_ID = "game_restored_sheet_2026_12_30";

export async function POST(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json(
        { error: "Chỉ giảng viên mới được phép phục hồi dữ liệu điểm chuyên cần." },
        { status: 403 }
      );
    }

    const body = (await request.json()) as { records?: BackupStudentRecord[] };
    const records = Array.isArray(body?.records) ? body.records : [];
    if (records.length === 0) {
      return NextResponse.json(
        { error: "Danh sách bản ghi phục hồi rỗng." },
        { status: 400 }
      );
    }

    const existingArchiveGame = await db.getGameById(ARCHIVE_GAME_ID);
    if (!existingArchiveGame) {
      const archiveTs = "2026-12-30T10:35:58.000Z";
      await db.createGame({
        id: ARCHIVE_GAME_ID,
        pinCode: "SYNC30",
        title: "Điểm thưởng Trò chơi & Hoạt động lớp đã tích lũy (đến 30/12/2026)",
        description:
          "Điểm thưởng trò chơi và phát biểu trên lớp được phục hồi nguyên vẹn từ bảng sao lưu Google Sheet ngày 30/12/2026.",
        mode: "live_quiz",
        targetClass: "all",
        status: "finished",
        bonusPoints: 5,
        timePerQuestionSeconds: 15,
        questions: [],
        pickedStudentIds: [],
        createdBy: session.userId,
        createdAt: archiveTs,
        updatedAt: archiveTs,
      });
    }

    const students = await db.listStudents();
    const byCode = new Map(students.map((s) => [s.studentCode.trim().toLowerCase(), s]));
    const byEmail = new Map(students.map((s) => [s.email.trim().toLowerCase(), s]));

    let matchedStudents = 0;
    let missingStudents: string[] = [];
    let restoredLessons = 0;
    let skippedNewerLessons = 0;
    let skippedMissingLessons = 0;
    let restoredGameBonuses = 0;

    for (const rec of records) {
      const codeKey = String(rec.studentCode || "").trim().toLowerCase();
      const emailKey = String(rec.email || "").trim().toLowerCase();
      const student = byCode.get(codeKey) || byEmail.get(emailKey);
      if (!student) {
        missingStudents.push(rec.studentCode || rec.email || "unknown");
        continue;
      }
      matchedStudents += 1;
      const updatedAt = rec.lastActiveAt || "2026-12-30T10:35:58.000Z";

      const bonus = Math.round(Number(rec.gameBonusPoints || 0) * 100) / 100;
      if (bonus > 0) {
        await db.upsertGameSubmission({
          id: generateId("gsub"),
          gameId: ARCHIVE_GAME_ID,
          studentId: student.id,
          studentCode: student.studentCode || rec.studentCode,
          studentName: student.fullName,
          className: student.className || rec.className || "",
          score: Math.round(bonus * 100),
          correctCount: Math.max(1, Math.round(bonus)),
          totalQuestions: Math.max(1, Math.round(bonus)),
          bonusPointsAwarded: bonus,
          source: "lecturer_award",
          submittedAt: updatedAt,
        });
        restoredGameBonuses += 1;
      }

      const lessons = Array.isArray(rec.lessons) ? rec.lessons : [];
      for (const entry of lessons) {
        const res = await db.restoreLessonProgressFromBackup({
          studentId: student.id,
          lessonId: entry.lessonId,
          status: entry.status === "completed" ? "completed" : "in_progress",
          correct: Number(entry.correct || 0),
          wrong: Number(entry.wrong || 0),
          missed: Number(entry.missed || 0),
          penalty: Math.round(Number(entry.penalty || 0) * 100) / 100,
          score: Math.round(Number(entry.score || 0) * 100) / 100,
          watchedSeconds: Math.max(0, Math.round(Number(entry.watchedSeconds || 0))),
          updatedAt,
        });
        if (res.status === "restored") restoredLessons += 1;
        else if (res.status === "skipped_newer") skippedNewerLessons += 1;
        else skippedMissingLessons += 1;
      }
    }

    return NextResponse.json({
      ok: true,
      matchedStudents,
      missingStudents,
      restoredLessons,
      skippedNewerLessons,
      skippedMissingLessons,
      restoredGameBonuses,
    });
  } catch (err) {
    console.error("[POST /api/lecturer/restore-backup]", err);
    return NextResponse.json(
      { error: "Không thể phục hồi dữ liệu điểm chuyên cần." },
      { status: 500 }
    );
  }
}
