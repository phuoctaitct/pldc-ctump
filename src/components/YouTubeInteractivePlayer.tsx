"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  PlayCircle,
  RotateCcw,
  ShieldAlert,
  Timer,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import type { Attempt, Lesson, LessonProgress, Question } from "@/lib/types";

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          host?: string;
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
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setVolume: (vol: number) => void;
  setPlaybackRate: (rate: number) => void;
  destroy: () => void;
}

interface YouTubeInteractivePlayerProps {
  lesson: Lesson;
  questions: Question[];
  initialAttempts: Attempt[];
  initialProgress: LessonProgress | null;
  studentWatermark?: string;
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
  studentWatermark,
  onProgressUpdated,
}: YouTubeInteractivePlayerProps) {
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const questionStartMsRef = useRef<number>(0);

  const [playerReady, setPlayerReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasStartedOnce, setHasStartedOnce] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(90);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(lesson.durationSeconds || 0);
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

  // Earliest unanswered checkpoint timestamp (strictly blocks seeking past it!)
  const earliestUnansweredSec = useMemo(() => {
    const next = sortedQuestions.find(
      (q) => q.triggerTimeSeconds !== null && !answeredIds.has(q.id)
    );
    return next?.triggerTimeSeconds ?? null;
  }, [sortedQuestions, answeredIds]);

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

  const triggerQuestion = useCallback(
    (q: Question) => {
      playerRef.current?.pauseVideo();
      setIsPlaying(false);
      questionStartMsRef.current = Date.now();
      setFeedback(null);
      setActiveQuestion(q);
      setCountdown(q.timeLimitSeconds || lesson.defaultTimeoutSeconds || 8);
    },
    [lesson.defaultTimeoutSeconds]
  );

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

  // Listen to fullscreen state changes
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // Load YouTube IFrame API using privacy-enhanced youtube-nocookie.com + controls=0 (ZERO YouTube buttons!)
  useEffect(() => {
    if (!lesson.youtubeId) return;
    let mounted = true;

    const createPlayer = () => {
      if (!mounted || !containerRef.current || !window.YT?.Player) return;
      containerRef.current.innerHTML = "";
      const holder = document.createElement("div");
      containerRef.current.appendChild(holder);

      playerRef.current = new window.YT.Player(holder, {
        host: "https://www.youtube-nocookie.com",
        videoId: lesson.youtubeId!,
        playerVars: {
          controls: 0, // Ẩn toàn bộ thanh điều khiển & nút "Xem trên YouTube" gốc
          disablekb: 1, // Chặn phím tắt YouTube gốc
          fs: 0, // Tắt nút fullscreen của YouTube (dùng nút fullscreen bảo vệ riêng)
          rel: 0,
          modestbranding: 1,
          iv_load_policy: 3, // Tắt chú thích/link nổi trên video
          playsinline: 1,
          enablejsapi: 1,
          origin: typeof window !== "undefined" ? window.location.origin : "",
        },
        events: {
          onReady: (ev) => {
            if (!mounted) return;
            setPlayerReady(true);
            const dur = ev.target.getDuration?.() || lesson.durationSeconds || 0;
            if (dur > 0) setDuration(dur);
          },
          onStateChange: (ev) => {
            if (!mounted) return;
            const playing = ev.data === 1;
            setIsPlaying(playing);
            if (playing) setHasStartedOnce(true);
            const dur = playerRef.current?.getDuration?.() || 0;
            if (dur > 0) setDuration(dur);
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
  }, [lesson.youtubeId, lesson.durationSeconds]);

  // Poll video playback time every 250ms for exact checkpoint pauses & anti-skip
  useEffect(() => {
    if (!playerReady) return;
    let lastProgressSave = 0;

    pollTimerRef.current = setInterval(() => {
      const player = playerRef.current;
      if (!player || typeof player.getCurrentTime !== "function") return;
      const nowSec = player.getCurrentTime() || 0;
      setCurrentTime(nowSec);
      const dur = player.getDuration?.() || 0;
      if (dur > 0) setDuration(dur);

      if (activeQuestionRef.current) return;

      const nextDue = sortedQuestions.find(
        (q) =>
          q.triggerTimeSeconds !== null &&
          !answeredIdsRef.current.has(q.id) &&
          nowSec >= q.triggerTimeSeconds
      );

      if (nextDue && nextDue.triggerTimeSeconds !== null) {
        if (nowSec > nextDue.triggerTimeSeconds + 3) {
          player.seekTo(nextDue.triggerTimeSeconds, true);
          setAntiSkipNotice(
            `Không thể tua qua câu hỏi #${nextDue.orderIndex} tại mốc ${formatSeconds(nextDue.triggerTimeSeconds)}!`
          );
          setTimeout(() => setAntiSkipNotice(null), 4000);
        }
        triggerQuestion(nextDue);
      }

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

  const togglePlayPause = () => {
    if (!playerReady || activeQuestion) return;
    if (isPlaying) {
      playerRef.current?.pauseVideo();
      setIsPlaying(false);
    } else {
      playerRef.current?.playVideo();
      setIsPlaying(true);
      setHasStartedOnce(true);
    }
  };

  const handleRewind10 = () => {
    if (!playerReady || activeQuestion) return;
    const target = Math.max(0, currentTime - 10);
    playerRef.current?.seekTo(target, true);
    setCurrentTime(target);
  };

  const handleSeekBarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!playerReady || activeQuestion) return;
    let target = Number(e.target.value);
    // Anti-skip enforcement: NEVER allow seeking past an unanswered question checkpoint!
    if (earliestUnansweredSec !== null && target > earliestUnansweredSec) {
      target = Math.max(0, earliestUnansweredSec - 1);
      setAntiSkipNotice(
        `Vui lòng xem và trả lời câu hỏi tại mốc ${formatSeconds(earliestUnansweredSec)} trước khi tua tiếp!`
      );
      setTimeout(() => setAntiSkipNotice(null), 3500);
    }
    playerRef.current?.seekTo(target, true);
    setCurrentTime(target);
  };

  const toggleMute = () => {
    if (!playerReady) return;
    if (isMuted) {
      playerRef.current?.unMute();
      playerRef.current?.setVolume(volume);
      setIsMuted(false);
    } else {
      playerRef.current?.mute();
      setIsMuted(true);
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = Number(e.target.value);
    setVolume(v);
    if (playerReady) {
      playerRef.current?.setVolume(v);
      if (v === 0) {
        playerRef.current?.mute();
        setIsMuted(true);
      } else if (isMuted) {
        playerRef.current?.unMute();
        setIsMuted(false);
      }
    }
  };

  const handleCycleSpeed = () => {
    const speeds = [0.75, 1, 1.25, 1.5];
    const next = speeds[(speeds.indexOf(playbackRate) + 1) % speeds.length];
    setPlaybackRate(next);
    playerRef.current?.setPlaybackRate?.(next);
  };

  const toggleProtectedFullscreen = () => {
    const el = stageWrapperRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleContinueVideo = () => {
    setActiveQuestion(null);
    setFeedback(null);
    playerRef.current?.playVideo();
    setIsPlaying(true);
  };

  return (
    <div
      className="space-y-4 select-none print:hidden"
      onContextMenu={(e) => e.preventDefault()}
      onCopy={(e) => e.preventDefault()}
    >
      {/* Anti-skip warning */}
      {antiSkipNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800">
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#C8102E]" />
          <span>{antiSkipNotice}</span>
        </div>
      )}

      {/* Protected Video Stage (100% blocks clicking "Xem trên YouTube", title links, Share, and right-click!) */}
      <div
        ref={stageWrapperRef}
        className="relative overflow-hidden rounded-2xl border-2 border-[#004389]/30 bg-slate-950 shadow-xl"
      >
        <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
          {/* Embedded YouTube-NoCookie iframe scaled slightly to push edge chrome out of frame, pointer-events disabled! */}
          <div
            ref={containerRef}
            className="pointer-events-none h-full w-full [&>iframe]:pointer-events-none [&>iframe]:h-full [&>iframe]:w-full"
          />

          {/* FULL-FRAME INTERACTION SHIELD: Blocks ALL clicks & right-clicks into the YouTube iframe */}
          <div
            role="button"
            tabIndex={0}
            aria-label={isPlaying ? "Tạm dừng bài giảng" : "Phát bài giảng"}
            onClick={togglePlayPause}
            onDoubleClick={(e) => {
              e.preventDefault();
              toggleProtectedFullscreen();
            }}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                togglePlayPause();
              }
            }}
            className="absolute inset-0 z-20 cursor-pointer bg-transparent"
          >
            {/* TOP OPAQUE MASK: Completely hides YouTube video title, channel icon & Share button */}
            <div className="pointer-events-none absolute inset-x-0 top-0 flex h-14 items-center justify-between bg-gradient-to-b from-slate-950 via-slate-950/90 to-transparent px-4">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#004389]/90 px-3 py-1 text-[11px] font-bold text-white shadow">
                <Lock className="h-3 w-3 text-amber-300" />
                Bài giảng nội bộ CTUMP — Chống sao chép &amp; Chặn mở YouTube
              </span>
              {studentWatermark && (
                <span className="hidden rounded-full bg-slate-900/80 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-sky-200/90 sm:inline">
                  {studentWatermark}
                </span>
              )}
            </div>

            {/* DYNAMIC ANTI-LEAK STUDENT WATERMARK OVERLAY */}
            {studentWatermark && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
                <span className="-rotate-12 whitespace-nowrap font-mono text-sm font-extrabold tracking-widest text-white/[0.11] sm:text-xl">
                  CTUMP · {studentWatermark} · NỘI BỘ
                </span>
              </div>
            )}

            {/* BOTTOM-RIGHT OPAQUE MASK: Completely covers & blocks YouTube's "Xem trên YouTube" pill! */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-0 right-0 z-20 flex h-14 w-56 items-end justify-end bg-gradient-to-tl from-slate-950 via-slate-950/95 to-transparent p-2.5"
            >
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-slate-900/95 px-2.5 py-1 text-[11px] font-extrabold text-white shadow">
                <Lock className="h-3 w-3 text-[#C8102E]" />
                CTUMP Player
              </span>
            </div>

            {/* PAUSED / INITIAL BIG PLAY OVERLAY (Also hides YouTube pause-screen recommendations & Watch on YouTube!) */}
            {!isPlaying && !activeQuestion && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/65 backdrop-blur-[2px] transition">
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-[#004389] to-[#C8102E] text-white shadow-2xl ring-4 ring-white/25 transition hover:scale-105">
                  <Play className="ml-1 h-9 w-9 fill-white" />
                </div>
                <p className="mt-3 rounded-full bg-slate-900/85 px-4 py-1.5 text-xs font-bold text-white shadow">
                  {!playerReady
                    ? "Đang tải trình phát bảo mật CTUMP..."
                    : hasStartedOnce
                      ? "Đang tạm dừng — Bấm để tiếp tục học"
                      : "Bấm để bắt đầu xem bài giảng (Chế độ bảo vệ nội bộ)"}
                </p>
              </div>
            )}
          </div>

          {/* Interactive Checkpoint Quiz Overlay (5-10 seconds countdown) */}
          {activeQuestion && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-sm">
              <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-white/15 bg-white shadow-2xl">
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
                                ? "border-emerald-500 bg-emerald-50 font-bold text-emerald-900"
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

        {/* CUSTOM PROTECTED CTUMP VIDEO CONTROLS BAR (Zero YouTube links or external buttons!) */}
        <div className="flex flex-wrap items-center gap-3 bg-gradient-to-r from-[#001D3D] via-[#002B5C] to-[#001D3D] px-4 py-2.5 text-white">
          <button
            type="button"
            disabled={!playerReady || Boolean(activeQuestion)}
            onClick={togglePlayPause}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#C8102E] text-white transition hover:bg-red-600 disabled:opacity-50"
            title={isPlaying ? "Tạm dừng" : "Phát"}
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
          </button>

          <button
            type="button"
            disabled={!playerReady || Boolean(activeQuestion)}
            onClick={handleRewind10}
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-bold hover:bg-white/20 disabled:opacity-50"
            title="Lùi 10 giây"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            10s
          </button>

          {/* Anti-skip Timeline Slider */}
          <div className="flex flex-1 items-center gap-2 min-w-[140px]">
            <span className="font-mono text-xs font-bold tabular-nums text-sky-200">
              {formatSeconds(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(1, Math.floor(duration || 300))}
              value={Math.min(Math.floor(currentTime), Math.max(1, Math.floor(duration || 300)))}
              onChange={handleSeekBarChange}
              disabled={!playerReady || Boolean(activeQuestion)}
              className="h-1.5 flex-1 cursor-pointer accent-[#C8102E]"
            />
            <span className="font-mono text-xs font-semibold tabular-nums text-slate-300">
              {formatSeconds(duration)}
            </span>
          </div>

          {/* Volume */}
          <div className="hidden items-center gap-1.5 sm:flex">
            <button
              type="button"
              onClick={toggleMute}
              className="rounded-lg p-1.5 text-sky-200 hover:bg-white/10"
              title={isMuted ? "Bật tiếng" : "Tắt tiếng"}
            >
              {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={isMuted ? 0 : volume}
              onChange={handleVolumeChange}
              className="h-1 w-16 cursor-pointer accent-sky-400"
            />
          </div>

          {/* Playback Speed */}
          <button
            type="button"
            onClick={handleCycleSpeed}
            className="rounded-lg bg-white/10 px-2 py-1 font-mono text-xs font-bold text-sky-100 hover:bg-white/20"
            title="Tốc độ phát"
          >
            {playbackRate}x
          </button>

          {/* Custom Protected Fullscreen */}
          <button
            type="button"
            onClick={toggleProtectedFullscreen}
            className="rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20"
            title={isFullscreen ? "Thoát toàn màn hình" : "Toàn màn hình bảo vệ"}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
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
