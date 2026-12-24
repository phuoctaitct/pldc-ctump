"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Award,
  CheckCircle2,
  Compass,
  Crown,
  Dices,
  Flame,
  Gamepad2,
  Plus,
  RefreshCw,
  RotateCcw,
  Scale,
  Sparkles,
  Stethoscope,
  Trash2,
  Trophy,
  Users,
  XCircle,
} from "lucide-react";
import { AttendanceMiniGames } from "./AttendanceMiniGames";
import { TreasureHunt3DGame } from "./TreasureHunt3DGame";
import { MillionaireLawGame } from "./MillionaireLawGame";
import { MockTrial3DGame } from "./MockTrial3DGame";
import { Doctor24h3DGame } from "./Doctor24h3DGame";
import type {
  ClassroomGame,
  ClassroomGameMode,
  GameSubmission,
  PublicUser,
} from "@/lib/types";

type EnrichedGame = ClassroomGame & {
  participantCount: number;
  submissions: GameSubmission[];
};

interface ClassroomGameLecturerProps {
  students: PublicUser[];
  classes: string[];
  onScoresChanged: () => void;
}

export function ClassroomGameLecturer({
  students,
  classes,
  onScoresChanged,
}: ClassroomGameLecturerProps) {
  const [subTab, setSubTab] = useState<
    "wheel" | "mock_trial" | "doctor_24h" | "treasure3d" | "millionaire" | "rooms" | "create"
  >("wheel");
  const [games, setGames] = useState<EnrichedGame[]>([]);
  const [selectedGameId, setSelectedGameId] = useState<string>("");

  // Offline 5-Game Attendance Picker State
  const [wheelClass, setWheelClass] = useState<string>("all");
  const [wheelBonus, setWheelBonus] = useState<number>(1.0);
  const [pickedStudent, setPickedStudent] = useState<PublicUser | null>(null);
  const [pickedFunnyLine, setPickedFunnyLine] = useState<string>("");
  const [pickedMultiplier, setPickedMultiplier] = useState<number>(1);
  const [pickedQuestionIdx, setPickedQuestionIdx] = useState(0);
  const [wheelNotice, setWheelNotice] = useState<string | null>(null);

  // Create Game Form
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [mode, setMode] = useState<ClassroomGameMode>("live_quiz");
  const [targetClass, setTargetClass] = useState("all");
  const [bonusPoints, setBonusPoints] = useState(1.0);
  const [timePerQ, setTimePerQ] = useState(15);
  const [draftQs, setDraftQs] = useState([
    {
      prompt: "",
      options: ["", "", "", ""],
      correctOptionIndex: 0,
      explanation: "",
    },
  ]);
  const [createMsg, setCreateMsg] = useState<string | null>(null);

  const loadGames = useCallback(async () => {
    const res = await fetch("/api/games");
    if (res.ok) {
      const data = await res.json();
      const list: EnrichedGame[] = data.games || [];
      setGames(list);
      if (!selectedGameId && list.length > 0) {
        setSelectedGameId(list[0].id);
      }
    }
  }, [selectedGameId]);

  useEffect(() => {
    void loadGames();
  }, [loadGames]);

  const activeGame = useMemo(
    () => games.find((g) => g.id === selectedGameId) || games[0] || null,
    [games, selectedGameId]
  );

  const eligibleStudents = useMemo(() => {
    const pickedSet = new Set(activeGame?.pickedStudentIds || []);
    return students.filter(
      (s) =>
        (wheelClass === "all" || s.className === wheelClass) &&
        !pickedSet.has(s.id)
    );
  }, [students, wheelClass, activeGame?.pickedStudentIds]);

  const handleStudentPickedFromGame = (
    student: PublicUser,
    funnyLine: string,
    multiplier = 1
  ) => {
    setWheelNotice(null);
    setPickedStudent(student);
    setPickedFunnyLine(funnyLine);
    setPickedMultiplier(multiplier);
    if (activeGame && activeGame.questions.length > 0) {
      setPickedQuestionIdx(Math.floor(Math.random() * activeGame.questions.length));
    }
  };

  const handleAwardPicked = async (isCorrect: boolean, customPoints?: number) => {
    if (!pickedStudent || !activeGame) return;
    const effectiveBonus =
      customPoints !== undefined
        ? customPoints
        : Math.round(wheelBonus * pickedMultiplier * 100) / 100;
    const res = await fetch(`/api/games/${activeGame.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "award_student",
        studentId: pickedStudent.id,
        isCorrect,
        bonusPoints: effectiveBonus,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setWheelNotice(data.message);
      setPickedStudent(null);
      setPickedFunnyLine("");
      setPickedMultiplier(1);
      await loadGames();
      onScoresChanged();
    }
  };

  const handleResetWheel = async () => {
    if (!activeGame) return;
    await fetch(`/api/games/${activeGame.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset_wheel" }),
    });
    setWheelNotice("Đã làm mới danh sách vòng quay cho lớp học!");
    await loadGames();
  };

  const handleToggleGameStatus = async (game: EnrichedGame) => {
    const nextStatus = game.status === "active" ? "finished" : "active";
    await fetch(`/api/games/${game.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    await loadGames();
  };

  const handleDeleteGame = async (game: EnrichedGame) => {
    if (!window.confirm(`Xác nhận xóa trò chơi "${game.title}"?`)) return;
    await fetch(`/api/games/${game.id}`, { method: "DELETE" });
    await loadGames();
    onScoresChanged();
  };

  const handleCreateGame = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateMsg(null);
    const formattedQs =
      mode === "true_false_blitz"
        ? draftQs.map((q) => ({
            ...q,
            options: ["Hợp pháp", "Vi phạm pháp luật"],
          }))
        : draftQs;

    const res = await fetch("/api/games", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        description,
        mode,
        targetClass,
        bonusPoints,
        timePerQuestionSeconds: timePerQ,
        questions: formattedQs,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setTitle("");
      setDescription("");
      setDraftQs([{ prompt: "", options: ["", "", "", ""], correctOptionIndex: 0, explanation: "" }]);
      setCreateMsg(`Đã tạo trò chơi thành công! Mã PIN tham gia lớp: ${data.game.pinCode}`);
      await loadGames();
      setSelectedGameId(data.game.id);
      setSubTab("rooms");
    } else {
      setCreateMsg(data.error || "Không thể tạo trò chơi.");
    }
  };

  const currentQuestion =
    activeGame && activeGame.questions.length > 0
      ? activeGame.questions[pickedQuestionIdx % activeGame.questions.length]
      : null;

  return (
    <div className="space-y-5">
      {/* Sub-navigation Switcher */}
      <div className="card-surface flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-extrabold text-[#004389]">
            <Gamepad2 className="h-5 w-5 text-[#C8102E]" />
            Trò chơi Học tập Offline trên lớp (Cộng điểm chuyên cần)
          </h3>
          <p className="text-xs text-slate-500">
            Kết nối trực tiếp danh sách sinh viên đã upload để quay số gọi tên hoặc mở phòng đấu
            trường mã PIN cộng thẳng điểm thưởng vào Google Sheet.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubTab("wheel")}
            className={subTab === "wheel" ? "btn-crimson py-2 text-xs" : "btn-outline py-2 text-xs"}
          >
            <Dices className="h-4 w-4" />
            5 Game Điểm Danh (Bắt Vịt…)
          </button>
          <button
            type="button"
            onClick={() => setSubTab("mock_trial")}
            className={
              subTab === "mock_trial" ? "btn-crimson py-2 text-xs" : "btn-outline py-2 text-xs"
            }
          >
            <Scale className="h-4 w-4" />
            Phiên Tòa 3D
          </button>
          <button
            type="button"
            onClick={() => setSubTab("doctor_24h")}
            className={
              subTab === "doctor_24h" ? "btn-crimson py-2 text-xs" : "btn-outline py-2 text-xs"
            }
          >
            <Stethoscope className="h-4 w-4" />
            24h Làm Bác Sĩ 3D
          </button>
          <button
            type="button"
            onClick={() => setSubTab("treasure3d")}
            className={
              subTab === "treasure3d" ? "btn-crimson py-2 text-xs" : "btn-outline py-2 text-xs"
            }
          >
            <Compass className="h-4 w-4" />
            Truy Tìm Kho Báu 3D
          </button>
          <button
            type="button"
            onClick={() => setSubTab("millionaire")}
            className={
              subTab === "millionaire" ? "btn-crimson py-2 text-xs" : "btn-outline py-2 text-xs"
            }
          >
            <Crown className="h-4 w-4" />
            Ai Là Triệu Phú
          </button>
          <button
            type="button"
            onClick={() => {
              void loadGames();
              setSubTab("rooms");
            }}
            className={subTab === "rooms" ? "btn-primary py-2 text-xs" : "btn-outline py-2 text-xs"}
          >
            <Trophy className="h-4 w-4" />
            Phòng PIN ({games.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("create")}
            className={subTab === "create" ? "btn-primary py-2 text-xs" : "btn-outline py-2 text-xs"}
          >
            <Plus className="h-4 w-4" />
            Tạo phòng mới
          </button>
        </div>
      </div>

      {/* PANEL NEW: 3D MOCK TRIAL COURTROOM */}
      {subTab === "mock_trial" && (
        <MockTrial3DGame
          role="lecturer"
          students={students}
          onRewardSaved={() => {
            void loadGames();
            onScoresChanged();
          }}
        />
      )}

      {/* PANEL NEW: 24 HOURS AS A DOCTOR 3D HOSPITAL */}
      {subTab === "doctor_24h" && (
        <Doctor24h3DGame
          role="lecturer"
          students={students}
          onRewardSaved={() => {
            void loadGames();
            onScoresChanged();
          }}
        />
      )}

      {/* PANEL NEW #1: 3D ISOMETRIC TREASURE HUNT (MẬT MÃ CÔNG LÝ CTUMP) */}
      {subTab === "treasure3d" && (
        <TreasureHunt3DGame
          role="lecturer"
          students={students}
          onRewardSaved={() => {
            void loadGames();
            onScoresChanged();
          }}
        />
      )}

      {/* PANEL NEW #2: WHO WANTS TO BE A MILLIONAIRE LAW EDITION */}
      {subTab === "millionaire" && (
        <MillionaireLawGame
          role="lecturer"
          students={students}
          onRewardSaved={() => {
            void loadGames();
            onScoresChanged();
          }}
        />
      )}

      {/* PANEL 1: 5 FUNNY OFFLINE ATTENDANCE CALLING MINI-GAMES */}
      {subTab === "wheel" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="card-surface overflow-hidden lg:col-span-7">
            <div className="bg-gradient-to-r from-[#002B5C] via-[#004389] to-[#C8102E] p-5 text-white">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-amber-300" />
                  <h4 className="font-extrabold">
                    5 Trò Chơi Gọi Điểm Danh Hài Hước (Bắt Vịt · Vòng Quay · Gắp Thú · Bom · Trứng Vàng)
                  </h4>
                </div>
                <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
                  Còn lại: {eligibleStudents.length} / {students.length} SV
                </span>
              </div>
              <p className="mt-1 text-xs text-blue-100">
                Chọn 1 trong 5 mini-game chiếu trên bảng để gọi ngẫu nhiên sinh viên từ danh sách lớp
                đã upload, tạo không khí vui nhộn và cộng thẳng điểm chuyên cần.
              </p>
            </div>

            <div className="space-y-5 p-5 sm:p-6">
              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Chọn lớp học</label>
                  <select
                    value={wheelClass}
                    onChange={(e) => setWheelClass(e.target.value)}
                    className="input-field py-2 text-xs"
                  >
                    <option value="all">Tất cả lớp ({students.length} SV)</option>
                    {classes.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Bộ câu hỏi chiếu
                  </label>
                  <select
                    value={activeGame?.id || ""}
                    onChange={(e) => setSelectedGameId(e.target.value)}
                    className="input-field py-2 text-xs"
                  >
                    {games.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Điểm cộng khi đúng
                  </label>
                  <input
                    type="number"
                    min={0.25}
                    max={5}
                    step={0.25}
                    value={wheelBonus}
                    onChange={(e) => setWheelBonus(Number(e.target.value))}
                    className="input-field py-2 text-xs font-bold"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={handleResetWheel}
                    className="btn-outline w-full py-2 text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Làm mới vòng gọi
                  </button>
                </div>
              </div>

              {/* 5 Interactive Funny Mini-Games */}
              <AttendanceMiniGames
                eligibleStudents={eligibleStudents}
                onStudentPicked={handleStudentPickedFromGame}
              />

              {/* Celebratory Picked Student Banner & Attendance Award Controls */}
              {pickedStudent && (
                <div className="rounded-2xl border-2 border-[#C8102E]/40 bg-gradient-to-br from-amber-50 via-white to-emerald-50 p-5 shadow-md">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-[#C8102E] px-3 py-1 text-xs font-extrabold text-white">
                      🎉 SINH VIÊN ĐƯỢC CHỌN!
                    </span>
                    {pickedMultiplier > 1 && (
                      <span className="rounded-full bg-amber-400 px-3 py-1 text-xs font-extrabold text-slate-900">
                        💎 THƯỞNG x{pickedMultiplier} ĐIỂM CỘNG!
                      </span>
                    )}
                  </div>
                  <p className="mt-3 text-2xl font-extrabold text-[#004389] sm:text-3xl">
                    {pickedStudent.fullName}
                  </p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-[#C8102E]">
                    MSSV: {pickedStudent.studentCode} · Lớp {pickedStudent.className}
                  </p>
                  {pickedFunnyLine && (
                    <p className="mt-2 rounded-xl bg-white/90 px-3.5 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
                      {pickedFunnyLine}
                    </p>
                  )}

                  <div className="mt-4 flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleAwardPicked(true)}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 sm:text-sm"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Có mặt &amp; Trả lời ĐÚNG (+
                      {Math.round(wheelBonus * pickedMultiplier * 100) / 100}đ CC)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAwardPicked(true, 0.25)}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#004389] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#00336E] sm:text-sm"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Có mặt điểm danh (+0.25đ)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAwardPicked(false, 0)}
                      className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-xs font-bold text-[#C8102E] transition hover:bg-red-50 sm:text-sm"
                    >
                      <XCircle className="h-4 w-4" />
                      Chưa đúng / Vắng mặt (0đ)
                    </button>
                  </div>
                </div>
              )}

              {wheelNotice && (
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm font-semibold text-[#004389]">
                  {wheelNotice}
                </div>
              )}
            </div>
          </div>

          {/* Right Panel: Live Classroom Question Card for Projector */}
          <div className="card-surface flex flex-col justify-between p-6 lg:col-span-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-xs font-bold text-[#C8102E]">
                  <Flame className="h-3.5 w-3.5" />
                  Câu hỏi chiếu lên bảng
                </span>
                {activeGame && activeGame.questions.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setPickedQuestionIdx((i) => i + 1)}
                    className="btn-outline py-1.5 text-xs"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Đổi câu khác
                  </button>
                )}
              </div>

              {currentQuestion ? (
                <div className="mt-4">
                  <p className="text-lg font-extrabold leading-snug text-[#004389]">
                    {currentQuestion.prompt}
                  </p>
                  <div className="mt-4 space-y-2">
                    {currentQuestion.options.map((opt, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-medium text-slate-800"
                      >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#004389] text-xs font-bold text-white">
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span>{opt}</span>
                      </div>
                    ))}
                  </div>
                  <details className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs">
                    <summary className="cursor-pointer font-bold text-emerald-800">
                      Bấm để hiện đáp án &amp; giải thích cho cả lớp
                    </summary>
                    <p className="mt-2 font-extrabold text-emerald-900">
                      Đáp án đúng:{" "}
                      {String.fromCharCode(65 + currentQuestion.correctOptionIndex)}.{" "}
                      {currentQuestion.options[currentQuestion.correctOptionIndex]}
                    </p>
                    {currentQuestion.explanation && (
                      <p className="mt-1 text-emerald-800">{currentQuestion.explanation}</p>
                    )}
                  </details>
                </div>
              ) : (
                <p className="mt-6 text-sm text-slate-500">
                  Trò chơi này chưa có câu hỏi mẫu. Hãy tạo trò chơi mới hoặc chọn bộ câu hỏi khác.
                </p>
              )}
            </div>

            {activeGame && (
              <div className="mt-6 border-t border-slate-100 pt-4 text-xs text-slate-500">
                Mã PIN phòng tương tác của bộ này:{" "}
                <strong className="rounded bg-[#004389] px-2 py-0.5 font-mono text-white">
                  {activeGame.pinCode}
                </strong>{" "}
                — sinh viên cũng có thể tự vào chơi trên điện thoại để nhận +{activeGame.bonusPoints}đ!
              </div>
            )}
          </div>
        </div>
      )}

      {/* PANEL 2: LIVE PIN ROOMS & LEADERBOARD */}
      {subTab === "rooms" && (
        <div className="space-y-4">
          {createMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-bold text-emerald-800">
              {createMsg}
            </div>
          )}
          <div className="grid gap-5 lg:grid-cols-2">
            {games.map((g) => (
              <div key={g.id} className="card-surface overflow-hidden">
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-[#004389]/5 to-transparent p-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-[#004389] px-2.5 py-1 font-mono text-xs font-extrabold tracking-widest text-white">
                        PIN: {g.pinCode}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          g.status === "active"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {g.status === "active" ? "Đang mở tại lớp" : "Đã kết thúc"}
                      </span>
                      <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-bold text-[#C8102E]">
                        +{g.bonusPoints}đ chuyên cần
                      </span>
                    </div>
                    <h4 className="mt-2 text-base font-extrabold text-[#004389]">{g.title}</h4>
                    <p className="mt-1 text-xs text-slate-500">{g.description}</p>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleToggleGameStatus(g)}
                      className="btn-outline px-2.5 py-1.5 text-xs"
                    >
                      {g.status === "active" ? "Đóng phòng" : "Mở lại"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteGame(g)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#C8102E]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="p-5">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-4 w-4 text-[#004389]" />
                      {g.participantCount} sinh viên đã ghi nhận điểm thưởng
                    </span>
                    <span>
                      {g.questions.length} câu · {g.timePerQuestionSeconds}s/câu
                    </span>
                  </div>

                  {g.submissions.length > 0 ? (
                    <div className="mt-3 max-h-48 space-y-1.5 overflow-y-auto">
                      {g.submissions.slice(0, 10).map((s, idx) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#004389] text-[10px] font-bold text-white">
                              {idx + 1}
                            </span>
                            <span className="font-bold text-slate-800">{s.studentName}</span>
                            <span className="font-mono text-slate-400">({s.studentCode})</span>
                          </div>
                          <div className="flex items-center gap-2 font-bold">
                            <span className="text-[#004389]">{s.score} điểm game</span>
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">
                              +{s.bonusPointsAwarded}đ CC
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-400">
                      Chiếu mã PIN <strong>{g.pinCode}</strong> lên bảng để sinh viên tham gia chơi
                      ngay trên điện thoại/laptop!
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PANEL 3: CREATE NEW CLASSROOM GAME */}
      {subTab === "create" && (
        <form onSubmit={handleCreateGame} className="card-surface space-y-5 p-6">
          <h4 className="flex items-center gap-2 text-base font-extrabold text-[#004389]">
            <Award className="h-5 w-5 text-[#C8102E]" />
            Tạo trò chơi học tập mới cho buổi học offline
          </h4>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Tên trò chơi *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Đấu trường Pháp luật Y tế - Tuần 4"
                className="input-field"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-600">Chế độ trò chơi</label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as ClassroomGameMode)}
                className="input-field"
              >
                <option value="live_quiz">Đấu trường Trắc nghiệm tốc độ (Mã PIN + Combo)</option>
                <option value="true_false_blitz">Phán Quyết Công Lý (Hợp pháp / Vi phạm siêu tốc)</option>
                <option value="lucky_wheel">Vòng quay Gọi tên &amp; Tình huống tại lớp</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-600">Mô tả luật chơi</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Sinh viên trả lời nhanh tình huống để nhận điểm thưởng chuyên cần..."
                className="input-field"
              />
            </div>
            <div className="grid grid-cols-3 gap-3 md:col-span-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Áp dụng lớp</label>
                <select
                  value={targetClass}
                  onChange={(e) => setTargetClass(e.target.value)}
                  className="input-field"
                >
                  <option value="all">Tất cả lớp</option>
                  {classes.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Điểm thưởng chuyên cần
                </label>
                <input
                  type="number"
                  min={0.25}
                  max={5}
                  step={0.25}
                  value={bonusPoints}
                  onChange={(e) => setBonusPoints(Number(e.target.value))}
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Thời gian / câu (giây)
                </label>
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={timePerQ}
                  onChange={(e) => setTimePerQ(Number(e.target.value))}
                  className="input-field"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between">
              <h5 className="text-sm font-extrabold text-[#004389]">
                Câu hỏi trò chơi ({draftQs.length} câu)
              </h5>
              <button
                type="button"
                onClick={() =>
                  setDraftQs((prev) => [
                    ...prev,
                    { prompt: "", options: ["", "", "", ""], correctOptionIndex: 0, explanation: "" },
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
                  <span className="text-xs font-bold text-[#004389]">Câu #{idx + 1}</span>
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
                  placeholder="Nhập câu hỏi hoặc tình huống pháp lý..."
                  className="input-field mt-2"
                />

                {mode === "true_false_blitz" ? (
                  <div className="mt-2 flex gap-4 text-xs font-bold">
                    <label className="flex items-center gap-1.5">
                      <input
                        type="radio"
                        name={`tf-${idx}`}
                        checked={q.correctOptionIndex === 0}
                        onChange={() =>
                          setDraftQs((prev) =>
                            prev.map((it, i) =>
                              i === idx ? { ...it, correctOptionIndex: 0 } : it
                            )
                          )
                        }
                      />
                      Đáp án: Hợp pháp
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="radio"
                        name={`tf-${idx}`}
                        checked={q.correctOptionIndex === 1}
                        onChange={() =>
                          setDraftQs((prev) =>
                            prev.map((it, i) =>
                              i === idx ? { ...it, correctOptionIndex: 1 } : it
                            )
                          )
                        }
                      />
                      Đáp án: Vi phạm pháp luật
                    </label>
                  </div>
                ) : (
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {q.options.map((opt, oIdx) => (
                      <div key={oIdx} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name={`g-opt-${idx}`}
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
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button type="submit" className="btn-crimson">
              <Gamepad2 className="h-4 w-4" />
              Mở phòng Trò chơi &amp; Sinh mã PIN
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
