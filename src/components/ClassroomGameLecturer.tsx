"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Crown,
  Dices,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Flame,
  Gamepad2,
  History,
  Maximize2,
  Minimize2,
  Plus,
  RefreshCw,
  RotateCcw,
  Scale,
  Sparkles,
  Stethoscope,
  Swords,
  Trash2,
  Trophy,
  Upload,
  Users,
  XCircle,
} from "lucide-react";
import { AttendanceMiniGames } from "./AttendanceMiniGames";
import { TreasureHunt3DGame } from "./TreasureHunt3DGame";
import { MillionaireLawGame } from "./MillionaireLawGame";
import { MockTrial3DGame } from "./MockTrial3DGame";
import { Doctor24h3DGame } from "./Doctor24h3DGame";
import { JusticeArena3DGame } from "./JusticeArena3DGame";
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
  onOpenStudentUpload?: () => void;
  onScoresChanged: () => void;
}

interface CallHistoryEntry {
  id: string;
  time: string;
  gameLabel: string;
  studentName: string;
  studentCode: string;
  className: string;
  points: number;
  statusText: string;
}

const SAMPLE_GAME_QUESTIONS_CSV = `\uFEFFCâu hỏi,Đáp án A,Đáp án B,Đáp án C,Đáp án D,Đáp án đúng
"Cơ quan quyền lực nhà nước cao nhất của nước CHXHCN Việt Nam là cơ quan nào?","Chính phủ","Quốc hội","Tòa án nhân dân tối cao","Chủ tịch nước","B"
"Văn bản quy phạm pháp luật có hiệu lực pháp lý cao nhất tại Việt Nam là gì?","Bộ luật Dân sự","Nghị định Chính phủ","Hiến pháp","Thông tư Bộ Y tế","C"
"Theo Luật Khám bệnh, chữa bệnh 2023, người hành nghề khám chữa bệnh có nghĩa vụ nào sau đây?","Giữ bí mật thông tin tình trạng bệnh của người bệnh theo quy định","Công khai hồ sơ bệnh án lên mạng xã hội","Từ chối cấp cứu khi người bệnh chưa đóng đủ tạm ứng","Tự ý kê đơn thuốc ngoài phạm vi chuyên môn","A"
"Độ tuổi bắt đầu chịu trách nhiệm hình sự về mọi tội phạm theo Bộ luật Hình sự 2015 là bao nhiêu?","Đủ 14 tuổi","Đủ 16 tuổi","Đủ 18 tuổi","Đủ 20 tuổi","B"
"Trong quan hệ pháp luật dân sự, năng lực pháp luật dân sự của cá nhân có từ khi nào?","Khi đủ 18 tuổi","Khi sinh ra và chấm dứt khi người đó chết","Khi có thẻ căn cước công dân","Khi bắt đầu đi học","B"
"Hình thức xử phạt hành chính chính bao gồm những hình thức nào?","Cảnh cáo và Phạt tiền","Tù có thời hạn","Cải tạo không giam giữ","Án treo","A"
"Bác sĩ tự ý chia sẻ ảnh bệnh nhân lên Facebook khi chưa được đồng ý là xâm phạm quyền nào?","Quyền thừa kế","Quyền nhân thân đối với hình ảnh và bí mật đời tư","Quyền sở hữu trí tuệ","Quyền lao động","B"
"Cơ quan hành chính nhà nước cao nhất của nước CHXHCN Việt Nam là?","Quốc hội","Viện Kiểm sát nhân dân tối cao","Chính phủ","Hội đồng nhân dân","C"
"Thời hiệu khởi kiện yêu cầu bồi thường thiệt hại ngoài hợp đồng theo Bộ luật Dân sự 2015 là?","1 năm","2 năm","3 năm","5 năm","C"
"Hành vi bán thuốc kê đơn nhưng không có đơn thuốc của bác sĩ thuộc loại vi phạm pháp luật nào?","Vi phạm hành chính trong lĩnh vực y tế","Vi phạm nội quy trường học","Tranh chấp hôn nhân gia đình","Không vi phạm pháp luật","A"
"Yếu tố nào KHÔNG phải là thành phần của cấu thành vi phạm pháp luật?","Mặt khách quan","Mặt chủ quan","Chủ thể và Khách thể","Hoàn cảnh gia đình của người vi phạm","D"
"Nguyên tắc cốt lõi 'Thượng tôn pháp luật – Vững vàng y đức' đòi hỏi sinh viên Y Dược điều gì?","Chỉ học chuyên môn y khoa","Tuân thủ nghiêm pháp luật và chuẩn mực đạo đức nghề nghiệp y tế","Chỉ tuân thủ khi có thanh tra","Tự quyết định mọi thủ tục không cần quy trình","B"
`;

export function ClassroomGameLecturer({
  students,
  classes,
  onOpenStudentUpload,
  onScoresChanged,
}: ClassroomGameLecturerProps) {
  const [subTab, setSubTab] = useState<
    "wheel" | "justice_arena" | "mock_trial" | "doctor_24h" | "treasure3d" | "millionaire" | "rooms" | "create"
  >("mock_trial");
  const [games, setGames] = useState<EnrichedGame[]>([]);
  const [selectedGameId, setSelectedGameId] = useState<string>("");

  // Shared Controls for 8 Classroom Calling Games
  const [wheelClass, setWheelClass] = useState<string>("all");
  const [wheelBonus, setWheelBonus] = useState<number>(1.0);
  const [pickCount, setPickCount] = useState<number>(1); // 1..10 students per round
  const [effectDurationSec, setEffectDurationSec] = useState<number>(8); // 5..20s
  const [warmCallingMode, setWarmCallingMode] = useState<boolean>(true);
  const [projectorFullscreen, setProjectorFullscreen] = useState<boolean>(false);
  const [showAnswerReveal, setShowAnswerReveal] = useState<boolean>(false);

  // Picked students (supports 1..10 in one round!)
  const [pickedStudents, setPickedStudents] = useState<PublicUser[]>([]);
  const [pickedFunnyLine, setPickedFunnyLine] = useState<string>("");
  const [pickedMultiplier, setPickedMultiplier] = useState<number>(1);
  const [pickedGameLabel, setPickedGameLabel] = useState<string>("Vòng quay gọi tên");
  const [pickedQuestionIdx, setPickedQuestionIdx] = useState(0);
  const [wheelNotice, setWheelNotice] = useState<string | null>(null);
  const [sessionHistory, setSessionHistory] = useState<CallHistoryEntry[]>([]);

  // Quick Upload 10-15 Questions Form
  const [showUploadBox, setShowUploadBox] = useState(false);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadingQuestions, setUploadingQuestions] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  // Exit projector overlay on ESC key
  useEffect(() => {
    if (!projectorFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setProjectorFullscreen(false);
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [projectorFullscreen]);

  const toggleProjectorFullscreen = () => {
    setProjectorFullscreen((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      return next;
    });
  };

  const activeGame = useMemo(
    () => games.find((g) => g.id === selectedGameId) || games[0] || null,
    [games, selectedGameId]
  );

  const classTotalCount = useMemo(
    () =>
      students.filter((s) => wheelClass === "all" || s.className === wheelClass).length,
    [students, wheelClass]
  );

  const eligibleStudents = useMemo(() => {
    const pickedSet = new Set(activeGame?.pickedStudentIds || []);
    return students.filter(
      (s) =>
        (wheelClass === "all" || s.className === wheelClass) &&
        !pickedSet.has(s.id)
    );
  }, [students, wheelClass, activeGame?.pickedStudentIds]);

  const handleDownloadSampleQuestions = () => {
    const blob = new Blob([SAMPLE_GAME_QUESTIONS_CSV], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Mau_12_Cau_Hoi_Tro_Choi_PLDC_CTUMP.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleUploadQuestionsFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) {
      setUploadMsg({ type: "err", text: "Vui lòng chọn tệp câu hỏi (.xlsx, .csv, .txt hoặc .json)." });
      return;
    }
    setUploadingQuestions(true);
    setUploadMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", uploadFile);
      if (uploadTitle.trim()) fd.append("title", uploadTitle.trim());
      fd.append("targetClass", wheelClass);
      fd.append("bonusPoints", String(wheelBonus));
      fd.append("timePerQuestionSeconds", "15");

      const res = await fetch("/api/games/upload-questions", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setUploadMsg({ type: "err", text: data.error || "Không thể tải lên bộ câu hỏi." });
      } else {
        setUploadMsg({ type: "ok", text: data.message });
        setUploadTitle("");
        setUploadFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
        await loadGames();
        if (data.game?.id) {
          setSelectedGameId(data.game.id);
          setPickedQuestionIdx(0);
          setShowAnswerReveal(false);
        }
      }
    } catch {
      setUploadMsg({ type: "err", text: "Lỗi kết nối khi tải lên tệp câu hỏi." });
    } finally {
      setUploadingQuestions(false);
    }
  };

  const handleStudentsPickedFromGame = useCallback(
    (
      picked: PublicUser[],
      funnyLine: string,
      multiplier = 1,
      gameLabel = "Trò chơi gọi tên"
    ) => {
      setWheelNotice(null);
      setPickedStudents(picked);
      setPickedFunnyLine(funnyLine);
      setPickedMultiplier(multiplier);
      setPickedGameLabel(gameLabel);
      // In Warm Calling mode, keep the SAME question that the class already prepared!
      // Only auto-pick a random question when Warm Calling is OFF.
      if (!warmCallingMode && activeGame && activeGame.questions.length > 0) {
        setPickedQuestionIdx(Math.floor(Math.random() * activeGame.questions.length));
        setShowAnswerReveal(false);
      }
    },
    [warmCallingMode, activeGame]
  );

  const handleAwardSingle = async (
    student: PublicUser,
    isCorrect: boolean,
    customPoints?: number
  ) => {
    if (!activeGame) return;
    const effectiveBonus =
      customPoints !== undefined
        ? customPoints
        : Math.round(wheelBonus * pickedMultiplier * 100) / 100;

    const res = await fetch(`/api/games/${activeGame.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "award_student",
        studentId: student.id,
        isCorrect,
        bonusPoints: effectiveBonus,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setWheelNotice(data.message);
      setSessionHistory((prev) => [
        {
          id: `${Date.now()}-${student.id}`,
          time: new Date().toLocaleTimeString("vi-VN", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          }),
          gameLabel: pickedGameLabel,
          studentName: student.fullName,
          studentCode: student.studentCode,
          className: student.className,
          points: isCorrect ? effectiveBonus : 0,
          statusText: isCorrect ? `Cộng +${effectiveBonus}đ` : "Ghi nhận (0đ)",
        },
        ...prev,
      ]);
      setPickedStudents((prev) => prev.filter((s) => s.id !== student.id));
      await loadGames();
      onScoresChanged();
    }
  };

  const handleAwardAllPicked = async (isCorrect: boolean, customPoints?: number) => {
    if (!activeGame || pickedStudents.length === 0) return;
    const effectiveBonus =
      customPoints !== undefined
        ? customPoints
        : Math.round(wheelBonus * pickedMultiplier * 100) / 100;

    const res = await fetch(`/api/games/${activeGame.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "award_batch",
        studentIds: pickedStudents.map((s) => s.id),
        isCorrect,
        bonusPoints: effectiveBonus,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setWheelNotice(data.message);
      const nowStr = new Date().toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      setSessionHistory((prev) => [
        ...pickedStudents.map((st) => ({
          id: `${Date.now()}-${st.id}`,
          time: nowStr,
          gameLabel: pickedGameLabel,
          studentName: st.fullName,
          studentCode: st.studentCode,
          className: st.className,
          points: isCorrect ? effectiveBonus : 0,
          statusText: isCorrect ? `Cộng +${effectiveBonus}đ` : "Ghi nhận (0đ)",
        })),
        ...prev,
      ]);
      setPickedStudents([]);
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
    setWheelNotice("Đã làm mới danh sách gọi tên (100% sinh viên trong lớp có thể được gọi lại)!");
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

  const totalQs = activeGame?.questions.length || 0;
  const safeQIdx = totalQs > 0 ? ((pickedQuestionIdx % totalQs) + totalQs) % totalQs : 0;
  const currentQuestion = totalQs > 0 && activeGame ? activeGame.questions[safeQIdx] : null;

  // Combine persisted DB lecturer awards + live session history
  const persistedAwards = useMemo(() => {
    if (!activeGame?.submissions) return [];
    return activeGame.submissions.slice(0, 25);
  }, [activeGame?.submissions]);

  return (
    <div className="space-y-5">
      {/* Sub-navigation Switcher */}
      <div className="card-surface flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-extrabold text-[#004389]">
            <Gamepad2 className="h-5 w-5 text-[#C8102E]" />
            Thảo luận tình huống và gọi tên
          </h3>
          <p className="text-xs text-slate-500">
            Chọn sinh viên bằng vòng quay hoặc tổ chức phiên tòa và thảo luận tình huống y tế.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubTab("wheel")}
            className={subTab === "wheel" ? "btn-crimson py-2 text-xs" : "btn-outline py-2 text-xs"}
          >
            <Dices className="h-4 w-4" />
            Vòng quay gọi tên
          </button>
          <button
            type="button"
            onClick={() => setSubTab("justice_arena")}
            className={
              subTab === "justice_arena" ? "btn-crimson py-2 text-xs" : "btn-outline py-2 text-xs"
            }
          >
            <Swords className="h-4 w-4" />
            Đấu trường Công lý 3D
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
            Tạo phòng thủ công
          </button>
        </div>
      </div>

      {/* PANEL: JUSTICE ARENA 3D */}
      {subTab === "justice_arena" && (
        <JusticeArena3DGame
          role="lecturer"
          classes={classes}
          onRewardSaved={() => {
            void loadGames();
            onScoresChanged();
          }}
        />
      )}

      {/* PANEL: 3D MOCK TRIAL COURTROOM */}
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

      {/* PANEL: 24 HOURS AS A DOCTOR 3D HOSPITAL */}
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

      {/* PANEL: 3D ISOMETRIC TREASURE HUNT */}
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

      {/* PANEL: WHO WANTS TO BE A MILLIONAIRE */}
      {subTab === "millionaire" && (
        <MillionaireLawGame
          role="lecturer"
          students={students}
          classes={classes}
          onRewardSaved={() => {
            void loadGames();
            onScoresChanged();
          }}
        />
      )}

      {/* PANEL 1: COMPLETE 8-GAME RANDOM CALLING SUITE (WITH PROJECTOR FULLSCREEN & WARM CALLING) */}
      {subTab === "wheel" && (
        <div
          className={
            projectorFullscreen
              ? "fixed inset-0 z-50 overflow-y-auto bg-slate-950/95 p-4 sm:p-6"
              : "space-y-5"
          }
        >
          <div
            className={
              projectorFullscreen ? "mx-auto max-w-7xl space-y-4" : "space-y-5"
            }
          >
            {/* TOP ACTION BAR: UPLOAD 10–15 QUESTIONS + SAMPLE FILE + IMPORT EXCEL + FULLSCREEN */}
            <div className="card-surface overflow-hidden">
              <div className="bg-gradient-to-r from-[#002B5C] via-[#004389] to-[#C8102E] px-5 py-4 text-white">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-5 w-5 text-amber-300" />
                      <h4 className="text-base font-extrabold sm:text-lg">
                        Vòng Quay Gọi Tên Công Lý — CTUMP Pháp Luật Đại Cương
                      </h4>
                    </div>
                    <p className="mt-0.5 text-xs text-blue-100">
                      Không gọi trùng cho đến khi hết lớp ({eligibleStudents.length} /{" "}
                      {classTotalCount} SV chưa gọi) · Hỗ trợ gọi 1–10 SV/lượt · Warm Calling
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowUploadBox((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-900 shadow hover:bg-amber-300"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Upload 10–15 Câu hỏi buổi học
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadSampleQuestions}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white ring-1 ring-white/30 hover:bg-white/25"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Tải file mẫu (12 câu)
                    </button>
                    {onOpenStudentUpload && !projectorFullscreen && (
                      <button
                        type="button"
                        onClick={onOpenStudentUpload}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white ring-1 ring-white/30 hover:bg-white/25"
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5" />
                        Nhập Excel SV
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={toggleProjectorFullscreen}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-extrabold text-[#004389] shadow hover:bg-blue-50"
                    >
                      {projectorFullscreen ? (
                        <>
                          <Minimize2 className="h-3.5 w-3.5 text-[#C8102E]" />
                          Thoát Toàn màn hình (ESC)
                        </>
                      ) : (
                        <>
                          <Maximize2 className="h-3.5 w-3.5 text-[#C8102E]" />
                          Toàn màn hình Máy chiếu
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* COLLAPSIBLE UPLOAD 10–15 QUESTIONS PANEL */}
              {showUploadBox && (
                <form
                  onSubmit={handleUploadQuestionsFile}
                  className="border-b border-amber-200 bg-amber-50/70 p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h5 className="text-sm font-extrabold text-[#004389]">
                        📤 Nạp bộ 10–15 câu hỏi buổi học cho vòng quay (Excel .xlsx / CSV / Word .txt / JSON)
                      </h5>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Chọn câu hỏi để cả lớp chuẩn bị trước khi quay.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleDownloadSampleQuestions}
                      className="btn-outline py-1.5 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Tải file mẫu chuẩn (.csv mở bằng Excel)
                    </button>
                  </div>

                  <div className="mt-3 grid gap-3 md:grid-cols-12">
                    <div className="md:col-span-5">
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        Tên bộ câu hỏi buổi học (không bắt buộc)
                      </label>
                      <input
                        type="text"
                        value={uploadTitle}
                        onChange={(e) => setUploadTitle(e.target.value)}
                        placeholder="VD: Buổi 4 - Trách nhiệm pháp lý y tế (12 câu)"
                        className="input-field py-2 text-xs"
                      />
                    </div>
                    <div className="md:col-span-5">
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        Chọn tệp câu hỏi (.xlsx, .csv, .txt, .json) *
                      </label>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".xlsx,.csv,.txt,.json"
                        onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                        className="block w-full cursor-pointer rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 file:mr-2.5 file:rounded-lg file:border-0 file:bg-[#004389] file:px-3 file:py-1 file:text-xs file:font-bold file:text-white"
                      />
                    </div>
                    <div className="flex items-end md:col-span-2">
                      <button
                        type="submit"
                        disabled={uploadingQuestions}
                        className="btn-crimson w-full py-2 text-xs"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        {uploadingQuestions ? "Đang nạp..." : "Tải lên ngay"}
                      </button>
                    </div>
                  </div>

                  {uploadMsg && (
                    <div
                      className={`mt-3 rounded-xl border px-3.5 py-2 text-xs font-bold ${
                        uploadMsg.type === "ok"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-red-200 bg-red-50 text-[#C8102E]"
                      }`}
                    >
                      {uploadMsg.text}
                    </div>
                  )}
                </form>
              )}

              {/* UNIFIED SETTINGS TOOLBAR (CLASS, QUESTION SET, 1-10 PICK, 5-20s DURATION, WARM CALLING, RESET) */}
              <div className="grid gap-3 border-b border-slate-100 bg-slate-50/80 p-4 sm:grid-cols-2 lg:grid-cols-6">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600">
                    Lớp học
                  </label>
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
                  <label className="mb-1 block text-[11px] font-bold text-slate-600">
                    Bộ câu hỏi buổi học ({totalQs} câu)
                  </label>
                  <select
                    value={activeGame?.id || ""}
                    onChange={(e) => {
                      setSelectedGameId(e.target.value);
                      setPickedQuestionIdx(0);
                      setShowAnswerReveal(false);
                    }}
                    className="input-field py-2 text-xs"
                  >
                    {games.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title} ({g.questions.length} câu)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600">
                    Gọi ngẫu nhiên / lượt (1–10 SV)
                  </label>
                  <select
                    value={pickCount}
                    onChange={(e) => setPickCount(Number(e.target.value))}
                    className="input-field py-2 text-xs font-extrabold text-[#C8102E]"
                  >
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n} sinh viên / lượt
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-600">
                    <span>
                      <Clock className="mr-0.5 inline h-3 w-3 text-[#004389]" />
                      Hiệu ứng (5–20s)
                    </span>
                    <span className="font-extrabold text-[#004389]">{effectDurationSec}s</span>
                  </label>
                  <input
                    type="range"
                    min={5}
                    max={20}
                    step={1}
                    value={effectDurationSec}
                    onChange={(e) => setEffectDurationSec(Number(e.target.value))}
                    className="mt-2 w-full accent-[#C8102E]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600">
                    Điểm cộng chuyên cần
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

                <div className="flex flex-col justify-end gap-1.5">
                  <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-extrabold text-[#004389]">
                    <input
                      type="checkbox"
                      checked={warmCallingMode}
                      onChange={(e) => setWarmCallingMode(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#C8102E]"
                    />
                    Warm Calling (Hiện câu hỏi trước)
                  </label>
                  <button
                    type="button"
                    onClick={handleResetWheel}
                    className="btn-outline w-full py-1.5 text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Làm mới vòng gọi ({eligibleStudents.length}/{classTotalCount})
                  </button>
                </div>
              </div>
            </div>

            {/* WARM CALLING STAGE: SHOW QUESTION *BEFORE* CALLING STUDENTS */}
            {warmCallingMode && currentQuestion && (
              <div className="card-surface border-2 border-[#004389]/30 bg-gradient-to-br from-white via-blue-50/40 to-red-50/30 p-5 shadow-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C8102E] px-3 py-1 text-xs font-extrabold text-white">
                      <Flame className="h-3.5 w-3.5" />
                      WARM CALLING · CÂU {safeQIdx + 1} / {totalQs}
                    </span>
                    <span className="text-xs font-semibold text-slate-600">
                      Cả lớp đọc câu hỏi và suy nghĩ trước khi thầy khởi động trò chơi gọi tên!
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPickedQuestionIdx((i) => i - 1);
                        setShowAnswerReveal(false);
                      }}
                      className="btn-outline px-2.5 py-1.5 text-xs"
                      title="Câu trước"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPickedQuestionIdx((i) => i + 1);
                        setShowAnswerReveal(false);
                      }}
                      className="btn-outline px-2.5 py-1.5 text-xs"
                      title="Câu tiếp theo"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (totalQs > 1) {
                          setPickedQuestionIdx(Math.floor(Math.random() * totalQs));
                          setShowAnswerReveal(false);
                        }
                      }}
                      className="btn-outline px-3 py-1.5 text-xs"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Ngẫu nhiên
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAnswerReveal((v) => !v)}
                      className="btn-primary px-3 py-1.5 text-xs"
                    >
                      {showAnswerReveal ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          Ẩn đáp án
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          Hiện đáp án
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <p className="mt-3 text-lg font-extrabold leading-snug text-[#004389] sm:text-xl">
                  {currentQuestion.prompt}
                </p>

                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {currentQuestion.options.map((opt, idx) => {
                    const isCorrectOpt = idx === currentQuestion.correctOptionIndex;
                    return (
                      <div
                        key={idx}
                        className={`flex items-start gap-2.5 rounded-xl border p-3 text-sm font-semibold transition ${
                          showAnswerReveal && isCorrectOpt
                            ? "border-emerald-500 bg-emerald-50 text-emerald-900 shadow-sm"
                            : "border-slate-200 bg-white/95 text-slate-800"
                        }`}
                      >
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold text-white ${
                            showAnswerReveal && isCorrectOpt ? "bg-emerald-600" : "bg-[#004389]"
                          }`}
                        >
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span>{opt}</span>
                      </div>
                    );
                  })}
                </div>

                {showAnswerReveal && currentQuestion.explanation && (
                  <p className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900">
                    💡 Giải thích: {currentQuestion.explanation}
                  </p>
                )}
              </div>
            )}

            {/* MAIN ARENA: 8 GAMES + PICKED STUDENT(S) AWARD + HISTORY */}
            <div className="grid gap-5 lg:grid-cols-12">
              <div
                className={`card-surface space-y-5 p-4 sm:p-5 ${
                  projectorFullscreen ? "lg:col-span-12" : "lg:col-span-8"
                }`}
              >
                <AttendanceMiniGames
                  eligibleStudents={eligibleStudents}
                  pickCount={pickCount}
                  effectDurationSec={effectDurationSec}
                  onStudentsPicked={handleStudentsPickedFromGame}
                />

                {/* MULTI-STUDENT AWARD BANNER (1..10 STUDENTS PER ROUND!) */}
                {pickedStudents.length > 0 && (
                  <div className="rounded-2xl border-2 border-[#C8102E]/40 bg-gradient-to-br from-amber-50 via-white to-emerald-50 p-5 shadow-md">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[#C8102E] px-3 py-1 text-xs font-extrabold text-white">
                          🎉 ĐÃ CHỌN {pickedStudents.length} SINH VIÊN ({pickedGameLabel})
                        </span>
                        {pickedMultiplier > 1 && (
                          <span className="rounded-full bg-amber-400 px-3 py-1 text-xs font-extrabold text-slate-900">
                            💎 THƯỞNG x{pickedMultiplier} ĐIỂM CỘNG!
                          </span>
                        )}
                      </div>

                      {pickedStudents.length > 1 && (
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleAwardAllPicked(true)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-extrabold text-white shadow hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Cộng tất cả (+{Math.round(wheelBonus * pickedMultiplier * 100) / 100}đ)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAwardAllPicked(true, 0.25)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#004389] px-3.5 py-1.5 text-xs font-extrabold text-white shadow hover:bg-[#00336E]"
                          >
                            Điểm danh tất cả (+0.25đ)
                          </button>
                        </div>
                      )}
                    </div>

                    {pickedFunnyLine && (
                      <p className="mt-2.5 rounded-xl bg-white/90 px-3.5 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
                        {pickedFunnyLine}
                      </p>
                    )}

                    <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                      {pickedStudents.map((st, idx) => (
                        <div
                          key={st.id}
                          className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
                        >
                          <div>
                            <p className="text-base font-extrabold text-[#004389]">
                              {pickedStudents.length > 1 ? `#${idx + 1} ` : ""}
                              {st.fullName}
                            </p>
                            <p className="font-mono text-xs font-bold text-[#C8102E]">
                              MSSV: {st.studentCode} · Lớp {st.className}
                            </p>
                          </div>
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleAwardSingle(st, true)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Đúng (+{Math.round(wheelBonus * pickedMultiplier * 100) / 100}đ)
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAwardSingle(st, true, 0.25)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#004389] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#00336E]"
                            >
                              Có mặt (+0.25đ)
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAwardSingle(st, false, 0)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#C8102E] hover:bg-red-50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              0đ
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {wheelNotice && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm font-semibold text-[#004389]">
                    {wheelNotice}
                  </div>
                )}
              </div>

              {/* RIGHT SIDEBAR: QUESTION CARD (WHEN WARM CALLING OFF) + CALL HISTORY & BONUS LOG */}
              {!projectorFullscreen && (
                <div className="space-y-5 lg:col-span-4">
                  {!warmCallingMode && (
                    <div className="card-surface p-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-xs font-bold text-[#C8102E]">
                          <Flame className="h-3.5 w-3.5" />
                          Câu hỏi ({safeQIdx + 1}/{totalQs})
                        </span>
                        {totalQs > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPickedQuestionIdx((i) => i + 1);
                              setShowAnswerReveal(false);
                            }}
                            className="btn-outline py-1 text-xs"
                          >
                            <RefreshCw className="h-3 w-3" />
                            Đổi câu
                          </button>
                        )}
                      </div>
                      {currentQuestion ? (
                        <div className="mt-3">
                          <p className="text-sm font-extrabold text-[#004389]">
                            {currentQuestion.prompt}
                          </p>
                          <div className="mt-2.5 space-y-1.5">
                            {currentQuestion.options.map((opt, idx) => (
                              <div
                                key={idx}
                                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800"
                              >
                                <strong className="text-[#004389]">
                                  {String.fromCharCode(65 + idx)}.
                                </strong>{" "}
                                {opt}
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <p className="mt-3 text-xs text-slate-500">
                          Hãy nhấn &quot;Upload 10–15 Câu hỏi buổi học&quot; để nạp câu hỏi.
                        </p>
                      )}
                    </div>
                  )}

                  {/* SAVED CALL HISTORY & BONUS POINTS LOG */}
                  <div className="card-surface p-5">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <h5 className="flex items-center gap-1.5 text-sm font-extrabold text-[#004389]">
                        <History className="h-4 w-4 text-[#C8102E]" />
                        Lịch sử gọi tên &amp; Điểm cộng
                      </h5>
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-[#004389]">
                        {sessionHistory.length + persistedAwards.length} lượt
                      </span>
                    </div>

                    <div className="mt-3 max-h-96 space-y-2 overflow-y-auto pr-1">
                      {sessionHistory.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-extrabold text-[#004389]">
                              {item.studentName}
                            </span>
                            <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                              {item.statusText}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
                            <span>
                              {item.studentCode} · {item.className}
                            </span>
                            <span>
                              {item.gameLabel} · {item.time}
                            </span>
                          </div>
                        </div>
                      ))}

                      {persistedAwards.map((sub) => (
                        <div
                          key={sub.id}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-800">{sub.studentName}</span>
                            <span className="rounded-full bg-[#004389] px-2 py-0.5 text-[10px] font-bold text-white">
                              +{sub.bonusPointsAwarded}đ CC
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500">
                            <span>
                              {sub.studentCode} · {sub.className}
                            </span>
                            <span>
                              {new Date(sub.submittedAt).toLocaleTimeString("vi-VN", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          </div>
                        </div>
                      ))}

                      {sessionHistory.length === 0 && persistedAwards.length === 0 && (
                        <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-400">
                          Chưa có lượt gọi tên nào được lưu cho bộ câu hỏi này. Khi thầy bấm cộng
                          điểm, lịch sử sẽ tự động lưu vào CSDL và tổng hợp Google Sheet!
                        </p>
                      )}
                    </div>

                    {activeGame && (
                      <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
                        Mã PIN phòng tương tác:{" "}
                        <strong className="rounded bg-[#004389] px-2 py-0.5 font-mono text-white">
                          {activeGame.pinCode}
                        </strong>{" "}
                        ({activeGame.questions.length} câu hỏi)
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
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

      {/* PANEL 3: CREATE NEW CLASSROOM GAME MANUALLY */}
      {subTab === "create" && (
        <form onSubmit={handleCreateGame} className="card-surface space-y-5 p-6">
          <h4 className="flex items-center gap-2 text-base font-extrabold text-[#004389]">
            <Award className="h-5 w-5 text-[#C8102E]" />
            Tạo trò chơi học tập mới (nhập thủ công từng câu)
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
