"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  PlayCircle,
  ShieldAlert,
  Timer,
  XCircle,
} from "lucide-react";
import type { Attempt, Lesson, LessonProgress, Question } from "@/lib/types";

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          videoId: string;
          playerVars?: Record<string, number | string>;
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState?: {
        PLAYING: number;
        PAUSED: number;
        ENDED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  getCurrentTime: () => number;
  getDuration: () => number;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  pauseVideo: () => void;
  playVideo: () => void;
  destroy: () => void;
}

interface YouTubeInteractivePlayerProps {
  lesson: Lesson;
  questions: Question[];
  initialAttempts: Attempt[];
  initialProgress: LessonProgress | null;
  onProgressUpdated: (progress: LessonProgress) => void;
}

function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export function YouTubeInteractivePlayer({
  lesson,
  questions,
  initialAttempts,
  initialProgress,
  onProgressUpdated,
}: YouTubeInteractivePlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const questionStartMsRef = useRef<number>(0);

  const [playerReady, setPlayerReady] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [attempts, setAttempts] = useState<Attempt[]>(initialAttempts);
  const [progress, setProgress] = useState<LessonProgress | null>(initialProgress);
  const [activeQuestion, setActiveQuestion] = useState<Question | null>(null);
  const [countdown, setCountdown] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    status: Attempt["status"];
    scoreDelta: number;
    correctOptionIndex: number;
    explanation: string;
  } | null>(null);
  const [antiSkipNotice, setAntiSkipNotice] = useState<string | null>(null);

  const sortedQuestions = useMemo(
    () =>
      [...questions].sort(
        (a, b) => (a.triggerTimeSeconds ?? 0) - (b.triggerTimeSeconds ?? 0)
      ),
    [questions]
  );

  const answeredIds = useMemo(
    () => new Set(attempts.map((a) => a.questionId)),
    [attempts]
  );

  const activeQuestionRef = useRef<Question | null>(null);
  activeQuestionRef.current = activeQuestion;
  const answeredIdsRef = useRef<Set<string>>(answeredIds);
  answeredIdsRef.current = answeredIds;

  const submitAnswer = useCallback(
    async (
      question: Question,
      selectedOptionIndex: number | null,
      timedOut = false
    ) => {
      if (submitting) return;
      setSubmitting(true);
      const elapsedMs = Math.max(0, Date.now() - questionStartMsRef.current);

      try {
        const res = await fetch(`/api/lessons/${lesson.id}/attempt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            questionId: question.id,
            selectedOptionIndex,
            timedOut,
            responseTimeMs: elapsedMs,
          }),
        });
        const data = await res.json();
        if (res.ok && data.attempt) {
          setAttempts((prev) => {
            const exists = prev.some((a) => a.questionId === data.attempt.questionId);
            return exists ? prev : [...prev, data.attempt];
          });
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
    },
    [lesson.id, onProgressUpdated, submitting]
  );

  // Trigger checkpoint question modal and pause YouTube player
  const triggerQuestion = useCallback((q: Question) => {
    playerRef.current?.pauseVideo();
    questionStartMsRef.current = Date.now();
    setFeedback(null);
    setActiveQuestion(q);
    setCountdown(q.timeLimitSeconds || lesson.defaultTimeoutSeconds || 8);
  }, [lesson.defaultTimeoutSeconds]);

  // Countdown timer for active question (5 - 10 seconds!)
  useEffect(() => {
    if (!activeQuestion || feedback || submitting) return;
    if (countdown <= 0) {
      void submitAnswer(activeQuestion, null, true);
      return;
    }
    const t = setTimeout(() => {
      setCountdown((prev) => prev - 1);
    }, 1000);
    return () => clearTimeout(t);
  }, [activeQuestion, countdown, feedback, submitting, submitAnswer]);

  // Load YouTube IFrame API & mount player
  useEffect(() => {
    if (!lesson.youtubeId) return;
    let mounted = true;

    const createPlayer = () => {
      if (!mounted || !containerRef.current || !window.YT?.Player) return;
      containerRef.current.innerHTML = "";
      const holder = document.createElement("div");
      containerRef.current.appendChild(holder);

      playerRef.current = new window.YT.Player(holder, {
        videoId: lesson.youtubeId!,
        playerVars: {
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          enablejsapi: 1,
        },
        events: {
          onReady: () => {
            if (mounted) setPlayerReady(true);
          },
        },
      });
    };

    if (window.YT?.Player) {
      createPlayer();
    } else {
      const existingScript = document.getElementById("yt-iframe-api-script");
      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevCallback?.();
        createPlayer();
      };
      if (!existingScript) {
        const tag = document.createElement("script");
        tag.id = "yt-iframe-api-script";
        tag.src = "https://www.youtube.com/iframe_api";
        document.body.appendChild(tag);
      }
    }

    return () => {
      mounted = false;
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      try {
        playerRef.current?.destroy();
      } catch {
        // ignore
      }
      playerRef.current = null;
    };
  }, [lesson.youtubeId]);

  // Poll video playback time every 250ms to pause at exact checkpoint timestamps & prevent skipping
  useEffect(() => {
    if (!playerReady) return;
    let lastProgressSave = 0;

    pollTimerRef.current = setInterval(() => {
      const player = playerRef.current;
      if (!player || typeof player.getCurrentTime !== "function") return;
      const nowSec = player.getCurrentTime() || 0;
      setCurrentTime(nowSec);

      if (activeQuestionRef.current) return;

      // Find earliest unanswered checkpoint whose triggerTimeSeconds has been reached or passed
      const nextDue = sortedQuestions.find(
        (q) =>
          q.triggerTimeSeconds !== null &&
          !answeredIdsRef.current.has(q.id) &&
          nowSec >= q.triggerTimeSeconds
      );

      if (nextDue && nextDue.triggerTimeSeconds !== null) {
        // Anti-skip check: if student jumped > 3s past the checkpoint, rewind back to checkpoint
        if (nowSec > nextDue.triggerTimeSeconds + 3) {
          player.seekTo(nextDue.triggerTimeSeconds, true);
          setAntiSkipNotice(
            `Không thể tua qua câu hỏi #${nextDue.orderIndex} tại mốc ${formatSeconds(nextDue.triggerTimeSeconds)}!`
          );
          setTimeout(() => setAntiSkipNotice(null), 4000);
        }
        triggerQuestion(nextDue);
      }

      // Periodically persist watchedSeconds every 10s
      if (nowSec > 5 && Date.now() - lastProgressSave > 10000) {
        lastProgressSave = Date.now();
        fetch(`/api/lessons/${lesson.id}/progress`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ watchedSeconds: Math.floor(nowSec) }),
        }).catch(() => {});
      }
    }, 250);

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [playerReady, sortedQuestions, triggerQuestion, lesson.id]);

  const handleContinueVideo = () => {
    setActiveQuestion(null);
    setFeedback(null);
    playerRef.current?.playVideo();
  };

  return (
    <div className="space-y-4">
      {/* Anti-skip warning */}
      {antiSkipNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800">
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#C8102E]" />
          <span>{antiSkipNotice}</span>
        </div>
      )}

      {/* Video Stage + Timed Quiz Overlay */}
      <div className="relative overflow-hidden rounded-2xl border-2 border-[#004389]/20 bg-slate-950 shadow-lg">
        <div className="aspect-video w-full">
          <div ref={containerRef} className="h-full w-full [&>iframe]:h-full [&>iframe]:w-full" />
        </div>

        {/* Interactive Checkpoint Quiz Overlay (5-10 seconds countdown) */}
        {activeQuestion && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/88 p-4 backdrop-blur-sm">
            <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-white/15 bg-white shadow-2xl">
              {/* Top Bar with Countdown */}
              <div
                className={`flex items-center justify-between gap-3 px-5 py-3.5 text-white transition-colors ${
                  !feedback && countdown <= 3
                    ? "bg-[#C8102E]"
                    : "bg-gradient-to-r from-[#002B5C] to-[#004389]"
                }`}
              >
                <div className="flex items-center gap-2">
                  <Timer className="h-5 w-5" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-blue-100">
                      Câu hỏi chuyên cần #{activeQuestion.orderIndex} · Mốc{" "}
                      {formatSeconds(activeQuestion.triggerTimeSeconds || 0)}
                    </p>
                    <p className="text-[11px] text-blue-100/90">
                      Hết giờ không trả lời sẽ bị trừ {activeQuestion.penaltyPoints} điểm chuyên cần
                    </p>
                  </div>
                </div>

                {!feedback && (
                  <div className="flex items-center gap-2 rounded-xl bg-white/15 px-3.5 py-1.5 backdrop-blur-sm">
                    <Clock className="h-4 w-4 animate-pulse" />
                    <span className="font-mono text-xl font-extrabold tabular-nums">
                      {countdown}s
                    </span>
                  </div>
                )}
              </div>

              {/* Countdown progress bar */}
              {!feedback && (
                <div className="h-1.5 w-full bg-slate-200">
                  <div
                    className={`h-full transition-all duration-1000 ease-linear ${
                      countdown <= 3 ? "bg-[#C8102E]" : "bg-[#004389]"
                    }`}
                    style={{
                      width: `${Math.max(
                        0,
                        (countdown / (activeQuestion.timeLimitSeconds || 8)) * 100
                      )}%`,
                    }}
                  />
                </div>
              )}

              <div className="p-5 sm:p-6">
                <h3 className="text-base font-bold leading-snug text-slate-900 sm:text-lg">
                  {activeQuestion.prompt}
                </h3>

                <div className="mt-4 grid gap-2.5">
                  {activeQuestion.options.map((opt, idx) => {
                    const letter = String.fromCharCode(65 + idx);
                    const isCorrectOpt = feedback?.correctOptionIndex === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={Boolean(feedback) || submitting}
                        onClick={() => submitAnswer(activeQuestion, idx, false)}
                        className={`flex items-start gap-3 rounded-xl border p-3.5 text-left text-sm font-medium transition ${
                          feedback
                            ? isCorrectOpt
                              ? "border-emerald-500 bg-emerald-50 text-emerald-900 font-bold"
                              : "border-slate-200 bg-slate-50 text-slate-500"
                            : "border-slate-200 bg-white text-slate-800 hover:border-[#004389] hover:bg-blue-50/70"
                        }`}
                      >
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
                            feedback && isCorrectOpt
                              ? "bg-emerald-600 text-white"
                              : "bg-[#004389]/10 text-[#004389]"
                          }`}
                        >
                          {letter}
                        </span>
                        <span className="leading-snug">{opt}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Result Feedback */}
                {feedback && (
                  <div className="mt-5 space-y-3">
                    <div
                      className={`flex items-start gap-3 rounded-xl border p-3.5 text-sm ${
                        feedback.status === "answered_correct"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : feedback.status === "timed_out"
                            ? "border-red-300 bg-red-50 text-[#C8102E]"
                            : "border-amber-200 bg-amber-50 text-amber-900"
                      }`}
                    >
                      {feedback.status === "answered_correct" ? (
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                      ) : feedback.status === "timed_out" ? (
                        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#C8102E]" />
                      ) : (
                        <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                      )}
                      <div>
                        <p className="font-bold">
                          {feedback.status === "answered_correct"
                            ? `Chính xác! (+${feedback.scoreDelta} điểm chuyên cần)`
                            : feedback.status === "timed_out"
                              ? `Hết thời gian trả lời! Bị trừ ${Math.abs(feedback.scoreDelta)} điểm chuyên cần.`
                              : "Chưa chính xác (0 điểm cho câu này)."}
                        </p>
                        {feedback.explanation && (
                          <p className="mt-1 text-xs leading-relaxed opacity-90">
                            {feedback.explanation}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleContinueVideo}
                        className="btn-primary"
                      >
                        <PlayCircle className="h-4 w-4" />
                        Tiếp tục xem video
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Checkpoint Timeline & Current Attendance Score Summary */}
      <div className="card-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-extrabold text-[#004389]">
              Mốc câu hỏi tương tác trong video ({attempts.length}/{sortedQuestions.length} đã xử lý)
            </h4>
            <p className="text-xs text-slate-500">
              Video tự động dừng tại các mốc thời gian bên dưới (thời gian làm bài 5–10 giây/câu).
              Thời gian hiện tại: <strong className="font-mono">{formatSeconds(currentTime)}</strong>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#004389]">
              Điểm chuyên cần: {progress?.attendanceScore ?? 0} / {progress?.maxScore ?? lesson.attendancePoints}
            </span>
            {(progress?.totalPenalty ?? 0) > 0 && (
              <span className="rounded-xl bg-red-50 px-3 py-1.5 text-xs font-bold text-[#C8102E]">
                Bị trừ: -{progress?.totalPenalty}
              </span>
            )}
          </div>
        </div>

        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {sortedQuestions.map((q) => {
            const att = attempts.find((a) => a.questionId === q.id);
            return (
              <div
                key={q.id}
                className={`rounded-xl border p-3 text-xs transition ${
                  att?.status === "answered_correct"
                    ? "border-emerald-200 bg-emerald-50/70"
                    : att?.status === "timed_out" || att?.status === "skipped"
                      ? "border-red-200 bg-red-50/70"
                      : att?.status === "answered_wrong"
                        ? "border-amber-200 bg-amber-50/70"
                        : "border-slate-200 bg-slate-50/70"
                }`}
              >
                <div className="flex items-center justify-between font-bold">
                  <span className="text-[#004389]">Câu #{q.orderIndex}</span>
                  <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] text-slate-700 shadow-sm">
                    {formatSeconds(q.triggerTimeSeconds || 0)} · {q.timeLimitSeconds}s
                  </span>
                </div>
                <p className="mt-1.5 font-semibold">
                  {att ? (
                    att.status === "answered_correct" ? (
                      <span className="text-emerald-700">✓ Đúng (+{att.scoreDelta}đ)</span>
                    ) : att.status === "timed_out" ? (
                      <span className="text-[#C8102E]">
                        ✕ Hết giờ (Trừ {Math.abs(att.scoreDelta)}đ)
                      </span>
                    ) : (
                      <span className="text-amber-700">• Chọn sai (0đ)</span>
                    )
                  ) : (
                    <span className="text-slate-500">Chưa tới mốc dừng</span>
                  )}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
