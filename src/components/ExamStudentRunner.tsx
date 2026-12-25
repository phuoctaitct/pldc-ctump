"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  Flag,
  KeyRound,
  Lock,
  Maximize2,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import type { ExamScoringPolicy, ExamSubmission, ExamViolationEvent } from "@/lib/types";

function scoringPolicyText(policy?: ExamScoringPolicy): string {
  if (policy === "latest") return "Lấy điểm lần cuối";
  if (policy === "average") return "Tính điểm trung bình các lần";
  return "Lấy điểm cao nhất";
}

interface ExamListItem {
  id: string;
  title: string;
  description: string;
  durationMinutes: number;
  maxScore: number;
  maxAttempts?: number;
  scoringPolicy?: ExamScoringPolicy;
  awayWarningSeconds: number;
  maxAwayWarnings: number;
  autoSubmitOnMaxWarnings: boolean;
  status: "open";
  requiresAccessCode: boolean;
  questionCount: number;
  mySubmission: ExamSubmission | null;
}

interface ShuffledQuestion {
  id: string;
  displayIndex: number;
  prompt: string;
  points: number;
  options: Array<{ text: string; originalIndex: number }>;
}

interface ActiveExamSession {
  exam: {
    id: string;
    title: string;
    description: string;
    durationMinutes: number;
    maxScore: number;
    maxAttempts?: number;
    scoringPolicy?: ExamScoringPolicy;
    awayWarningSeconds: number;
    maxAwayWarnings: number;
    autoSubmitOnMaxWarnings: boolean;
  };
  questions: ShuffledQuestion[];
  submission: ExamSubmission;
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function playWarningBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.28);
  } catch {
    // ignore autoplay restriction
  }
}

export function ExamStudentRunner() {
  const [exams, setExams] = useState<ExamListItem[]>([]);
  const [accessCodes, setAccessCodes] = useState<Record<string, string>>({});
  const [startError, setStartError] = useState<string | null>(null);
  const [loadingStart, setLoadingStart] = useState(false);

  // Active locked exam session state
  const [session, setSession] = useState<ActiveExamSession | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [syncState, setSyncState] = useState<"saved" | "syncing" | "offline">("saved");
  const [submitting, setSubmitting] = useState(false);

  // Strict Anti-Leave & 60s Warning Telemetry
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [leaveCount, setLeaveCount] = useState(0);
  const [totalAwaySeconds, setTotalAwaySeconds] = useState(0);
  const [maxSingleAwaySeconds, setMaxSingleAwaySeconds] = useState(0);
  const [warningCount, setWarningCount] = useState(0);
  const [warning60sTriggered, setWarning60sTriggered] = useState(false);
  const [softBanner, setSoftBanner] = useState<string | null>(null);
  const [criticalWarningModal, setCriticalWarningModal] = useState<string | null>(null);

  // Refs for accurate wall-clock proctoring even when tab is throttled in background
  const awayStartMsRef = useRef<number | null>(null);
  const pendingViolationsRef = useRef<ExamViolationEvent[]>([]);
  const answersRef = useRef<Record<string, number>>({});
  const leaveCountRef = useRef(0);
  const totalAwayRef = useRef(0);
  const maxSingleAwayRef = useRef(0);
  const warningCountRef = useRef(0);
  const warning60sRef = useRef(false);
  const sessionRef = useRef<ActiveExamSession | null>(null);

  answersRef.current = answers;
  leaveCountRef.current = leaveCount;
  totalAwayRef.current = totalAwaySeconds;
  maxSingleAwayRef.current = maxSingleAwaySeconds;
  warningCountRef.current = warningCount;
  warning60sRef.current = warning60sTriggered;
  sessionRef.current = session;

  const loadExams = useCallback(async () => {
    const res = await fetch("/api/exams");
    if (res.ok) {
      const data = await res.json();
      setExams(data.exams || []);
    }
  }, []);

  useEffect(() => {
    void loadExams();
  }, [loadExams]);

  const requestLockFullscreen = () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        const promise = document.documentElement.requestFullscreen();
        if (promise && typeof promise.then === "function") {
          promise
            .then(() => setIsFullscreen(Boolean(document.fullscreenElement)))
            .catch(() => setIsFullscreen(false));
        }
      } else {
        setIsFullscreen(Boolean(document.fullscreenElement));
      }
    } catch {
      // Browsers like iOS Safari or restricted webviews may not support Fullscreen API
      setIsFullscreen(false);
    }
  };

  const syncWithServer = useCallback(
    async (action: "sync" | "submit" | "force_submit" = "sync") => {
      const active = sessionRef.current;
      if (!active || active.submission.status !== "in_progress") return;

      const batchViolations = [...pendingViolationsRef.current];
      pendingViolationsRef.current = [];
      setSyncState("syncing");

      const maxRetries = action === "sync" ? 1 : 3;
      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          const res = await fetch(`/api/exams/${active.exam.id}/session`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action,
              answers: answersRef.current,
              leaveCount: leaveCountRef.current,
              totalAwaySeconds: totalAwayRef.current,
              maxSingleAwaySeconds: maxSingleAwayRef.current,
              warning60sTriggered: warning60sRef.current,
              warningCount: warningCountRef.current,
              newViolations: batchViolations,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            setSyncState("saved");
            if (data.remainingSeconds !== undefined) {
              setRemainingSeconds(data.remainingSeconds);
            }
            if (data.submission && data.submission.status !== "in_progress") {
              setSession((prev) => (prev ? { ...prev, submission: data.submission } : null));
              if (document.fullscreenElement) {
                document.exitFullscreen?.().catch(() => {});
              }
              try {
                localStorage.removeItem(`ctump_exam_draft_${active.exam.id}`);
              } catch {}
              void loadExams();
            }
            return;
          }
        } catch {
          if (attempt < maxRetries) {
            // Exponential backoff with jitter for 400 concurrent submitters
            await new Promise((r) => setTimeout(r, 700 * attempt + Math.random() * 500));
          }
        }
      }
      // Re-queue unsent violations on network hiccup
      pendingViolationsRef.current = [...batchViolations, ...pendingViolationsRef.current];
      setSyncState("offline");
    },
    [loadExams]
  );

  const handleStartExam = async (examItem: ExamListItem, isRetake = false) => {
    const maxAtt = examItem.maxAttempts ?? 1;
    const usedAtt = examItem.mySubmission?.attemptNumber || examItem.mySubmission?.attemptHistory?.length || 0;
    if (isRetake) {
      const ok = window.confirm(
        `Bạn sắp bắt đầu LƯỢT LÀM LẠI THỨ ${usedAtt + 1} / ${maxAtt} cho bài "${examItem.title}".\n` +
          `• Quy tắc tính điểm: ${scoringPolicyText(examItem.scoringPolicy)}.\n` +
          `• Đề thi và đáp án sẽ được trộn mới hoàn toàn.\n\nXác nhận vào phòng thi?`
      );
      if (!ok) return;
    }

    setStartError(null);
    setLoadingStart(true);
    try {
      // Fire-and-forget fullscreen inside the direct user click gesture so it never blocks exam start on mobile/Safari/webviews
      requestLockFullscreen();
      const res = await fetch(`/api/exams/${examItem.id}/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: isRetake ? "retake" : "start",
          accessCode: accessCodes[examItem.id] || "",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStartError(data.error || "Không thể bắt đầu bài kiểm tra.");
        if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
        return;
      }

      if (isRetake) {
        try {
          localStorage.removeItem(`ctump_exam_draft_${examItem.id}`);
        } catch {}
      }

      // Restore any local offline draft merged with server answers (only when resuming same attempt)
      let mergedAns: Record<string, number> = { ...(data.submission.answers || {}) };
      if (!isRetake) {
        try {
          const savedDraft = localStorage.getItem(`ctump_exam_draft_${examItem.id}`);
          if (savedDraft) {
            mergedAns = { ...mergedAns, ...JSON.parse(savedDraft) };
          }
        } catch {}
      }

      setAnswers(mergedAns);
      setLeaveCount(data.submission.leaveCount || 0);
      setTotalAwaySeconds(data.submission.totalAwaySeconds || 0);
      setMaxSingleAwaySeconds(data.submission.maxSingleAwaySeconds || 0);
      setWarningCount(data.submission.warningCount || 0);
      setWarning60sTriggered(Boolean(data.submission.warning60sTriggered));
      setRemainingSeconds(data.remainingSeconds ?? examItem.durationMinutes * 60);
      setCurrentIdx(0);
      setFlagged({});
      setSoftBanner(null);
      setCriticalWarningModal(null);
      awayStartMsRef.current = null;
      setSession({
        exam: data.exam,
        questions: data.questions,
        submission: data.submission,
      });
    } catch {
      setStartError("Lỗi kết nối máy chủ. Vui lòng thử lại.");
    } finally {
      setLoadingStart(false);
    }
  };

  // Exam countdown timer + auto-submit when time reaches 0
  useEffect(() => {
    if (!session || session.submission.status !== "in_progress") return;
    if (remainingSeconds <= 0) {
      void syncWithServer("force_submit");
      return;
    }
    const t = setTimeout(() => setRemainingSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [session, remainingSeconds, syncWithServer]);

  // Jittered periodic background sync (22s - 38s random interval) to keep 400 concurrent users smooth!
  useEffect(() => {
    if (!session || session.submission.status !== "in_progress") return;
    const jitterMs = 22000 + Math.floor(Math.random() * 16000);
    const interval = setInterval(() => {
      void syncWithServer("sync");
    }, jitterMs);
    return () => clearInterval(interval);
  }, [session, syncWithServer]);

  // =========================================================================
  // STRICT ANTI-LEAVE LOCKDOWN & 1-MINUTE (60s) AWAY WARNING ENGINE
  // =========================================================================
  useEffect(() => {
    if (!session || session.submission.status !== "in_progress") return;
    const threshold = session.exam.awayWarningSeconds || 60;

    const triggerAwayStart = (type: ExamViolationEvent["type"], reason: string) => {
      if (awayStartMsRef.current === null) {
        awayStartMsRef.current = Date.now();
        const nextLeave = leaveCountRef.current + 1;
        setLeaveCount(nextLeave);
        leaveCountRef.current = nextLeave;
        pendingViolationsRef.current.push({
          timestamp: new Date().toISOString(),
          type,
          durationSeconds: 0,
          note: reason,
        });
        setSoftBanner(
          `⚠️ Phát hiện thao tác rời màn hình (${reason}) — Lần thứ ${nextLeave}. Không được click ra ngoài trong khi thi!`
        );
      }
    };

    const finalizeAwayPeriod = () => {
      if (awayStartMsRef.current === null) return;
      const elapsedSec = Math.max(1, Math.round((Date.now() - awayStartMsRef.current) / 1000));
      awayStartMsRef.current = null;

      const nextTotal = totalAwayRef.current + elapsedSec;
      const nextMax = Math.max(maxSingleAwayRef.current, elapsedSec);
      setTotalAwaySeconds(nextTotal);
      setMaxSingleAwaySeconds(nextMax);
      totalAwayRef.current = nextTotal;
      maxSingleAwayRef.current = nextMax;

      const reachedThreshold = elapsedSec >= threshold || nextTotal >= threshold;

      if (reachedThreshold) {
        const nextWarnCount = warningCountRef.current + 1;
        setWarningCount(nextWarnCount);
        setWarning60sTriggered(true);
        warningCountRef.current = nextWarnCount;
        warning60sRef.current = true;
        playWarningBeep();

        const msg = `CẢNH BÁO VI PHẠM: Bạn đã thoát ra khỏi màn hình làm bài ${elapsedSec} giây (Tổng thời gian rời màn hình: ${nextTotal} giây, vượt mốc cảnh báo ${threshold} giây / 1 phút)! Hệ thống đã gửi cảnh báo trực tiếp đến Giảng viên trông thi.`;
        pendingViolationsRef.current.push({
          timestamp: new Date().toISOString(),
          type: "away_60s_warning",
          durationSeconds: elapsedSec,
          note: `Thoát màn hình ${elapsedSec}s (Tổng ${nextTotal}s >= ${threshold}s)`,
        });
        setCriticalWarningModal(msg);
        void syncWithServer(
          session.exam.autoSubmitOnMaxWarnings && nextWarnCount >= session.exam.maxAwayWarnings
            ? "force_submit"
            : "sync"
        );
      } else {
        playWarningBeep();
        setSoftBanner(
          `⚠️ Bạn vừa rời khỏi màn hình ${elapsedSec} giây (Tổng: ${nextTotal}s / ${threshold}s). Nếu tổng hoặc một lần rời màn hình đủ 1 phút (${threshold}s), hệ thống sẽ lập biên bản cảnh báo giảng viên!`
        );
        void syncWithServer("sync");
      }
    };

    // Live check every second while away (handles split-screen / second monitor blur without returning!)
    const liveAwayCheck = setInterval(() => {
      if (awayStartMsRef.current === null) return;
      const liveElapsed = Math.floor((Date.now() - awayStartMsRef.current) / 1000);
      const liveTotal = totalAwayRef.current + liveElapsed;
      if (!warning60sRef.current && (liveElapsed >= threshold || liveTotal >= threshold)) {
        const nextWarnCount = warningCountRef.current + 1;
        setWarningCount(nextWarnCount);
        setWarning60sTriggered(true);
        warningCountRef.current = nextWarnCount;
        warning60sRef.current = true;
        playWarningBeep();

        const msg = `CẢNH BÁO VI PHẠM 1 PHÚT: Bạn đã rời khỏi màn hình thi đủ ${threshold} giây (1 phút)! Hành vi đã được ghi nhận và báo động đỏ tới Giảng viên.`;
        pendingViolationsRef.current.push({
          timestamp: new Date().toISOString(),
          type: "away_60s_warning",
          durationSeconds: liveElapsed,
          note: `Đạt ngưỡng rời màn hình ${threshold} giây (1 phút)`,
        });
        setCriticalWarningModal(msg);
        void syncWithServer("sync");
      }
    }, 1000);

    const onVisibilityChange = () => {
      if (document.hidden) {
        triggerAwayStart("tab_hidden", "Chuyển tab hoặc thu nhỏ trình duyệt");
      } else {
        finalizeAwayPeriod();
      }
    };

    const onWindowBlur = () => {
      triggerAwayStart("window_blur", "Click ra khỏi cửa sổ màn hình làm bài");
    };

    const onWindowFocus = () => {
      if (!document.hidden) {
        finalizeAwayPeriod();
      }
    };

    const onFullscreenChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (!fs) {
        triggerAwayStart("fullscreen_exit", "Thoát chế độ toàn màn hình");
      } else if (!document.hidden) {
        finalizeAwayPeriod();
      }
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();
    const onCopyCutPaste = (e: ClipboardEvent) => e.preventDefault();
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (
        e.key === "F12" ||
        e.key === "PrintScreen" ||
        ((e.ctrlKey || e.metaKey) && ["c", "v", "x", "p", "u", "s", "a"].includes(key)) ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && ["i", "j", "c"].includes(key))
      ) {
        e.preventDefault();
        setSoftBanner("⚠️ Phím tắt sao chép / kiểm tra mã nguồn bị vô hiệu hóa trong phòng thi.");
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("blur", onWindowBlur);
    window.addEventListener("focus", onWindowFocus);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("contextmenu", onContextMenu);
    document.addEventListener("copy", onCopyCutPaste);
    document.addEventListener("cut", onCopyCutPaste);
    document.addEventListener("paste", onCopyCutPaste);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      clearInterval(liveAwayCheck);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("blur", onWindowBlur);
      window.removeEventListener("focus", onWindowFocus);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("contextmenu", onContextMenu);
      document.removeEventListener("copy", onCopyCutPaste);
      document.removeEventListener("cut", onCopyCutPaste);
      document.removeEventListener("paste", onCopyCutPaste);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [session, syncWithServer]);

  const handleSelectOption = (questionId: string, originalOptionIndex: number) => {
    if (!session || session.submission.status !== "in_progress") return;
    setAnswers((prev) => {
      const next = { ...prev, [questionId]: originalOptionIndex };
      try {
        localStorage.setItem(`ctump_exam_draft_${session.exam.id}`, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleManualSubmit = async () => {
    if (!session || submitting) return;
    const answeredCount = Object.keys(answers).length;
    const total = session.questions.length;
    const confirmMsg =
      answeredCount < total
        ? `Bạn mới chọn ${answeredCount}/${total} câu hỏi. Xác nhận nộp bài kiểm tra ngay?`
        : `Bạn đã trả lời đủ ${total}/${total} câu. Xác nhận nộp bài kiểm tra?`;
    if (!window.confirm(confirmMsg)) return;
    setSubmitting(true);
    try {
      await syncWithServer("submit");
    } finally {
      setSubmitting(false);
    }
  };

  // =========================================================================
  // RENDER ACTIVE LOCKDOWN EXAM WORKSPACE
  // =========================================================================
  if (session) {
    const isFinished = session.submission.status !== "in_progress";

    if (isFinished) {
      const maxAtt = session.exam.maxAttempts ?? 1;
      const usedAtt = session.submission.attemptNumber || 1;
      const history = session.submission.attemptHistory || [];
      return (
        <div className="mx-auto max-w-2xl card-surface overflow-hidden">
          <div className="bg-gradient-to-r from-[#002B5C] via-[#004389] to-[#C8102E] p-6 text-center text-white">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-300" />
            <h3 className="mt-3 text-2xl font-extrabold">
              Đã nộp bài (Lần {usedAtt}/{maxAtt}) thành công!
            </h3>
            <p className="mt-1 text-xs text-blue-100">{session.exam.title}</p>
          </div>
          <div className="p-6 text-center">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl bg-blue-50 p-4">
                <p className="text-xs font-bold text-[#004389]">
                  Điểm chính thức
                  {maxAtt > 1 ? ` (${scoringPolicyText(session.exam.scoringPolicy)})` : ""}
                </p>
                <p className="mt-1 text-3xl font-extrabold text-[#004389]">
                  {session.submission.score}/{session.exam.maxScore}
                </p>
              </div>
              <div className="rounded-2xl bg-emerald-50 p-4">
                <p className="text-xs font-bold text-emerald-700">Số câu đúng</p>
                <p className="mt-1 text-3xl font-extrabold text-emerald-700">
                  {session.submission.correctCount}/{session.submission.totalQuestions}
                </p>
              </div>
              <div
                className={`rounded-2xl p-4 ${
                  session.submission.warning60sTriggered ? "bg-red-50" : "bg-slate-50"
                }`}
              >
                <p className="text-xs font-bold text-slate-600">Lượt thi đã dùng</p>
                <p className="mt-1 text-2xl font-extrabold text-[#004389]">
                  {usedAtt} / {maxAtt}
                </p>
              </div>
            </div>

            {history.length > 0 && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-left">
                <p className="text-xs font-extrabold text-[#004389]">
                  Lịch sử các lượt đã làm:
                </p>
                <div className="mt-2 space-y-1.5">
                  {history.map((h) => (
                    <div
                      key={h.attemptNumber}
                      className="flex items-center justify-between rounded-lg bg-white px-3 py-1.5 text-xs ring-1 ring-slate-200/80"
                    >
                      <span className="font-bold text-slate-700">
                        Lần {h.attemptNumber} ·{" "}
                        <span className="font-normal text-slate-500">
                          {new Date(h.submittedAt).toLocaleTimeString("vi-VN", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </span>
                      <span className="font-extrabold text-[#004389]">
                        {h.score}/{session.exam.maxScore} ({h.correctCount}/{h.totalQuestions} đúng)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {session.submission.warning60sTriggered && (
              <div className="mt-4 rounded-xl border border-red-300 bg-red-50 p-3.5 text-left text-xs font-semibold text-[#C8102E]">
                Hệ thống ghi nhận bạn có thời gian thoát khỏi màn hình vượt ngưỡng 1 phút (
                {session.submission.totalAwaySeconds} giây). Nhật ký này đã được chuyển cho Giảng
                viên xem xét.
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setSession(null);
                void loadExams();
              }}
              className="btn-primary mt-6"
            >
              Quay lại danh sách bài kiểm tra
            </button>
          </div>
        </div>
      );
    }

    const q = session.questions[currentIdx];
    const answeredCount = Object.keys(answers).length;
    const threshold = session.exam.awayWarningSeconds || 60;

    return (
      <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-slate-100 select-none">
        {/* TOP STICKY EXAM LOCKDOWN HEADER */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#004389]/20 bg-gradient-to-r from-[#002B5C] via-[#004389] to-[#083B78] px-4 py-3 text-white shadow-md">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/images/logo-ctump.png"
              alt="CTUMP"
              className="h-10 w-10 rounded-full bg-white p-0.5 object-contain"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold sm:text-base">
                {session.exam.title}{" "}
                <span className="ml-1 rounded bg-white/15 px-2 py-0.5 text-xs font-bold text-amber-300">
                  Lần {session.submission.attemptNumber || 1}/{session.exam.maxAttempts ?? 1}
                </span>
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-blue-100">
                <span className="inline-flex items-center gap-1">
                  <Lock className="h-3 w-3 text-emerald-300" />
                  {isFullscreen ? "Đang khóa toàn màn hình" : "Chưa bật toàn màn hình"}
                </span>
                <span>·</span>
                <span className={totalAwaySeconds >= threshold ? "font-bold text-red-300" : ""}>
                  Rời màn hình: {leaveCount} lần ({totalAwaySeconds}s / {threshold}s)
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Cloud className="h-3 w-3 text-sky-300" />
                  {syncState === "saved"
                    ? "Đã lưu bài"
                    : syncState === "syncing"
                      ? "Đang đồng bộ..."
                      : "Lưu cục bộ (chờ mạng)"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {!isFullscreen && (
              <button
                type="button"
                onClick={requestLockFullscreen}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 text-xs font-extrabold text-slate-900 hover:bg-amber-300"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                Khóa Toàn màn hình
              </button>
            )}

            <div
              className={`flex items-center gap-2 rounded-xl px-4 py-2 font-mono text-lg font-extrabold tabular-nums ${
                remainingSeconds <= 120 ? "animate-pulse bg-[#C8102E]" : "bg-white/15"
              }`}
            >
              <Clock className="h-5 w-5" />
              {formatClock(remainingSeconds)}
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handleManualSubmit}
              className="btn-crimson px-4 py-2 text-xs sm:text-sm"
            >
              <Send className="h-4 w-4" />
              {submitting ? "Đang nộp..." : "Nộp bài"}
            </button>
          </div>
        </header>

        {/* Soft Warning Ribbon */}
        {softBanner && (
          <div className="flex items-center justify-between gap-2 bg-amber-100 px-4 py-2 text-xs font-bold text-amber-900 border-b border-amber-300">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#C8102E]" />
              <span>{softBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setSoftBanner(null)}
              className="rounded px-2 py-0.5 text-[11px] hover:bg-amber-200"
            >
              Đóng
            </button>
          </div>
        )}

        {/* MAIN 2-COLUMN EXAM BODY */}
        <div className="mx-auto grid w-full max-w-7xl flex-1 gap-5 overflow-y-auto p-4 lg:grid-cols-12 lg:p-6">
          {/* Left: Current Question */}
          <div className="flex flex-col justify-between card-surface p-6 lg:col-span-8">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <span className="rounded-xl bg-[#004389] px-3.5 py-1.5 text-xs font-extrabold text-white">
                  Câu hỏi {q.displayIndex} / {session.questions.length}
                </span>
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
                    {q.points} điểm
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setFlagged((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                    }
                    className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1 text-xs font-bold transition ${
                      flagged[q.id]
                        ? "border-amber-400 bg-amber-50 text-amber-800"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <Flag className="h-3.5 w-3.5" />
                    {flagged[q.id] ? "Đã đánh dấu xem lại" : "Đánh dấu xem lại"}
                  </button>
                </div>
              </div>

              <h3 className="mt-5 text-lg font-extrabold leading-relaxed text-slate-900 sm:text-xl">
                {q.prompt}
              </h3>

              <div className="mt-6 space-y-3">
                {q.options.map((opt, displayIdx) => {
                  const isSelected = answers[q.id] === opt.originalIndex;
                  return (
                    <button
                      key={displayIdx}
                      type="button"
                      onClick={() => handleSelectOption(q.id, opt.originalIndex)}
                      className={`flex w-full items-start gap-3.5 rounded-2xl border-2 p-4 text-left text-sm font-medium transition sm:text-base ${
                        isSelected
                          ? "border-[#004389] bg-blue-50 text-[#004389] font-bold shadow-sm"
                          : "border-slate-200 bg-white text-slate-800 hover:border-[#004389]/50 hover:bg-slate-50"
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
                          isSelected
                            ? "bg-[#004389] text-white"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {String.fromCharCode(65 + displayIdx)}
                      </span>
                      <span className="leading-snug">{opt.text}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-8 flex items-center justify-between border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="btn-outline"
              >
                <ChevronLeft className="h-4 w-4" />
                Câu trước
              </button>
              <button
                type="button"
                disabled={currentIdx >= session.questions.length - 1}
                onClick={() =>
                  setCurrentIdx((i) => Math.min(session.questions.length - 1, i + 1))
                }
                className="btn-primary"
              >
                Câu tiếp theo
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Right: Question Palette & Anti-Leave Monitor Card */}
          <div className="space-y-4 lg:col-span-4">
            <div className="card-surface p-5">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-extrabold text-[#004389]">Bảng câu hỏi</h4>
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-[#004389]">
                  Đã làm {answeredCount}/{session.questions.length}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-6 lg:grid-cols-5">
                {session.questions.map((item, idx) => {
                  const isAnswered = answers[item.id] !== undefined;
                  const isFlagged = Boolean(flagged[item.id]);
                  const isCurrent = idx === currentIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCurrentIdx(idx)}
                      className={`relative flex h-10 items-center justify-center rounded-xl text-xs font-extrabold transition ${
                        isCurrent
                          ? "ring-2 ring-[#C8102E] ring-offset-1 "
                          : ""
                      }${
                        isAnswered
                          ? "bg-[#004389] text-white"
                          : isFlagged
                            ? "bg-amber-100 text-amber-900 border border-amber-400"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {item.displayIndex}
                      {isFlagged && (
                        <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-amber-500" />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-100 pt-3 text-[11px] font-semibold text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-[#004389]" /> Đã chọn
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-amber-300" /> Xem lại
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-slate-200" /> Chưa làm
                </span>
              </div>
            </div>

            <div className="card-surface p-5">
              <h4 className="flex items-center gap-1.5 text-sm font-extrabold text-[#C8102E]">
                <ShieldAlert className="h-4 w-4" />
                Giám sát tập trung phòng thi
              </h4>
              <ul className="mt-3 space-y-2 text-xs text-slate-600">
                <li className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                  <span>Số lần rời màn hình:</span>
                  <strong className={leaveCount > 0 ? "text-[#C8102E]" : "text-emerald-700"}>
                    {leaveCount} lần
                  </strong>
                </li>
                <li className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                  <span>Tổng thời gian rời:</span>
                  <strong
                    className={
                      totalAwaySeconds >= threshold ? "text-[#C8102E]" : "text-[#004389]"
                    }
                  >
                    {totalAwaySeconds}s / {threshold}s
                  </strong>
                </li>
                <li className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                  <span>Trạng thái cảnh báo 1 phút:</span>
                  <strong className={warning60sTriggered ? "text-[#C8102E]" : "text-emerald-700"}>
                    {warning60sTriggered ? `ĐÃ CẢNH BÁO (${warningCount})` : "An toàn"}
                  </strong>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* CRITICAL 1-MINUTE (60s) AWAY VIOLATION MODAL */}
        {criticalWarningModal && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#7D0A21]/90 p-4 backdrop-blur-sm">
            <div className="w-full max-w-lg overflow-hidden rounded-3xl bg-white shadow-2xl">
              <div className="bg-[#C8102E] p-6 text-center text-white">
                <ShieldAlert className="mx-auto h-14 w-14 animate-bounce" />
                <h3 className="mt-3 text-xl font-extrabold uppercase tracking-wide">
                  Cảnh báo rời khỏi màn hình ≥ 1 phút!
                </h3>
              </div>
              <div className="p-6 text-center">
                <p className="text-sm font-semibold leading-relaxed text-slate-800">
                  {criticalWarningModal}
                </p>
                <p className="mt-3 rounded-xl bg-red-50 p-3 text-xs font-bold text-[#C8102E]">
                  Vui lòng giữ nguyên chế độ Toàn màn hình và không click ra ngoài cho đến khi nộp
                  bài.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    requestLockFullscreen();
                    setCriticalWarningModal(null);
                  }}
                  className="btn-crimson mt-5 w-full py-3"
                >
                  <Maximize2 className="h-4 w-4" />
                  Tôi đã hiểu — Quay lại Toàn màn hình &amp; Tiếp tục thi
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // EXAM LOBBY LIST (BEFORE ENTERING LOCKDOWN)
  // =========================================================================
  return (
    <div className="space-y-5">
      <div className="overflow-hidden rounded-2xl border border-[#004389]/20 bg-gradient-to-r from-[#002B5C] via-[#004389] to-[#9B0A22] p-6 text-white shadow-md">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-1 h-7 w-7 shrink-0 text-emerald-300" />
          <div>
            <h3 className="text-xl font-extrabold">
              Phòng Kiểm Tra Trực Tuyến Tập Trung (Chịu tải 400+ sinh viên đồng thời)
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-blue-100 sm:text-sm">
              Hệ thống tự động trộn câu hỏi &amp; đáp án riêng cho từng sinh viên, lưu nháp tự động
              chống rớt mạng, khóa chế độ Toàn màn hình và{" "}
              <strong className="text-amber-300">
                phát cảnh báo vi phạm nếu thoát khỏi màn hình từ 1 phút (60 giây)
              </strong>
              .
            </p>
          </div>
        </div>
      </div>

      {startError && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm font-bold text-[#C8102E]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{startError}</span>
        </div>
      )}

      {exams.length === 0 ? (
        <div className="card-surface p-10 text-center text-sm text-slate-500">
          Hiện chưa có bài kiểm tra nào đang mở.
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {exams.map((ex) => {
            const maxAtt = ex.maxAttempts ?? 1;
            const usedAtt = ex.mySubmission
              ? Math.max(
                  ex.mySubmission.attemptNumber || 1,
                  ex.mySubmission.attemptHistory?.length || 0
                )
              : 0;
            const done = Boolean(ex.mySubmission && ex.mySubmission.status !== "in_progress");
            const inProgress = ex.mySubmission?.status === "in_progress";
            const lockedForCheating = Boolean(
              ex.autoSubmitOnMaxWarnings &&
                ex.mySubmission?.status === "force_submitted" &&
                (ex.mySubmission?.warningCount || 0) >= ex.maxAwayWarnings
            );
            const canRetake = done && usedAtt < maxAtt && !lockedForCheating;

            return (
              <div key={ex.id} className="card-surface flex flex-col justify-between p-5">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-3 py-1 text-xs font-bold text-[#C8102E]">
                      <Lock className="h-3.5 w-3.5" />
                      Khóa màn hình · Cảnh báo {ex.awayWarningSeconds}s
                    </span>
                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-[#004389]">
                      {ex.durationMinutes} phút · {ex.questionCount} câu
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-800">
                      <RotateCcw className="mr-1 inline h-3 w-3" />
                      Được làm tối đa {maxAtt} lần
                      {maxAtt > 1 ? ` · ${scoringPolicyText(ex.scoringPolicy)}` : ""}
                    </span>
                    {usedAtt > 0 && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600">
                        Đã dùng: {usedAtt}/{maxAtt} lượt
                      </span>
                    )}
                  </div>

                  <h4 className="mt-3 text-lg font-extrabold text-[#004389]">{ex.title}</h4>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{ex.description}</p>

                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                    <strong>Nội quy bắt buộc:</strong> Không click ra khỏi màn hình, không chuyển
                    tab hay thu nhỏ trình duyệt. Thoát ra khỏi màn hình đủ{" "}
                    <strong>{ex.awayWarningSeconds} giây (1 phút)</strong> sẽ bị ghi nhận cảnh báo
                    đỏ gửi trực tiếp về giảng viên.
                  </div>
                </div>

                <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
                  {done && ex.mySubmission && (
                    <div className="space-y-2 rounded-xl bg-emerald-50 p-3 text-xs font-bold text-emerald-800">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          ✓ Đã nộp ({usedAtt}/{maxAtt} lượt) · Điểm chính thức:{" "}
                          <strong className="text-base">
                            {ex.mySubmission.score}/{ex.maxScore}
                          </strong>
                        </span>
                        {ex.mySubmission.warning60sTriggered && (
                          <span className="rounded-full bg-red-100 px-2 py-0.5 text-[#C8102E]">
                            Có cảnh báo ≥ 1p
                          </span>
                        )}
                      </div>
                      {ex.mySubmission.attemptHistory &&
                        ex.mySubmission.attemptHistory.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold text-slate-700">
                            {ex.mySubmission.attemptHistory.map((h) => (
                              <span
                                key={h.attemptNumber}
                                className="rounded-md bg-white px-2 py-0.5 ring-1 ring-emerald-200"
                              >
                                Lần {h.attemptNumber}: <strong>{h.score}đ</strong>
                              </span>
                            ))}
                          </div>
                        )}
                    </div>
                  )}

                  {(!done || canRetake) && (
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                      {ex.requiresAccessCode && !inProgress && (
                        <div className="relative flex-1">
                          <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            value={accessCodes[ex.id] || ""}
                            onChange={(e) =>
                              setAccessCodes((prev) => ({
                                ...prev,
                                [ex.id]: e.target.value.toUpperCase(),
                              }))
                            }
                            placeholder="Nhập mã phòng thi (VD: CTUMP400)"
                            className="input-field py-2.5 pl-9 font-mono text-xs uppercase"
                          />
                        </div>
                      )}
                      <button
                        type="button"
                        disabled={loadingStart}
                        onClick={() => handleStartExam(ex, canRetake)}
                        className="btn-crimson shrink-0 py-2.5 text-xs sm:text-sm"
                      >
                        {canRetake ? (
                          <>
                            <RotateCcw className="h-4 w-4" />
                            Làm lại lần {usedAtt + 1}/{maxAtt} (Còn {maxAtt - usedAtt} lượt)
                          </>
                        ) : (
                          <>
                            <Maximize2 className="h-4 w-4" />
                            {inProgress ? "Tiếp tục làm bài" : "Vào phòng thi toàn màn hình"}
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
