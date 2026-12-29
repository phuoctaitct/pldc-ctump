"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Award,
  CheckCircle2,
  Clock,
  Compass,
  Crown,
  Flame,
  Gamepad2,
  KeyRound,
  Play,
  Scale,
  Sparkles,
  Stethoscope,
  Swords,
  Trophy,
  XCircle,
} from "lucide-react";
import { TreasureHunt3DGame } from "./TreasureHunt3DGame";
import { MillionaireLawGame } from "./MillionaireLawGame";
import { MockTrial3DGame } from "./MockTrial3DGame";
import { Doctor24h3DGame } from "./Doctor24h3DGame";
import { JusticeArena3DGame } from "./JusticeArena3DGame";
import type { ClassroomGame, GameSubmission } from "@/lib/types";

type StudentGameItem = ClassroomGame & {
  mySubmission: GameSubmission | null;
};

interface ClassroomGameStudentProps {
  onBonusEarned?: () => void;
}

export function ClassroomGameStudent({ onBonusEarned }: ClassroomGameStudentProps) {
  const [arcadeTab, setArcadeTab] = useState<
    "pin_rooms" | "justice_arena" | "mock_trial" | "doctor_24h" | "treasure3d" | "millionaire"
  >("pin_rooms");
  const [games, setGames] = useState<StudentGameItem[]>([]);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);

  // Active game play state
  const [activeGame, setActiveGame] = useState<StudentGameItem | null>(null);
  const [qIdx, setQIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(15);
  const [answers, setAnswers] = useState<
    Array<{ questionId: string; selectedOptionIndex: number | null; remainingSeconds: number }>
  >([]);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    submission: GameSubmission;
    breakdown: Array<{
      questionId: string;
      isCorrect: boolean;
      correctOptionIndex: number;
      explanation: string;
    }>;
  } | null>(null);

  const loadGames = useCallback(async () => {
    const res = await fetch("/api/games");
    if (res.ok) {
      const data = await res.json();
      setGames(data.games || []);
    }
  }, []);

  useEffect(() => {
    void loadGames();
  }, [loadGames]);

  const startGame = (g: StudentGameItem) => {
    if (g.questions.length === 0) return;
    setActiveGame(g);
    setQIdx(0);
    setAnswers([]);
    setResult(null);
    setTimeLeft(g.questions[0].timeSeconds || g.timePerQuestionSeconds || 15);
  };

  const handleJoinByPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    const pin = pinInput.trim().toUpperCase();
    if (!pin) return;
    const res = await fetch(`/api/games?pin=${encodeURIComponent(pin)}`);
    if (res.ok) {
      const data = await res.json();
      const found: StudentGameItem | undefined = data.games?.[0];
      if (!found) {
        setPinError(`Không tìm thấy phòng trò chơi đang mở với mã PIN "${pin}".`);
      } else {
        startGame(found);
      }
    }
  };

  const finishGame = useCallback(
    async (
      game: StudentGameItem,
      finalAnswers: Array<{
        questionId: string;
        selectedOptionIndex: number | null;
        remainingSeconds: number;
      }>
    ) => {
      setSubmitting(true);
      try {
        const res = await fetch(`/api/games/${game.id}/play`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ answers: finalAnswers }),
        });
        const data = await res.json();
        if (res.ok) {
          setResult(data);
          await loadGames();
          onBonusEarned?.();
        }
      } finally {
        setSubmitting(false);
      }
    },
    [loadGames, onBonusEarned]
  );

  const recordAnswerAndAdvance = useCallback(
    (selectedOptionIndex: number | null) => {
      if (!activeGame || submitting || result) return;
      const currentQ = activeGame.questions[qIdx];
      const nextAnswers = [
        ...answers,
        {
          questionId: currentQ.id,
          selectedOptionIndex,
          remainingSeconds: timeLeft,
        },
      ];
      setAnswers(nextAnswers);

      if (qIdx + 1 < activeGame.questions.length) {
        const nextQ = activeGame.questions[qIdx + 1];
        setQIdx(qIdx + 1);
        setTimeLeft(nextQ.timeSeconds || activeGame.timePerQuestionSeconds || 15);
      } else {
        void finishGame(activeGame, nextAnswers);
      }
    },
    [activeGame, submitting, result, qIdx, answers, timeLeft, finishGame]
  );

  useEffect(() => {
    if (!activeGame || result || submitting) return;
    if (timeLeft <= 0) {
      recordAnswerAndAdvance(null);
      return;
    }
    const timer = setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    return () => clearTimeout(timer);
  }, [activeGame, result, submitting, timeLeft, recordAnswerAndAdvance]);

  if (activeGame) {
    const currentQ = activeGame.questions[qIdx];
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="overflow-hidden rounded-3xl border-2 border-[#004389]/25 bg-white shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#002B5C] via-[#004389] to-[#C8102E] px-6 py-4 text-white">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-blue-100">
                Đấu trường Offline · PIN {activeGame.pinCode}
              </p>
              <h3 className="text-lg font-extrabold">{activeGame.title}</h3>
            </div>
            {!result && (
              <div className="flex items-center gap-2 rounded-xl bg-white/15 px-3.5 py-2 font-mono text-lg font-extrabold">
                <Clock className="h-5 w-5" />
                {timeLeft}s
              </div>
            )}
          </div>

          {result ? (
            <div className="p-6 text-center sm:p-8">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <Trophy className="h-8 w-8" />
              </div>
              <h4 className="mt-4 text-2xl font-extrabold text-[#004389]">
                Hoàn thành thử thách!
              </h4>
              <div className="mt-5 grid grid-cols-3 gap-3">
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-xs font-bold text-slate-400">Số câu đúng</p>
                  <p className="mt-1 text-2xl font-extrabold text-[#004389]">
                    {result.submission.correctCount}/{result.submission.totalQuestions}
                  </p>
                </div>
                <div className="rounded-2xl bg-blue-50 p-4">
                  <p className="text-xs font-bold text-[#004389]">Điểm tốc độ</p>
                  <p className="mt-1 text-2xl font-extrabold text-[#004389]">
                    {result.submission.score}
                  </p>
                </div>
                <div className="rounded-2xl bg-emerald-50 p-4">
                  <p className="text-xs font-bold text-emerald-700">Thưởng Chuyên cần</p>
                  <p className="mt-1 text-2xl font-extrabold text-emerald-700">
                    +{result.submission.bonusPointsAwarded}đ
                  </p>
                </div>
              </div>

              <div className="mt-6 space-y-2 text-left">
                {activeGame.questions.map((q, idx) => {
                  const br = result.breakdown.find((b) => b.questionId === q.id);
                  return (
                    <div
                      key={q.id}
                      className={`rounded-xl border p-3 text-xs ${
                        br?.isCorrect
                          ? "border-emerald-200 bg-emerald-50/70"
                          : "border-red-200 bg-red-50/60"
                      }`}
                    >
                      <div className="flex items-start gap-2 font-bold text-slate-800">
                        {br?.isCorrect ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        ) : (
                          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#C8102E]" />
                        )}
                        <span>
                          Câu {idx + 1}: {q.prompt}
                        </span>
                      </div>
                      {br && (
                        <p className="mt-1 pl-6 text-slate-600">
                          Đáp án đúng:{" "}
                          <strong>{q.options[br.correctOptionIndex]}</strong>
                          {br.explanation ? ` — ${br.explanation}` : ""}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setActiveGame(null)}
                className="btn-primary mt-6"
              >
                Quay lại danh sách trò chơi
              </button>
            </div>
          ) : (
            <div className="p-6 sm:p-8">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>
                  Câu {qIdx + 1} / {activeGame.questions.length}
                </span>
                <span className="inline-flex items-center gap-1 text-[#C8102E]">
                  <Flame className="h-3.5 w-3.5" />
                  Trả lời càng nhanh, điểm thưởng càng cao!
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full bg-gradient-to-r from-[#004389] to-[#C8102E] transition-all duration-1000"
                  style={{
                    width: `${(timeLeft / (currentQ.timeSeconds || 15)) * 100}%`,
                  }}
                />
              </div>

              <h4 className="mt-5 text-xl font-extrabold leading-snug text-slate-900">
                {currentQ.prompt}
              </h4>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {currentQ.options.map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={submitting}
                    onClick={() => recordAnswerAndAdvance(idx)}
                    className="flex items-start gap-3 rounded-2xl border-2 border-slate-200 bg-white p-4 text-left text-sm font-bold text-slate-800 transition hover:-translate-y-0.5 hover:border-[#004389] hover:bg-blue-50/70"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#004389] text-xs font-extrabold text-white">
                      {String.fromCharCode(65 + idx)}
                    </span>
                    <span>{opt}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Student Game Arcade Mode Switcher */}
      <div className="card-surface flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h3 className="flex items-center gap-2 text-base font-extrabold text-[#004389]">
            <Gamepad2 className="h-5 w-5 text-[#C8102E]" />
            Khu Trò Chơi Pháp Lý Tích Điểm Chuyên Cần
          </h3>
          <p className="text-xs text-slate-500">
            Tham gia phòng PIN giảng viên mở tại lớp hoặc tự chinh phục Truy Tìm Kho Báu 3D &amp;
            Ai Là Triệu Phú Pháp Lý để cộng điểm thưởng.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setArcadeTab("pin_rooms")}
            className={
              arcadeTab === "pin_rooms" ? "btn-primary py-2 text-xs" : "btn-outline py-2 text-xs"
            }
          >
            <KeyRound className="h-3.5 w-3.5" />
            Phòng PIN Lớp Học
          </button>
          <button
            type="button"
            onClick={() => setArcadeTab("justice_arena")}
            className={
              arcadeTab === "justice_arena" ? "btn-crimson py-2 text-xs" : "btn-outline py-2 text-xs"
            }
          >
            <Swords className="h-3.5 w-3.5" />
            Đấu trường Công lý 3D
          </button>
          <button
            type="button"
            onClick={() => setArcadeTab("mock_trial")}
            className={
              arcadeTab === "mock_trial" ? "btn-crimson py-2 text-xs" : "btn-outline py-2 text-xs"
            }
          >
            <Scale className="h-3.5 w-3.5" />
            Phiên Tòa 3D
          </button>
          <button
            type="button"
            onClick={() => setArcadeTab("doctor_24h")}
            className={
              arcadeTab === "doctor_24h" ? "btn-crimson py-2 text-xs" : "btn-outline py-2 text-xs"
            }
          >
            <Stethoscope className="h-3.5 w-3.5" />
            24h Làm Bác Sĩ 3D
          </button>
          <button
            type="button"
            onClick={() => setArcadeTab("treasure3d")}
            className={
              arcadeTab === "treasure3d" ? "btn-crimson py-2 text-xs" : "btn-outline py-2 text-xs"
            }
          >
            <Compass className="h-3.5 w-3.5" />
            Truy Tìm Kho Báu 3D
          </button>
          <button
            type="button"
            onClick={() => setArcadeTab("millionaire")}
            className={
              arcadeTab === "millionaire" ? "btn-crimson py-2 text-xs" : "btn-outline py-2 text-xs"
            }
          >
            <Crown className="h-3.5 w-3.5" />
            Ai Là Triệu Phú Pháp Lý
          </button>
        </div>
      </div>

      {arcadeTab === "justice_arena" && (
        <JusticeArena3DGame role="student" onRewardSaved={onBonusEarned} />
      )}

      {arcadeTab === "mock_trial" && (
        <MockTrial3DGame role="student" onRewardSaved={onBonusEarned} />
      )}

      {arcadeTab === "doctor_24h" && (
        <Doctor24h3DGame role="student" onRewardSaved={onBonusEarned} />
      )}

      {arcadeTab === "treasure3d" && (
        <TreasureHunt3DGame role="student" onRewardSaved={onBonusEarned} />
      )}

      {arcadeTab === "millionaire" && (
        <MillionaireLawGame role="student" onRewardSaved={onBonusEarned} />
      )}

      {arcadeTab === "pin_rooms" && (
        <>
          {/* PIN Join Bar for Offline Classroom */}
      <form
        onSubmit={handleJoinByPin}
        className="overflow-hidden rounded-2xl bg-gradient-to-r from-[#002B5C] via-[#004389] to-[#C8102E] p-6 text-white shadow-md"
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              Trò chơi học tập trực tiếp trên lớp (Cộng điểm chuyên cần)
            </span>
            <h3 className="mt-2 text-xl font-extrabold">
              Nhập Mã PIN phòng giảng viên chiếu trên bảng
            </h3>
            <p className="mt-1 text-xs text-blue-100">
              Hoàn thành đạt từ 50% trở lên được tự động cộng điểm thưởng chuyên cần vào hồ sơ riêng
              của bạn.
            </p>
          </div>
          <div className="flex gap-2">
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.toUpperCase())}
                placeholder="VD: CT2026"
                className="w-40 rounded-xl border-0 bg-white py-2.5 pl-9 pr-3 font-mono text-sm font-extrabold uppercase tracking-wider text-[#004389] focus:outline-none focus:ring-2 focus:ring-amber-300"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-extrabold text-slate-900 shadow-sm transition hover:bg-amber-300"
            >
              Vào chơi ngay
            </button>
          </div>
        </div>
        {pinError && (
          <p className="mt-3 rounded-lg bg-black/25 px-3 py-2 text-xs font-semibold text-amber-200">
            {pinError}
          </p>
        )}
      </form>

      {/* Open Classroom Games List */}
      <div className="grid gap-4 md:grid-cols-2">
        {games.map((g) => (
          <div key={g.id} className="card-surface flex flex-col justify-between p-5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-lg bg-blue-50 px-2.5 py-1 font-mono text-xs font-extrabold text-[#004389]">
                  PIN: {g.pinCode}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                  <Award className="h-3.5 w-3.5" />
                  Thưởng tối đa +{g.bonusPoints}đ CC
                </span>
              </div>
              <h4 className="mt-3 text-base font-extrabold text-[#004389]">{g.title}</h4>
              <p className="mt-1 text-xs text-slate-600">{g.description}</p>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5">
              {g.mySubmission ? (
                <span className="text-xs font-bold text-emerald-700">
                  ✓ Đã tham gia · Nhận +{g.mySubmission.bonusPointsAwarded}đ chuyên cần
                </span>
              ) : (
                <span className="text-xs font-semibold text-slate-500">
                  {g.questions.length} câu · {g.timePerQuestionSeconds}s/câu
                </span>
              )}
              {g.status === "active" && g.questions.length > 0 && (
                <button
                  type="button"
                  onClick={() => startGame(g)}
                  className="btn-crimson py-2 text-xs"
                >
                  <Play className="h-3.5 w-3.5" />
                  {g.mySubmission ? "Chơi cải thiện" : "Bắt đầu chơi"}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
        </>
      )}
    </div>
  );
}
