import { NextResponse } from "next/server";
import { db, getLessonScheduleStatus, isAllowedForClass } from "@/lib/db";
import { getSessionFromCookies, sanitizeCsvCell } from "@/lib/security";

function formatVnDate(iso?: string | null): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

/**
 * Thống kê danh sách & số lượng sinh viên CHƯA HỌC (hoặc chưa hoàn thành) cho từng video / bài giảng,
 * kèm danh sách Email nhắc nhở (Copy BCC / mở Gmail / xuất CSV).
 */
export async function GET(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json(
        { error: "Chỉ giảng viên mới có quyền xem báo cáo sinh viên chưa học." },
        { status: 403 }
      );
    }

    const url = new URL(request.url);
    const lessonId = (url.searchParams.get("lessonId") || "").trim();
    const classFilter = (url.searchParams.get("className") || "all").trim();
    const format = (url.searchParams.get("format") || "json").toLowerCase();

    const [lessons, allStudents, allProgress, allQuestions, allAttempts] = await Promise.all([
      db.listLessons(true),
      db.listStudents(),
      db.listAllProgress(),
      db.listAllQuestions(),
      db.listAllAttempts(),
    ]);

    const targetLesson = lessonId
      ? lessons.find((l) => l.id === lessonId) || null
      : lessons.find((l) => l.type === "youtube") || lessons[0] || null;

    if (!targetLesson) {
      return NextResponse.json({
        lesson: null,
        summary: {
          totalEligible: 0,
          completedCount: 0,
          inProgressCount: 0,
          notStartedCount: 0,
          unstudiedCount: 0,
        },
        unstudiedStudents: [],
        emailListComma: "",
        emailListSemicolon: "",
        suggestedSubject: "",
        suggestedBody: "",
      });
    }

    const lessonQuestions = allQuestions.filter((q) => q.lessonId === targetLesson.id);
    const eligibleStudents = allStudents.filter((st) => {
      if (!isAllowedForClass(targetLesson.targetClass, st.className)) return false;
      if (classFilter !== "all" && st.className !== classFilter) return false;
      return true;
    });

    const progressMap = new Map(
      allProgress
        .filter((p) => p.lessonId === targetLesson.id)
        .map((p) => [p.studentId, p])
    );

    const attemptCountMap = new Map<string, number>();
    for (const att of allAttempts) {
      if (att.lessonId === targetLesson.id) {
        attemptCountMap.set(att.studentId, (attemptCountMap.get(att.studentId) || 0) + 1);
      }
    }

    let completedCount = 0;
    let inProgressCount = 0;
    let notStartedCount = 0;

    const unstudiedStudents: Array<{
      id: string;
      studentCode: string;
      fullName: string;
      email: string;
      className: string;
      status: "not_started" | "in_progress";
      answeredCount: number;
      totalQuestions: number;
      watchedSeconds: number;
    }> = [];

    for (const st of eligibleStudents) {
      const prg = progressMap.get(st.id);
      if (prg?.status === "completed") {
        completedCount += 1;
        continue;
      }
      const isInProgress = Boolean(
        prg &&
          (prg.status === "in_progress" ||
            prg.watchedSeconds > 0 ||
            (prg.viewedSlides?.length || 0) > 0 ||
            (attemptCountMap.get(st.id) || 0) > 0)
      );
      if (isInProgress) inProgressCount += 1;
      else notStartedCount += 1;

      unstudiedStudents.push({
        id: st.id,
        studentCode: st.studentCode,
        fullName: st.fullName,
        email: st.email,
        className: st.className,
        status: isInProgress ? "in_progress" : "not_started",
        answeredCount: attemptCountMap.get(st.id) || 0,
        totalQuestions: lessonQuestions.length,
        watchedSeconds: prg?.watchedSeconds || 0,
      });
    }

    unstudiedStudents.sort(
      (a, b) =>
        a.className.localeCompare(b.className, "vi") ||
        a.studentCode.localeCompare(b.studentCode)
    );

    const emails = unstudiedStudents.map((s) => s.email);
    const emailListComma = emails.join(", ");
    const emailListSemicolon = emails.join("; ");

    const deadlineNote = targetLesson.availableUntil
      ? `Thời hạn hoàn thành: trước ${formatVnDate(targetLesson.availableUntil)}.`
      : "Vui lòng hoàn thành sớm để tránh bị trừ điểm chuyên cần.";
    const startNote = targetLesson.availableFrom
      ? `Thời gian mở bài: ${formatVnDate(targetLesson.availableFrom)}. `
      : "";

    const suggestedSubject = `[CTUMP - Pháp luật Đại cương] Nhắc nhở hoàn thành bài học: ${targetLesson.title}`;
    const suggestedBody =
      `Chào các em sinh viên,\n\n` +
      `Hệ thống học trực tuyến Pháp luật Đại cương (CTUMP) ghi nhận em chưa hoàn thành bài học:\n` +
      `- Bài học: ${targetLesson.title}\n` +
      `- ${startNote}${deadlineNote}\n\n` +
      `Đề nghị các em đăng nhập ngay tại https://pldc-ctump.vercel.app bằng email sinh viên (@student.ctump.edu.vn) để xem hết bài giảng và trả lời đầy đủ câu hỏi tính điểm chuyên cần.\n\n` +
      `Trân trọng,\nTS. Nguyễn Phước Tài — Giảng viên Học phần Pháp luật Đại cương (CTUMP).`;

    if (format === "csv") {
      const headers = [
        "STT",
        "MSSV",
        "Họ và tên",
        "Lớp",
        "Email",
        "Trạng thái",
        "Câu đã trả lời",
        "Thời lượng đã xem (giây)",
      ];
      const csvRows = [
        headers.map(sanitizeCsvCell).join(","),
        ...unstudiedStudents.map((s, idx) =>
          [
            idx + 1,
            s.studentCode,
            s.fullName,
            s.className,
            s.email,
            s.status === "in_progress" ? "Đang học dở" : "Chưa học",
            `${s.answeredCount}/${s.totalQuestions}`,
            s.watchedSeconds,
          ]
            .map(sanitizeCsvCell)
            .join(",")
        ),
      ].join("\r\n");

      return new NextResponse(`\uFEFF${csvRows}`, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="CTUMP_SV_ChuaHoc_${targetLesson.id}.csv"`,
        },
      });
    }

    return NextResponse.json({
      lesson: {
        id: targetLesson.id,
        title: targetLesson.title,
        chapter: targetLesson.chapter,
        type: targetLesson.type,
        targetClass: targetLesson.targetClass || "all",
        availableFrom: targetLesson.availableFrom || null,
        availableUntil: targetLesson.availableUntil || null,
        scheduleStatus: getLessonScheduleStatus(targetLesson),
        questionCount: lessonQuestions.length,
      },
      summary: {
        totalEligible: eligibleStudents.length,
        completedCount,
        inProgressCount,
        notStartedCount,
        unstudiedCount: unstudiedStudents.length,
      },
      unstudiedStudents,
      emailListComma,
      emailListSemicolon,
      suggestedSubject,
      suggestedBody,
    });
  } catch (err) {
    console.error("[GET /api/lecturer/unstudied]", err);
    return NextResponse.json(
      { error: "Không thể tải danh sách sinh viên chưa học." },
      { status: 500 }
    );
  }
}
