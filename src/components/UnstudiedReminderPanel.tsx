"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ClipboardCopy,
  Download,
  ExternalLink,
  Mail,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import type { Lesson } from "@/lib/types";

interface UnstudiedStudentRow {
  id: string;
  studentCode: string;
  fullName: string;
  email: string;
  className: string;
  status: "not_started" | "in_progress";
  answeredCount: number;
  totalQuestions: number;
  watchedSeconds: number;
}

interface UnstudiedResponse {
  lesson: {
    id: string;
    title: string;
    chapter: string;
    type: "youtube" | "pptx";
    targetClass: string;
    availableFrom: string | null;
    availableUntil: string | null;
    scheduleStatus: "upcoming" | "open" | "expired";
    questionCount: number;
  } | null;
  summary: {
    totalEligible: number;
    completedCount: number;
    inProgressCount: number;
    notStartedCount: number;
    unstudiedCount: number;
  };
  unstudiedStudents: UnstudiedStudentRow[];
  emailListComma: string;
  emailListSemicolon: string;
  suggestedSubject: string;
  suggestedBody: string;
}

interface UnstudiedReminderPanelProps {
  lessons: Array<Lesson & { slideCount: number; questionCount: number }>;
  classes: string[];
  initialLessonId?: string;
}

function formatDateVn(iso?: string | null): string {
  if (!iso) return "Không giới hạn";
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

export function UnstudiedReminderPanel({
  lessons,
  classes,
  initialLessonId,
}: UnstudiedReminderPanelProps) {
  const defaultLessonId =
    initialLessonId ||
    lessons.find((l) => l.type === "youtube")?.id ||
    lessons[0]?.id ||
    "";

  const [selectedLessonId, setSelectedLessonId] = useState<string>(defaultLessonId);
  const [classFilter, setClassFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "not_started" | "in_progress">("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<UnstudiedResponse | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (initialLessonId) {
      setSelectedLessonId(initialLessonId);
    } else if (!selectedLessonId && lessons.length > 0) {
      setSelectedLessonId(lessons.find((l) => l.type === "youtube")?.id || lessons[0].id);
    }
  }, [initialLessonId, lessons, selectedLessonId]);

  const loadReport = useCallback(async () => {
    if (!selectedLessonId) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("lessonId", selectedLessonId);
      if (classFilter !== "all") params.set("className", classFilter);
      const res = await fetch(`/api/lecturer/unstudied?${params.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as UnstudiedResponse;
        setReport(data);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedLessonId, classFilter]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const filteredStudents = useMemo(() => {
    const list = report?.unstudiedStudents || [];
    const q = search.trim().toLowerCase();
    return list.filter((s) => {
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      if (q) {
        const hay = `${s.studentCode} ${s.fullName} ${s.email} ${s.className}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [report?.unstudiedStudents, statusFilter, search]);

  const filteredEmailsComma = useMemo(
    () => filteredStudents.map((s) => s.email).join(", "),
    [filteredStudents]
  );
  const filteredEmailsSemicolon = useMemo(
    () => filteredStudents.map((s) => s.email).join("; "),
    [filteredStudents]
  );

  const copyText = (text: string, label: string) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopyFeedback(label);
    setTimeout(() => setCopyFeedback(null), 3000);
  };

  // Build Gmail Web Compose URL (safe for up to ~40 emails; for larger lists user copies BCC box directly)
  const gmailBccSlice = filteredStudents.slice(0, 45).map((s) => s.email).join(",");
  const gmailUrl = report?.lesson
    ? `https://mail.google.com/mail/?view=cm&fs=1&bcc=${encodeURIComponent(gmailBccSlice)}&su=${encodeURIComponent(report.suggestedSubject)}&body=${encodeURIComponent(report.suggestedBody)}`
    : "#";
  const mailtoUrl = report?.lesson
    ? `mailto:?bcc=${encodeURIComponent(gmailBccSlice)}&subject=${encodeURIComponent(report.suggestedSubject)}&body=${encodeURIComponent(report.suggestedBody)}`
    : "#";

  return (
    <div className="space-y-5">
      {/* Header & Lesson Selector */}
      <div className="card-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-extrabold text-[#004389]">
              <Mail className="h-5 w-5 text-[#C8102E]" />
              Thống kê Sinh viên Chưa Học &amp; Gửi Email Nhắc Nhở
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Chọn từng Video / Bài giảng để xem chính xác số lượng sinh viên chưa học, lấy nhanh
              toàn bộ danh sách Email gửi nhắc nhở (BCC) qua Gmail hoặc Outlook.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadReport()}
            className="btn-outline py-2 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Cập nhật số liệu
          </button>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-12">
          <div className="md:col-span-6">
            <label className="mb-1 block text-xs font-bold text-slate-600">
              Chọn Video / Bài giảng cần kiểm tra
            </label>
            <select
              value={selectedLessonId}
              onChange={(e) => setSelectedLessonId(e.target.value)}
              className="input-field py-2 text-xs font-bold"
            >
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  [{l.type === "youtube" ? "Video" : "PPTX"}] {l.title}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-bold text-slate-600">Lọc theo lớp</label>
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="input-field py-2 text-xs font-bold"
            >
              <option value="all">Tất cả lớp áp dụng</option>
              {classes.map((c) => (
                <option key={c} value={c}>
                  Lớp {c}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-bold text-slate-600">Trạng thái chưa xong</label>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "all" | "not_started" | "in_progress")
              }
              className="input-field py-2 text-xs"
            >
              <option value="all">Tất cả SV chưa hoàn thành</option>
              <option value="not_started">Chưa mở học lần nào</option>
              <option value="in_progress">Đang học dở / thiếu câu hỏi</option>
            </select>
          </div>
        </div>

        {/* Lesson Schedule Info Strip */}
        {report?.lesson && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-3 text-[#004389]">
              <span className="inline-flex items-center gap-1 font-extrabold">
                <CalendarClock className="h-4 w-4 text-[#C8102E]" />
                Thời hạn học:
              </span>
              <span>
                Bắt đầu: <strong>{formatDateVn(report.lesson.availableFrom)}</strong>
              </span>
              <span>·</span>
              <span>
                Kết thúc: <strong>{formatDateVn(report.lesson.availableUntil)}</strong>
              </span>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                report.lesson.scheduleStatus === "open"
                  ? "bg-emerald-100 text-emerald-800"
                  : report.lesson.scheduleStatus === "upcoming"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-red-100 text-[#C8102E]"
              }`}
            >
              {report.lesson.scheduleStatus === "open"
                ? "Đang mở học"
                : report.lesson.scheduleStatus === "upcoming"
                  ? "Chưa đến giờ mở"
                  : "Đã hết hạn"}
            </span>
          </div>
        )}
      </div>

      {/* Summary KPI Cards */}
      {report && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="card-surface p-4">
            <p className="text-xs font-bold uppercase text-slate-500">Tổng sinh viên áp dụng</p>
            <p className="mt-1 flex items-center gap-2 text-2xl font-extrabold text-[#004389]">
              <Users className="h-5 w-5" />
              {report.summary.totalEligible}
            </p>
          </div>
          <div className="card-surface border-emerald-200 bg-emerald-50/40 p-4">
            <p className="text-xs font-bold uppercase text-emerald-700">Đã hoàn thành bài</p>
            <p className="mt-1 flex items-center gap-2 text-2xl font-extrabold text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
              {report.summary.completedCount}
            </p>
          </div>
          <div className="card-surface border-red-200 bg-red-50/50 p-4">
            <p className="text-xs font-bold uppercase text-[#C8102E]">Tổng SV chưa hoàn thành</p>
            <p className="mt-1 flex items-center gap-2 text-2xl font-extrabold text-[#C8102E]">
              <AlertCircle className="h-5 w-5" />
              {report.summary.unstudiedCount}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-600">
              Chưa mở: <strong>{report.summary.notStartedCount}</strong> · Đang dở:{" "}
              <strong>{report.summary.inProgressCount}</strong>
            </p>
          </div>
          <div className="card-surface p-4">
            <p className="text-xs font-bold uppercase text-slate-500">Tỷ lệ hoàn thành</p>
            <p className="mt-1 text-2xl font-extrabold text-[#004389]">
              {report.summary.totalEligible > 0
                ? Math.round((report.summary.completedCount / report.summary.totalEligible) * 100)
                : 0}
              %
            </p>
          </div>
        </div>
      )}

      {/* Email Reminder Action Box */}
      {report && (
        <div className="card-surface space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-extrabold text-[#004389]">
                📧 Danh sách Email nhắc nhở ({filteredStudents.length} sinh viên chưa hoàn thành)
              </h4>
              <p className="text-xs text-slate-500">
                Nên dán vào mục <strong>BCC</strong> khi gửi mail hàng loạt để giữ bảo mật email giữa
                các sinh viên.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={filteredStudents.length === 0}
                onClick={() =>
                  copyText(
                    filteredEmailsComma,
                    `Đã sao chép ${filteredStudents.length} email (chuẩn Gmail BCC)!`
                  )
                }
                className="btn-primary py-2 text-xs"
              >
                <ClipboardCopy className="h-3.5 w-3.5" />
                Copy {filteredStudents.length} Email (Gmail)
              </button>
              <button
                type="button"
                disabled={filteredStudents.length === 0}
                onClick={() =>
                  copyText(
                    filteredEmailsSemicolon,
                    `Đã sao chép ${filteredStudents.length} email (chuẩn Outlook)!`
                  )
                }
                className="btn-outline py-2 text-xs"
              >
                <ClipboardCopy className="h-3.5 w-3.5" />
                Copy (Outlook ;)
              </button>
              {filteredStudents.length > 0 && (
                <>
                  <a
                    href={gmailUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-crimson py-2 text-xs"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Mở Gmail gửi nhắc nhở
                  </a>
                  <a href={mailtoUrl} className="btn-outline py-2 text-xs">
                    <Mail className="h-3.5 w-3.5" />
                    Mở Mail máy tính
                  </a>
                </>
              )}
              {report.lesson && (
                <a
                  href={`/api/lecturer/unstudied?lessonId=${encodeURIComponent(report.lesson.id)}&className=${encodeURIComponent(classFilter)}&format=csv`}
                  className="btn-outline py-2 text-xs"
                >
                  <Download className="h-3.5 w-3.5" />
                  Xuất CSV
                </a>
              )}
            </div>
          </div>

          {copyFeedback && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800">
              ✓ {copyFeedback}
            </div>
          )}

          {filteredStudents.length > 45 && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900">
              💡 Danh sách hiện có {filteredStudents.length} email (trên 45 email). Nút &quot;Mở
              Gmail&quot; sẽ nạp trước 45 email đầu — thầy nên bấm{" "}
              <strong>&quot;Copy {filteredStudents.length} Email (Gmail)&quot;</strong> rồi dán
              thẳng vào ô <strong>BCC</strong> trong Gmail để gửi trọn bộ 1 lần!
            </p>
          )}

          {filteredStudents.length > 0 && (
            <div className="grid gap-3 lg:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">
                  Chuỗi Email sẵn sàng dán vào ô BCC:
                </label>
                <textarea
                  readOnly
                  rows={4}
                  value={filteredEmailsComma}
                  onFocus={(e) => e.currentTarget.select()}
                  className="input-field bg-slate-50 font-mono text-[11px]"
                />
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-600">
                    Nội dung mẫu Email nhắc nhở (Tiêu đề + Nội dung):
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        `Tiêu đề: ${report.suggestedSubject}\n\n${report.suggestedBody}`,
                        "Đã sao chép nội dung mẫu Email nhắc nhở!"
                      )
                    }
                    className="text-[11px] font-bold text-[#004389] hover:underline"
                  >
                    Copy nội dung mẫu
                  </button>
                </div>
                <textarea
                  readOnly
                  rows={4}
                  value={`${report.suggestedSubject}\n---\n${report.suggestedBody}`}
                  className="input-field bg-slate-50 text-xs"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Table of Unstudied Students */}
      <div className="card-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm sinh viên chưa học theo tên, MSSV, email, lớp..."
              className="input-field pl-10"
            />
          </div>
          <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-extrabold text-[#C8102E]">
            Hiển thị {filteredStudents.length} sinh viên chưa hoàn thành
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">MSSV &amp; Họ tên</th>
                <th className="px-4 py-3">Lớp</th>
                <th className="px-4 py-3">Email sinh viên</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3 text-right">Nhắc nhở</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm font-bold text-emerald-700">
                    🎉 Tuyệt vời! Không có sinh viên nào chưa hoàn thành bài học này.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((st, idx) => {
                  const singleMailto = report?.lesson
                    ? `mailto:${encodeURIComponent(st.email)}?subject=${encodeURIComponent(report.suggestedSubject)}&body=${encodeURIComponent(report.suggestedBody)}`
                    : `mailto:${st.email}`;
                  return (
                    <tr key={st.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 text-xs font-bold text-slate-400">{idx + 1}</td>
                      <td className="px-4 py-2.5">
                        <p className="font-bold text-slate-800">{st.fullName}</p>
                        <p className="font-mono text-xs text-slate-500">{st.studentCode}</p>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-[#004389]">
                          {st.className}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-700">{st.email}</td>
                      <td className="px-4 py-2.5 text-xs font-bold">
                        {st.status === "in_progress" ? (
                          <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-700">
                            Đang học dở ({st.answeredCount}/{st.totalQuestions} câu)
                          </span>
                        ) : (
                          <span className="rounded-full bg-red-50 px-2.5 py-1 text-[#C8102E]">
                            Chưa học (0%)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <a
                          href={singleMailto}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#004389]/30 bg-blue-50/60 px-2.5 py-1 text-xs font-bold text-[#004389] hover:bg-[#004389] hover:text-white"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          Gửi mail
                        </a>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
