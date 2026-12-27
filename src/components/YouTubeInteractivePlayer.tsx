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
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import { hashCheckpointSecond } from "@/lib/checkpoint-hash";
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

export interface BlindCheckpointHash {
  questionId: string;
  salt: string;
  hash: string;
}

interface YouTubeInteractivePlayerProps {
  lesson: Lesson;
  checkpointHashes?: BlindCheckpointHash[];
  totalQuestionCount?: number;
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
  checkpointHashes = [],
  totalQuestionCount,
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

  // Strict anti-forward-seek tracking: student may ONLY seek backward <= maxWatchedSecRef!
  const maxWatchedSecRef = useRef<number>(Math.max(0, initialProgress?.watchedSeconds || 0));
  const lastCheckedSecRef = useRef<number>(-1);
  const fetchingCheckpointRef = useRef<boolean>(false);

  const [playerReady, setPlayerReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasStartedOnce, setHasStartedOnce] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(90);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [maxWatchedDisplay, setMaxWatchedDisplay] = useState(
    Math.max(0, initialProgress?.watchedSeconds || 0)
  );
  const [duration, setDuration] = useState(lesson.durationSeconds || 0);
  const [attempts, setAttempts] = useState<Attempt[]>(initialAttempts);
  const [progress, setProgress] = useState<LessonProgress | null>(initialProgress);
  const [activeHashes, setActiveHashes] = useState<BlindCheckpointHash[]>(checkpointHashes);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
  const [activeQuestion, setActiveQuestion] = useState<Question | null>(null);
  const [loadingCheckpoint, setLoadingCheckpoint] = useState(false);
  const [countdown, setCountdown] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    status: Attempt["status"];
    scoreDelta: number;
    correctOptionIndex: number;
    explanation: string;
  } | null>(null);
  const [antiSkipNotice, setAntiSkipNotice] = useState<string | null>(null);

  const totalQs = totalQuestionCount ?? activeHashes.length + initialAttempts.length;
  const maxAttempts = Math.max(1, lesson.maxAttempts || 1);
  const currentAttemptNum = Math.max(1, progress?.attemptNumber || 1);
  const attemptHistory = progress?.attemptHistory || [];
  const remainingRetries = Math.max(0, maxAttempts - currentAttemptNum);

  useEffect(() => {
    setActiveHashes(checkpointHashes);
  }, [checkpointHashes]);

  const answeredIds = useMemo(
    () => new Set(attempts.map((a) => a.questionId)),
    [attempts]
  );

  const activeQuestionRef = useRef<Question | null>(null);
  activeQuestionRef.current = activeQuestion;
  const answeredIdsRef = useRef<Set<string>>(answeredIds);
  answeredIdsRef.current = answeredIds;

  const showNotice = useCallback((msg: string) => {
    setAntiSkipNotice(msg);
    setTimeout(() => {
      setAntiSkipNotice((prev) => (prev === msg ? null : prev));
    }, 4000);
  }, []);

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

  const fetchAndTriggerCheckpoint = useCallback(
    async (questionId: string, sec: number) => {
      if (fetchingCheckpointRef.current || activeQuestionRef.current) return;
      fetchingCheckpointRef.current = true;
      playerRef.current?.pauseVideo();
      setIsPlaying(false);
      setLoadingCheckpoint(true);

      try {
        const res = await fetch(`/api/lessons/${lesson.id}/checkpoint`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ questionId, currentTimeSec: sec }),
        });
        const data = await res.json();
        if (res.ok && data.question) {
          questionStartMsRef.current = Date.now();
          setFeedback(null);
          setActiveQuestion(data.question);
          setCountdown(data.question.timeLimitSeconds || lesson.defaultTimeoutSeconds || 8);
        } else if (data.alreadyAnswered) {
          playerRef.current?.playVideo();
          setIsPlaying(true);
        } else {
          showNotice(data.error || "Vui lòng nghe giảng đúng trình tự bài học.");
          playerRef.current?.seekTo(Math.max(0, sec - 2), true);
        }
      } catch {
        showNotice("Kết nối tạm gián đoạn khi tải câu hỏi. Vui lòng tiếp tục phát video.");
      } finally {
        setLoadingCheckpoint(false);
        fetchingCheckpointRef.current = false;
      }
    },
    [lesson.id, lesson.defaultTimeoutSeconds, showNotice]
  );

  // Find the first blind checkpoint hash matching any integer second in [fromSec, toSec]
  const findMatchingCheckpointInRange = useCallback(
    (fromSec: number, toSec: number): { questionId: string; matchedSec: number } | null => {
      const pending = activeHashes.filter((cp) => !answeredIdsRef.current.has(cp.questionId));
      if (pending.length === 0) return null;
      const start = Math.max(0, Math.floor(fromSec));
      const end = Math.max(start, Math.floor(toSec));
      // Cap scan window to prevent unnecessary work on huge jumps
      const cappedEnd = Math.min(end, start + 3600);
      for (let s = start; s <= cappedEnd; s++) {
        for (const cp of pending) {
          if (hashCheckpointSecond(cp.salt, s) === cp.hash) {
            return { questionId: cp.questionId, matchedSec: s };
          }
        }
      }
      return null;
    },
    [activeHashes]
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

  // Poll video playback time every 250ms:
  // 1) Strictly block forward-skipping past maxWatchedSecRef
  // 2) Match blind SHA-256 checkpoint hashes synchronously as each second is reached
  useEffect(() => {
    if (!playerReady) return;
    let lastProgressSave = 0;

    pollTimerRef.current = setInterval(() => {
      const player = playerRef.current;
      if (!player || typeof player.getCurrentTime !== "function") return;
      const nowSec = player.getCurrentTime() || 0;
      const dur = player.getDuration?.() || 0;
      if (dur > 0) setDuration(dur);

      if (activeQuestionRef.current || fetchingCheckpointRef.current) return;

      // STRICT ANTI-FORWARD-SKIP: If playback somehow jumped forward > 2.5s past maxWatchedSecRef, snap back!
      if (nowSec > maxWatchedSecRef.current + 2.5) {
        const safeSec = Math.max(0, maxWatchedSecRef.current);
        player.seekTo(safeSec, true);
        setCurrentTime(safeSec);
        showNotice(
          "Không thể kéo tua nhanh tới trước — vui lòng nghe giảng đầy đủ từng đoạn!"
        );
        return;
      }

      setCurrentTime(nowSec);

      // Advance maxWatchedSecRef only during continuous listening
      if (nowSec > maxWatchedSecRef.current) {
        maxWatchedSecRef.current = nowSec;
        setMaxWatchedDisplay(Math.floor(nowSec));
      }

      const secFloor = Math.floor(nowSec);
      if (secFloor < lastCheckedSecRef.current) {
        // Student rewound backward; update pointer so replaying catches unanswered checkpoints
        lastCheckedSecRef.current = secFloor - 1;
      }

      if (secFloor > lastCheckedSecRef.current) {
        const scanFrom = Math.max(0, lastCheckedSecRef.current + 1);
        const match = findMatchingCheckpointInRange(scanFrom, secFloor);
        lastCheckedSecRef.current = secFloor;

        if (match) {
          void fetchAndTriggerCheckpoint(match.questionId, match.matchedSec);
          return;
        }
      }

      if (maxWatchedSecRef.current > 5 && Date.now() - lastProgressSave > 10000) {
        lastProgressSave = Date.now();
        fetch(`/api/lessons/${lesson.id}/progress`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ watchedSeconds: Math.floor(maxWatchedSecRef.current) }),
        }).catch(() => {});
      }
    }, 250);

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [
    playerReady,
    lesson.id,
    findMatchingCheckpointInRange,
    fetchAndTriggerCheckpoint,
    showNotice,
  ]);

  const togglePlayPause = () => {
    if (!playerReady || activeQuestion || loadingCheckpoint) return;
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
    if (!playerReady || activeQuestion || loadingCheckpoint) return;
    const target = Math.max(0, currentTime - 10);
    lastCheckedSecRef.current = Math.floor(target) - 1;
    playerRef.current?.seekTo(target, true);
    setCurrentTime(target);
  };

  const handleSeekBarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!playerReady || activeQuestion || loadingCheckpoint) return;
    let target = Number(e.target.value);

    // STRICT ANTI-SKIP: NEVER allow dragging forward beyond maxWatchedSecRef!
    if (target > maxWatchedSecRef.current) {
      target = Math.floor(maxWatchedSecRef.current);
      showNotice(
        "Không thể kéo tua nhanh tới đoạn chưa nghe — bạn chỉ có thể tua lùi để nghe lại!"
      );
    }

    // Even when seeking forward within previously watched range (e.g. after reload),
    // verify no unanswered checkpoint lies between currentTime and target!
    if (target > currentTime) {
      const match = findMatchingCheckpointInRange(Math.floor(currentTime), Math.floor(target));
      if (match) {
        playerRef.current?.seekTo(match.matchedSec, true);
        setCurrentTime(match.matchedSec);
        lastCheckedSecRef.current = match.matchedSec;
        void fetchAndTriggerCheckpoint(match.questionId, match.matchedSec);
        return;
      }
    }

    lastCheckedSecRef.current = Math.floor(target) - 1;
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

  const handleStartRetry = async () => {
    if (retrying || remainingRetries <= 0) return;
    const confirmed = window.confirm(
      `Bắt đầu lượt xem & làm lại thứ ${currentAttemptNum + 1}/${maxAttempts}?\n\n` +
        `• Video sẽ quay về 00:00 để bạn nghe giảng lại và trả lời đầy đủ các câu hỏi.\n` +
        `• Điểm chuyên cần luôn giữ MỨC CAO NHẤT bạn đạt được giữa các lượt (không bị giảm điểm).`
    );
    if (!confirmed) return;

    setRetrying(true);
    setRetryError(null);
    try {
      const res = await fetch(`/api/lessons/${lesson.id}/retry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json();
      if (!res.ok) {
        setRetryError(data.error || "Không thể bắt đầu lượt xem & làm lại.");
        return;
      }
      // Reset local player & attempt state cleanly for the new pass while keeping highest recorded score!
      setAttempts([]);
      setActiveQuestion(null);
      setFeedback(null);
      setActiveHashes(data.checkpointHashes || []);
      maxWatchedSecRef.current = 0;
      lastCheckedSecRef.current = -1;
      setMaxWatchedDisplay(0);
      setCurrentTime(0);
      playerRef.current?.pauseVideo();
      playerRef.current?.seekTo(0, true);
      setIsPlaying(false);
      if (data.progress) {
        setProgress(data.progress);
        onProgressUpdated(data.progress);
      }
      showNotice(
        `Đã mở lượt xem & làm lại thứ ${data.progress?.attemptNumber || currentAttemptNum + 1}/${maxAttempts}! Bấm Phát để nghe lại từ 00:00 (luôn lấy điểm cao nhất).`
      );
    } catch {
      setRetryError("Lỗi kết nối khi khởi tạo lượt làm lại. Vui lòng thử lại.");
    } finally {
      setRetrying(false);
    }
  };

  const answeredCount = attempts.length;
  const currentPassScore = Math.max(
    0,
    Math.round(attempts.reduce((s, a) => s + a.scoreDelta, 0) * 100) / 100
  );
  const progressPct =
    totalQs > 0 ? Math.min(100, Math.round((answeredCount / totalQs) * 100)) : 0;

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
          {/* Embedded YouTube-NoCookie iframe, pointer-events completely disabled */}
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
                Bài giảng nội bộ CTUMP — Chống tua nhanh &amp; Chặn mở YouTube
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

            {/* PAUSED / INITIAL BIG PLAY OVERLAY */}
            {!isPlaying && !activeQuestion && !loadingCheckpoint && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/65 backdrop-blur-[2px] transition">
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-[#004389] to-[#C8102E] text-white shadow-2xl ring-4 ring-white/25 transition hover:scale-105">
                  <Play className="ml-1 h-9 w-9 fill-white" />
                </div>
                <p className="mt-3 rounded-full bg-slate-900/85 px-4 py-1.5 text-xs font-bold text-white shadow">
                  {!playerReady
                    ? "Đang tải trình phát bảo mật CTUMP..."
                    : hasStartedOnce
                      ? "Đang tạm dừng — Bấm để tiếp tục nghe giảng"
                      : "Bấm để bắt đầu nghe giảng (Câu hỏi chuyên cần sẽ xuất hiện bất ngờ)"}
                </p>
              </div>
            )}

            {/* LOADING CHECKPOINT OVERLAY */}
            {loadingCheckpoint && !activeQuestion && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/85 backdrop-blur-sm">
                <div className="rounded-2xl border border-white/15 bg-[#002B5C] px-6 py-4 text-center text-white shadow-2xl">
                  <Timer className="mx-auto h-7 w-7 animate-pulse text-amber-300" />
                  <p className="mt-2 text-sm font-bold">Đang mở câu hỏi chuyên cần...</p>
                </div>
              </div>
            )}
          </div>

          {/* Interactive Checkpoint Quiz Overlay (5-10 seconds countdown — ZERO timestamp shown!) */}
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
                        Câu hỏi chuyên cần #{activeQuestion.orderIndex}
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

        {/* CUSTOM PROTECTED CTUMP VIDEO CONTROLS BAR (Zero YouTube links, strict backward-only seek!) */}
        <div className="flex flex-wrap items-center gap-3 bg-gradient-to-r from-[#001D3D] via-[#002B5C] to-[#001D3D] px-4 py-2.5 text-white">
          <button
            type="button"
            disabled={!playerReady || Boolean(activeQuestion) || loadingCheckpoint}
            onClick={togglePlayPause}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#C8102E] text-white transition hover:bg-red-600 disabled:opacity-50"
            title={isPlaying ? "Tạm dừng" : "Phát"}
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
          </button>

          <button
            type="button"
            disabled={!playerReady || Boolean(activeQuestion) || loadingCheckpoint}
            onClick={handleRewind10}
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-xs font-bold hover:bg-white/20 disabled:opacity-50"
            title="Lùi 10 giây để nghe lại"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            10s
          </button>

          {/* Anti-forward-seek Timeline Slider (only allows seeking backward <= maxWatched) */}
          <div className="flex min-w-[140px] flex-1 items-center gap-2">
            <span className="font-mono text-xs font-bold tabular-nums text-sky-200">
              {formatSeconds(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(1, Math.floor(duration || 300))}
              value={Math.min(Math.floor(currentTime), Math.max(1, Math.floor(duration || 300)))}
              onChange={handleSeekBarChange}
              disabled={!playerReady || Boolean(activeQuestion) || loadingCheckpoint}
              className="h-1.5 flex-1 cursor-pointer accent-[#C8102E]"
              title="Chỉ được tua lùi trong phần đã nghe"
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

      {/* Blind Attendance Progress Card — ZERO checkpoint timestamps displayed! */}
      <div className="card-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#004389]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h4 className="text-sm font-extrabold text-[#004389]">
                Tiến độ nghe giảng &amp; Chuyên cần ({answeredCount}/{totalQs} câu hỏi đã hoàn thành)
              </h4>
              <p className="mt-0.5 text-xs text-slate-500">
                Video sẽ tự động tạm dừng tại các thời điểm ẩn trong bài giảng để kiểm tra mức độ
                tập trung (thời gian trả lời 5–10 giây/câu). Đã nghe đến mốc{" "}
                <strong className="font-mono text-[#004389]">{formatSeconds(maxWatchedDisplay)}</strong>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-extrabold text-indigo-800">
              Lượt {currentAttemptNum} / {maxAttempts}
            </span>
            <span className="inline-flex items-center gap-1 rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#004389]">
              <Trophy className="h-3.5 w-3.5 text-amber-500" />
              Điểm cao nhất: {progress?.attendanceScore ?? 0} /{" "}
              {progress?.maxScore ?? lesson.attendancePoints}
            </span>
            {currentAttemptNum > 1 && answeredCount < totalQs && (
              <span className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700">
                Lượt {currentAttemptNum}: {currentPassScore}đ
              </span>
            )}
            {(progress?.totalPenalty ?? 0) > 0 && (
              <span className="rounded-xl bg-red-50 px-3 py-1.5 text-xs font-bold text-[#C8102E]">
                Bị trừ (lượt tốt nhất): -{progress?.totalPenalty}
              </span>
            )}
          </div>
        </div>

        {/* Clean Progress Bar without revealing any timestamps */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
            <span>
              Hoàn thành câu hỏi chuyên cần (Lượt {currentAttemptNum}/{maxAttempts})
            </span>
            <span className="text-[#004389]">{progressPct}%</span>
          </div>
          <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#004389] via-[#0B5ED7] to-emerald-500 transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* History of completed attempts (Highest score highlighted!) */}
        {attemptHistory.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-xs">
            <span className="font-bold text-slate-500">Lịch sử các lượt đã làm:</span>
            {attemptHistory.map((h) => {
              const isBest = h.attendanceScore === (progress?.attendanceScore ?? 0);
              return (
                <span
                  key={h.attemptNumber}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-bold ${
                    isBest
                      ? "bg-amber-100 text-amber-900 ring-1 ring-amber-300"
                      : "bg-white text-slate-600 ring-1 ring-slate-200"
                  }`}
                >
                  Lượt {h.attemptNumber}: {h.attendanceScore}đ ({h.correctCount}/{totalQs} đúng)
                  {isBest && <span>🏆</span>}
                </span>
              );
            })}
          </div>
        )}

        {retryError && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-[#C8102E]">
            {retryError}
          </div>
        )}

        {totalQs > 0 && answeredCount >= totalQs && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <div>
                <p>
                  Bạn đã hoàn thành Lượt {currentAttemptNum}/{maxAttempts} ({totalQs}/{totalQs} câu
                  hỏi)! Điểm chuyên cần cao nhất được ghi nhận:{" "}
                  <strong className="text-[#004389]">
                    {progress?.attendanceScore ?? 0} / {progress?.maxScore ?? lesson.attendancePoints}
                  </strong>
                  .
                </p>
                {remainingRetries > 0 ? (
                  <p className="mt-0.5 font-medium text-emerald-700">
                    Nếu còn câu làm sai hoặc bỏ lỡ, bạn còn{" "}
                    <strong>{remainingRetries} lượt xem lại &amp; làm lại</strong> — hệ thống luôn
                    chọn điểm cao nhất.
                  </p>
                ) : (
                  <p className="mt-0.5 font-medium text-emerald-700">
                    Bạn đã dùng hết {maxAttempts}/{maxAttempts} lượt làm bài. Bạn vẫn có thể xem lại
                    video để ôn tập kiến thức.
                  </p>
                )}
              </div>
            </div>

            {remainingRetries > 0 && (
              <button
                type="button"
                disabled={retrying}
                onClick={handleStartRetry}
                className="btn-crimson shrink-0 py-2 text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${retrying ? "animate-spin" : ""}`} />
                {retrying
                  ? "Đang mở lượt mới..."
                  : `Xem lại Video & Làm lại (Còn ${remainingRetries} lượt)`}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
