"use client";

import React, { useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  HelpCircle,
  Lightbulb,
  RotateCcw,
  Search,
  Sparkles,
  Trophy,
  XCircle,
} from "lucide-react";
import {
  REVIEW_BANK_CH1_CH2,
  REVIEW_BANK_STATS,
  type ReviewQuestion,
} from "@/lib/review-bank-ch1-ch2";

interface ReviewBankCh1Ch2Props {
  role: "lecturer" | "student";
}

function normalizeVietnamese(str: string): string {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, " ")
    .trim();
}

function isFillCorrect(q: ReviewQuestion, input: string): boolean {
  const norm = normalizeVietnamese(input);
  if (!norm) return false;
  const targets = [
    q.blankAnswer || "",
    ...(q.acceptedAnswers || []),
  ].map(normalizeVietnamese);
  return targets.some((t) => t && norm === t);
}

function downloadCsv(filename: string, rows: string[][]) {
  const csv =
    "\uFEFF" +
    rows
      .map((r) =>
        r
          .map((c) => {
            const s = String(c ?? "");
            return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(",")
      )
      .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 1500);
}

export function ReviewBankCh1Ch2({ role }: ReviewBankCh1Ch2Props) {
  const [chapterFilter, setChapterFilter] = useState<"all" | "1" | "2">("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "mcq" | "fill">("all");
  const [search, setSearch] = useState("");
  const [showAllAnswers, setShowAllAnswers] = useState(role === "lecturer");

  // Practice / Quiz state
  const [quizSize, setQuizSize] = useState<number>(0); // 0 = browse/practice all; >0 = timed random quiz subset
  const [quizIds, setQuizIds] = useState<string[]>([]);
  const [mcqAnswers, setMcqAnswers] = useState<Record<string, number>>({});
  const [fillAnswers, setFillAnswers] = useState<Record<string, string>>({});
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [hintShown, setHintShown] = useState<Record<string, boolean>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  const filteredQuestions = useMemo(() => {
    if (quizSize > 0 && quizIds.length > 0) {
      const byId = new Map(REVIEW_BANK_CH1_CH2.map((q) => [q.id, q]));
      return quizIds.map((id) => byId.get(id)).filter((q): q is ReviewQuestion => Boolean(q));
    }
    const qNorm = normalizeVietnamese(search);
    return REVIEW_BANK_CH1_CH2.filter((q) => {
      if (chapterFilter !== "all" && String(q.chapter) !== chapterFilter) return false;
      if (typeFilter !== "all" && q.type !== typeFilter) return false;
      if (qNorm) {
        const hay = normalizeVietnamese(
          `${q.id} ${q.lesson} ${q.topic} ${q.prompt} ${q.basis} ${q.law || ""}`
        );
        if (!hay.includes(qNorm)) return false;
      }
      return true;
    });
  }, [chapterFilter, typeFilter, search, quizSize, quizIds]);

  const startRandomQuiz = (count: number) => {
    const pool = REVIEW_BANK_CH1_CH2.filter((q) => {
      if (chapterFilter !== "all" && String(q.chapter) !== chapterFilter) return false;
      if (typeFilter !== "all" && q.type !== typeFilter) return false;
      return true;
    });
    const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, Math.min(count, pool.length));
    setQuizIds(shuffled.map((q) => q.id));
    setQuizSize(shuffled.length);
    setMcqAnswers({});
    setFillAnswers({});
    setCheckedIds({});
    setHintShown({});
    setQuizSubmitted(false);
    setShowAllAnswers(false);
  };

  const exitQuizMode = () => {
    setQuizSize(0);
    setQuizIds([]);
    setQuizSubmitted(false);
  };

  const stats = useMemo(() => {
    let answered = 0;
    let correct = 0;
    for (const q of filteredQuestions) {
      const isChecked = quizSubmitted || checkedIds[q.id];
      if (q.type === "mcq") {
        if (mcqAnswers[q.id] !== undefined) {
          answered++;
          if (isChecked && mcqAnswers[q.id] === q.correctIndex) correct++;
        }
      } else {
        if ((fillAnswers[q.id] || "").trim().length > 0) {
          answered++;
          if (isChecked && isFillCorrect(q, fillAnswers[q.id] || "")) correct++;
        }
      }
    }
    const gradedTotal = quizSubmitted
      ? filteredQuestions.length
      : filteredQuestions.filter((q) => checkedIds[q.id]).length;
    return {
      total: filteredQuestions.length,
      answered,
      correct,
      gradedTotal,
      score10:
        gradedTotal > 0 ? Math.round((correct / gradedTotal) * 100) / 10 : 0,
    };
  }, [filteredQuestions, mcqAnswers, fillAnswers, checkedIds, quizSubmitted]);

  const handleExportAll100Csv = () => {
    const rows: string[][] = [
      [
        "STT",
        "Mã câu",
        "Chương",
        "Bài / Mục",
        "Chủ đề",
        "Dạng câu",
        "Mức độ",
        "Nội dung câu hỏi",
        "Phương án A",
        "Phương án B",
        "Phương án C",
        "Phương án D",
        "Đáp án đúng",
        "Giải thích",
        "Căn cứ giáo trình",
        "Căn cứ pháp luật",
      ],
    ];
    REVIEW_BANK_CH1_CH2.forEach((q, idx) => {
      const ans =
        q.type === "mcq"
          ? ["A", "B", "C", "D"][q.correctIndex ?? 0]
          : q.blankAnswer || "";
      rows.push([
        String(idx + 1),
        q.id,
        `Chương ${q.chapter}`,
        q.lesson,
        q.topic,
        q.type === "mcq" ? "Trắc nghiệm" : "Điền từ vào chỗ trống",
        q.level,
        q.prompt,
        q.options?.[0] || "",
        q.options?.[1] || "",
        q.options?.[2] || "",
        q.options?.[3] || "",
        ans,
        q.explain,
        q.basis,
        q.law || "",
      ]);
    });
    downloadCsv("CTUMP_OnTap_100Cau_Chuong1_Chuong2_2026.csv", rows);
  };

  const handleExport70McqForArena = () => {
    const rows: string[][] = [
      [
        "ma",
        "chuong",
        "chu_de",
        "muc_do",
        "cau_hoi",
        "a",
        "b",
        "c",
        "d",
        "dap_an_dung",
        "giai_thich",
        "can_cu",
        "can_cu_phap_luat",
      ],
    ];
    REVIEW_BANK_CH1_CH2.filter((q) => q.type === "mcq").forEach((q) => {
      rows.push([
        q.id,
        String(q.chapter),
        q.topic,
        q.level,
        q.prompt,
        q.options?.[0] || "",
        q.options?.[1] || "",
        q.options?.[2] || "",
        q.options?.[3] || "",
        ["A", "B", "C", "D"][q.correctIndex ?? 0],
        q.explain,
        q.basis,
        q.law || "",
      ]);
    });
    downloadCsv("CTUMP_70Cau_TracNghiem_Chuong1_2_NapDauTruong.csv", rows);
  };

  return (
    <div className="space-y-5">
      {/* HEADER BANNER */}
      <div className="overflow-hidden rounded-3xl bg-gradient-to-r from-[#002B5C] via-[#004389] to-[#C8102E] p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-extrabold">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              BÁM SÁT 100% GIÁO TRÌNH PHÁP LUẬT ĐẠI CƯƠNG CTUMP (2026)
            </span>
            <h2 className="text-xl font-extrabold sm:text-2xl">
              Bộ 100 Câu Hỏi Ôn Tập Chương 1 &amp; Chương 2 (Trắc Nghiệm + Điền Từ)
            </h2>
            <p className="max-w-3xl text-xs text-blue-100 sm:text-sm">
              Gồm <b>{REVIEW_BANK_STATS.mcqCount} câu trắc nghiệm 4 phương án</b> và{" "}
              <b>{REVIEW_BANK_STATS.fillCount} câu điền từ vào chỗ trống</b> ({REVIEW_BANK_STATS.ch1Count}{" "}
              câu Chương 1 + {REVIEW_BANK_STATS.ch2Count} câu Chương 2 đủ 5 ngành luật: Hiến pháp,
              Dân sự, Hình sự, Hôn nhân &amp; Gia đình, Lao động), kèm giải thích &amp; điều luật
              cập nhật 2025–2027.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportAll100Csv}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2.5 text-xs font-extrabold text-slate-950 shadow hover:bg-amber-300"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Tải trọn bộ 100 câu (Excel/CSV)
            </button>
            {role === "lecturer" && (
              <button
                type="button"
                onClick={handleExport70McqForArena}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2.5 text-xs font-extrabold text-white hover:bg-white/25"
              >
                <Download className="h-4 w-4" />
                Tải 70 câu TN nạp Đấu trường / Đề thi
              </button>
            )}
          </div>
        </div>
      </div>

      {/* FILTER + QUIZ LAUNCHER BAR */}
      <div className="card-surface space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                exitQuizMode();
                setChapterFilter("all");
              }}
              className={
                chapterFilter === "all" && quizSize === 0
                  ? "btn-primary py-1.5 text-xs"
                  : "btn-outline py-1.5 text-xs"
              }
            >
              Tất cả ({REVIEW_BANK_STATS.total})
            </button>
            <button
              type="button"
              onClick={() => {
                exitQuizMode();
                setChapterFilter("1");
              }}
              className={
                chapterFilter === "1" && quizSize === 0
                  ? "btn-primary py-1.5 text-xs"
                  : "btn-outline py-1.5 text-xs"
              }
            >
              Chương 1 ({REVIEW_BANK_STATS.ch1Count})
            </button>
            <button
              type="button"
              onClick={() => {
                exitQuizMode();
                setChapterFilter("2");
              }}
              className={
                chapterFilter === "2" && quizSize === 0
                  ? "btn-primary py-1.5 text-xs"
                  : "btn-outline py-1.5 text-xs"
              }
            >
              Chương 2 ({REVIEW_BANK_STATS.ch2Count})
            </button>

            <span className="mx-1 hidden h-5 w-px bg-slate-200 sm:inline-block" />

            <button
              type="button"
              onClick={() => setTypeFilter("all")}
              className={
                typeFilter === "all" ? "btn-crimson py-1.5 text-xs" : "btn-outline py-1.5 text-xs"
              }
            >
              Cả 2 dạng
            </button>
            <button
              type="button"
              onClick={() => setTypeFilter("mcq")}
              className={
                typeFilter === "mcq" ? "btn-crimson py-1.5 text-xs" : "btn-outline py-1.5 text-xs"
              }
            >
              Trắc nghiệm ({REVIEW_BANK_STATS.mcqCount})
            </button>
            <button
              type="button"
              onClick={() => setTypeFilter("fill")}
              className={
                typeFilter === "fill" ? "btn-crimson py-1.5 text-xs" : "btn-outline py-1.5 text-xs"
              }
            >
              Điền từ ({REVIEW_BANK_STATS.fillCount})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => startRandomQuiz(20)}
              className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-emerald-800 hover:bg-emerald-100"
            >
              <Trophy className="h-3.5 w-3.5" />
              Thi thử nhanh 20 câu
            </button>
            <button
              type="button"
              onClick={() => startRandomQuiz(40)}
              className="inline-flex items-center gap-1 rounded-xl border border-blue-300 bg-blue-50 px-3 py-1.5 text-xs font-extrabold text-[#004389] hover:bg-blue-100"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Thi thử 40 câu
            </button>
            {quizSize > 0 && (
              <button
                type="button"
                onClick={exitQuizMode}
                className="btn-outline py-1.5 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Xem lại toàn bộ 100 câu
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAllAnswers((v) => !v)}
              className="btn-outline py-1.5 text-xs"
            >
              {showAllAnswers ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  Ẩn đáp án
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  Hiện đáp án &amp; giải thích
                </>
              )}
            </button>
          </div>
        </div>

        {/* Search + live score summary */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {quizSize === 0 ? (
            <div className="relative flex-1 min-w-[240px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo từ khóa, điều luật (VD: Điều 38, Điều 315, Thalassemia, 48 giờ, 2 cấp)..."
                className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs font-semibold text-slate-800 focus:border-[#004389] focus:outline-none"
              />
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#004389]">
              <Trophy className="h-4 w-4 text-amber-500" />
              Đang làm bài thi thử ngẫu nhiên {quizSize} câu · Đã trả lời {stats.answered}/
              {stats.total} câu
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-700">
              Hiển thị: {filteredQuestions.length} câu
            </span>
            {stats.gradedTotal > 0 && (
              <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-emerald-800">
                Đúng: {stats.correct}/{stats.gradedTotal} · Thang 10: {stats.score10}đ
              </span>
            )}
            {quizSize > 0 && !quizSubmitted && (
              <button
                type="button"
                onClick={() => setQuizSubmitted(true)}
                className="btn-crimson py-1.5 text-xs"
              >
                Nộp bài &amp; Chấm điểm
              </button>
            )}
          </div>
        </div>
      </div>

      {/* QUESTIONS LIST */}
      <div className="space-y-4">
        {filteredQuestions.map((q, idx) => {
          const revealed = showAllAnswers || quizSubmitted || Boolean(checkedIds[q.id]);
          const mcqPick = mcqAnswers[q.id];
          const fillVal = fillAnswers[q.id] || "";
          const fillOk = isFillCorrect(q, fillVal);
          const mcqOk = mcqPick === q.correctIndex;

          return (
            <article
              key={q.id}
              className="card-surface overflow-hidden p-4 sm:p-5 transition hover:border-blue-200"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-lg bg-[#004389] px-2.5 py-0.5 font-mono text-xs font-extrabold text-white">
                    Câu {idx + 1} · {q.id}
                  </span>
                  <span
                    className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${
                      q.type === "mcq"
                        ? "bg-blue-50 text-[#004389]"
                        : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    {q.type === "mcq" ? "Trắc nghiệm" : "Điền từ vào chỗ trống"}
                  </span>
                  <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                    {q.lesson}
                  </span>
                  <span className="rounded-lg bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-[#C8102E]">
                    {q.level}
                  </span>
                </div>

                {revealed && (q.type === "mcq" ? mcqPick !== undefined : fillVal.trim() !== "") && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                      (q.type === "mcq" ? mcqOk : fillOk)
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {(q.type === "mcq" ? mcqOk : fillOk) ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Chính xác
                      </>
                    ) : (
                      <>
                        <XCircle className="h-3.5 w-3.5" />
                        Chưa chính xác
                      </>
                    )}
                  </span>
                )}
              </div>

              <p className="mt-3 text-sm font-extrabold leading-relaxed text-slate-900 sm:text-base">
                {q.prompt}
              </p>

              {/* MCQ OPTIONS */}
              {q.type === "mcq" && q.options && (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {q.options.map((opt, oi) => {
                    const isPicked = mcqPick === oi;
                    const isRight = oi === q.correctIndex;
                    let cls =
                      "border-slate-200 bg-white text-slate-800 hover:border-[#004389] hover:bg-blue-50/50";
                    if (revealed) {
                      if (isRight) {
                        cls = "border-emerald-500 bg-emerald-50 text-emerald-950 font-bold";
                      } else if (isPicked && !isRight) {
                        cls = "border-rose-400 bg-rose-50 text-rose-900";
                      }
                    } else if (isPicked) {
                      cls = "border-[#004389] bg-blue-50 text-[#004389] ring-2 ring-[#004389]/20";
                    }
                    return (
                      <button
                        key={oi}
                        type="button"
                        disabled={quizSubmitted}
                        onClick={() => {
                          setMcqAnswers((prev) => ({ ...prev, [q.id]: oi }));
                          if (quizSize === 0) {
                            setCheckedIds((prev) => ({ ...prev, [q.id]: true }));
                          }
                        }}
                        className={`flex items-start gap-2.5 rounded-xl border-2 p-3 text-left text-xs font-semibold transition sm:text-sm ${cls}`}
                      >
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-extrabold ${
                            revealed && isRight
                              ? "bg-emerald-600 text-white"
                              : isPicked
                                ? "bg-[#004389] text-white"
                                : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {String.fromCharCode(65 + oi)}
                        </span>
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* FILL-IN-THE-BLANK INPUT */}
              {q.type === "fill" && (
                <div className="mt-3 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      disabled={quizSubmitted}
                      value={fillVal}
                      onChange={(e) =>
                        setFillAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && quizSize === 0) {
                          setCheckedIds((prev) => ({ ...prev, [q.id]: true }));
                        }
                      }}
                      placeholder="Nhập từ / cụm từ hoặc con số điền vào chỗ trống..."
                      className="min-w-[260px] flex-1 rounded-xl border-2 border-slate-200 px-3.5 py-2 text-sm font-bold text-slate-900 focus:border-[#004389] focus:outline-none"
                    />
                    {quizSize === 0 && (
                      <button
                        type="button"
                        onClick={() => setCheckedIds((prev) => ({ ...prev, [q.id]: true }))}
                        className="btn-primary py-2 text-xs"
                      >
                        Kiểm tra đáp án
                      </button>
                    )}
                    {q.hint && !revealed && (
                      <button
                        type="button"
                        onClick={() =>
                          setHintShown((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100"
                      >
                        <Lightbulb className="h-3.5 w-3.5" />
                        Gợi ý
                      </button>
                    )}
                  </div>
                  {hintShown[q.id] && !revealed && q.hint && (
                    <p className="rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900">
                      Gợi ý: {q.hint}
                    </p>
                  )}
                </div>
              )}

              {/* EXPLANATION & BASIS */}
              {revealed && (
                <div className="mt-3 rounded-2xl border border-blue-100 bg-slate-50 p-3 text-xs space-y-1">
                  <div className="font-extrabold text-emerald-800">
                    Đáp án chuẩn:{" "}
                    {q.type === "mcq"
                      ? `${String.fromCharCode(65 + (q.correctIndex ?? 0))}. ${
                          q.options?.[q.correctIndex ?? 0]
                        }`
                      : q.blankAnswer}
                  </div>
                  <p className="text-slate-700">
                    <b>Giải thích:</b> {q.explain}
                  </p>
                  <p className="text-slate-500">
                    <HelpCircle className="mr-1 inline h-3.5 w-3.5 text-[#004389]" />
                    <b>Căn cứ giáo trình:</b> {q.basis}
                    {q.law ? ` · Căn cứ pháp luật: ${q.law}` : ""}
                  </p>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
