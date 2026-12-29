"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Award,
  CheckCircle2,
  ExternalLink,
  Gamepad2,
  Maximize2,
  Minimize2,
  Monitor,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Users,
  Wifi,
} from "lucide-react";

interface TopTeamSummary {
  rank: number;
  id: number;
  name: string;
  points: number;
  wins: number;
  losses: number;
  memberCount: number;
}

interface RoomSummary {
  roomCode: string;
  cohort: string;
  status: string;
  round: number;
  rounds: number;
  roundStatus: string;
  ended: boolean;
  teamsCount: number;
  memberCount: number;
  activeMatches: number;
  questionCount: number;
  topTeams: TopTeamSummary[];
  updatedAt: string;
  expiresAt: string;
}

interface MyProfile {
  id: string;
  role: "lecturer" | "student";
  fullName: string;
  studentCode: string;
  className: string;
  groupNumber: number | null;
  isGroupLeader: boolean;
}

interface CohortOption {
  name: string;
  label: string;
  groupCount?: number;
}

interface JusticeArena3DGameProps {
  role: "lecturer" | "student";
  classes?: string[];
  initialRoomCode?: string;
  onRewardSaved?: () => void;
}

export function JusticeArena3DGame({
  role,
  classes = [],
  initialRoomCode = "",
  onRewardSaved,
}: JusticeArena3DGameProps) {
  const [viewMode, setViewMode] = useState<"live" | "demo">("live");
  const [lecturerSeat, setLecturerSeat] = useState<"teacher" | "screen">("teacher");
  const [fullscreen, setFullscreen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [activeRoomCode, setActiveRoomCode] = useState<string>(
    initialRoomCode.trim().toUpperCase()
  );
  const [myProfile, setMyProfile] = useState<MyProfile | null>(null);
  const [manualCode, setManualCode] = useState(initialRoomCode.trim().toUpperCase());

  // Create live room controls (Lecturer)
  const [cohorts, setCohorts] = useState<CohortOption[]>([]);
  const [selectedCohort, setSelectedCohort] = useState<string>("245311A");
  const [teamsCount, setTeamsCount] = useState<number>(10);
  const [roundsCount, setRoundsCount] = useState<number>(3);
  const [gameMode, setGameMode] = useState<string>("free");
  const [answerMode, setAnswerMode] = useState<string>("leader");
  const [creating, setCreating] = useState(false);

  // Award winning teams → Attendance + Google Sheet
  const [selectedAwardTeams, setSelectedAwardTeams] = useState<number[]>([]);
  const [awardBonus, setAwardBonus] = useState<number>(1.0);
  const [awarding, setAwarding] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const fetchDiscovery = useCallback(async () => {
    try {
      const res = await fetch("/api/justice-arena", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const list: RoomSummary[] = data.rooms || [];
      setRooms(list);
      if (data.myProfile) setMyProfile(data.myProfile);
      setActiveRoomCode((prev) => {
        if (prev && list.some((r) => r.roomCode === prev)) return prev;
        if (initialRoomCode.trim()) return initialRoomCode.trim().toUpperCase();
        return data.activeRoom?.roomCode || "";
      });
    } catch {
      // ignore transient poll error
    } finally {
      setLoading(false);
    }
  }, [initialRoomCode]);

  useEffect(() => {
    void fetchDiscovery();
    const timer = setInterval(() => {
      if (!document.hidden) void fetchDiscovery();
    }, 8000);
    return () => clearInterval(timer);
  }, [fetchDiscovery]);

  // Fetch merged cohorts for Lecturer dropdown (e.g. 245311A with 10 groups)
  useEffect(() => {
    if (role !== "lecturer") return;
    fetch("/api/groups", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const opts: CohortOption[] = (d?.cohortOptions || []).map(
          (c: { name: string; label: string }) => ({ name: c.name, label: c.label })
        );
        if (opts.length > 0) {
          setCohorts(opts);
          setSelectedCohort(opts[0].name);
          if (typeof d?.groupCount === "number" && d.groupCount >= 2 && d.groupCount <= 20) {
            setTeamsCount(d.groupCount);
          }
        } else if (classes.length > 0) {
          setCohorts(classes.map((c) => ({ name: c, label: c })));
          setSelectedCohort(classes[0]);
        }
      })
      .catch(() => {});
  }, [role, classes]);

  // Close fullscreen on Escape
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  const currentRoom = useMemo(
    () => rooms.find((r) => r.roomCode === activeRoomCode) || null,
    [rooms, activeRoomCode]
  );

  const handleCreateRoom = async () => {
    setCreating(true);
    setNotice(null);
    try {
      const res = await fetch("/api/justice-arena", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_room",
          cohort: selectedCohort || "245311A",
          teams: teamsCount,
          rounds: roundsCount,
          mode: gameMode,
          answerMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Không thể tạo phòng đấu trường." });
        return;
      }
      setActiveRoomCode(data.roomCode);
      setLecturerSeat("teacher");
      setViewMode("live");
      setNotice({
        type: "ok",
        text: `Đã mở phòng Đấu trường Công lý 3D mã ${data.roomCode} (${teamsCount} nhóm · ${selectedCohort}). Bấm "Mở Máy chiếu 3D" để chiếu lên bảng!`,
      });
      await fetchDiscovery();
    } catch {
      setNotice({ type: "err", text: "Lỗi kết nối khi tạo phòng mới." });
    } finally {
      setCreating(false);
    }
  };

  const handleCloseRoom = async (roomCode: string) => {
    if (!window.confirm(`Đóng phòng Đấu trường Công lý 3D mã ${roomCode}?`)) return;
    setNotice(null);
    const res = await fetch("/api/justice-arena", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "close_room", roomCode }),
    });
    if (res.ok) {
      if (activeRoomCode === roomCode) setActiveRoomCode("");
      setNotice({ type: "ok", text: `Đã đóng phòng ${roomCode}.` });
      await fetchDiscovery();
    }
  };

  const toggleAwardTeam = (tid: number) => {
    setSelectedAwardTeams((prev) =>
      prev.includes(tid) ? prev.filter((x) => x !== tid) : [...prev, tid]
    );
  };

  const handleAwardWinners = async () => {
    if (!activeRoomCode) return;
    const teamIds =
      selectedAwardTeams.length > 0
        ? selectedAwardTeams
        : currentRoom?.topTeams?.[0]
          ? [currentRoom.topTeams[0].id]
          : [];
    if (teamIds.length === 0) {
      setNotice({ type: "err", text: "Vui lòng chọn ít nhất 1 nhóm để cộng điểm." });
      return;
    }
    setAwarding(true);
    setNotice(null);
    try {
      const res = await fetch("/api/justice-arena", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "award_winners",
          roomCode: activeRoomCode,
          teamIds,
          bonusPoints: awardBonus,
          includeCohortMembers: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Không thể cộng điểm thưởng." });
        return;
      }
      setNotice({ type: "ok", text: data.message });
      onRewardSaved?.();
    } catch {
      setNotice({ type: "err", text: "Lỗi mạng khi cộng điểm chuyên cần." });
    } finally {
      setAwarding(false);
    }
  };

  const iframeSrc = useMemo(() => {
    if (viewMode === "demo") {
      return "/games/dau-truong-cong-ly-3d/index.html?lms=demo";
    }
    if (!activeRoomCode) return "";
    const seat = role === "lecturer" ? lecturerSeat : "student";
    return `/games/dau-truong-cong-ly-3d/index.html?lms=live&seat=${seat}&room=${encodeURIComponent(
      activeRoomCode
    )}`;
  }, [viewMode, activeRoomCode, role, lecturerSeat]);

  const projectorTabUrl = activeRoomCode
    ? `/games/dau-truong-cong-ly-3d/index.html?lms=live&seat=screen&room=${encodeURIComponent(
        activeRoomCode
      )}`
    : "";

  return (
    <div className="space-y-4">
      {/* HERO BANNER */}
      <div className="overflow-hidden rounded-3xl border border-amber-300/40 bg-gradient-to-r from-[#0F1E33] via-[#1B3355] to-[#7A1C28] p-5 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-extrabold text-amber-200 ring-1 ring-amber-300/40">
                <Swords className="h-3.5 w-3.5" />
                ĐẤU TRƯỜNG CÔNG LÝ 3D · THREE.JS + BLOOM
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-blue-100">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                10 Nhân vật 3D · Vật phẩm bay · 124 câu mẫu + Import Excel/Word
              </span>
            </div>
            <h3 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              Đấu Trường Công Lý 3D — Đối Kháng Theo Nhóm
            </h3>
            <p className="max-w-3xl text-xs text-blue-100/90 sm:text-sm">
              Các nhóm chọn chiến binh công lý 3D, thách đấu, đặt cược điểm, trả lời câu hỏi Pháp
              luật đại cương, giành dụng cụ pháp lý và xuất báo cáo Excel 7 trang tính.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode("live")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${
                viewMode === "live"
                  ? "bg-amber-400 text-slate-950 shadow-md"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <Wifi className="h-4 w-4" />
              Phòng Lớp Học Trực Tuyến
            </button>
            <button
              type="button"
              onClick={() => setViewMode("demo")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${
                viewMode === "demo"
                  ? "bg-amber-400 text-slate-950 shadow-md"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              <Gamepad2 className="h-4 w-4" />
              Bản Chơi Thử 3D (9 Nhóm Mô Phỏng)
            </button>
          </div>
        </div>
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-bold ${
            notice.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      {/* LIVE CLASSROOM CONTROL BAR — LECTURER */}
      {role === "lecturer" && viewMode === "live" && (
        <div className="card-surface space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <label className="block">
                <span className="text-[11px] font-bold uppercase text-slate-500">
                  Lớp / Khối gộp
                </span>
                <select
                  value={selectedCohort}
                  onChange={(e) => setSelectedCohort(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800"
                >
                  {cohorts.length > 0 ? (
                    cohorts.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.label}
                      </option>
                    ))
                  ) : (
                    <option value="245311A">245311A</option>
                  )}
                  <option value="all">Tất cả các lớp</option>
                </select>
              </label>

              <label className="block">
                <span className="text-[11px] font-bold uppercase text-slate-500">
                  Số nhóm (2–20)
                </span>
                <input
                  type="number"
                  min={2}
                  max={20}
                  value={teamsCount}
                  onChange={(e) =>
                    setTeamsCount(Math.max(2, Math.min(20, Number(e.target.value) || 10)))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800"
                />
              </label>

              <label className="block">
                <span className="text-[11px] font-bold uppercase text-slate-500">
                  Số lượt đấu
                </span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={roundsCount}
                  onChange={(e) =>
                    setRoundsCount(Math.max(1, Math.min(10, Number(e.target.value) || 3)))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800"
                />
              </label>

              <label className="block">
                <span className="text-[11px] font-bold uppercase text-slate-500">
                  Thể thức
                </span>
                <select
                  value={gameMode}
                  onChange={(e) => setGameMode(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800"
                >
                  <option value="free">Thách đấu tự do</option>
                  <option value="battle">Đối kháng ghép cặp</option>
                  <option value="champion">Săn nhà vô địch</option>
                  <option value="cup">Tranh cúp công lý</option>
                  <option value="alliance">Liên minh theo chủ đề</option>
                </select>
              </label>

              <label className="block">
                <span className="text-[11px] font-bold uppercase text-slate-500">
                  Cách trả lời
                </span>
                <select
                  value={answerMode}
                  onChange={(e) => setAnswerMode(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800"
                >
                  <option value="leader">Trưởng nhóm chốt đáp án</option>
                  <option value="vote">Biểu quyết đa số thành viên</option>
                  <option value="rotate">Luân phiên từng thành viên</option>
                </select>
              </label>
            </div>

            <button
              type="button"
              disabled={creating}
              onClick={handleCreateRoom}
              className="btn-crimson shrink-0 py-2.5 text-xs"
            >
              <Plus className="h-4 w-4" />
              {creating ? "Đang tạo phòng..." : "Tạo phòng Đấu trường 3D mới"}
            </button>
          </div>

          {/* Active rooms list + Seat switcher + Projector launcher */}
          {rooms.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-500">Phòng đang mở:</span>
                {rooms.map((r) => (
                  <div
                    key={r.roomCode}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold ${
                      r.roomCode === activeRoomCode
                        ? "border-[#004389] bg-blue-50 text-[#004389]"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveRoomCode(r.roomCode)}
                      className="flex items-center gap-1.5"
                    >
                      <span className="font-mono font-extrabold">{r.roomCode}</span>
                      <span className="text-[11px] font-semibold text-slate-500">
                        · {r.cohort} · {r.memberCount} SV · Lượt {r.round}/{r.rounds}
                      </span>
                    </button>
                    <button
                      type="button"
                      title="Đóng phòng"
                      onClick={() => handleCloseRoom(r.roomCode)}
                      className="ml-1 rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => void fetchDiscovery()}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Làm mới
                </button>
              </div>

              {activeRoomCode && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setLecturerSeat("teacher")}
                    className={
                      lecturerSeat === "teacher"
                        ? "btn-primary py-1.5 text-xs"
                        : "btn-outline py-1.5 text-xs"
                    }
                  >
                    Bảng điều khiển GV
                  </button>
                  <button
                    type="button"
                    onClick={() => setLecturerSeat("screen")}
                    className={
                      lecturerSeat === "screen"
                        ? "btn-crimson py-1.5 text-xs"
                        : "btn-outline py-1.5 text-xs"
                    }
                  >
                    <Monitor className="h-3.5 w-3.5" />
                    Xem Máy chiếu 3D tại đây
                  </button>
                  <a
                    href={projectorTabUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-1.5 text-xs font-extrabold text-slate-950 shadow-sm transition hover:bg-amber-300"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Mở Máy chiếu 3D (Tab riêng)
                  </a>
                </div>
              )}
            </div>
          )}

          {/* 1-CLICK AWARD ATTENDANCE BONUS TO WINNING TEAMS → GOOGLE SHEET */}
          {currentRoom && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-900">
                    <Trophy className="h-4 w-4 text-amber-600" />
                    Cộng điểm chuyên cần Đấu trường Công lý 3D → Tự động đồng bộ Google Sheet
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {currentRoom.topTeams.map((t) => {
                      const picked = selectedAwardTeams.includes(t.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => toggleAwardTeam(t.id)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                            picked
                              ? "border-[#004389] bg-[#004389] text-white"
                              : "border-amber-300 bg-white text-slate-700 hover:bg-amber-100"
                          }`}
                        >
                          #{t.rank} {t.name} ({t.points.toLocaleString("vi-VN")}đ · {t.wins}T-
                          {t.losses}B)
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                    Điểm cộng:
                    <select
                      value={awardBonus}
                      onChange={(e) => setAwardBonus(Number(e.target.value))}
                      className="rounded-lg border border-amber-300 bg-white px-2 py-1.5 text-xs font-extrabold text-[#004389]"
                    >
                      <option value={0.5}>+0.5đ</option>
                      <option value={1}>+1.0đ</option>
                      <option value={1.5}>+1.5đ</option>
                      <option value={2}>+2.0đ</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    disabled={awarding}
                    onClick={handleAwardWinners}
                    className="btn-primary py-2 text-xs"
                  >
                    <Award className="h-3.5 w-3.5" />
                    {awarding
                      ? "Đang cộng điểm..."
                      : selectedAwardTeams.length > 0
                        ? `Cộng điểm cho ${selectedAwardTeams.length} nhóm đã chọn`
                        : "Cộng điểm Nhóm hạng #1"}
                  </button>
                </div>
              </div>
              <p className="mt-1.5 text-[11px] text-amber-800">
                Hệ thống tự cộng cho cả sinh viên đã vào phòng thi đấu và thành viên cùng số Nhóm
                trong lớp <b>{currentRoom.cohort}</b>, không làm thay đổi dữ liệu học tập cũ.
              </p>
            </div>
          )}
        </div>
      )}

      {/* LIVE CLASSROOM JOIN BAR — STUDENT */}
      {role === "student" && viewMode === "live" && (
        <div className="card-surface space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-sm font-extrabold text-[#004389]">
                  <Users className="h-4 w-4 text-[#C8102E]" />
                  {rooms.length > 0
                    ? `Đang có ${rooms.length} phòng Đấu trường Công lý 3D mở cho lớp bạn`
                    : "Chưa có phòng trực tuyến nào đang mở"}
                </span>
                {myProfile?.groupNumber && (
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-extrabold text-[#004389]">
                    Nhóm của bạn: Nhóm {myProfile.groupNumber}
                    {myProfile.isGroupLeader ? " · Trưởng nhóm" : ""}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {rooms.length > 0
                  ? "Bấm chọn phòng bên dưới (hoặc nhập mã phòng giảng viên chiếu trên bảng). Họ tên, MSSV và Nhóm được tự động điền sẵn."
                  : "Khi giảng viên mở phòng trên lớp, phòng sẽ tự hiện tại đây — hoặc bấm \"Bản Chơi Thử 3D\" ở trên để tự luyện ngay!"}
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (manualCode.trim()) {
                  setActiveRoomCode(manualCode.trim().toUpperCase());
                }
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value.toUpperCase())}
                placeholder="Mã phòng (6 ký tự)"
                maxLength={10}
                className="w-40 rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs font-extrabold uppercase tracking-wider text-[#004389]"
              />
              <button type="submit" className="btn-primary py-2 text-xs">
                Vào phòng
              </button>
              <button
                type="button"
                onClick={() => void fetchDiscovery()}
                className="btn-outline py-2 text-xs"
                title="Kiểm tra phòng đang mở"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>

          {rooms.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {rooms.map((r) => (
                <button
                  key={r.roomCode}
                  type="button"
                  onClick={() => {
                    setActiveRoomCode(r.roomCode);
                    setManualCode(r.roomCode);
                  }}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-extrabold transition ${
                    r.roomCode === activeRoomCode
                      ? "border-[#C8102E] bg-[#C8102E] text-white shadow-sm"
                      : "border-blue-200 bg-blue-50/70 text-[#004389] hover:bg-blue-100"
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Mã phòng {r.roomCode} · {r.cohort} · {r.memberCount} SV · Lượt {r.round}/
                  {r.rounds}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* EMBEDDED 3D ARENA IFRAME */}
      {iframeSrc ? (
        <div
          className={
            fullscreen
              ? "fixed inset-0 z-50 flex flex-col bg-[#0b1322] p-2 sm:p-3"
              : "overflow-hidden rounded-3xl border-2 border-[#004389]/20 bg-[#0b1322] shadow-xl"
          }
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#122036] px-4 py-2 text-xs text-amber-100">
            <div className="flex items-center gap-2 font-bold">
              <Swords className="h-4 w-4 text-amber-400" />
              <span>
                {viewMode === "demo"
                  ? "Đấu trường Công lý 3D — Chế độ Chơi thử tại chỗ (Giảng viên / Máy chiếu / Sinh viên)"
                  : `Đấu trường Công lý 3D — Phòng trực tuyến ${activeRoomCode} (${
                      role === "lecturer"
                        ? lecturerSeat === "screen"
                          ? "Màn hình Máy chiếu 3D"
                          : "Bảng điều khiển Giảng viên"
                        : "Thiết bị Sinh viên"
                    })`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {viewMode === "live" && role === "lecturer" && projectorTabUrl && (
                <a
                  href={projectorTabUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-white/20"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Tab Máy chiếu
                </a>
              )}
              <button
                type="button"
                onClick={() => setFullscreen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/20"
              >
                {fullscreen ? (
                  <>
                    <Minimize2 className="h-3.5 w-3.5" />
                    Thu nhỏ (ESC)
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-3.5 w-3.5" />
                    Toàn màn hình
                  </>
                )}
              </button>
            </div>
          </div>

          <iframe
            key={iframeSrc}
            src={iframeSrc}
            title="Đấu trường Công lý 3D"
            className={
              fullscreen ? "w-full flex-1 border-0 bg-[#0b1322]" : "h-[78vh] min-h-[640px] w-full border-0 bg-[#0b1322]"
            }
            allow="fullscreen"
          />
        </div>
      ) : (
        <div className="card-surface flex flex-col items-center justify-center gap-3 p-10 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <Swords className="h-7 w-7" />
          </div>
          <h4 className="text-base font-extrabold text-[#004389]">
            {loading
              ? "Đang kiểm tra phòng Đấu trường Công lý 3D..."
              : role === "lecturer"
                ? "Chưa có phòng trực tuyến nào đang mở"
                : "Hiện chưa có phòng Đấu trường Công lý 3D trực tuyến nào mở"}
          </h4>
          <p className="max-w-md text-xs text-slate-500">
            {role === "lecturer"
              ? 'Bấm "Tạo phòng Đấu trường 3D mới" ở thanh trên để mở phòng thi đấu cho cả lớp (nhiều điện thoại cùng tham gia), hoặc chuyển sang Bản Chơi Thử 3D để thử trước 10 nhân vật & hiệu ứng 3D.'
              : 'Khi giảng viên mở phòng trên lớp, phòng sẽ xuất hiện tại đây. Trong lúc chờ, bạn có thể bấm nút bên dưới để trải nghiệm Bản Chơi Thử 3D ngay!'}
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            {role === "lecturer" && (
              <button
                type="button"
                disabled={creating}
                onClick={handleCreateRoom}
                className="btn-crimson py-2.5 text-xs"
              >
                <Plus className="h-4 w-4" />
                Tạo phòng Đấu trường 3D ngay ({teamsCount} nhóm)
              </button>
            )}
            <button
              type="button"
              onClick={() => setViewMode("demo")}
              className="btn-primary py-2.5 text-xs"
            >
              <Gamepad2 className="h-4 w-4" />
              Mở Bản Chơi Thử 3D ngay
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
