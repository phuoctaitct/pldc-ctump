"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Lock,
  Play,
  XCircle,
} from "lucide-react";
import type { Attempt, Lesson, LessonProgress, Question } from "@/lib/types";

interface PptxLessonViewerProps {
  lesson: Lesson & { hasPptxDownload?: boolean };
  questions: Question[];
  initialAttempts: Attempt[];
  initialProgress: LessonProgress | null;
  studentWatermark?: string;
  onProgressUpdated: (progress: LessonProgress) => void;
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
  const [currentIndex, setCurrentIndex] = useState(0);
  const [viewedSlides, setViewedSlides] = useState<number[]>(
    initialProgress?.viewedSlides?.length ? initialProgress.viewedSlides : [1]
  );
  const [attempts, setAttempts] = useState<Attempt[]>(initialAttempts);
  const [progress, setProgress] = useState<LessonProgress | null>(initialProgress);

  // Post-lecture quiz runner state
  const [practice,setPractice] = useState(false);
  const [hits,setHits] = useState<number | null>(null);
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
  const allSlidesViewed =
    slides.length === 0 || viewedSlides.length >= slides.length || Boolean(progress?.completedContent);

  const unansweredQuestions = useMemo(
    () => questions.filter((q) => !attempts.some((a) => a.questionId === q.id)),
    [questions, attempts]
  );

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

  const activeQuestion = quizStarted ? questions[activeQIndex] || null : null;
  const existingAttemptForActive = activeQuestion && !practice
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
        if (correct) setHits(n => (n ?? 0) + 1);
        setFeedback({
          status: timedOut ? "timed_out" : correct ? "answered_correct" : "answered_wrong",
          scoreDelta: 0, correctOptionIndex:data.correctOptionIndex, explanation:data.explanation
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

  // Countdown while answering post-PPTX question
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

  return (
    <div
      className="space-y-5 select-none print:hidden"
      onContextMenu={(e) => e.preventDefault()}
      onCopy={(e) => e.preventDefault()}
    >
      {/* Slide Presentation Canvas */}
      <div className="overflow-hidden rounded-2xl border-2 border-[#004389]/20 bg-white shadow-lg">
        {/* Top Slide Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-[#002B5C] via-[#004389] to-[#0B5ED7] px-5 py-3 text-white">
          <div className="flex items-center gap-2 text-xs font-bold sm:text-sm">
            <FileText className="h-4 w-4 text-sky-200" />
            <span>{lesson.title}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
              Đã xem {Math.min(viewedSlides.length, slides.length)}/{slides.length} slide
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#C8102E]/90 px-2.5 py-1 text-[11px] font-bold text-white">
              <Lock className="h-3 w-3" />
              Nội bộ · Không tải xuống
            </span>
          </div>
        </div>

        {/* 16:9 Slide Stage */}
        {currentSlide ? (
          <div className="relative flex min-h-[340px] flex-col justify-between overflow-hidden bg-gradient-to-br from-white via-blue-50/30 to-slate-50 p-6 sm:min-h-[420px] sm:p-10">
            {/* Subtle Anti-Leak Diagonal Student Watermark */}
            {studentWatermark && (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center overflow-hidden">
                <span className="-rotate-12 whitespace-nowrap font-mono text-base font-extrabold tracking-widest text-[#004389]/[0.06] sm:text-2xl">
                  CTUMP · {studentWatermark} · BẢN QUYỀN BÀI GIẢNG
                </span>
              </div>
            )}
            {/* Subtle Crimson Accent Bar */}
            <div className="absolute left-0 top-0 h-full w-1.5 bg-gradient-to-b from-[#004389] via-[#0B5ED7] to-[#C8102E]" />

            <div>
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#C8102E]">
                <span>{lesson.chapter}</span>
                <span className="rounded-full bg-[#004389]/10 px-3 py-0.5 text-[#004389]">
                  Slide {currentIndex + 1} / {slides.length}
                </span>
              </div>

              <h3 className="mt-4 text-xl font-extrabold leading-snug text-[#004389] sm:text-2xl">
                {currentSlide.title}
              </h3>

              <div className="mt-5 grid gap-5 lg:grid-cols-12">
                <ul
                  className={`space-y-3 text-sm leading-relaxed text-slate-700 sm:text-base ${
                    currentSlide.images?.length ? "lg:col-span-7" : "lg:col-span-12"
                  }`}
                >
                  {currentSlide.bullets.map((bullet, i) => (
                    <li key={i} className="flex items-start gap-3">
                      <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#C8102E]" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>

                {currentSlide.images && currentSlide.images.length > 0 && (
                  <div className="flex flex-col gap-3 lg:col-span-5">
                    {currentSlide.images.map((src, i) => (
                      <img
                        key={i}
                        src={src}
                        alt={`Hình minh họa slide ${currentIndex + 1}`}
                        className="max-h-56 w-full rounded-xl border border-slate-200 bg-white object-contain p-2 shadow-sm"
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>

            {currentSlide.notes && (
              <div className="mt-6 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-2.5 text-xs text-[#004389]">
                <strong>Ghi chú giảng viên:</strong> {currentSlide.notes}
              </div>
            )}
          </div>
        ) : (
          <div className="p-10 text-center text-sm text-slate-500">
            Chưa có slide hiển thị.
          </div>
        )}

        {/* Slide Controls & Dots */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            className="btn-outline py-2 text-xs sm:text-sm"
          >
            <ChevronLeft className="h-4 w-4" />
            Slide trước
          </button>

          <div className="flex flex-wrap items-center gap-1.5">
            {slides.map((s, idx) => {
              const seen = viewedSlides.includes(s.index || idx + 1);
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-7 min-w-7 rounded-lg px-2 text-xs font-bold transition ${
                    idx === currentIndex
                      ? "bg-[#004389] text-white shadow-sm"
                      : seen
                        ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                        : "bg-white text-slate-500 ring-1 ring-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={currentIndex >= slides.length - 1}
            onClick={() => setCurrentIndex((i) => Math.min(slides.length - 1, i + 1))}
            className="btn-primary py-2 text-xs sm:text-sm"
          >
            Slide tiếp theo
            <ChevronRight className="h-4 w-4" />
          </button>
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
              {practice ? "Luyện tập • Không thay đổi điểm chuyên cần." : "Xem hết slide để mở câu hỏi. Hết giờ ở lần làm chính thức sẽ bị trừ điểm."}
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
              {hits !== null && <span className="block">Lần luyện tập vừa rồi đúng {hits}/{questions.length} câu.</span>}
              {questions.length > 0 && <button type="button" className="btn-outline my-2 block"
                onClick={() => { setHits(0); setPractice(true); startQuiz(); }}>
                Làm lại để luyện tập (giữ nguyên điểm)
              </button>}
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
              <span className="text-xs font-bold uppercase tracking-wider">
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
                        {practice ? (feedback?.status === "answered_correct" ? "Chính xác!" : feedback?.status === "timed_out" ? "Hết giờ." : "Chưa đúng.") : (feedback?.status || existingAttemptForActive?.status) ===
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
