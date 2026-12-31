import { db } from "./db";
import type { PublicUser } from "./types";

export interface AttendanceExportRow {
  studentCode: string;
  fullName: string;
  email: string;
  className: string;
  completedLessons: number;
  totalLessons: number;
  correctAnswers: number;
  wrongAnswers: number;
  missedAnswers: number;
  totalPenalty: number;
  lessonAttendanceScore: number;
  gameBonusPoints: number;
  totalAttendanceScore: number;
  maxPossibleScore: number;
  attendancePercent: number;
  bonusGrade: number;
  latestExamScore: number | null;
  examWarningCount: number;
  lastActiveAt: string;
}

export async function buildAttendanceReport(): Promise<{
  courseName: string;
  academicYear: string;
  semester: string;
  generatedAt: string;
  rows: AttendanceExportRow[];
}> {
  const [
    students,
    lessons,
    allProgress,
    allQuestions,
    allGameSubs,
    allExamSubs,
    settings,
  ] = await Promise.all([
    db.listStudents(),
    db.listLessons(false),
    db.listAllProgress(),
    db.listAllQuestions(),
    db.listAllGameSubmissions(),
    db.listAllExamSubmissions(),
    db.getSettings(),
  ]);

  const maxScorePerLesson = new Map<string, number>();
  for (const l of lessons) {
    const qs = allQuestions.filter((q) => q.lessonId === l.id);
    const sum = qs.reduce((acc, q) => acc + q.points, 0) || l.attendancePoints || 10;
    maxScorePerLesson.set(l.id, sum);
  }
  const totalMaxScore = Array.from(maxScorePerLesson.values()).reduce((a, b) => a + b, 0);

  const rows: AttendanceExportRow[] = students.map((st: PublicUser) => {
    const stProgress = allProgress.filter(
      (p) => p.studentId === st.id && lessons.some((l) => l.id === p.lessonId)
    );
    const stGames = allGameSubs.filter((g) => g.studentId === st.id);
    const stExams = allExamSubs
      .filter((e) => e.studentId === st.id && e.status !== "in_progress")
      .sort((a, b) => (b.submittedAt || "").localeCompare(a.submittedAt || ""));

    const completedLessons = stProgress.filter((p) => p.status === "completed").length;
    const correctAnswers = stProgress.reduce((s, p) => s + p.correctCount, 0);
    const wrongAnswers = stProgress.reduce((s, p) => s + p.wrongCount, 0);
    const missedAnswers = stProgress.reduce((s, p) => s + p.missedCount, 0);
    const totalPenalty =
      Math.round(stProgress.reduce((s, p) => s + p.totalPenalty, 0) * 100) / 100;
    const lessonAttendanceScore =
      Math.round(stProgress.reduce((s, p) => s + p.attendanceScore, 0) * 100) / 100;
    const gameBonusPoints =
      Math.round(stGames.reduce((s, g) => s + g.bonusPointsAwarded, 0) * 100) / 100;
    const totalAttendanceScore =
      Math.round((lessonAttendanceScore + gameBonusPoints) * 100) / 100;
    const attendancePercent =
      totalMaxScore > 0
        ? Math.min(100, Math.round((totalAttendanceScore / totalMaxScore) * 100))
        : gameBonusPoints > 0
          ? 100
          : 0;
    const bonusGrade = Math.min(
      2.0,
      Math.round(((attendancePercent / 100) * 2 + gameBonusPoints * 0.25) * 100) / 100
    );

    const latestExam = stExams[0] || null;
    const examWarningCount = allExamSubs
      .filter((e) => e.studentId === st.id)
      .reduce((s, e) => s + (e.warning60sTriggered ? Math.max(1, e.warningCount) : 0), 0);

    const latestUpdate = [
      ...stProgress.map((p) => p.updatedAt),
      ...stGames.map((g) => g.submittedAt),
      ...stExams.map((e) => e.submittedAt || e.lastSyncedAt),
    ]
      .filter(Boolean)
      .sort()
      .pop();

    return {
      studentCode: st.studentCode || st.email.split("@")[0],
      fullName: st.fullName,
      email: st.email,
      className: st.className || "Chưa phân lớp",
      completedLessons,
      totalLessons: lessons.length,
      correctAnswers,
      wrongAnswers,
      missedAnswers,
      totalPenalty,
      lessonAttendanceScore,
      gameBonusPoints,
      totalAttendanceScore,
      maxPossibleScore: Math.round(totalMaxScore * 100) / 100,
      attendancePercent,
      bonusGrade,
      latestExamScore: latestExam ? latestExam.score : null,
      examWarningCount,
      lastActiveAt: latestUpdate || st.lastLoginAt || "",
    };
  });

  return {
    courseName: settings.courseName,
    academicYear: settings.academicYear,
    semester: settings.semester,
    generatedAt: new Date().toISOString(),
    rows,
  };
}

let lastAutoSheetSyncMs = 0;
const AUTO_SHEET_SYNC_COOLDOWN_MS = 60 * 1000;

export async function pushAttendanceToGoogleSheet(
  customWebhookUrl?: string,
  options?: { force?: boolean }
): Promise<{
  ok: boolean;
  message: string;
  syncedCount: number;
  syncedAt: string;
  throttled?: boolean;
}> {
  const isManual = Boolean(customWebhookUrl || options?.force);
  const nowMs = Date.now();
  if (!isManual && nowMs - lastAutoSheetSyncMs < AUTO_SHEET_SYNC_COOLDOWN_MS) {
    return {
      ok: true,
      message: "Đồng bộ tự động vừa chạy gần đây (tạm gộp trong 60 giây để giảm tải CSDL).",
      syncedCount: 0,
      syncedAt: new Date(lastAutoSheetSyncMs).toISOString(),
      throttled: true,
    };
  }
  lastAutoSheetSyncMs = nowMs;

  const settings = await db.getSettings();
  const webhookUrl = (customWebhookUrl || settings.googleSheetWebhookUrl || "").trim();
  if (!webhookUrl) {
    throw new Error("Chưa cấu hình Google Apps Script Webhook URL.");
  }
  if (!webhookUrl.startsWith("https://script.google.com/")) {
    throw new Error(
      "URL Google Sheet không hợp lệ. URL phải bắt đầu bằng https://script.google.com/..."
    );
  }

  const report = await buildAttendanceReport();
  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(report),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(
      `Google Sheet trả về lỗi HTTP ${response.status}${errText ? `: ${errText.slice(0, 120)}` : ""}`
    );
  }

  const syncedAt = new Date().toISOString();
  await db.updateSettings({ lastSheetSyncAt: syncedAt });

  return {
    ok: true,
    message: `Đã đồng bộ thành công ${report.rows.length} sinh viên sang Google Sheet.`,
    syncedCount: report.rows.length,
    syncedAt,
  };
}

export const GOOGLE_APPS_SCRIPT_TEMPLATE = `/**
 * CTUMP - Pháp luật Đại cương | Google Sheets Attendance, Game Bonus & Exam Receiver
 * Hướng dẫn:
 * 1. Mở Google Sheet -> Tiện ích mở rộng (Extensions) -> Apps Script.
 * 2. Dán toàn bộ đoạn mã này vào và bấm Lưu.
 * 3. Bấm Triển khai (Deploy) -> Tùy chọn triển khai mới -> Ứng dụng web (Web app).
 *    - Thực thi với tư cách: Tôi (Me)
 *    - Người có quyền truy cập: Bất kỳ ai (Anyone)
 * 4. Copy đường link Web App (https://script.google.com/macros/s/.../exec) dán vào website.
 */
function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName("DiemDanh_ChuyenCan") || ss.insertSheet("DiemDanh_ChuyenCan");

    sheet.clearContents();
    sheet.appendRow([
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
      "Tỷ lệ (%)",
      "Điểm cộng đề xuất (2.0)",
      "Điểm kiểm tra gần nhất",
      "Cảnh báo rời màn hình (>=1p)",
      "Cập nhật gần nhất"
    ]);

    var rows = payload.rows || [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      sheet.appendRow([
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
        r.attendancePercent + "%",
        r.bonusGrade,
        r.latestExamScore !== null ? r.latestExamScore : "",
        r.examWarningCount,
        r.lastActiveAt
      ]);
    }

    var header = sheet.getRange(1, 1, 1, 18);
    header.setBackground("#004389").setFontColor("#FFFFFF").setFontWeight("bold");
    sheet.autoResizeColumns(1, 18);

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, count: rows.length, updatedAt: new Date().toISOString() }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}`;
