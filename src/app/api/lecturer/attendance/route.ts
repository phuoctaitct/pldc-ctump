import { NextResponse } from "next/server";
import { buildAttendanceReport } from "@/lib/google-sheet";
import { getSessionFromCookies, sanitizeCsvCell } from "@/lib/security";

export async function GET(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json(
        { error: "Chỉ giảng viên mới được xem báo cáo điểm danh." },
        { status: 403 }
      );
    }

    const url = new URL(request.url);
    const format = url.searchParams.get("format") || "json";
    const report = await buildAttendanceReport();

    if (format === "csv") {
      const headers = [
        "MSSV",
        "Họ và tên",
        "Email CTUMP",
        "Lớp",
        "Bài hoàn thành",
        "Tổng số bài",
        "Câu đúng",
        "Câu sai",
        "Bỏ lỡ / Hết giờ",
        "Tổng điểm trừ",
        "Điểm bài giảng",
        "Điểm thưởng Trò chơi",
        "Tổng chuyên cần",
        "Điểm tối đa",
        "Tỷ lệ (%)",
        "Điểm cộng đề xuất (2.0)",
        "Điểm kiểm tra gần nhất",
        "Cảnh báo rời màn hình (>=1p)",
        "Cập nhật gần nhất",
      ];

      const lines = [
        headers.map(sanitizeCsvCell).join(","),
        ...report.rows.map((r) =>
          [
            r.studentCode,
            r.fullName,
            r.email,
            r.className,
            r.completedLessons,
            r.totalLessons,
            r.correctAnswers,
            r.wrongAnswers,
            r.missedAnswers,
            r.totalPenalty,
            r.lessonAttendanceScore,
            r.gameBonusPoints,
            r.totalAttendanceScore,
            r.maxPossibleScore,
            `${r.attendancePercent}%`,
            r.bonusGrade,
            r.latestExamScore !== null ? r.latestExamScore : "",
            r.examWarningCount,
            r.lastActiveAt,
          ]
            .map(sanitizeCsvCell)
            .join(",")
        ),
      ];

      const csvContent = "\uFEFF" + lines.join("\r\n");
      const filename = `CTUMP_DiemDanh_PhapLuatDaiCuong_${new Date()
        .toISOString()
        .slice(0, 10)}.csv`;

      return new NextResponse(csvContent, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "private, no-store",
        },
      });
    }

    return NextResponse.json(report);
  } catch (err) {
    console.error("[GET /api/lecturer/attendance]", err);
    return NextResponse.json({ error: "Không thể tổng hợp bảng chuyên cần." }, { status: 500 });
  }
}
