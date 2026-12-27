"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  LayoutGrid,
  Lock,
  Maximize2,
  Minimize2,
  Play,
  Presentation,
  XCircle,
} from "lucide-react";
import type {
  Attempt,
  Lesson,
  LessonProgress,
  Question,
  SlideData,
  SlideElement,
} from "@/lib/types";

interface PptxLessonViewerProps {
  lesson: Lesson & { hasPptxDownload?: boolean };
  questions: Question[];
  initialAttempts: Attempt[];
  initialProgress: LessonProgress | null;
  studentWatermark?: string;
  onProgressUpdated: (progress: LessonProgress) => void;
}

function getBorderRadiusForGeom(geom?: string): string | undefined {
  if (!geom) return undefined;
  const g = geom.toLowerCase();
  if (g === "ellipse" || g === "oval") return "9999px";
  if (g.includes("round") || g.includes("pill") || g === "flowChartAlternateProcess".toLowerCase()) {
    return "10px";
  }
  return undefined;
}

function SlideCanvasElement({ el }: { el: SlideElement }) {
  const baseStyle: React.CSSProperties = {
    position: "absolute",
    left: `${el.x}%`,
    top: `${el.y}%`,
    width: `${el.w}%`,
    height: `${el.h}%`,
    zIndex: el.zIndex,
    transform: el.rot ? `rotate(${el.rot}deg)` : undefined,
    transformOrigin: "center center",
    boxSizing: "border-box",
  };

  if (el.kind === "image" && el.imageSrc) {
    const [l,t,r,b]=el.crop||[0,0,0,0]
    const sx=100/Math.max(.01,1-l-r),sy=100/Math.max(.01,1-t-b)
    return (
      <div style={baseStyle} className="overflow-hidden">
        <img
          src={el.imageSrc}
          alt="Minh họa bài giảng"
          draggable={false}
          className="absolute max-w-none select-none"
          style={{width:sx+'%',height:sy+'%',left:-l*sx+'%',top:-t*sy+'%',objectFit:'fill'}}
        />
      </div>
    );
  }

  if (el.kind === "table" && el.tableRows && el.tableRows.length > 0) {
    return (
      <div style={baseStyle} className="overflow-hidden rounded-[4px] shadow-sm">
        <table className="h-full w-full border-collapse text-[12px] leading-snug">
          <tbody>
            {el.tableRows.map((row, rIdx) => (
              <tr key={rIdx}>
                {row.map((cell, cIdx) => (
                  <td
                    key={cIdx}
                    style={{
                      backgroundColor:
                        cell.fill || (rIdx === 0 ? "#004389" : rIdx % 2 === 1 ? "#F8FAFC" : "#FFFFFF"),
                      color: cell.color || (rIdx === 0 ? "#FFFFFF" : "#1E293B"),
                      fontWeight: cell.bold || rIdx === 0 ? 700 : 400,
                      textAlign: cell.align || "left",
                    }}
                    className="border border-slate-300/80 px-2.5 py-1.5 align-middle"
                  >
                    {cell.text}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (el.kind === "shape") {
    const isLine =
      el.geom === "line" ||
      el.geom === "straightConnector1" ||
      el.h < 0.7 ||
      el.w < 0.5;

    if (isLine && (!el.paragraphs || el.paragraphs.length === 0)) {
      const lineColor = el.stroke || el.fill || "#CBD5E1";
      return (
        <div
          style={{
            ...baseStyle,
            backgroundColor: lineColor,
            minHeight: el.h < 0.7 ? "2px" : undefined,
            minWidth: el.w < 0.5 ? "2px" : undefined,
          }}
        />
      );
    }

    const justifyContent =
      el.vAlign === "middle"
        ? "center"
        : el.vAlign === "bottom"
          ? "flex-end"
          : "flex-start";

    const hasFillOrStroke = Boolean(el.fill || el.stroke);

    const isGradientFill = Boolean(el.fill && el.fill.includes("gradient"));

    return (
      <div
        style={{
          ...baseStyle,
          backgroundColor: !isGradientFill ? el.fill || undefined : undefined,
          backgroundImage: isGradientFill ? el.fill : undefined,
          border: el.stroke
            ? `${Math.max(1, el.strokeWidthPt || 1)}px solid ${el.stroke}`
            : undefined,
          borderRadius: getBorderRadiusForGeom(el.geom),
          display: "flex",
          flexDirection: "column",
          justifyContent,
          padding:el.inset?.map(n=>n+'px').join(' ')||(hasFillOrStroke?'3.6px 7.2px':'0px'),
          overflow: "hidden",
        }}
      >
        {el.paragraphs && el.paragraphs.length > 0 && (
          <div style={{fontSize:0}}>
            {el.paragraphs.map((p, pIdx) => (
              <div
                key={pIdx}
                style={{
                  textAlign: p.align || "left",
                  paddingLeft: p.level ? `${p.level * 18}px` : undefined,
                  lineHeight: 1.15, whiteSpace:'pre-wrap',fontSize:(p.runs[0]?.fontSizePt||14)+'px',
                }}
                className="flex items-start gap-1.5 break-words"
              >
                {p.bullet && (
                  <span
                    style={{
                      color: p.runs[0]?.color || "#004389",
                      fontSize: `${p.runs[0]?.fontSizePt || 14}px`,
                    }}
                    className="shrink-0 leading-[1.32]"
                  >
                    {p.bullet}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  {p.runs.map((r, rIdx) => (
                    <span
                      key={rIdx}
                      style={{
                        fontSize:(r.fontSizePt||14)+'px',
                        fontFamily:r.face?'"'+r.face+'", Calibri, Arial, sans-serif':undefined,
                        fontWeight: r.bold ? 700 : 400,
                        fontStyle: r.italic ? "italic" : "normal",
                        textDecoration: r.underline ? "underline" : "none",
                        color: r.color || "#111827",
                      }}
                    >
                      {r.text}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return null;
}

/**
 * Clean CTUMP 16:9 PowerPoint Master Fallback for seeded/manual slides without OOXML coordinates.
 * Never renders lecturer speaker notes!
 */
function MasterSlideFallback({
  slide,
  chapter,
  slideNumber,
  totalSlides,
}: {
  slide: SlideData;
  chapter: string;
  slideNumber: number;
  totalSlides: number;
}) {
  const hasImages = Boolean(slide.images && slide.images.length > 0);
  const isCoverSlide = slideNumber === 1 && slide.bullets.length <= 4;

  if (isCoverSlide) {
    return (
      <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-gradient-to-br from-[#00224A] via-[#004389] to-[#0B5ED7] p-12 text-white">
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/5" />
        <div className="absolute -bottom-20 -left-16 h-64 w-64 rounded-full bg-[#C8102E]/25" />
        <div className="absolute inset-x-0 top-0 h-2 bg-gradient-to-r from-[#C8102E] via-amber-400 to-sky-300" />

        <div className="relative z-10 flex items-center justify-between">
          <span className="rounded-full border border-white/25 bg-white/10 px-4 py-1 text-xs font-bold uppercase tracking-widest text-sky-100">
            {chapter}
          </span>
          <span className="font-mono text-xs font-bold text-blue-200">
            TRƯỜNG ĐẠI HỌC Y DƯỢC CẦN THƠ
          </span>
        </div>

        <div className="relative z-10 my-auto max-w-3xl">
          <div className="mb-4 h-1.5 w-20 rounded-full bg-[#C8102E]" />
          <h2 className="text-[34px] font-extrabold leading-tight tracking-tight text-white">
            {slide.title}
          </h2>
          {slide.bullets.length > 0 && (
            <div className="mt-6 space-y-2.5">
              {slide.bullets.map((b, i) => (
                <p key={i} className="text-[17px] font-medium leading-relaxed text-blue-100">
                  {b}
                </p>
              ))}
            </div>
          )}
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-white/15 pt-4 text-xs text-blue-200">
          <span>Học phần Pháp luật Đại cương · Thượng tôn pháp luật – Vững vàng y đức</span>
          <span className="font-mono font-bold">
            {slideNumber} / {totalSlides}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-white text-slate-900">
      {/* PowerPoint Master Header Band */}
      <div className="flex items-center justify-between bg-gradient-to-r from-[#002B5C] via-[#004389] to-[#0B5ED7] px-10 py-5 text-white">
        <div className="min-w-0 pr-4">
          <p className="text-[11px] font-bold uppercase tracking-widest text-sky-200">{chapter}</p>
          <h2 className="mt-1 truncate text-[24px] font-extrabold leading-tight">{slide.title}</h2>
        </div>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 font-mono text-sm font-extrabold">
          {slideNumber}
        </div>
      </div>
      <div className="h-1 w-full bg-gradient-to-r from-[#C8102E] via-[#C8102E]/70 to-transparent" />

      {/* Main Content Body */}
      <div
        className={`grid flex-1 gap-6 overflow-hidden px-10 py-7 ${
          hasImages ? "grid-cols-12" : "grid-cols-1"
        }`}
      >
        <div
          className={`flex flex-col justify-center space-y-3.5 ${
            hasImages ? "col-span-7" : "col-span-12"
          }`}
        >
          {slide.bullets.map((bullet, i) => (
            <div
              key={i}
              className="flex items-start gap-3.5 rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-3"
            >
              <span className="mt-1.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#004389] text-[11px] font-bold text-white">
                {i + 1}
              </span>
              <p className="text-[16px] leading-snug text-slate-800">{bullet}</p>
            </div>
          ))}
        </div>

        {hasImages && (
          <div className="col-span-5 flex flex-col items-center justify-center gap-3 overflow-hidden">
            {slide.images!.map((src, i) => (
              <img
                key={i}
                src={src}
                alt={`Hình minh họa slide ${slideNumber}`}
                draggable={false}
                className="max-h-[340px] w-full rounded-xl border border-slate-200 bg-white object-contain p-2 shadow-sm"
              />
            ))}
          </div>
        )}
      </div>

      {/* PowerPoint Master Footer */}
      <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-10 py-2.5 text-[11px] font-semibold text-slate-500">
        <span>Trường Đại học Y Dược Cần Thơ · Pháp luật Đại cương</span>
        <span className="font-mono font-bold text-[#004389]">
          Slide {slideNumber} / {totalSlides}
        </span>
      </div>
    </div>
  );
}

export function PptxLessonViewer({
  lesson,
  questions,
  initialAttempts,
  initialProgress,
  studentWatermark,
  onProgressUpdated,
}: PptxLessonViewerProps) {
  const slides = lesson.slides || [];
  const presentationRef = useRef<HTMLDivElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [slideInput, setSlideInput] = useState("1");
  const [showFilmstrip, setShowFilmstrip] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [stageSize, setStageSize] = useState({ width: 960, height: 540 });

  const [viewedSlides, setViewedSlides] = useState<number[]>(
    initialProgress?.viewedSlides?.length ? initialProgress.viewedSlides : [1]
  );
  const [attempts, setAttempts] = useState<Attempt[]>(initialAttempts);
  const [progress, setProgress] = useState<LessonProgress | null>(initialProgress);

  // Post-lecture quiz runner state
  const [practice, setPractice] = useState(false);
  const [hits, setHits] = useState<number | null>(null);
  const [quizStarted, setQuizStarted] = useState(false);
  const [activeQIndex, setActiveQIndex] = useState(0);
  const [countdown, setCountdown] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    status: Attempt["status"];
    scoreDelta: number;
    correctOptionIndex: number;
    explanation: string;
  } | null>(null);

  const currentSlide = slides[currentIndex];
  const logicalWidth = currentSlide?.layout?.widthPt || 960;
  const logicalHeight = currentSlide?.layout?.heightPt || 540;
  const hasRichLayout = Boolean(
    currentSlide?.layout && currentSlide.layout.elements && currentSlide.layout.elements.length > 0
  );

  const allSlidesViewed =
    slides.length === 0 || viewedSlides.length >= slides.length || Boolean(progress?.completedContent);

  const unansweredQuestions = useMemo(
    () => questions.filter((q) => !attempts.some((a) => a.questionId === q.id)),
    [questions, attempts]
  );

  // Keep slide jump input synced
  useEffect(() => {
    setSlideInput(String(currentIndex + 1));
  }, [currentIndex]);

  // Observe available stage width/height so PowerPoint 16:9 / 4:3 canvas scales 100% faithfully
  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isFullscreen]);

  // Listen to fullscreen changes
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // PowerPoint keyboard shortcuts (Left/Right arrows, PageUp/PageDown)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (quizStarted) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        setCurrentIndex((i) => Math.min(slides.length - 1, i + 1));
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        setCurrentIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [quizStarted, slides.length]);

  // Track viewed slides & sync to backend
  useEffect(() => {
    if (!currentSlide) return;
    const slideNum = currentSlide.index || currentIndex + 1;
    setViewedSlides((prev) => {
      if (prev.includes(slideNum)) return prev;
      const next = [...prev, slideNum].sort((a, b) => a - b);
      const completedContent = next.length >= slides.length;
      fetch(`/api/lessons/${lesson.id}/progress`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          viewedSlides: next,
          completedContent,
        }),
      })
        .then((r) => r.json())
        .then((d) => {
          if (d.progress) {
            setProgress(d.progress);
            onProgressUpdated(d.progress);
          }
        })
        .catch(() => {});
      return next;
    });
  }, [currentIndex, currentSlide, lesson.id, slides.length, onProgressUpdated]);

  const toggleFullscreen = () => {
    const el = presentationRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleJumpSlide = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseInt(slideInput, 10);
    if (!Number.isNaN(num) && num >= 1 && num <= slides.length) {
      setCurrentIndex(num - 1);
    } else {
      setSlideInput(String(currentIndex + 1));
    }
  };

  // Compute exact canvas scale
  const scale = useMemo(() => {
    const availW = Math.max(280, stageSize.width);
    if (isFullscreen && stageSize.height > 200) {
      return Math.min(availW / logicalWidth, stageSize.height / logicalHeight);
    }
    return availW / logicalWidth;
  }, [stageSize.width, stageSize.height, isFullscreen, logicalWidth, logicalHeight]);

  const scaledW = Math.round(logicalWidth * scale);
  const scaledH = Math.round(logicalHeight * scale);

  const activeQuestion = quizStarted ? questions[activeQIndex] || null : null;
  const existingAttemptForActive =
    activeQuestion && !practice
      ? attempts.find((a) => a.questionId === activeQuestion.id)
      : undefined;

  const submitAnswer = async (
    q: Question,
    selectedOptionIndex: number | null,
    timedOut = false
  ) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/lessons/${lesson.id}/attempt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          practice,
          questionId: q.id,
          selectedOptionIndex,
          timedOut,
          responseTimeMs: Math.max(0, ((q.timeLimitSeconds || 10) - countdown) * 1000),
        }),
      });
      const data = await res.json();
      if (practice) {
        if (!res.ok || !data.alreadyAnswered) {
          window.alert(data.error || "Không thể kiểm tra đáp án.");
          setQuizStarted(false);
          setPractice(false);
          setHits(null);
          return;
        }
        const correct = !timedOut && selectedOptionIndex === data.correctOptionIndex;
        if (correct) setHits((n) => (n ?? 0) + 1);
        setFeedback({
          status: timedOut ? "timed_out" : correct ? "answered_correct" : "answered_wrong",
          scoreDelta: 0,
          correctOptionIndex: data.correctOptionIndex,
          explanation: data.explanation || "",
        });
        return;
      }
      if (res.ok && data.attempt) {
        setAttempts((prev) =>
          prev.some((a) => a.questionId === data.attempt.questionId)
            ? prev
            : [...prev, data.attempt]
        );
        if (data.progress) {
          setProgress(data.progress);
          onProgressUpdated(data.progress);
        }
        setFeedback({
          status: data.attempt.status,
          scoreDelta: data.attempt.scoreDelta,
          correctOptionIndex: data.correctOptionIndex,
          explanation: data.explanation || "",
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (!quizStarted || !activeQuestion || existingAttemptForActive || feedback || submitting) return;
    if (countdown <= 0) {
      void submitAnswer(activeQuestion, null, true);
      return;
    }
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quizStarted, activeQuestion?.id, existingAttemptForActive, feedback, submitting, countdown]);

  const startQuiz = () => {
    const firstUnansweredIdx = questions.findIndex(
      (q) => !attempts.some((a) => a.questionId === q.id)
    );
    const idx = firstUnansweredIdx >= 0 ? firstUnansweredIdx : 0;
    setActiveQIndex(idx);
    setFeedback(null);
    setCountdown(questions[idx]?.timeLimitSeconds || lesson.defaultTimeoutSeconds || 10);
    setQuizStarted(true);
  };

  const goNextQuestion = () => {
    const nextIdx = activeQIndex + 1;
    if (nextIdx < questions.length) {
      setActiveQIndex(nextIdx);
      setFeedback(null);
      setCountdown(questions[nextIdx].timeLimitSeconds || lesson.defaultTimeoutSeconds || 10);
    } else {
      setPractice(false);
      setQuizStarted(false);
    }
  };

  const viewedPct = slides.length > 0 ? Math.min(100, Math.round((viewedSlides.length / slides.length) * 100)) : 100;

  return (
    <div
      className="space-y-5 select-none print:hidden"
      onContextMenu={(e) => e.preventDefault()}
      onCopy={(e) => e.preventDefault()}
    >
      {/* POWERPOINT SLIDE SHOW THEATER */}
      <div
        ref={presentationRef}
        className={`flex flex-col overflow-hidden rounded-2xl border-2 border-[#004389]/30 bg-slate-950 shadow-2xl ${
          isFullscreen ? "h-screen w-screen rounded-none border-0" : ""
        }`}
      >
        {/* Top Presentation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-[#001D3D] via-[#003566] to-[#004389] px-4 py-2.5 text-white">
          <div className="flex min-w-0 items-center gap-2 text-xs font-bold sm:text-sm">
            <Presentation className="h-4 w-4 shrink-0 text-amber-300" />
            <span className="truncate">{lesson.title}</span>
            <span className="hidden rounded-md bg-white/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-200 md:inline">
              PowerPoint Slide Show
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold">
              Đã xem {Math.min(viewedSlides.length, slides.length)}/{slides.length} ({viewedPct}%)
            </span>
            <span className="hidden items-center gap-1 rounded-full bg-[#C8102E]/90 px-2.5 py-1 text-[11px] font-bold text-white sm:inline-flex">
              <Lock className="h-3 w-3" />
              Nội bộ · Không tải xuống
            </span>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-white/25"
              title={isFullscreen ? "Thoát trình chiếu toàn màn hình" : "Trình chiếu toàn màn hình"}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Thu nhỏ</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Toàn màn hình</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Dark Presentation Stage Framing the Exact 16:9 / 4:3 PowerPoint Slide */}
        <div
          className={`relative flex items-center justify-center bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 px-3 py-4 sm:px-6 sm:py-6 ${
            isFullscreen ? "min-h-0 flex-1" : ""
          }`}
        >
          {/* Floating Edge Navigation Arrows (PowerPoint Style) */}
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            aria-label="Slide trước"
            className="absolute left-2 top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-slate-900/75 text-white shadow-lg ring-1 ring-white/20 backdrop-blur-sm transition hover:bg-[#004389] disabled:opacity-25 lg:flex"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            disabled={currentIndex >= slides.length - 1}
            onClick={() => setCurrentIndex((i) => Math.min(slides.length - 1, i + 1))}
            aria-label="Slide tiếp theo"
            className="absolute right-2 top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-slate-900/75 text-white shadow-lg ring-1 ring-white/20 backdrop-blur-sm transition hover:bg-[#004389] disabled:opacity-25 lg:flex"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          {/* Responsive Measure Container */}
          <div
            ref={stageContainerRef}
            className={`flex w-full max-w-[1040px] items-center justify-center ${
              isFullscreen ? "h-full max-w-none" : ""
            }`}
          >
            {currentSlide ? (
              <div
                style={{ width: `${scaledW}px`, height: `${scaledH}px` }}
                className="relative overflow-hidden rounded-lg bg-white shadow-[0_20px_60px_rgba(0,0,0,0.65)] ring-1 ring-white/15"
              >
                {/* Exact Logical PowerPoint Canvas Scaled Uniformly */}
                <div
                  style={(() => {
                    const bg = hasRichLayout ? currentSlide.layout?.background || "#FFFFFF" : "#FFFFFF";
                    const bgImg = hasRichLayout ? currentSlide.layout?.backgroundImage : undefined;
                    const isGrad = bg.includes("gradient");
                    return {
                      width: `${logicalWidth}px`,
                      height: `${logicalHeight}px`,
                      transform: `scale(${scale})`,
                      transformOrigin: "top left",
                      backgroundColor: bgImg ? "#FFFFFF" : isGrad ? "#002B5C" : bg,
                      backgroundImage: bgImg ? `url(${bgImg})` : isGrad ? bg : "none",
                      backgroundSize: bgImg ? "cover" : undefined,
                      backgroundPosition: bgImg ? "center" : undefined,
                      position: "relative" as const,
                      overflow: "hidden" as const,
                      fontFamily: 'Calibri, Arial, sans-serif',
                    };
                  })()}
                >
                  {hasRichLayout ? (
                    [...(currentSlide.layout?.elements || [])]
                      .sort((a, b) => a.zIndex - b.zIndex)
                      .map((el, idx) => <SlideCanvasElement key={idx} el={el} />)
                  ) : (
                    <MasterSlideFallback
                      slide={currentSlide}
                      chapter={lesson.chapter}
                      slideNumber={currentIndex + 1}
                      totalSlides={slides.length}
                    />
                  )}

                  {/* Subtle Anti-Leak Diagonal Student Watermark */}
                  {studentWatermark && (
                    <div className="pointer-events-none absolute inset-0 z-[999] flex items-center justify-center overflow-hidden">
                      <span className="-rotate-12 whitespace-nowrap font-mono text-[22px] font-extrabold tracking-widest text-[#004389]/[0.055]">
                        CTUMP · {studentWatermark} · BẢN QUYỀN BÀI GIẢNG
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="py-16 text-center text-sm text-slate-400">
                Chưa có slide hiển thị.
              </div>
            )}
          </div>
        </div>

        {/* Collapsible Slide Sorter Filmstrip Drawer */}
        {showFilmstrip && slides.length > 0 && (
          <div className="border-t border-white/10 bg-slate-900/95 px-4 py-3">
            <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-slate-300">
              <span>Danh sách {slides.length} slide (nhấn để chuyển nhanh)</span>
              <span className="text-emerald-400">
                ✓ Đã xem {Math.min(viewedSlides.length, slides.length)}/{slides.length}
              </span>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1.5">
              {slides.map((s, idx) => {
                const seen = viewedSlides.includes(s.index || idx + 1);
                const active = idx === currentIndex;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`flex w-36 shrink-0 flex-col justify-between rounded-lg border p-2 text-left transition ${
                      active
                        ? "border-amber-400 bg-[#004389] text-white shadow-md"
                        : seen
                          ? "border-emerald-500/40 bg-slate-800/90 text-slate-200 hover:border-sky-400"
                          : "border-white/10 bg-slate-800/60 text-slate-400 hover:border-white/30"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-extrabold">
                      <span>SLIDE {idx + 1}</span>
                      {seen && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] font-medium leading-tight">
                      {s.title || `Slide ${idx + 1}`}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Sleek PowerPoint Presenter Bottom Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#00152D] px-4 py-2.5 text-white">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/20 disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" />
              Slide trước
            </button>

            <button
              type="button"
              disabled={currentIndex >= slides.length - 1}
              onClick={() => setCurrentIndex((i) => Math.min(slides.length - 1, i + 1))}
              className="inline-flex items-center gap-1 rounded-lg bg-[#C8102E] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-red-600 disabled:opacity-35"
            >
              Slide tiếp
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Compact Slide Jumper & Progress Bar (replaces 62 wrapping buttons!) */}
          <div className="flex flex-1 items-center justify-center gap-3 min-w-[200px]">
            <form onSubmit={handleJumpSlide} className="flex items-center gap-1.5 text-xs font-bold">
              <span className="text-slate-300">Slide</span>
              <input
                type="number"
                min={1}
                max={Math.max(1, slides.length)}
                value={slideInput}
                onChange={(e) => setSlideInput(e.target.value)}
                onBlur={handleJumpSlide}
                className="w-14 rounded-md border border-white/20 bg-slate-900 px-2 py-1 text-center font-mono text-xs font-extrabold text-white focus:border-sky-400 focus:outline-none"
              />
              <span className="font-mono text-slate-300">/ {slides.length}</span>
            </form>

            <div className="hidden h-1.5 w-36 overflow-hidden rounded-full bg-white/15 sm:block">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-300"
                style={{ width: `${slides.length > 0 ? ((currentIndex + 1) / slides.length) * 100 : 0}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFilmstrip((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                showFilmstrip
                  ? "bg-amber-400 text-slate-950"
                  : "bg-white/10 text-sky-100 hover:bg-white/20"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Danh sách slide
            </button>
            <span className="hidden text-[11px] text-slate-400 xl:inline">
              Phím ← / → để chuyển slide
            </span>
          </div>
        </div>
      </div>

      {/* Post-Slide Mandatory Attendance Quiz Section */}
      <div className="card-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="flex items-center gap-2 text-base font-extrabold text-[#004389]">
              <BookOpenCheck className="h-5 w-5 text-[#C8102E]" />
              Câu hỏi điểm danh chuyên cần sau bài giảng ({attempts.length}/{questions.length})
            </h4>
            <p className="mt-1 text-xs text-slate-500">
              {practice
                ? "Luyện tập • Không thay đổi điểm chuyên cần."
                : "Xem hết toàn bộ slide để mở khóa bộ câu hỏi do giảng viên giao. Không trả lời kịp giờ ở lần làm chính thức sẽ bị trừ điểm chuyên cần."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#004389]">
              Điểm chuyên cần: {progress?.attendanceScore ?? 0} /{" "}
              {progress?.maxScore ?? lesson.attendancePoints}
            </span>
            {(progress?.totalPenalty ?? 0) > 0 && (
              <span className="rounded-xl bg-red-50 px-3 py-1.5 text-xs font-bold text-[#C8102E]">
                Bị trừ: -{progress?.totalPenalty}
              </span>
            )}
          </div>
        </div>

        {!allSlidesViewed ? (
          <div className="mt-4 flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <Lock className="h-5 w-5 shrink-0 text-[#C8102E]" />
            <span>
              Vui lòng xem đủ <strong>{slides.length}/{slides.length} slide</strong> bài giảng ở trên
              (hiện đã xem {viewedSlides.length}/{slides.length}) để mở khóa câu hỏi chuyên cần!
            </span>
          </div>
        ) : unansweredQuestions.length === 0 && !quizStarted ? (
          <div className="mt-4 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            <span>
              Bạn đã hoàn thành toàn bộ {questions.length} câu hỏi chuyên cần của bài giảng này!
              {hits !== null && (
                <span className="block">
                  Lần luyện tập vừa rồi đúng {hits}/{questions.length} câu.
                </span>
              )}
              {questions.length > 0 && (
                <button
                  type="button"
                  className="btn-outline my-2 block"
                  onClick={() => {
                    setHits(0);
                    setPractice(true);
                    startQuiz();
                  }}
                >
                  Làm lại để luyện tập (giữ nguyên điểm)
                </button>
              )}
              Điểm ghi nhận: <strong>{progress?.attendanceScore ?? 0}</strong> điểm.
            </span>
          </div>
        ) : !quizStarted ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50/70 p-4">
            <p className="text-sm font-medium text-slate-700">
              Bạn đã đọc xong bài giảng! Còn{" "}
              <strong className="text-[#C8102E]">{unansweredQuestions.length} câu hỏi</strong> cần trả
              lời để hoàn tất chấm điểm chuyên cần.
            </p>
            <button type="button" onClick={startQuiz} className="btn-crimson">
              <Play className="h-4 w-4" />
              Bắt đầu trả lời câu hỏi chuyên cần
            </button>
          </div>
        ) : activeQuestion ? (
          <div className="mt-5 overflow-hidden rounded-2xl border border-[#004389]/25 bg-slate-50">
            <div
              className={`flex items-center justify-between px-5 py-3 text-white ${
                !feedback && !existingAttemptForActive && countdown <= 3
                  ? "bg-[#C8102E]"
                  : "bg-[#004389]"
              }`}
            >
              <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
                <FileText className="h-4 w-4" />
                Câu hỏi {activeQIndex + 1} / {questions.length}
              </span>
              {!feedback && !existingAttemptForActive && (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1 font-mono text-sm font-extrabold">
                  <Clock className="h-4 w-4" />
                  {countdown}s
                </span>
              )}
            </div>

            <div className="p-5">
              <p className="text-base font-bold text-slate-900">{activeQuestion.prompt}</p>
              <div className="mt-4 grid gap-2.5">
                {activeQuestion.options.map((opt, idx) => {
                  const isCorrectOpt =
                    feedback?.correctOptionIndex === idx ||
                    (existingAttemptForActive && activeQuestion.correctOptionIndex === idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={Boolean(feedback || existingAttemptForActive || submitting)}
                      onClick={() => submitAnswer(activeQuestion, idx, false)}
                      className={`flex items-start gap-3 rounded-xl border p-3.5 text-left text-sm transition ${
                        isCorrectOpt
                          ? "border-emerald-500 bg-emerald-50 font-bold text-emerald-900"
                          : "border-slate-200 bg-white text-slate-800 hover:border-[#004389] hover:bg-blue-50/70"
                      }`}
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#004389]/10 text-xs font-extrabold text-[#004389]">
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>

              {(feedback || existingAttemptForActive) && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-sm">
                  <div className="flex items-start gap-2.5">
                    {(feedback?.status || existingAttemptForActive?.status) ===
                    "answered_correct" ? (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600" />
                    ) : (feedback?.status || existingAttemptForActive?.status) === "timed_out" ? (
                      <AlertTriangle className="mt-0.5 h-5 w-5 text-[#C8102E]" />
                    ) : (
                      <XCircle className="mt-0.5 h-5 w-5 text-amber-600" />
                    )}
                    <div>
                      <p className="font-bold text-slate-800">
                        {practice
                          ? feedback?.status === "answered_correct"
                            ? "Chính xác!"
                            : feedback?.status === "timed_out"
                              ? "Hết giờ."
                              : "Chưa đúng."
                          : (feedback?.status || existingAttemptForActive?.status) ===
                              "answered_correct"
                            ? `Chính xác! (+${feedback?.scoreDelta ?? existingAttemptForActive?.scoreDelta} điểm)`
                            : (feedback?.status || existingAttemptForActive?.status) === "timed_out"
                              ? `Hết thời gian! Trừ ${Math.abs(feedback?.scoreDelta ?? existingAttemptForActive?.scoreDelta ?? 0)} điểm chuyên cần.`
                              : "Chưa đúng (0 điểm)."}
                      </p>
                      {(feedback?.explanation || activeQuestion.explanation) && (
                        <p className="mt-0.5 text-xs text-slate-500">
                          {feedback?.explanation || activeQuestion.explanation}
                        </p>
                      )}
                    </div>
                  </div>
                  <button type="button" onClick={goNextQuestion} className="btn-primary py-2 text-xs">
                    {activeQIndex + 1 < questions.length ? "Câu tiếp theo" : "Hoàn tất"}
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function TeacherSlides({id,close}:{id:string;close:()=>void}){
 const [deck,setDeck]=useState<Lesson|null>(null)
 const [i,jump]=useState(0)
 const [error,setError]=useState('')
 const [width,resize]=useState(0)
 const ref=useRef<HTMLDivElement>(null)
 useEffect(()=>{
 const ctrl=new AbortController()
 fetch('/api/lessons/'+encodeURIComponent(id),{signal:ctrl.signal,cache:'no-store'}).then(r=>r.json()).then(data=>{
 if(!data.lesson?.slides?.length)throw Error(data.error||'Không có slide để xem.')
 setDeck(data.lesson)
 }).catch(e=>{if(!ctrl.signal.aborted)setError(e.message)})
 const observer=new ResizeObserver(entries=>resize(entries[0].contentRect.width))
 if(ref.current)observer.observe(ref.current)
 return ()=>{ctrl.abort();observer.disconnect()}
 },[id])
 const [message,status]=useState('')
 async function restore(file:File){
   if(file.size>15*1024*1024||!file.size)return status('Giới hạn 15 MB')
   const upload=crypto.randomUUID(),step=3*1024*1024
   try{
     for(let n=0;n*step<file.size;n++){
       status('Đang đối chiếu '+(n+1)+'/'+Math.ceil(file.size/step))
       const data=new FormData()
       data.set('restoreLayout',id)
       data.set('uploadId',upload)
       data.set('part',String(n))
       data.set('fileSize',String(file.size))
       data.set('pptxFile',file.slice(n*step,(n+1)*step),file.name)
       const r=await fetch('/api/lessons',{method:'POST',body:data})
       const out=await r.json()
       if(!r.ok)throw Error(out.error||'Chưa lưu')
       if(out.restored){status('Đã lưu. Đóng rồi mở lại để xem.');return}
     }
   }catch(e){status(e instanceof Error?e.message:'Chưa lưu')}
 }
 const s=deck?.slides[i],a=s?.layout,w=a?.widthPt||960,h=a?.heightPt||540,bg=a?.background||'white'
 return <div className="fixed inset-0 z-[5000] bg-slate-950 overflow-auto p-3" role="dialog" aria-modal="true" aria-label="Xem trước slide">
 <div className="flex flex-wrap items-center justify-center gap-4 text-white pb-3 text-sm">
 <button className="rounded-lg bg-blue-800 px-3 py-2 disabled:opacity-50" disabled={!i} onClick={()=>jump(i-1)}>Trang trước</button>
 {deck&&<label>Slide <input className="w-16 text-slate-900 rounded p-1" aria-label="Số slide" type="number" value={i+1} min={1} max={deck.slides.length} onChange={e=>jump(Math.max(0,Math.min(deck.slides.length-1,Math.floor(Number(e.target.value)||1)-1)))}/> / {deck.slides.length}</label>}
 <button className="rounded-lg bg-blue-800 px-3 py-2 disabled:opacity-50" disabled={!deck||i+1>=deck.slides.length} onClick={()=>jump(i+1)}>Trang sau</button>
 {deck&&!deck.slides.some(s=>s.layout?.revision===2)&&<label>{message||'Khôi phục bố cục từ PPTX'} <input type="file" accept=".pptx" className="w-32" disabled={message.startsWith('Đang')||message.startsWith('Đã lưu')} onChange={e=>{const f=e.target.files?.[0];if(f)void restore(f);e.target.value=''}}/></label>}
 <button onClick={close} className="rounded-lg border px-3 py-2">Đóng xem trước</button></div>
 <div ref={ref} className="mx-auto overflow-hidden" style={{maxWidth:'calc((100dvh - 90px) * '+w/h+')',aspectRatio:w+'/'+h}}>
 {deck&&s?<div style={{width:w,height:h,transform:'scale('+width/w+')',transformOrigin:'top left',position:'relative',overflow:'hidden',fontFamily:'Calibri, Arial, sans-serif',background:a?.backgroundImage?'url('+a.backgroundImage+') center/cover':bg}}>
 {a?.elements.length?a.elements.map((el,k)=><SlideCanvasElement key={i+'-'+k} el={el}/>):<MasterSlideFallback slide={s} chapter={deck.chapter} slideNumber={i+1} totalSlides={deck.slides.length}/>}
 </div>:<p className="text-white text-center">{error||'Đang đọc bản trình chiếu…'}</p>}
 </div></div>
}
