"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  Filter,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import type { Exam, ExamSubmission } from "@/lib/types";

type EnrichedExam = Exam & {
  questionCount: number;
  stats: {
    totalStarted: number;
    inProgressCount: number;
    submittedCount: number;
    warning60sCount: number;
  };
};

export function ExamLecturerManager({ classes = [] }: { classes?: string[] }) {
  const [subTab, setSubTab] = useState<"list" | "monitor" | "create">("list");
  const [exams, setExams] = useState<EnrichedExam[]>([]);
  const [monitorExamId, setMonitorExamId] = useState<string>("");
  const [monitorData, setMonitorData] = useState<{
    exam: Exam;
    submissions: ExamSubmission[];
    summary: {
      totalStarted: number;
      inProgress: number;
      submitted: number;
      warning60sCount: number;
      anyLeaveCount: number;
    };
  } | null>(null);
  const [monitorSearch, setMonitorSearch] = useState("");
  const [onlyWarned, setOnlyWarned] = useState(false);

  // Create Exam Form
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState(
    "Bài kiểm tra tập trung chịu tải 400 sinh viên đồng thời. Khóa toàn màn hình, cảnh báo vi phạm khi thoát khỏi màn hình đủ 1 phút (60 giây)."
  );
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [maxScore, setMaxScore] = useState(10);
  const [awayWarningSeconds, setAwayWarningSeconds] = useState(60);
  const [maxAwayWarnings, setMaxAwayWarnings] = useState(3);
  const [autoSubmitOnMaxWarnings, setAutoSubmitOnMaxWarnings] = useState(false);
  const [targetClass, setTargetClass] = useState("all");
  const [accessCode, setAccessCode] = useState("CTUMP400");
  const [draftQs, setDraftQs] = useState([
    { prompt: "", options: ["", "", "", ""], correctOptionIndex: 0 },
  ]);
  const [uploadingQFile, setUploadingQFile] = useState(false);
  const [uploadQNotice, setUploadQNotice] = useState<string | null>(null);
  const [formMsg, setFormMsg] = useState<string | null>(null);

  const validDraftCount = draftQs.filter((q) => q.prompt.trim()).length || draftQs.length;
  const autoPointPerQuestion =
    validDraftCount > 0 ? Math.round((maxScore / validDraftCount) * 10000) / 10000 : 0;

  const handleUploadQuestionsFile = async (file: File | null) => {
    if (!file) return;
    setUploadQNotice(null);
    setUploadingQFile(true);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("maxScore", String(maxScore));
      const res = await fetch("/api/exams/parse-questions", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setUploadQNotice(`Lỗi: ${data.error || "Không thể đọc tệp câu hỏi."}`);
      } else {
        setDraftQs(data.questions);
        setUploadQNotice(
          `Đã tải lên thành công ${data.count} câu hỏi từ tệp "${file.name}"! Hệ thống tự động chia đều ${data.pointsPerQuestion} điểm / câu trên thang điểm ${maxScore}.`
        );
      }
    } catch {
      setUploadQNotice("Lỗi kết nối khi phân tích tệp câu hỏi.");
    } finally {
      setUploadingQFile(false);
    }
  };

  const handleDownloadSampleExamCsv = () => {
    const csv =
      "\uFEFFCâu hỏi,Đáp án A,Đáp án B,Đáp án C,Đáp án D,Đáp án đúng\r\n" +
      '"Hiến pháp nước CHXHCN Việt Nam hiện hành được ban hành năm nào?",1992,2013,2015,2020,B\r\n' +
      '"Cấu trúc đầy đủ của một quy phạm pháp luật gồm mấy bộ phận?",2 bộ phận,3 bộ phận,4 bộ phận,5 bộ phận,B\r\n' +
      '"Trách nhiệm bồi thường thiệt hại về sức khỏe thuộc loại trách nhiệm nào?",Trách nhiệm dân sự,Trách nhiệm hình sự,Trách nhiệm kỷ luật,Trách nhiệm hành chính,A\r\n' +
      '"Độ tuổi chịu trách nhiệm hình sự về mọi tội phạm là từ đủ bao nhiêu tuổi?",14 tuổi,16 tuổi,18 tuổi,20 tuổi,B\r\n';
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Mau_CauHoi_KiemTra_CTUMP.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const loadExams = useCallback(async () => {
    const res = await fetch("/api/exams");
    if (res.ok) {
      const data = await res.json();
      setExams(data.exams || []);
    }
  }, []);

  const loadMonitor = useCallback(
    async (examId: string) => {
      if (!examId) return;
      const params = new URLSearchParams();
      if (monitorSearch.trim()) params.set("search", monitorSearch.trim());
      if (onlyWarned) params.set("onlyWarned", "true");
      const res = await fetch(`/api/exams/${examId}?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setMonitorData(data);
      }
    },
    [monitorSearch, onlyWarned]
  );

  useEffect(() => {
    void loadExams();
  }, [loadExams]);

  useEffect(() => {
    if (subTab === "monitor" && monitorExamId) {
      void loadMonitor(monitorExamId);
      const timer = setInterval(() => void loadMonitor(monitorExamId), 10000);
      return () => clearInterval(timer);
    }
  }, [subTab, monitorExamId, loadMonitor]);

  const handleToggleStatus = async (ex: EnrichedExam) => {
    const nextStatus = ex.status === "open" ? "closed" : "open";
    await fetch(`/api/exams/${ex.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    await loadExams();
  };

  const handleDeleteExam = async (ex: EnrichedExam) => {
    if (!window.confirm(`Xác nhận xóa bài kiểm tra "${ex.title}"?`)) return;
    await fetch(`/api/exams/${ex.id}`, { method: "DELETE" });
    await loadExams();
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMsg(null);
    const res = await fetch("/api/exams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        description,
        durationMinutes,
        maxScore,
        shuffleQuestions: true,
        shuffleOptions: true,
        awayWarningSeconds,
        maxAwayWarnings,
        autoSubmitOnMaxWarnings,
        targetClass,
        accessCode,
        status: "open",
        autoDividePoints: true,
        questions: draftQs,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setTitle("");
      setDraftQs([{ prompt: "", options: ["", "", "", ""], correctOptionIndex: 0 }]);
      setFormMsg("Đã tạo và mở phòng kiểm tra thành công!");
      await loadExams();
      setSubTab("list");
    } else {
      setFormMsg(data.error || "Không thể tạo bài kiểm tra.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="card-surface flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-extrabold text-[#004389]">
            <ClipboardCheck className="h-5 w-5 text-[#C8102E]" />
            Quản lý Kiểm Tra Tập Trung (400 Sinh viên · Chống rời màn hình 1 phút)
          </h3>
          <p className="text-xs text-slate-500">
            Kiến trúc tải 1 lần + trộn đề theo MSSV + đồng bộ jittered chống nghẽn cổ chai, giám sát
            cảnh báo rời màn hình ≥ 60 giây theo thời gian thực.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              void loadExams();
              setSubTab("list");
            }}
            className={subTab === "list" ? "btn-primary py-2 text-xs" : "btn-outline py-2 text-xs"}
          >
            Danh sách kỳ thi ({exams.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("create")}
            className={subTab === "create" ? "btn-crimson py-2 text-xs" : "btn-outline py-2 text-xs"}
          >
            <Plus className="h-4 w-4" />
            Tạo bài kiểm tra mới
          </button>
        </div>
      </div>

      {formMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-bold text-emerald-800">
          {formMsg}
        </div>
      )}

      {/* TAB 1: EXAMS LIST */}
      {subTab === "list" && (
        <div className="grid gap-5 md:grid-cols-2">
          {exams.map((ex) => (
            <div key={ex.id} className="card-surface p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        ex.status === "open"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {ex.status === "open" ? "Đang mở thi" : "Đã đóng"}
                    </span>
                    {ex.accessCode && (
                      <span className="rounded-lg bg-[#004389] px-2 py-0.5 font-mono text-xs font-bold text-white">
                        Mã phòng: {ex.accessCode}
                      </span>
                    )}
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-bold text-[#004389]">
                      {ex.targetClass && ex.targetClass !== "all"
                        ? `Lớp: ${ex.targetClass}`
                        : "Tất cả các lớp"}
                    </span>
                    <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-bold text-[#C8102E]">
                      Cảnh báo rời: {ex.awayWarningSeconds}s
                    </span>
                  </div>
                  <h4 className="mt-2 text-base font-extrabold text-[#004389]">{ex.title}</h4>
                  <p className="mt-1 text-xs text-slate-500">
                    {ex.durationMinutes} phút · {ex.questionCount} câu · Trộn đề &amp; đáp án
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteExam(ex)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#C8102E]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-blue-50 p-2.5">
                  <p className="text-slate-500">Đang làm</p>
                  <p className="mt-0.5 text-lg font-extrabold text-[#004389]">
                    {ex.stats.inProgressCount}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50 p-2.5">
                  <p className="text-slate-500">Đã nộp</p>
                  <p className="mt-0.5 text-lg font-extrabold text-emerald-700">
                    {ex.stats.submittedCount}
                  </p>
                </div>
                <div className="rounded-xl bg-red-50 p-2.5">
                  <p className="text-slate-500">Cảnh báo ≥1p</p>
                  <p className="mt-0.5 text-lg font-extrabold text-[#C8102E]">
                    {ex.stats.warning60sCount}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
                <button
                  type="button"
                  onClick={() => handleToggleStatus(ex)}
                  className="btn-outline py-1.5 text-xs"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {ex.status === "open" ? "Đóng phòng thi" : "Mở lại phòng thi"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMonitorExamId(ex.id);
                    setSubTab("monitor");
                  }}
                  className="btn-crimson py-1.5 text-xs"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Giám sát trực tiếp ({ex.stats.totalStarted} SV)
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: LIVE 400-STUDENT PROCTOR MONITOR */}
      {subTab === "monitor" && monitorData && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="card-surface p-4">
              <p className="text-xs font-bold text-slate-400">Tổng SV vào thi</p>
              <p className="mt-1 text-2xl font-extrabold text-[#004389]">
                {monitorData.summary.totalStarted}
              </p>
            </div>
            <div className="card-surface p-4">
              <p className="text-xs font-bold text-slate-400">Đang làm bài</p>
              <p className="mt-1 text-2xl font-extrabold text-amber-600">
                {monitorData.summary.inProgress}
              </p>
            </div>
            <div className="card-surface p-4">
              <p className="text-xs font-bold text-slate-400">Đã nộp bài</p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-700">
                {monitorData.summary.submitted}
              </p>
            </div>
            <div className="card-surface border-red-200 bg-red-50/50 p-4">
              <p className="text-xs font-bold text-[#C8102E]">Cảnh báo rời ≥ 1 phút</p>
              <p className="mt-1 text-2xl font-extrabold text-[#C8102E]">
                {monitorData.summary.warning60sCount}
              </p>
            </div>
          </div>

          <div className="card-surface flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={monitorSearch}
                onChange={(e) => setMonitorSearch(e.target.value)}
                placeholder="Tìm MSSV, họ tên, lớp trong phòng thi..."
                className="input-field pl-10"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setOnlyWarned((v) => !v)}
                className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  onlyWarned
                    ? "border-[#C8102E] bg-[#C8102E] text-white"
                    : "border-slate-200 bg-white text-slate-700"
                }`}
              >
                <Filter className="mr-1 inline h-3.5 w-3.5" />
                Chỉ xem SV rời màn hình / cảnh báo
              </button>
              <button
                type="button"
                onClick={() => void loadMonitor(monitorExamId)}
                className="btn-outline py-2 text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Làm mới
              </button>
            </div>
          </div>

          <div className="card-surface overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#004389] text-xs font-bold uppercase text-white">
                  <tr>
                    <th className="px-4 py-3">Sinh viên</th>
                    <th className="px-4 py-3">Lớp</th>
                    <th className="px-4 py-3 text-center">Trạng thái</th>
                    <th className="px-4 py-3 text-center">Số lần rời</th>
                    <th className="px-4 py-3 text-center">Tổng giây rời</th>
                    <th className="px-4 py-3 text-center">Cảnh báo ≥ 1 phút</th>
                    <th className="px-4 py-3 text-center">Điểm</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monitorData.submissions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-sm text-slate-400">
                        Chưa có sinh viên nào vào phòng thi này.
                      </td>
                    </tr>
                  ) : (
                    monitorData.submissions.map((s) => (
                      <tr
                        key={s.id}
                        className={s.warning60sTriggered ? "bg-red-50/60" : "hover:bg-slate-50"}
                      >
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-800">{s.studentName}</p>
                          <p className="font-mono text-xs text-slate-400">
                            {s.studentCode} · {s.studentEmail}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-slate-600">
                          {s.className}
                        </td>
                        <td className="px-4 py-3 text-center text-xs font-bold">
                          {s.status === "in_progress" ? (
                            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-700">
                              Đang làm bài
                            </span>
                          ) : (
                            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">
                              Đã nộp
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center font-bold text-slate-700">
                          {s.leaveCount}
                        </td>
                        <td className="px-4 py-3 text-center font-mono font-bold text-[#004389]">
                          {s.totalAwaySeconds}s
                        </td>
                        <td className="px-4 py-3 text-center">
                          {s.warning60sTriggered ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#C8102E] px-2.5 py-1 text-xs font-extrabold text-white">
                              <ShieldAlert className="h-3.5 w-3.5" />
                              CẢNH BÁO ({s.warningCount})
                            </span>
                          ) : s.leaveCount > 0 ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              Nhắc nhẹ
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Bình thường
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center font-extrabold text-[#004389]">
                          {s.status === "in_progress" ? "—" : `${s.score}/${monitorData.exam.maxScore}`}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CREATE EXAM */}
      {subTab === "create" && (
        <form onSubmit={handleCreateExam} className="card-surface space-y-5 p-6">
          <h4 className="flex items-center gap-2 text-base font-extrabold text-[#004389]">
            <Users className="h-5 w-5 text-[#C8102E]" />
            Tạo Phòng Kiểm Tra Tập Trung (400+ Sinh viên)
          </h4>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Tên bài kiểm tra *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Kiểm tra Giữa kỳ Pháp luật Đại cương - Đợt 2"
                className="input-field"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Áp dụng cho lớp (cách ly giữa các lớp)
              </label>
              <select
                value={targetClass}
                onChange={(e) => setTargetClass(e.target.value)}
                className="input-field"
              >
                <option value="all">Tất cả các lớp</option>
                {classes.map((c) => (
                  <option key={c} value={c}>
                    Chỉ riêng lớp {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                Mã phòng thi (để trống nếu không cần mã)
              </label>
              <input
                type="text"
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                className="input-field font-mono uppercase"
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-600">Hướng dẫn / Nội quy</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="input-field"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:col-span-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Thời gian thi (phút)
                </label>
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="input-field font-bold"
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {[15, 20, 30, 45, 60].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDurationMinutes(m)}
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                        durationMinutes === m
                          ? "bg-[#004389] text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-blue-50"
                      }`}
                    >
                      {m}p
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#004389]">
                  Thang điểm (Mặc định 10)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={maxScore}
                  onChange={(e) => setMaxScore(Number(e.target.value))}
                  className="input-field border-blue-200 font-extrabold text-[#004389]"
                />
                <p className="mt-1 text-[10px] font-bold text-emerald-700">
                  Tự chia: {autoPointPerQuestion}đ / câu
                </p>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[#C8102E]">
                  Cảnh báo thoát màn hình (giây)
                </label>
                <input
                  type="number"
                  min={10}
                  max={300}
                  value={awayWarningSeconds}
                  onChange={(e) => setAwayWarningSeconds(Number(e.target.value))}
                  className="input-field border-red-200 font-bold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Số lần cảnh báo tối đa
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={maxAwayWarnings}
                  onChange={(e) => setMaxAwayWarnings(Number(e.target.value))}
                  className="input-field"
                />
              </div>
            </div>

            {/* Auto-Division Scale-10 Formula Card & File Upload Box */}
            <div className="rounded-2xl border-2 border-dashed border-[#004389]/30 bg-blue-50/40 p-4 md:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h5 className="flex items-center gap-2 text-sm font-extrabold text-[#004389]">
                    <Upload className="h-4 w-4 text-[#C8102E]" />
                    Upload File Câu hỏi Kiểm tra / Thi (.xlsx, .csv, .txt Word, .json)
                  </h5>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Tải nhanh bộ 20–100 câu hỏi từ Excel/CSV/Word (<code>Câu 1: ... A. B. C. D. Đáp án: A</code>) — hệ thống tự động chia nhỏ điểm chính xác theo thang điểm <strong>{maxScore}</strong>!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadSampleExamCsv}
                  className="btn-outline py-1.5 text-xs"
                >
                  <Download className="h-3.5 w-3.5" />
                  Tải file mẫu câu hỏi (.csv)
                </button>
              </div>

              <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
                <input
                  type="file"
                  accept=".xlsx,.csv,.txt,.json"
                  disabled={uploadingQFile}
                  onChange={(e) => void handleUploadQuestionsFile(e.target.files?.[0] || null)}
                  className="block flex-1 cursor-pointer rounded-xl border border-slate-200 bg-white p-2 text-xs text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-[#004389] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-white"
                />
                <div className="inline-flex items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-[#004389] ring-1 ring-[#004389]/20">
                  <Calculator className="h-4 w-4 text-[#C8102E]" />
                  <span>
                    {validDraftCount} câu →{" "}
                    <strong className="text-[#C8102E]">{autoPointPerQuestion} điểm/câu</strong> (Tổng{" "}
                    {maxScore}.0đ)
                  </span>
                </div>
              </div>

              {uploadQNotice && (
                <p className="mt-2.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200">
                  {uploadQNotice}
                </p>
              )}
            </div>

            <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-semibold text-slate-700 md:col-span-2">
              <input
                type="checkbox"
                checked={autoSubmitOnMaxWarnings}
                onChange={(e) => setAutoSubmitOnMaxWarnings(e.target.checked)}
                className="h-4 w-4 accent-[#C8102E]"
              />
              Tự động thu bài nếu sinh viên vi phạm vượt quá {maxAwayWarnings} lần cảnh báo rời màn hình
            </label>
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between">
              <h5 className="text-sm font-extrabold text-[#004389]">
                Ngân hàng câu hỏi đề thi ({draftQs.length} câu — tự động trộn cho 400 SV)
              </h5>
              <button
                type="button"
                onClick={() =>
                  setDraftQs((prev) => [
                    ...prev,
                    { prompt: "", options: ["", "", "", ""], correctOptionIndex: 0 },
                  ])
                }
                className="btn-outline py-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm câu hỏi
              </button>
            </div>

            {draftQs.map((q, idx) => (
              <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#004389]">Câu #{idx + 1}</span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                      {autoPointPerQuestion} điểm
                    </span>
                  </div>
                  {draftQs.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setDraftQs((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-slate-400 hover:text-[#C8102E]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  required
                  value={q.prompt}
                  onChange={(e) => {
                    const v = e.target.value;
                    setDraftQs((prev) =>
                      prev.map((it, i) => (i === idx ? { ...it, prompt: v } : it))
                    );
                  }}
                  placeholder="Nhập câu hỏi kiểm tra..."
                  className="input-field mt-2"
                />
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {q.options.map((opt, oIdx) => (
                    <div key={oIdx} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name={`ex-opt-${idx}`}
                        checked={q.correctOptionIndex === oIdx}
                        onChange={() =>
                          setDraftQs((prev) =>
                            prev.map((it, i) =>
                              i === idx ? { ...it, correctOptionIndex: oIdx } : it
                            )
                          )
                        }
                        className="accent-[#004389]"
                      />
                      <input
                        type="text"
                        required
                        value={opt}
                        onChange={(e) => {
                          const v = e.target.value;
                          setDraftQs((prev) =>
                            prev.map((it, i) => {
                              if (i !== idx) return it;
                              const next = [...it.options];
                              next[oIdx] = v;
                              return { ...it, options: next };
                            })
                          );
                        }}
                        placeholder={`Đáp án ${String.fromCharCode(65 + oIdx)}`}
                        className="input-field py-2 text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button type="submit" className="btn-crimson">
              <ClipboardCheck className="h-4 w-4" />
              Tạo &amp; Mở phòng thi ngay
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
