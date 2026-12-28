"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import dynamic from "next/dynamic";
import {
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  Crown,
  Download,
  Eye,
  EyeOff,
  Flame,
  FolderPlus,
  Layers,
  Lock,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Swords,
  Trophy,
  Upload,
  User,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { playGameSound } from "@/lib/game-audio";

const Film = dynamic(() => import("./LawFilm"), { ssr: false });

type CohortOption = {
  name: string;
  label: string;
  memberClasses: string[];
  studentCount: number;
};

type Room = {
  synced?: boolean;
  teamMode?: boolean;
  allowedClasses?: string[];
  id: string;
  term: string;
  slot: number;
  cohort: string;
  title: string;
  pin?: string;
  closed: boolean;
  final: boolean;
  participants: number;
  points: number;
  cents: number;
  timeSec?: number;
  doubleLast?: boolean;
  topic: number;
  expires: string;
};

type Total = {
  uid: string;
  name: string;
  code: string;
  points: number;
  sessions: number;
  cohort: string;
  term: string;
};

type ActiveCohortNotice = {
  slot: number;
  title: string;
  synced: boolean;
  teamMode?: boolean;
  cohort?: string;
  expires: string;
};

type Report = {
  rooms: Room[];
  topics: string[];
  topicCounts?: number[];
  totals: Total[];
  cohortOptions?: CohortOption[];
  rawClasses?: string[];
  myGroupNumber?: number | null;
  activeCohortRooms?: ActiveCohortNotice[];
};

type LeaderboardEntry = {
  uid: string;
  code: string;
  name: string;
  className?: string;
  groupNumber?: number | null;
  kahootPts: number;
  correctCount: number;
  streak: number;
  lastDelta: number;
};

type TeamLeaderboardEntry = {
  groupNumber: number;
  label: string;
  memberCount: number;
  totalKahootPts: number;
  avgKahootPts: number;
  correctCount: number;
  totalAnswers: number;
  accuracyPct: number;
  leaderName: string | null;
};

type Screen = {
  index: number;
  total: number;
  seats: number;
  roster?: Array<{ code: string; name: string; className?: string; groupNumber?: number | null }>;
  answers: number;
  left: number;
  timeSec?: number;
  doubleLast?: boolean;
  isDoubleNow?: boolean;
  teamMode?: boolean;
  allowedClasses?: string[];
  prompt?: string;
  options?: string[];
  results?: {
    key: number;
    counts: number[];
    percents?: number[];
    correctCount?: number;
    totalAnswers?: number;
    why: string;
  } | null;
  leaderboard?: LeaderboardEntry[];
  teamLeaderboard?: TeamLeaderboardEntry[];
  serverNow?: number;
};

type PlayFeedback = {
  correct: boolean;
  why: string;
  answer: string;
  key?: number;
  counts?: number[];
  totalAnswers?: number;
  kahootDelta?: number;
  streak?: number;
  rank?: number | null;
  totalPlayers?: number;
  myTeamRank?: number | null;
  totalTeams?: number;
};

type Play = {
  synced?: boolean;
  teamMode?: boolean;
  cohort?: string;
  myGroupNumber?: number | null;
  myTeamRank?: number | null;
  totalTeams?: number;
  myTeamAvgPts?: number;
  id?: string;
  left?: number;
  timeSec?: number;
  doubleLast?: boolean;
  isDoubleNow?: boolean;
  kahootTotal?: number;
  streak?: number;
  rank?: number | null;
  totalPlayers?: number;
  selected?: number;
  title: string;
  topic: number;
  points: number;
  index: number;
  total: number;
  question: { prompt: string; options: string[] } | null;
  feedback: PlayFeedback | null;
};

type CustomQuestionDraft = {
  prompt: string;
  options: [string, string, string, string];
  correctOptionIndex: number;
  explanation?: string;
};

const KAHOOT_TILES = [
  {
    letter: "A",
    shape: "▲",
    bg: "bg-[#E21B3C]",
    grad: "from-[#C8102E] to-[#E21B3C]",
    bar: "bg-[#E21B3C]",
    ring: "ring-rose-300",
  },
  {
    letter: "B",
    shape: "◆",
    bg: "bg-[#1368CE]",
    grad: "from-[#004389] to-[#1368CE]",
    bar: "bg-[#1368CE]",
    ring: "ring-sky-300",
  },
  {
    letter: "C",
    shape: "●",
    bg: "bg-[#D89E00]",
    grad: "from-[#B45309] to-[#D89E00]",
    bar: "bg-[#D89E00]",
    ring: "ring-amber-300",
  },
  {
    letter: "D",
    shape: "■",
    bg: "bg-[#26890C]",
    grad: "from-[#15803D] to-[#26890C]",
    bar: "bg-[#26890C]",
    ring: "ring-emerald-300",
  },
];

const SAMPLE_KAHOOT_CSV = `\uFEFFCâu hỏi,Đáp án A,Đáp án B,Đáp án C,Đáp án D,Đáp án đúng
"Văn bản quy phạm pháp luật có hiệu lực pháp lý cao nhất tại Việt Nam là?","Hiến pháp","Bộ luật Dân sự","Nghị định Chính phủ","Thông tư Bộ Y tế","A"
"Cơ quan quyền lực nhà nước cao nhất của nước CHXHCN Việt Nam là?","Chính phủ","Quốc hội","Tòa án nhân dân tối cao","Chủ tịch nước","B"
"Theo Luật Khám bệnh, chữa bệnh 2023, thông tin hồ sơ bệnh án phải được xử lý thế nào?","Công khai để cộng đồng góp ý","Giữ bí mật theo quy định pháp luật","Chia sẻ trên mạng xã hội để giảng dạy","Gửi cho mọi người quen của bệnh nhân","B"
"Trong quan hệ pháp luật dân sự, nguyên tắc cơ bản khi giao kết hợp đồng là?","Bình đẳng, tự do, tự nguyện thỏa thuận","Một bên áp đặt ý chí","Chỉ áp dụng mệnh lệnh hành chính","Không cần năng lực hành vi","A"
"Yếu tố Lỗi trong cấu thành tội phạm thuộc bộ phận nào?","Mặt khách quan","Khách thể","Mặt chủ quan","Chủ thể","C"
"Mức lương thử việc tối thiểu theo Bộ luật Lao động 2019 là bao nhiêu % lương chính thức?","70%","75%","85%","90%","C"
"Hành vi lợi dụng chức vụ, quyền hạn vì vụ lợi là dấu hiệu đặc trưng của?","Tranh chấp dân sự","Tham nhũng","Kỷ luật lao động thông thường","Bồi thường ngoài hợp đồng","B"
"Nguyên tắc cốt lõi thể hiện tính cộng đồng của Bảo hiểm y tế là?","Chia sẻ rủi ro giữa những người tham gia","Đóng bao nhiêu hưởng đúng bấy nhiêu","Chỉ chi trả cho người nội trú","Hoàn tiền cuối năm nếu không khám","A"
"Hành vi bán thuốc kê đơn khi khách không có đơn hợp lệ là?","Hợp lệ nếu khách quen","Vi phạm quy định pháp luật về Dược","Chỉ nhắc nhở nội bộ","Được phép nếu bán nửa liều","B"
"Khi hai nhà thầu dàn xếp một bên rút lui để bên kia trúng thầu y tế là hành vi?","Cạnh tranh lành mạnh","Thông thầu bị nghiêm cấm","Mở thầu công khai","Đấu thầu rộng rãi","B"
`;

const field =
  "block w-full mt-1 border border-slate-300 rounded-xl bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#004389] focus:outline-none";

const fmt = (x: number) => x.toLocaleString("vi-VN", { maximumFractionDigits: 2 });

async function call(action: string, params: object = {}) {
  const res = await fetch("/api/law-room", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...params }),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Không kết nối được phòng học.");
  return data;
}

function KahootCountdown({
  left,
  totalSec,
  soundOn,
}: {
  left: number;
  totalSec: number;
  soundOn: boolean;
}) {
  const [s, set] = useState(left);
  useEffect(() => {
    set(left);
    const tick = setInterval(() => {
      set((n) => {
        const next = Math.max(n - 1, 0);
        if (next > 0 && next <= 5) {
          playGameSound("kahoot_tick", soundOn);
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(tick);
  }, [left, soundOn]);

  const urgent = s > 0 && s <= 5;
  const pct = totalSec > 0 ? Math.max(0, Math.min(100, (s / totalSec) * 100)) : 0;

  return (
    <div className="flex items-center gap-3">
      <div className="hidden h-2.5 w-32 overflow-hidden rounded-full bg-white/15 sm:block">
        <div
          className={`h-full rounded-full transition-all duration-1000 ease-linear ${
            urgent ? "bg-[#E21B3C]" : "bg-amber-400"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div
        className={`flex h-12 min-w-[68px] items-center justify-center gap-1 rounded-2xl px-3 font-mono text-xl font-black tabular-nums shadow-lg transition ${
          urgent
            ? "animate-pulse bg-[#E21B3C] text-white ring-4 ring-rose-400/50"
            : s === 0
              ? "bg-slate-700 text-slate-300"
              : "bg-white text-[#002B5C]"
        }`}
      >
        <Clock className="h-4 w-4" />
        {s}s
      </div>
    </div>
  );
}

/**
 * Kahoot!-Style Projector Arena for Lecturer (Lobby, 3-2-1 Flash, Active Question,
 * Per-Option Vertical Bar Chart, Toggleable Leaderboard & 3-Step Winner Podium!)
 */
function KahootProjectorBoard({
  room,
  origin,
  onCloseRoom,
  onRefreshParent,
  closing,
}: {
  room: Room;
  origin: string;
  onCloseRoom: () => void;
  onRefreshParent: () => void;
  closing: boolean;
}) {
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const [data, update] = useState<Screen>();
  const [err, error] = useState("");
  const [busy, setBusy] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  // Privacy default ON: lecturer explicitly clicks to reveal Top 5 / Podium on projector!
  const [showRankings, setShowRankings] = useState(false);
  const [showPodium, setShowPodium] = useState(false);
  const [introFlash, setIntroFlash] = useState<number | null>(null);
  const [teamBonusPts, setTeamBonusPts] = useState<number>(1.0);
  const [awardingTeam, setAwardingTeam] = useState(false);
  const [awardTeamMsg, setAwardTeamMsg] = useState<string | null>(null);

  const seq = useRef(0);
  const changing = useRef(false);
  const prevRevealedKey = useRef<string>("");

  async function sync(action: "screen" | "advance" | "reveal" = "screen") {
    if (changing.current) return;
    if (action !== "screen") changing.current = true;
    const ticket = ++seq.current;
    try {
      if (action !== "screen") {
        setBusy(true);
        if (action === "advance") {
          setShowPodium(false);
          // Kinetic Kahoot 3-2-1 intro flash before launching the question!
          setIntroFlash(3);
          playGameSound("kahoot_countdown", soundOn);
          await new Promise((r) => setTimeout(r, 450));
          setIntroFlash(2);
          playGameSound("kahoot_countdown", soundOn);
          await new Promise((r) => setTimeout(r, 450));
          setIntroFlash(1);
          playGameSound("kahoot_countdown", soundOn);
          await new Promise((r) => setTimeout(r, 450));
          setIntroFlash(null);
        }
        await call(action, { id: room.id, index: data?.index });
      }
      const fresh: Screen = await call("screen", { id: room.id });
      if (ticket === seq.current) {
        update(fresh);
        error("");
        if (fresh.results) {
          const revKey = `${room.id}:${fresh.index}`;
          if (prevRevealedKey.current !== revKey) {
            prevRevealedKey.current = revKey;
            playGameSound("kahoot_reveal", soundOn);
          }
        }
      }
    } catch (e) {
      setIntroFlash(null);
      error(e instanceof Error ? e.message : "Mất kết nối máy chủ.");
    } finally {
      if (action !== "screen") {
        changing.current = false;
        setBusy(false);
      }
    }
  }

  useEffect(() => {
    void sync("screen");
    const intervalMs = data && data.index >= 0 && data.left > 0 ? 1500 : 2500;
    const timer = setInterval(() => {
      if (!document.hidden) void sync("screen");
    }, intervalMs);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.id, data?.index, data?.left]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const toggleFullscreen = () => {
    const el = arenaRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const formattedPin = room.pin ? `${room.pin.slice(0, 4)} ${room.pin.slice(4)}` : "";
  const answerRatio =
    data && data.seats > 0 ? Math.min(100, Math.round((data.answers / data.seats) * 100)) : 0;
  const maxBarCount = data?.results
    ? Math.max(1, ...data.results.counts)
    : 1;
  const isFinalQuestion = Boolean(data && data.index >= 0 && data.index + 1 >= data.total);
  const isTeamRoom = Boolean(data?.teamMode ?? room.teamMode);
  const activeAllowedClasses = data?.allowedClasses || room.allowedClasses || [room.cohort];
  const top3 = (data?.leaderboard || []).slice(0, 3);
  const teamBoard = (data?.teamLeaderboard || []).filter((t) => t.groupNumber > 0 || t.memberCount > 0);
  const top3Teams = teamBoard.filter((t) => t.groupNumber > 0).slice(0, 3);

  const handleAwardWinningTeam = async (groupNumber: number) => {
    setAwardingTeam(true);
    setAwardTeamMsg(null);
    try {
      const res = await call("award_team", {
        id: room.id,
        groupNumber,
        bonusPoints: teamBonusPts,
      });
      playGameSound("kahoot_podium", soundOn);
      setAwardTeamMsg(res.message || `Đã cộng thưởng +${teamBonusPts}đ cho Tổ / Nhóm ${groupNumber}!`);
      onRefreshParent();
    } catch (e) {
      setAwardTeamMsg(e instanceof Error ? e.message : "Không thể cộng thưởng tổ.");
    } finally {
      setAwardingTeam(false);
    }
  };

  return (
    <section
      ref={arenaRef}
      className={`relative w-full overflow-hidden rounded-3xl border-2 border-[#004389]/40 bg-gradient-to-br from-[#0B1120] via-[#001D3D] to-[#1E1B4B] text-white shadow-2xl ${
        isFullscreen ? "flex h-screen w-screen flex-col rounded-none border-0 p-6 sm:p-8" : "p-5 sm:p-6"
      }`}
    >
      {/* 3-2-1 KINETIC INTRO OVERLAY */}
      {introFlash !== null && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#001D3D]/95 backdrop-blur-md">
          <p className="text-sm font-extrabold uppercase tracking-[0.25em] text-amber-300">
            CHUẨN BỊ CÂU HỎI TIẾP THEO
          </p>
          <div className="mt-4 flex h-32 w-32 items-center justify-center rounded-full bg-gradient-to-br from-[#C8102E] to-amber-500 text-7xl font-black text-white shadow-2xl ring-8 ring-white/20">
            {introFlash}
          </div>
        </div>
      )}

      {/* TOP PROJECTOR HUD BAR */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C8102E] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-white shadow">
            <Zap className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
            Đấu Trường Kahoot CTUMP
          </span>
          {isTeamRoom ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 px-2.5 py-1 text-xs font-extrabold text-emerald-200 ring-1 ring-emerald-400/40">
              <Swords className="h-3.5 w-3.5" />
              Thi đấu Theo Tổ / Nhóm
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 px-2.5 py-1 text-xs font-bold text-sky-200">
              <User className="h-3.5 w-3.5" />
              Cá nhân
            </span>
          )}
          <span className="text-sm font-bold text-sky-100">
            {room.cohort} · Buổi {room.slot} · {room.title}
          </span>
          {activeAllowedClasses.length > 1 && (
            <span className="rounded-lg bg-sky-500/20 px-2 py-0.5 text-[11px] font-bold text-sky-200">
              Gộp: {activeAllowedClasses.join(" + ")}
            </span>
          )}
          {room.pin && (
            <span className="rounded-lg bg-white/10 px-2.5 py-1 font-mono text-xs font-extrabold tracking-widest text-amber-300">
              PIN: {formattedPin}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowRankings((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
              showRankings
                ? "bg-amber-400 text-slate-950"
                : "bg-white/10 text-sky-100 hover:bg-white/20"
            }`}
            title="Ẩn/hiện tên và bảng xếp hạng khi chiếu lên bảng"
          >
            {showRankings ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            {showRankings ? "Đang hiện BXH" : "Ẩn tên/BXH khi chiếu"}
          </button>

          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20"
          >
            {soundOn ? <Volume2 className="h-3.5 w-3.5 text-amber-300" /> : <VolumeX className="h-3.5 w-3.5 text-slate-400" />}
            {soundOn ? "Âm thanh: Bật" : "Tắt tiếng"}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-extrabold text-[#002B5C] hover:bg-sky-50"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            {isFullscreen ? "Thu nhỏ" : "Toàn màn hình"}
          </button>

          <button
            type="button"
            disabled={closing}
            onClick={onCloseRoom}
            className="inline-flex items-center gap-1 rounded-xl bg-red-600/90 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-600 disabled:opacity-50"
          >
            Đóng phòng
          </button>
        </div>
      </div>

      {err && (
        <p role="alert" className="mt-3 rounded-xl bg-red-500/20 px-4 py-2 text-xs font-bold text-red-200">
          {err}
        </p>
      )}

      {data && (
        <div className="mt-5 flex flex-1 flex-col justify-between space-y-5">
          {/* STAGE 1: KAHOOT LOBBY (Waiting for students to scan QR / enter PIN) */}
          {data.index < 0 ? (
            <div className="grid items-center gap-6 lg:grid-cols-12">
              <div className="flex flex-col items-center rounded-3xl bg-white p-5 text-slate-900 shadow-xl lg:col-span-5">
                <QRCodeSVG
                  value={`${origin}/#phong-hoc`}
                  size={210}
                  marginSize={4}
                  level="M"
                  title="Quét để vào Đấu trường Kahoot"
                />
                <p className="mt-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Quét mã QR hoặc nhập PIN 8 chữ số
                </p>
                <p className="mt-1 font-mono text-4xl font-black tracking-[0.18em] text-[#004389]">
                  {formattedPin}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {data.total} câu hỏi · {data.timeSec || 30} giây/câu
                  {data.doubleLast && data.total > 1 ? " · ⚡ Câu cuối x2 điểm" : ""}
                </p>
              </div>

              <div className="flex flex-col justify-between space-y-4 lg:col-span-7">
                <div className="rounded-3xl border border-white/15 bg-white/5 p-5 backdrop-blur-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300">
                        <Users className="h-6 w-6" />
                      </div>
                      <div>
                        <p className="text-3xl font-black tabular-nums text-white">
                          {data.seats}{" "}
                          <span className="text-base font-bold text-sky-200">
                            sinh viên đã vào phòng
                          </span>
                        </p>
                        <p className="text-xs text-slate-300">
                          Tự đóng lúc {new Date(room.expires).toLocaleTimeString("vi-VN")} · Cả lớp
                          sẽ trả lời cùng lúc khi giảng viên bấm Bắt đầu
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Live Player Roster Chips OR Team Lobby Counters */}
                  <div className="mt-4 max-h-44 overflow-y-auto">
                    {data.seats === 0 ? (
                      <p className="rounded-xl border border-dashed border-white/20 py-6 text-center text-sm text-sky-200/80">
                        Đang chờ sinh viên ({activeAllowedClasses.join(" + ")}) quét mã QR và nhập
                        PIN tham gia phòng chờ...
                      </p>
                    ) : isTeamRoom && teamBoard.length > 0 && !showRankings ? (
                      <div className="space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                          Số sinh viên đã vào phòng theo từng Tổ / Nhóm (Ẩn danh tên cá nhân):
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {teamBoard.map((t) => (
                            <span
                              key={t.groupNumber}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 px-3 py-1.5 text-xs font-extrabold text-white ring-1 ring-emerald-400/35"
                            >
                              <Users className="h-3.5 w-3.5 text-amber-300" />
                              {t.label}: <strong className="text-amber-300">{t.memberCount} SV</strong>
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : showRankings && data.roster && data.roster.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {data.roster.map((st, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white"
                          >
                            <span className="h-2 w-2 rounded-full bg-emerald-400" />
                            {st.name}
                            {st.groupNumber ? (
                              <span className="rounded bg-amber-400/30 px-1.5 text-[10px] text-amber-200">
                                Tổ {st.groupNumber}
                              </span>
                            ) : null}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 rounded-xl bg-white/10 px-4 py-3 text-xs text-sky-100">
                        <Lock className="h-4 w-4 shrink-0 text-amber-300" />
                        <span>
                          Đã có <strong>{data.seats} sinh viên</strong> vào phòng chờ (đang bật chế
                          độ ẩn danh sách tên khi chiếu — bấm &quot;Ẩn tên/BXH khi chiếu&quot; phía
                          trên nếu muốn hiện).
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void sync("advance")}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#C8102E] via-rose-600 to-amber-500 px-6 py-4 text-base font-black text-white shadow-xl transition hover:brightness-110 disabled:opacity-50"
                  >
                    <Play className="h-5 w-5 fill-white" />
                    Bắt đầu Đấu trường Kahoot ({data.total} câu hỏi)!
                  </button>
                </div>
              </div>
            </div>
          ) : showPodium && (isTeamRoom ? top3Teams.length > 0 : top3.length > 0) ? (
            /* STAGE 3: KAHOOT TOP 3 WINNER PODIUM (TEAM MODE OR INDIVIDUAL MODE) */
            <div className="space-y-6 py-4 text-center">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-4 py-1 text-xs font-extrabold uppercase tracking-widest text-amber-300">
                  <Trophy className="h-4 w-4" />
                  {isTeamRoom
                    ? `Bục Vinh Quang Các Tổ / Nhóm — ${room.cohort}`
                    : "Bục Vinh Quang — Đấu Trường Pháp Luật CTUMP"}
                </span>
                <h3 className="mt-2 text-2xl font-black text-white sm:text-3xl">
                  {isTeamRoom
                    ? `👑 Chúc mừng ${top3Teams[0]?.label} Vô Địch Đấu Trường Kahoot!`
                    : "Chúc mừng Top sinh viên xuất sắc nhất!"}
                </h3>
              </div>

              {isTeamRoom ? (
                <>
                  <div className="mx-auto flex max-w-3xl items-end justify-center gap-4 pt-6">
                    {top3Teams[1] && (
                      <div className="flex w-1/3 flex-col items-center">
                        <span className="text-3xl">🥈</span>
                        <p className="mt-1 truncate text-sm font-extrabold text-white">
                          {top3Teams[1].label}
                        </p>
                        <p className="font-mono text-xs text-sky-200">
                          TB {top3Teams[1].avgKahootPts.toLocaleString("vi-VN")} đ/SV
                        </p>
                        <div className="mt-2 flex h-28 w-full flex-col items-center justify-center rounded-t-2xl bg-gradient-to-b from-slate-300 to-slate-500 font-black text-slate-900 shadow-lg">
                          <span className="text-2xl">#2</span>
                          <span className="text-xs font-bold">
                            {top3Teams[1].memberCount} SV · {top3Teams[1].accuracyPct}% đúng
                          </span>
                        </div>
                      </div>
                    )}

                    {top3Teams[0] && (
                      <div className="flex w-1/3 flex-col items-center">
                        <Crown className="h-8 w-8 animate-bounce text-amber-300" />
                        <span className="text-4xl">🥇</span>
                        <p className="mt-1 truncate text-base font-black text-amber-300">
                          {top3Teams[0].label}
                        </p>
                        <p className="font-mono text-sm font-bold text-white">
                          TB {top3Teams[0].avgKahootPts.toLocaleString("vi-VN")} đ/SV
                        </p>
                        <div className="mt-2 flex h-40 w-full flex-col items-center justify-center rounded-t-2xl bg-gradient-to-b from-amber-300 via-amber-400 to-amber-600 font-black text-slate-950 shadow-2xl ring-4 ring-amber-300/40">
                          <span className="text-3xl">#1</span>
                          <span className="text-xs font-extrabold">
                            {top3Teams[0].memberCount} SV · {top3Teams[0].accuracyPct}% đúng
                          </span>
                        </div>
                      </div>
                    )}

                    {top3Teams[2] && (
                      <div className="flex w-1/3 flex-col items-center">
                        <span className="text-3xl">🥉</span>
                        <p className="mt-1 truncate text-sm font-extrabold text-white">
                          {top3Teams[2].label}
                        </p>
                        <p className="font-mono text-xs text-sky-200">
                          TB {top3Teams[2].avgKahootPts.toLocaleString("vi-VN")} đ/SV
                        </p>
                        <div className="mt-2 flex h-20 w-full flex-col items-center justify-center rounded-t-2xl bg-gradient-to-b from-amber-700 to-amber-900 font-black text-amber-100 shadow-lg">
                          <span className="text-2xl">#3</span>
                          <span className="text-xs font-bold">
                            {top3Teams[2].memberCount} SV · {top3Teams[2].accuracyPct}% đúng
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 1-Click Award Extra Bonus Points to ALL Members of Winning Team */}
                  {top3Teams[0] && (
                    <div className="mx-auto max-w-xl rounded-2xl border border-emerald-400/40 bg-emerald-950/60 p-4">
                      <p className="text-xs font-bold text-emerald-200">
                        Cộng thêm điểm thưởng chuyên cần cho toàn bộ thành viên{" "}
                        <strong className="text-amber-300">{top3Teams[0].label}</strong> (tự động
                        đồng bộ Bảng điểm &amp; Google Sheet):
                      </p>
                      <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
                        <select
                          value={teamBonusPts}
                          onChange={(e) => setTeamBonusPts(Number(e.target.value))}
                          className="rounded-xl border border-white/20 bg-slate-900 px-3 py-2 text-xs font-bold text-white"
                        >
                          <option value={0.5}>+0.5 điểm / SV</option>
                          <option value={1.0}>+1.0 điểm / SV</option>
                          <option value={1.5}>+1.5 điểm / SV</option>
                          <option value={2.0}>+2.0 điểm / SV</option>
                        </select>
                        <button
                          type="button"
                          disabled={awardingTeam}
                          onClick={() => void handleAwardWinningTeam(top3Teams[0].groupNumber)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 shadow-lg hover:bg-amber-300 disabled:opacity-50"
                        >
                          <UserCheck className="h-4 w-4" />
                          {awardingTeam
                            ? "Đang cộng thưởng..."
                            : `Cộng +${teamBonusPts}đ cho toàn bộ ${top3Teams[0].label}`}
                        </button>
                      </div>
                      {awardTeamMsg && (
                        <p className="mt-2.5 text-xs font-extrabold text-emerald-300">
                          ✓ {awardTeamMsg}
                        </p>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="mx-auto flex max-w-3xl items-end justify-center gap-4 pt-6">
                  {/* 2nd Place */}
                  {top3[1] && (
                    <div className="flex w-1/3 flex-col items-center">
                      <span className="text-3xl">🥈</span>
                      <p className="mt-1 truncate text-sm font-extrabold text-white">
                        {top3[1].name}
                      </p>
                      <p className="font-mono text-xs text-sky-200">
                        {top3[1].kahootPts.toLocaleString("vi-VN")} điểm
                      </p>
                      <div className="mt-2 flex h-28 w-full flex-col items-center justify-center rounded-t-2xl bg-gradient-to-b from-slate-300 to-slate-500 font-black text-slate-900 shadow-lg">
                        <span className="text-2xl">#2</span>
                        <span className="text-xs font-bold">
                          {top3[1].correctCount}/{data.total} đúng
                        </span>
                      </div>
                    </div>
                  )}

                  {/* 1st Place */}
                  {top3[0] && (
                    <div className="flex w-1/3 flex-col items-center">
                      <Crown className="h-8 w-8 animate-bounce text-amber-300" />
                      <span className="text-4xl">🥇</span>
                      <p className="mt-1 truncate text-base font-black text-amber-300">
                        {top3[0].name}
                      </p>
                      <p className="font-mono text-sm font-bold text-white">
                        {top3[0].kahootPts.toLocaleString("vi-VN")} điểm
                      </p>
                      <div className="mt-2 flex h-40 w-full flex-col items-center justify-center rounded-t-2xl bg-gradient-to-b from-amber-300 via-amber-400 to-amber-600 font-black text-slate-950 shadow-2xl ring-4 ring-amber-300/40">
                        <span className="text-3xl">#1</span>
                        <span className="text-xs font-extrabold">
                          {top3[0].correctCount}/{data.total} đúng
                        </span>
                      </div>
                    </div>
                  )}

                  {/* 3rd Place */}
                  {top3[2] && (
                    <div className="flex w-1/3 flex-col items-center">
                      <span className="text-3xl">🥉</span>
                      <p className="mt-1 truncate text-sm font-extrabold text-white">
                        {top3[2].name}
                      </p>
                      <p className="font-mono text-xs text-sky-200">
                        {top3[2].kahootPts.toLocaleString("vi-VN")} điểm
                      </p>
                      <div className="mt-2 flex h-20 w-full flex-col items-center justify-center rounded-t-2xl bg-gradient-to-b from-amber-700 to-amber-900 font-black text-amber-100 shadow-lg">
                        <span className="text-2xl">#3</span>
                        <span className="text-xs font-bold">
                          {top3[2].correctCount}/{data.total} đúng
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPodium(false)}
                  className="rounded-xl bg-white/15 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/25"
                >
                  Quay lại biểu đồ câu cuối
                </button>
                <button
                  type="button"
                  disabled={closing}
                  onClick={onCloseRoom}
                  className="rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-black text-slate-950 shadow-lg hover:bg-emerald-400"
                >
                  Đóng phòng &amp; Lưu điểm chuyên cần cho cả lớp
                </button>
              </div>
            </div>
          ) : (
            /* STAGE 2: ACTIVE QUESTION OR REVEAL + PER-OPTION BAR CHART */
            <>
              {/* Question Status Header */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider text-sky-200">
                    Câu {data.index + 1} / {data.total}
                  </span>
                  {data.isDoubleNow && (
                    <span className="inline-flex animate-pulse items-center gap-1 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-black text-slate-950 shadow">
                      <Zap className="h-3.5 w-3.5 fill-slate-950" />
                      NHÂN ĐÔI ĐIỂM (x2)
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-bold text-white">
                    <Users className="h-3.5 w-3.5 text-emerald-400" />
                    <strong className="tabular-nums">{data.answers}</strong> / {data.seats} SV đã
                    trả lời ({answerRatio}%)
                  </span>
                </div>

                <KahootCountdown
                  key={`${room.id}-${data.index}-${data.left > 0 ? "run" : "end"}`}
                  left={data.left}
                  totalSec={data.timeSec || 30}
                  soundOn={soundOn}
                />
              </div>

              {/* Giant Projector Question Box */}
              <div className="rounded-2xl bg-white px-6 py-5 text-center text-slate-900 shadow-xl">
                <h3 className="text-xl font-extrabold leading-snug text-[#002B5C] sm:text-2xl">
                  {data.prompt}
                </h3>
              </div>

              {/* KAHOOT VERTICAL BAR CHART (When results revealed!) */}
              {data.results && (
                <div className="rounded-2xl border border-white/15 bg-slate-900/80 p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                      <BarChart3 className="h-4 w-4" />
                      Thống kê lựa chọn của cả lớp ({data.results.totalAnswers ?? data.answers} lượt
                      trả lời)
                    </span>
                    <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
                      ✓ Đúng: {data.results.correctCount ?? data.results.counts[data.results.key]} SV (
                      {data.answers > 0
                        ? Math.round(
                            ((data.results.correctCount ?? data.results.counts[data.results.key]) *
                              100) /
                              data.answers
                          )
                        : 0}
                      %)
                    </span>
                  </div>

                  <div className="grid h-44 grid-cols-4 items-end gap-4 pt-6">
                    {(data.options || []).map((_, i) => {
                      const tile = KAHOOT_TILES[i % 4];
                      const count = data.results!.counts[i] || 0;
                      const pct =
                        data.answers > 0 ? Math.round((count * 100) / data.answers) : 0;
                      const heightPct = Math.max(8, Math.round((count / maxBarCount) * 100));
                      const isCorrect = data.results!.key === i;
                      return (
                        <div key={i} className="flex h-full flex-col items-center justify-end">
                          <div className="mb-1.5 text-center">
                            {isCorrect && (
                              <span className="mb-1 inline-flex items-center gap-0.5 rounded-full bg-emerald-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                                ✓ ĐÚNG
                              </span>
                            )}
                            <p className="font-mono text-sm font-black text-white">
                              {count} <span className="text-xs font-semibold text-sky-200">({pct}%)</span>
                            </p>
                          </div>
                          <div
                            className={`w-full max-w-[96px] rounded-t-xl transition-all duration-700 ${
                              tile.bar
                            } ${isCorrect ? "ring-4 ring-amber-300" : "opacity-55"}`}
                            style={{ height: `${heightPct}%` }}
                          />
                          <div
                            className={`mt-2 flex w-full max-w-[96px] items-center justify-center gap-1 rounded-lg py-1 text-xs font-black text-white ${tile.bg}`}
                          >
                            <span>{tile.shape}</span>
                            <span>{tile.letter}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 4 ICONIC KAHOOT GEOMETRIC COLOR OPTIONS */}
              <div className="grid gap-3 sm:grid-cols-2">
                {(data.options || []).map((opt, i) => {
                  const tile = KAHOOT_TILES[i % 4];
                  const isCorrect = data.results?.key === i;
                  const dimmed = Boolean(data.results) && !isCorrect;
                  return (
                    <div
                      key={i}
                      className={`relative flex items-center gap-3.5 rounded-2xl bg-gradient-to-r p-4 font-bold text-white shadow-lg transition ${
                        tile.grad
                      } ${
                        isCorrect
                          ? "scale-[1.01] ring-4 ring-amber-300"
                          : dimmed
                            ? "opacity-45"
                            : ""
                      }`}
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-black/25 text-xl font-black">
                        {tile.shape}
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="mr-1.5 text-xs font-black uppercase opacity-80">
                          {tile.letter}.
                        </span>
                        <span className="text-sm leading-snug sm:text-base">{opt}</span>
                      </div>
                      {isCorrect && (
                        <CheckCircle2 className="h-7 w-7 shrink-0 text-amber-300" />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Legal Explanation + Optional Top 5 Leaderboard */}
              {data.results && (
                <div className="space-y-3">
                  {data.results.why && (
                    <div className="rounded-2xl border border-emerald-400/30 bg-emerald-950/60 px-5 py-3.5 text-sm text-emerald-100">
                      <strong className="text-emerald-300">⚖️ Căn cứ pháp lý:</strong>{" "}
                      {data.results.why}
                    </div>
                  )}

                  {/* TEAM LEADERBOARD (Shown automatically in Team Mode — safe to display on projector without individual PII!) */}
                  {isTeamRoom && teamBoard.length > 0 && (
                    <div className="rounded-2xl border border-emerald-400/35 bg-emerald-950/50 p-4">
                      <h4 className="mb-2.5 flex items-center justify-between gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                        <span className="inline-flex items-center gap-1.5">
                          <Swords className="h-4 w-4 text-amber-300" />
                          Bảng Xếp Hạng Các Tổ / Nhóm (Tính theo điểm trung bình/SV)
                        </span>
                        <span className="text-[11px] font-semibold text-sky-200">
                          {teamBoard.length} tổ tham gia
                        </span>
                      </h4>
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                        {teamBoard.slice(0, 10).map((t, tIdx) => (
                          <div
                            key={t.groupNumber}
                            className={`rounded-xl px-3 py-2.5 text-xs ${
                              tIdx === 0
                                ? "bg-amber-400 font-black text-slate-950 shadow-lg"
                                : "bg-slate-900/80 text-white"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-black">
                                {tIdx === 0 ? "🥇" : tIdx === 1 ? "🥈" : tIdx === 2 ? "🥉" : `#${tIdx + 1}`}{" "}
                                {t.label}
                              </span>
                              <span className="text-[10px] font-bold opacity-80">
                                {t.memberCount} SV
                              </span>
                            </div>
                            <p className="mt-1 font-mono text-sm font-black">
                              TB {t.avgKahootPts.toLocaleString("vi-VN")} đ
                            </p>
                            <p className="text-[10px] opacity-80">
                              Tổng {t.totalKahootPts.toLocaleString("vi-VN")}đ · Đúng {t.accuracyPct}%
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {showRankings && data.leaderboard && data.leaderboard.length > 0 && (
                    <div className="rounded-2xl border border-amber-400/30 bg-white/10 p-4">
                      <h4 className="mb-2.5 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                        <Trophy className="h-4 w-4" />
                        Bảng Xếp Hạng Tốc Độ &amp; Chuỗi Đúng (Top 5)
                      </h4>
                      <div className="grid gap-2 sm:grid-cols-5">
                        {data.leaderboard.slice(0, 5).map((entry, rIdx) => (
                          <div
                            key={entry.uid}
                            className={`rounded-xl px-3 py-2 text-xs ${
                              rIdx === 0
                                ? "bg-amber-400 font-black text-slate-950"
                                : "bg-slate-900/80 text-white"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span>#{rIdx + 1}</span>
                              {entry.streak >= 2 && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-orange-400">
                                  <Flame className="h-3 w-3" />
                                  {entry.streak}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 truncate font-bold">{entry.name}</p>
                            <p className="font-mono text-[11px] opacity-85">
                              {entry.kahootPts.toLocaleString("vi-VN")} đ
                              {entry.lastDelta > 0 ? ` (+${entry.lastDelta})` : ""}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Bottom Host Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                <div className="text-xs text-slate-300">
                  {data.left > 0
                    ? "Sinh viên đang trả lời trên điện thoại/máy tính..."
                    : isFinalQuestion
                      ? "Đã hoàn tất câu hỏi cuối cùng của phiên thi đấu!"
                      : "Sẵn sàng chuyển sang câu tiếp theo."}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {data.left > 0 ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void sync("reveal")}
                      className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-black text-slate-950 shadow-lg hover:bg-amber-300 disabled:opacity-50"
                    >
                      <BarChart3 className="h-4 w-4" />
                      Chốt đáp án sớm &amp; Xem thống kê
                    </button>
                  ) : !isFinalQuestion ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void sync("advance")}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#C8102E] to-amber-500 px-6 py-2.5 text-sm font-black text-white shadow-lg hover:brightness-110 disabled:opacity-50"
                    >
                      <Play className="h-4 w-4 fill-white" />
                      Mở câu tiếp theo ({data.index + 2}/{data.total})
                    </button>
                  ) : (
                    <>
                      {(isTeamRoom ? top3Teams.length > 0 : top3.length > 0) && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowRankings(true);
                            setShowPodium(true);
                            playGameSound("kahoot_podium", soundOn);
                          }}
                          className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-black text-slate-950 shadow-lg hover:bg-amber-300"
                        >
                          <Trophy className="h-4 w-4" />
                          {isTeamRoom ? "Công bố Bục Vinh Quang Top 3 Tổ" : "Công bố Bục Vinh Quang Top 3"}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={closing}
                        onClick={onCloseRoom}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-black text-slate-950 shadow-lg hover:bg-emerald-400"
                      >
                        Đóng phòng &amp; Lưu điểm
                      </button>
                    </>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

export default function LawRoom({
  classes,
  refresh,
}: {
  classes?: string[];
  refresh: () => void;
}) {
  const host = !!classes;
  const [synced, setSyncedMode] = useState(true);
  const [teamMode, setTeamMode] = useState(false);
  const [report, setReport] = useState<Report>({ rooms: [], topics: [], totals: [] });
  const [cohort, setClass] = useState("");
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);
  const [term, setTerm] = useState(String(new Date().getFullYear()) + "-1");
  const [slot, setSlot] = useState(3);
  const [deckMode, setDeckMode] = useState<"builtin" | "custom">("builtin");
  const [topic, setTopic] = useState(15);
  const [cents, setCents] = useState(10);
  const [timeSec, setTimeSec] = useState(30);
  const [doubleLast, setDoubleLast] = useState(true);

  // Quick Add New Class & Merge Large Cohort panels right inside Kahoot
  const [showAddClassBox, setShowAddClassBox] = useState(false);
  const [newClassInput, setNewClassInput] = useState("");
  const [showMergeCohortBox, setShowMergeCohortBox] = useState(false);
  const [mergeNameInput, setMergeNameInput] = useState("245311A");
  const [mergeSubList, setMergeSubList] = useState<string[]>([]);
  const [cohortNotice, setCohortNotice] = useState<string | null>(null);

  // Custom uploaded Kahoot question bank state
  const [customTitle, setCustomTitle] = useState("");
  const [customCards, setCustomCards] = useState<CustomQuestionDraft[]>([]);
  const [parsingFile, setParsingFile] = useState(false);

  // Student live state
  const [pin, setPin] = useState("");
  const [play, setPlay] = useState<Play | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [origin, setOrigin] = useState("");
  const [studentSoundOn, setStudentSoundOn] = useState(true);
  const lock = useRef(false);
  const lastFeedbackSoundKey = useRef("");

  // Solo mode variants
  const [pick, select] = useState<number | null>(null);
  const [removed, discard] = useState<number[]>([]);
  const [feedback, setFeedback] = useState(false);

  // Live polling for Student in Kahoot Synced mode (fast 1.8s sync for 400 concurrent students!)
  useEffect(() => {
    if (!play?.synced || !play.id) return;
    let stopped = false;
    let waiting = false;
    const timer = setInterval(async () => {
      if (stopped || waiting || document.hidden || lock.current) return;
      waiting = true;
      try {
        const fresh: Play = await call("pulse", { pin, id: play.id });
        if (!stopped && !lock.current) {
          setPlay((prev) =>
            prev?.id === fresh.id &&
            prev &&
            prev.index <= fresh.index &&
            !(prev.index === fresh.index && prev.selected !== undefined && fresh.selected === undefined)
              ? fresh
              : prev
          );
          if (fresh.feedback) {
            const k = `${fresh.id}:${fresh.index}`;
            if (lastFeedbackSoundKey.current !== k) {
              lastFeedbackSoundKey.current = k;
              playGameSound(
                fresh.feedback.correct ? "kahoot_correct" : "kahoot_wrong",
                studentSoundOn
              );
            }
          }
        }
      } catch (e) {
        if (!stopped && e instanceof Error && e.message === "Phòng đã kết thúc.") {
          setPlay(null);
          setReady(false);
          setError(e.message);
          refresh();
          void load().catch(() => {});
        }
      } finally {
        waiting = false;
      }
    }, 1800);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play?.synced, play?.id, pin, studentSoundOn]);

  const load = async () => {
    const fresh: Report = await call("report");
    setReport(fresh);
    if (host && fresh.cohortOptions && fresh.cohortOptions.length > 0) {
      setClass((prev) => {
        if (prev) return prev;
        const first = fresh.cohortOptions![0];
        setSelectedClasses(first.memberClasses);
        return first.name;
      });
    }
  };
  useEffect(() => {
    setOrigin(location.origin);
    void load().catch(() => setError("Không đọc được bảng điểm. Hãy thử cập nhật lại."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cohortOptions = useMemo<CohortOption[]>(() => {
    if (report.cohortOptions && report.cohortOptions.length > 0) {
      return report.cohortOptions;
    }
    return [...new Set([...(classes || []), ...report.rooms.map((r) => r.cohort)])]
      .filter((x) => x && x !== "all")
      .map((x) => ({ name: x, label: x, memberClasses: [x], studentCount: 0 }));
  }, [report.cohortOptions, classes, report.rooms]);

  const rawClassList = useMemo(() => {
    return Array.from(
      new Set([...(report.rawClasses || []), ...(classes || [])].filter((c) => c && c !== "all"))
    ).sort((a, b) => a.localeCompare(b, "vi"));
  }, [report.rawClasses, classes]);

  const handleSelectCohort = (nextCohort: string) => {
    setClass(nextCohort);
    const opt = cohortOptions.find((o) => o.name === nextCohort);
    if (opt) {
      setSelectedClasses(opt.memberClasses);
    } else if (nextCohort) {
      setSelectedClasses([nextCohort]);
    } else {
      setSelectedClasses([]);
    }
  };

  const handleQuickAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newClassInput.trim();
    if (!clean) return;
    setCohortNotice(null);
    setError("");
    const res = await fetch("/api/lecturer/classes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: clean, academicYear: "2026 - 2027", description: "Lớp học phần Pháp luật Đại cương" }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || "Không thể thêm lớp mới.");
      return;
    }
    setNewClassInput("");
    setShowAddClassBox(false);
    setCohortNotice(`Đã thêm lớp "${clean}"! Thầy có thể tick chọn lớp này vào Đấu trường hoặc gộp vào lớp lớn.`);
    setSelectedClasses((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    await load();
    refresh();
  };

  const handleSaveMergedCohort = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = mergeNameInput.trim();
    if (!cleanName || mergeSubList.length === 0) return;
    setCohortNotice(null);
    setError("");
    const res = await fetch("/api/groups", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "config",
        className: cleanName,
        groupCount: 10,
        locked: false,
        memberClasses: mergeSubList,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || "Không thể lưu lớp lớn gộp.");
      return;
    }
    setShowMergeCohortBox(false);
    setCohortNotice(d.message || `Đã gộp lớp lớn ${cleanName}!`);
    await load();
    setClass(cleanName);
    setSelectedClasses(mergeSubList);
  };

  const list = useMemo(
    () => report.rooms.filter((x) => x.cohort === cohort && x.term === term),
    [report.rooms, cohort, term]
  );
  const live = list.find((x) => !x.closed);
  const totals = report.totals.filter((x) => x.cohort === cohort && x.term === term);

  // Auto-suggest next unused slot when class/term changes
  useEffect(() => {
    if (!host || !cohort) return;
    const usedSlots = new Set(list.map((r) => r.slot));
    if (usedSlots.has(slot)) {
      for (let s = 1; s <= 99; s++) {
        if (!usedSlots.has(s)) {
          setSlot(s);
          break;
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cohort, term, list.length]);

  useEffect(() => {
    if (!live || !host) return;
    const timer = setInterval(() => {
      if (!document.hidden && !lock.current) void load().catch(() => {});
    }, 12000);
    return () => clearInterval(timer);
  }, [host, live?.id]);

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_KAHOOT_CSV], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Mau_CauHoi_Kahoot_CTUMP_10cau.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  };

  const handleUploadCustomDeck = async (file: File | null) => {
    if (!file) return;
    setParsingFile(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/exams/parse-questions", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok || !Array.isArray(data.questions) || data.questions.length === 0) {
        setError(data.error || "Không đọc được câu hỏi từ file. Vui lòng kiểm tra đúng định dạng mẫu.");
        return;
      }
      setCustomCards(data.questions.slice(0, 30));
      if (!customTitle.trim()) {
        setCustomTitle(file.name.replace(/\.(xlsx|csv)$/i, "").slice(0, 80));
      }
    } catch {
      setError("Không thể phân tích tệp câu hỏi. Vui lòng thử lại.");
    } finally {
      setParsingFile(false);
    }
  };

  async function backup() {
    try {
      const { detail } = await call("export", { cohort, term });
      const quote = (value: unknown) => {
        const s = String(value ?? "")
          .replace(/[\r\n]/g, " ")
          .replaceAll('"', '""');
        return '"' + (/^\s*[=+@-]/.test(s) ? "'" : "") + s + '"';
      };
      const csv = [
        "Học kỳ,Lớp,Buổi,Trò chơi,MSSV,Họ tên,Số đúng,Tổng câu,Điểm cộng,Thời gian UTC",
        ...detail.map((r: Record<string, unknown>) =>
          [r.term, r.cohort, r.slot, r.title, r.code, r.name, r.correct, r.total, r.points, r.saved]
            .map(quote)
            .join(",")
        ),
      ].join("\r\n");
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" })
      );
      link.download = `Diem-tro-choi-${cohort}-${term}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch {
      setError("Không xuất được bảng điểm. Hãy thử lại.");
    }
  }

  async function run(action: string, choice?: number) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      if (action === "join" || action === "answer") {
        const data: Play = await call(action, { pin, index: play?.index, choice });
        select(null);
        discard([]);
        setPlay(data);
        setFeedback(action === "answer");
        if (action === "answer" && !data.synced) {
          refresh();
          await load();
        }
      } else {
        if (action !== "report") {
          const isCustom = deckMode === "custom";
          await call(action, {
            synced,
            teamMode,
            selectedClasses: selectedClasses.length > 0 ? selectedClasses : undefined,
            cohort,
            term,
            slot,
            topic: isCustom ? -1 : topic,
            cents,
            timeSec: !isCustom && topic === 10 ? 75 : timeSec,
            doubleLast,
            customTitle: isCustom ? customTitle : undefined,
            customCards: isCustom ? customCards : undefined,
            id: live?.id,
          });
        }
        await load();
        if (action !== "report") refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Mất kết nối. Hãy vào lại bằng mã cũ.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const variant =
    play && play.topic >= 0
      ? [
          "fast",
          "pair",
          "vote",
          "eliminate",
          "evidence",
          "vote",
          "eliminate",
          "evidence",
          "pair",
          "vote",
          "film",
          "fast",
          "evidence",
          "eliminate",
          "vote",
        ][play.topic] || "fast"
      : "fast";

  const groups = [...new Set(report.rooms.map((r) => `${r.term} · ${r.cohort}`))];
  const questionCountPreview =
    deckMode === "custom" ? customCards.length : report.topicCounts?.[topic] || 3;

  return (
    <section className="mb-6 overflow-hidden rounded-3xl border-2 border-[#004389]/20 bg-white text-slate-900 shadow-lg">
      {/* Header Banner */}
      <header className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#00224A] via-[#004389] to-[#C8102E] p-5 text-white">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 shadow-inner backdrop-blur-sm">
            <Zap className="h-6 w-6 fill-amber-300 text-amber-300" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-sky-200">
              PHÁP LUẬT ĐẠI CƯƠNG · TRÒ CHƠI HỌC TẬP CẢ LỚP
            </p>
            <h2 className="text-xl font-extrabold sm:text-2xl">
              Đấu Trường Kahoot &amp; Phòng Ôn Tập Theo Buổi
            </h2>
          </div>
        </div>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20 disabled:opacity-50"
          disabled={busy}
          onClick={() => run("report")}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
          Cập nhật điểm
        </button>
      </header>

      <div className="space-y-5 p-4 sm:p-6">
        {error && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-800">
            {error}
          </p>
        )}

        {host ? (
          <>
            {/* Class / Large Cohort Selector + Multi-Class Selection + Add/Merge Controls */}
            <div className="space-y-3 rounded-2xl border border-blue-100 bg-blue-50/40 p-4">
              <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
                <label className="text-xs font-bold uppercase tracking-wide text-slate-600 sm:col-span-6">
                  Lớp học phần / Lớp lớn tổ chức
                  <select
                    className={field}
                    value={cohort}
                    onChange={(e) => handleSelectCohort(e.target.value)}
                  >
                    <option value="">— Chọn lớp lớn / lớp học —</option>
                    {cohortOptions.map((opt) => (
                      <option key={opt.name} value={opt.name}>
                        {opt.label}
                        {opt.studentCount > 0 ? ` · ${opt.studentCount} SV` : ""}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-xs font-bold uppercase tracking-wide text-slate-600 sm:col-span-2">
                  Học kỳ
                  <input
                    className={field}
                    value={term}
                    onChange={(e) => setTerm(e.target.value)}
                    placeholder="2026-1"
                    list="law-terms"
                  />
                  <datalist id="law-terms">
                    {[...new Set(report.rooms.map((r) => r.term))].map((x) => (
                      <option key={x} value={x} />
                    ))}
                  </datalist>
                </label>

                <div className="flex flex-wrap gap-2 sm:col-span-4 sm:justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddClassBox((v) => !v);
                      setShowMergeCohortBox(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-[#004389] hover:bg-blue-50"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                    Thêm lớp
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMergeNameInput(cohort || "245311A");
                      setMergeSubList(selectedClasses.length > 0 ? selectedClasses : rawClassList);
                      setShowMergeCohortBox((v) => !v);
                      setShowAddClassBox(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#004389] px-3 py-2.5 text-xs font-bold text-white hover:bg-blue-900"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    Gộp lớp lớn
                  </button>
                </div>
              </div>

              {/* Multi-Class Checkboxes for This Kahoot Room */}
              {!live && rawClassList.length > 0 && (
                <div className="border-t border-blue-100/80 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#004389]">
                      Các lớp nhỏ được phép vào phòng này ({selectedClasses.length} lớp đang chọn):
                    </span>
                    <div className="flex gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setSelectedClasses(rawClassList)}
                        className="font-bold text-[#004389] hover:underline"
                      >
                        Chọn tất cả
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={() => {
                          const opt = cohortOptions.find((o) => o.name === cohort);
                          setSelectedClasses(opt ? opt.memberClasses : []);
                        }}
                        className="font-bold text-slate-500 hover:underline"
                      >
                        Theo lớp lớn
                      </button>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {rawClassList.map((sub) => {
                      const checked = selectedClasses.includes(sub);
                      return (
                        <label
                          key={sub}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                            checked
                              ? "border-[#004389] bg-[#004389] text-white shadow-sm"
                              : "border-slate-200 bg-white text-slate-600 hover:border-blue-300"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setSelectedClasses((prev) =>
                                e.target.checked ? [...prev, sub] : prev.filter((x) => x !== sub)
                              );
                            }}
                            className="accent-amber-400"
                          />
                          {sub}
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quick Add New Class Inline Box */}
              {showAddClassBox && (
                <form
                  onSubmit={handleQuickAddClass}
                  className="flex flex-wrap items-end gap-2.5 rounded-xl border border-blue-200 bg-white p-3"
                >
                  <label className="min-w-[200px] flex-1 text-xs font-bold text-slate-700">
                    Tên lớp mới cần thêm (VD: YK51-A, Dược K53...)
                    <input
                      type="text"
                      required
                      value={newClassInput}
                      onChange={(e) => setNewClassInput(e.target.value)}
                      placeholder="Nhập tên lớp mới..."
                      className={field}
                    />
                  </label>
                  <button type="submit" className="btn-primary py-2.5 text-xs">
                    <Plus className="h-3.5 w-3.5" />
                    Lưu lớp mới
                  </button>
                </form>
              )}

              {/* Quick Merge Cohort Inline Box */}
              {showMergeCohortBox && (
                <form
                  onSubmit={handleSaveMergedCohort}
                  className="space-y-3 rounded-xl border border-blue-200 bg-white p-3.5"
                >
                  <p className="text-xs font-extrabold text-[#004389]">
                    Gộp nhiều lớp nhỏ thành 1 Lớp lớn (đồng bộ cho cả Đấu Trường Kahoot &amp; Chia
                    Nhóm học tập):
                  </p>
                  <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
                    <label className="text-xs font-bold text-slate-700 sm:col-span-4">
                      Mã / Tên lớp lớn
                      <input
                        type="text"
                        required
                        value={mergeNameInput}
                        onChange={(e) => setMergeNameInput(e.target.value)}
                        placeholder="VD: 245311A"
                        className={field}
                      />
                    </label>
                    <div className="sm:col-span-6">
                      <span className="block text-xs font-bold text-slate-700">
                        Chọn các lớp nhỏ gộp vào lớp lớn
                      </span>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {rawClassList.map((sub) => {
                          const checked = mergeSubList.includes(sub);
                          return (
                            <label
                              key={sub}
                              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold ${
                                checked
                                  ? "border-[#004389] bg-blue-50 text-[#004389]"
                                  : "border-slate-200 bg-slate-50 text-slate-600"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setMergeSubList((prev) =>
                                    e.target.checked
                                      ? [...prev, sub]
                                      : prev.filter((x) => x !== sub)
                                  )
                                }
                                className="accent-[#004389]"
                              />
                              {sub}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        disabled={!mergeNameInput.trim() || mergeSubList.length === 0}
                        className="btn-primary w-full py-2.5 text-xs"
                      >
                        Lưu lớp lớn
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {cohortNotice && (
                <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
                  ✓ {cohortNotice}
                </p>
              )}
            </div>

            {/* ACTIVE LIVE ROOM VIEW */}
            {live ? (
              live.synced ? (
                <KahootProjectorBoard
                  key={live.id}
                  room={live}
                  origin={origin}
                  closing={busy}
                  onRefreshParent={refresh}
                  onCloseRoom={() => {
                    if (confirm("Đóng phòng Đấu trường này và giữ toàn bộ điểm chuyên cần đã ghi?")) {
                      void run("close");
                    }
                  }}
                />
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-6 rounded-2xl border border-blue-200 bg-blue-50/70 p-5">
                  <QRCodeSVG
                    value={`${origin}/#phong-hoc`}
                    size={200}
                    marginSize={4}
                    level="M"
                    title="Quét để mở trang nhập mã"
                  />
                  <div>
                    <h3 className="text-lg font-extrabold text-[#004389]">
                      Buổi {live.slot} · {live.title}
                    </h3>
                    <p className="text-sm text-slate-600">
                      Quét mã QR, đăng nhập và nhập mã 8 chữ số
                    </p>
                    <p className="my-3 font-mono text-4xl font-black tracking-widest text-[#004389] sm:text-5xl">
                      {live.pin}
                    </p>
                    <p className="text-xs font-semibold text-slate-600">
                      {live.participants} sinh viên đã trả lời · Tự đóng lúc{" "}
                      {new Date(live.expires).toLocaleTimeString("vi-VN")}
                    </p>
                    <button
                      type="button"
                      disabled={busy}
                      className="btn-crimson mt-3"
                      onClick={() => {
                        if (confirm("Đóng phòng này và giữ điểm đã ghi?")) void run("close");
                      }}
                    >
                      Đóng phòng
                    </button>
                  </div>
                </div>
              )
            ) : list.some((x) => x.final) ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-bold text-emerald-800">
                ✓ Đã chốt điểm trò chơi học kỳ {term} cho lớp {cohort}.
              </div>
            ) : (
              /* CREATE NEW KAHOOT / LIVE ROOM PANEL */
              <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Chế độ tổ chức
                    <select
                      value={synced ? "live" : "solo"}
                      className={field}
                      onChange={(e) => setSyncedMode(e.target.value === "live")}
                    >
                      <option value="live">
                        🏆 Đấu trường Kahoot · Cả lớp trả lời cùng lúc
                      </option>
                      <option value="solo">📝 Tự làm theo tiến độ cá nhân</option>
                    </select>
                  </label>

                  <div>
                    <span className="block text-xs font-bold uppercase tracking-wide text-slate-600">
                      Hình thức xếp hạng
                    </span>
                    <div className="mt-1 grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setTeamMode(false)}
                        className={`inline-flex items-center justify-center gap-1 rounded-xl border px-2.5 py-2.5 text-xs font-extrabold transition ${
                          !teamMode
                            ? "border-[#004389] bg-[#004389] text-white shadow"
                            : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <User className="h-3.5 w-3.5" />
                        Cá nhân
                      </button>
                      <button
                        type="button"
                        onClick={() => setTeamMode(true)}
                        className={`inline-flex items-center justify-center gap-1 rounded-xl border px-2.5 py-2.5 text-xs font-extrabold transition ${
                          teamMode
                            ? "border-emerald-600 bg-emerald-600 text-white shadow"
                            : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <Swords className="h-3.5 w-3.5" />
                        Theo Tổ / Nhóm
                      </button>
                    </div>
                  </div>

                  <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Buổi học số (1–99)
                    <input
                      type="number"
                      min="1"
                      max="99"
                      className={field}
                      value={slot}
                      onChange={(e) => setSlot(Math.max(1, Number(e.target.value) || 1))}
                    />
                  </label>
                </div>

                {teamMode && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-900">
                    <strong>👥 Chế độ Thi đấu Theo Tổ / Nhóm đang bật:</strong> Điểm của các bạn
                    trong cùng Tổ/Nhóm (<code>Nhóm 1 → Nhóm 10</code> thuộc lớp lớn{" "}
                    <strong>{cohort || "245311A"}</strong>) sẽ tự động tổng hợp &amp; xếp hạng theo
                    điểm trung bình Tổ ngay trên màn hình chiếu, kèm nút cộng thưởng cho toàn bộ
                    thành viên Tổ Vô Địch!
                  </div>
                )}

                {/* Deck Source Switcher: 15 Built-in CTUMP Topics vs Custom Upload CSV/Excel */}
                <div className="space-y-3 rounded-2xl border border-blue-100 bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#004389]">
                      Nguồn bộ câu hỏi thi đấu
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setDeckMode("builtin")}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                          deckMode === "builtin"
                            ? "bg-[#004389] text-white shadow"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        📚 {report.topics.length || 16} Bộ đề CTUMP sẵn có
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeckMode("custom")}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                          deckMode === "custom"
                            ? "bg-[#C8102E] text-white shadow"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        📂 Tải bộ câu hỏi Kahoot riêng (.xlsx / .csv)
                      </button>
                    </div>
                  </div>

                  {deckMode === "builtin" ? (
                    <div className="space-y-2">
                      <label className="block text-xs font-bold text-slate-600">
                        Chọn chủ đề theo bài học
                        <select
                          className={field}
                          value={topic}
                          onChange={(e) => {
                            const nextTopic = +e.target.value;
                            setTopic(nextTopic);
                            if (nextTopic === 15 && !list.some((r) => r.slot === 3)) {
                              setSlot(3);
                            }
                          }}
                        >
                          {report.topics.map((x, i) => {
                            const qCnt = report.topicCounts?.[i] || 3;
                            return (
                              <option value={i} key={i} disabled={list.some((r) => r.topic === i)}>
                                {i + 1}. {x} [{qCnt} câu]{" "}
                                {list.some((r) => r.topic === i) ? "(Đã dùng)" : ""}
                              </option>
                            );
                          })}
                        </select>
                      </label>
                      {topic === 15 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900">
                          <span>
                            ✨ <strong>Đề xuất Buổi 3:</strong> Bộ <strong>20 câu hỏi</strong>{" "}
                            Ôn tập tổng hợp Chương 1 (Lý luận chung về Nhà nước &amp; Pháp luật · TS.
                            Nguyễn Phước Tài), tự động xáo trộn thứ tự A/B/C/D!
                          </span>
                          {slot !== 3 && !list.some((r) => r.slot === 3) && (
                            <button
                              type="button"
                              onClick={() => setSlot(3)}
                              className="rounded-lg bg-[#004389] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-blue-900"
                            >
                              Đặt về Buổi 3
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="text-xs font-bold text-slate-600">
                          Tên bộ câu hỏi Kahoot
                          <input
                            type="text"
                            value={customTitle}
                            onChange={(e) => setCustomTitle(e.target.value)}
                            placeholder="VD: Đấu trường Chương 2 - Luật Hiến pháp & Dân sự"
                            className={field}
                          />
                        </label>
                        <div>
                          <span className="block text-xs font-bold text-slate-600">
                            Tải file Excel (.xlsx) hoặc CSV (tối đa 30 câu)
                          </span>
                          <div className="mt-1 flex flex-wrap items-center gap-2">
                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#004389] px-3.5 py-2.5 text-xs font-bold text-white hover:bg-blue-900">
                              <Upload className="h-3.5 w-3.5" />
                              {parsingFile ? "Đang đọc file..." : "Chọn file .xlsx / .csv"}
                              <input
                                type="file"
                                accept=".xlsx,.csv"
                                className="hidden"
                                onChange={(e) =>
                                  void handleUploadCustomDeck(e.target.files?.[0] || null)
                                }
                              />
                            </label>
                            <button
                              type="button"
                              onClick={handleDownloadSampleCsv}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                            >
                              <Download className="h-3.5 w-3.5 text-[#004389]" />
                              File mẫu Kahoot (10 câu)
                            </button>
                          </div>
                        </div>
                      </div>

                      {customCards.length > 0 && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                          <p className="font-extrabold">
                            ✓ Đã nạp thành công {customCards.length} câu hỏi Kahoot!
                          </p>
                          <p className="mt-1 truncate text-emerald-800">
                            Câu 1: {customCards[0].prompt}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Kahoot Timing, Double Points & Attendance Bonus */}
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Thời gian mỗi câu
                    <select
                      className={field}
                      value={deckMode === "builtin" && topic === 10 ? 75 : timeSec}
                      disabled={!synced || (deckMode === "builtin" && topic === 10)}
                      onChange={(e) => setTimeSec(Number(e.target.value))}
                    >
                      <option value={15}>15 giây (Tốc độ cao)</option>
                      <option value={20}>20 giây (Nhanh)</option>
                      <option value={30}>30 giây (Chuẩn Kahoot)</option>
                      <option value={45}>45 giây (Tình huống dài)</option>
                      <option value={60}>60 giây (Phân tích sâu)</option>
                      {deckMode === "builtin" && topic === 10 && (
                        <option value={75}>75 giây (Video tình huống)</option>
                      )}
                    </select>
                  </label>

                  <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Điểm chuyên cần mỗi câu đúng
                    <select
                      className={field}
                      value={cents}
                      onChange={(e) => setCents(+e.target.value)}
                    >
                      {[1, 2, 5, 10, 20, 25, 50, 100].map((x) => (
                        <option key={x} value={x}>
                          +{fmt(x / 100)}đ · tối đa {fmt((x * Math.max(1, questionCountPreview)) / 100)}đ
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="flex items-end">
                    <label className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs font-bold text-amber-900">
                      <input
                        type="checkbox"
                        checked={doubleLast}
                        disabled={!synced}
                        onChange={(e) => setDoubleLast(e.target.checked)}
                        className="h-4 w-4 accent-[#C8102E]"
                      />
                      <span>⚡ Câu cuối nhân đôi điểm Kahoot (x2)</span>
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <p className="text-xs text-slate-500">
                    Phòng mở 120 phút · Cách ly tuyệt đối theo lớp · Điểm chuyên cần đồng bộ vào Bảng
                    điểm &amp; Google Sheet.
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      disabled={
                        !cohort ||
                        busy ||
                        list.some((r) => r.slot === slot) ||
                        (deckMode === "builtin"
                          ? !report.topics.length || list.some((r) => r.topic === topic)
                          : customCards.length === 0)
                      }
                      className="btn-crimson px-5 py-2.5 text-sm"
                      onClick={() => run("open")}
                    >
                      <Sparkles className="h-4 w-4" />
                      Mở Đấu Trường &amp; Tạo mã QR
                    </button>
                    {!!list.length && (
                      <button
                        type="button"
                        className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-bold text-red-800 hover:bg-red-100"
                        disabled={busy}
                        onClick={() => {
                          if (
                            confirm(
                              `Chốt điểm trò chơi cho ${cohort} kỳ ${term}? Sẽ không thể mở thêm buổi cho lớp trong kỳ này.`
                            )
                          ) {
                            void run("finish");
                          }
                        }}
                      >
                        Chốt điểm cuối môn
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {deckMode === "builtin" && topic === 10 && !live && <Film onDone={() => {}} />}

            {/* Past Sessions & Export */}
            {list.length > 0 && (
              <div className="space-y-1.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-700">
                <p className="font-extrabold uppercase tracking-wider text-[#004389]">
                  Các buổi đã tổ chức ({cohort} · {term})
                </p>
                {list.map((x) => (
                  <p key={x.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-1.5">
                    <span>
                      <strong>Buổi {x.slot}</strong> · {x.title}
                    </span>
                    <span className="font-semibold text-slate-500">
                      {x.participants} lượt tham gia · {x.closed ? "Đã đóng" : "🟢 Đang mở"}
                    </span>
                  </p>
                ))}
              </div>
            )}

            {!live && !!totals.length && (
              <div className="space-y-3">
                <button type="button" className="btn-primary text-xs" onClick={backup}>
                  <Download className="h-4 w-4" />
                  Xuất bảng điểm trò chơi từng buổi (.csv)
                </button>
                <div className="max-h-80 overflow-auto rounded-2xl border border-slate-200">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">MSSV</th>
                        <th className="px-4 py-2.5">Sinh viên</th>
                        <th className="px-4 py-2.5">Số buổi</th>
                        <th className="px-4 py-2.5">Điểm cộng</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {totals.map((x) => (
                        <tr key={x.uid}>
                          <td className="px-4 py-2 font-mono font-bold text-[#004389]">{x.code}</td>
                          <td className="px-4 py-2 font-semibold text-slate-800">{x.name}</td>
                          <td className="px-4 py-2">{x.sessions}</td>
                          <td className="px-4 py-2 font-extrabold text-emerald-700">
                            +{fmt(x.points)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        ) : (
          /* ======================== STUDENT VIEW ======================== */
          <>
            {/* Live Cohort Room Notification Banner */}
            {!play && report.activeCohortRooms && report.activeCohortRooms.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-emerald-300 bg-gradient-to-r from-emerald-50 via-teal-50 to-sky-50 p-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow">
                    <Zap className="h-5 w-5 fill-amber-300 text-amber-300" />
                  </span>
                  <div>
                    <p className="text-sm font-extrabold text-emerald-900">
                      🟢 Đấu trường Kahoot{" "}
                      {report.activeCohortRooms[0].cohort
                        ? `lớp ${report.activeCohortRooms[0].cohort} `
                        : "của lớp "}
                      đang mở!{" "}
                      {report.activeCohortRooms[0].teamMode && (
                        <span className="ml-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] text-white">
                          👥 Thi đấu Theo Tổ
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-emerald-800">
                      Buổi {report.activeCohortRooms[0].slot}:{" "}
                      <strong>{report.activeCohortRooms[0].title}</strong> — Hãy nhập mã 8 chữ số
                      trên màn hình giảng viên để tham gia cùng cả lớp.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {!play ? (
              <form
                className="flex flex-wrap items-end gap-3 rounded-2xl border border-blue-100 bg-blue-50/50 p-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run("join");
                }}
              >
                <label className="min-w-[220px] flex-1 text-xs font-bold uppercase tracking-wide text-[#004389]">
                  Mã phòng QR / Kahoot (8 chữ số trên màn hình giảng viên)
                  <input
                    className={`${field} font-mono text-2xl font-black tracking-[0.2em] text-[#004389]`}
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="00000000"
                    value={pin}
                    maxLength={8}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                  />
                </label>
                <button
                  type="submit"
                  className="btn-crimson px-6 py-3 text-sm"
                  disabled={busy || pin.length !== 8}
                >
                  <Play className="h-4 w-4 fill-white" />
                  Vào Đấu Trường
                </button>
              </form>
            ) : play.synced ? (
              /* STUDENT KAHOOT CONTROLLER */
              <article className="overflow-hidden rounded-3xl border-2 border-[#004389]/25 bg-slate-950 text-white shadow-xl">
                {/* Student Controller HUD */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-[#002B5C] via-[#004389] to-[#C8102E] px-5 py-3.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-sky-200">
                        Đấu Trường Kahoot · +{fmt(play.points)}đ chuyên cần
                      </p>
                      {play.teamMode && (
                        <span className="rounded-full bg-emerald-400/25 px-2 py-0.5 text-[10px] font-extrabold text-emerald-200">
                          {play.myGroupNumber ? `👥 Tổ / Nhóm ${play.myGroupNumber}` : "👥 Chế độ Theo Tổ"}
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-extrabold">{play.title}</h3>
                  </div>

                  <div className="flex items-center gap-2">
                    {(play.kahootTotal ?? 0) > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-xl bg-amber-400 px-3 py-1 font-mono text-xs font-black text-slate-950">
                        <Trophy className="h-3.5 w-3.5" />
                        {(play.kahootTotal || 0).toLocaleString("vi-VN")} đ
                      </span>
                    )}
                    {(play.streak ?? 0) >= 2 && (
                      <span className="inline-flex items-center gap-1 rounded-xl bg-orange-500 px-2.5 py-1 text-xs font-black text-white">
                        <Flame className="h-3.5 w-3.5" />
                        Chuỗi {play.streak}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setStudentSoundOn((v) => !v)}
                      className="rounded-lg bg-white/15 p-1.5 text-white hover:bg-white/25"
                      title={studentSoundOn ? "Tắt âm thanh" : "Bật âm thanh"}
                    >
                      {studentSoundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-4 p-5">
                  {play.topic === 10 && <Film onDone={() => setReady(true)} />}

                  {play.index < 0 ? (
                    <div className="rounded-2xl border border-white/15 bg-white/5 px-5 py-10 text-center">
                      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                        <CheckCircle2 className="h-9 w-9" />
                      </div>
                      <h4 className="mt-4 text-xl font-black text-white">
                        Bạn đã vào Đấu Trường Kahoot!
                      </h4>
                      <p className="mt-2 text-sm text-sky-200">
                        Hãy nhìn lên màn hình máy chiếu — câu hỏi sẽ tự bật lên ngay khi giảng viên
                        bấm <strong>Bắt đầu</strong>.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded-lg bg-white/15 px-3 py-1 text-xs font-extrabold text-sky-200">
                            Câu {play.index + 1} / {play.total}
                          </span>
                          {play.isDoubleNow && (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-xs font-black text-slate-950">
                              <Zap className="h-3 w-3 fill-slate-950" />
                              x2 ĐIỂM
                            </span>
                          )}
                        </div>
                        <KahootCountdown
                          key={`${play.id}-${play.index}-${(play.left || 0) > 0 ? "run" : "end"}`}
                          left={play.left || 0}
                          totalSec={play.timeSec || 30}
                          soundOn={studentSoundOn}
                        />
                      </div>

                      <div className="rounded-2xl bg-white p-4 text-slate-900 shadow">
                        <p className="text-base font-extrabold leading-snug text-[#002B5C]">
                          {play.question?.prompt}
                        </p>
                      </div>

                      {/* 2x2 Tactile Kahoot Colored Pads */}
                      <div className="grid gap-3 sm:grid-cols-2">
                        {play.question?.options.map((x, i) => {
                          const tile = KAHOOT_TILES[i % 4];
                          const isSelected = play.selected === i;
                          const isCorrectKey = play.feedback && play.feedback.key === i;
                          const dimmed =
                            (play.selected !== undefined && !isSelected && !isCorrectKey) ||
                            (Boolean(play.feedback) && !isCorrectKey);
                          return (
                            <button
                              key={i}
                              type="button"
                              disabled={
                                busy ||
                                !play.left ||
                                play.selected !== undefined ||
                                (play.topic === 10 && !ready)
                              }
                              onClick={() => void run("answer", i)}
                              className={`flex items-center gap-3 rounded-2xl bg-gradient-to-r p-4 text-left font-bold text-white shadow-lg transition active:scale-[0.98] disabled:cursor-not-allowed ${
                                tile.grad
                              } ${
                                isCorrectKey
                                  ? "ring-4 ring-amber-300"
                                  : isSelected
                                    ? "ring-4 ring-white"
                                    : dimmed
                                      ? "opacity-45"
                                      : "hover:brightness-110"
                              }`}
                            >
                              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/25 text-lg font-black">
                                {tile.shape}
                              </span>
                              <span className="min-w-0 flex-1 text-sm leading-snug sm:text-base">
                                <strong className="mr-1">{tile.letter}.</strong> {x}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Personal Feedback + Class Mini Bar Breakdown */}
                      {play.feedback ? (
                        <div className="space-y-3">
                          <div
                            className={`rounded-2xl border p-4 ${
                              play.feedback.correct
                                ? "border-emerald-400/50 bg-emerald-600/25 text-emerald-100"
                                : "border-rose-400/50 bg-rose-600/25 text-rose-100"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-base font-black">
                                {play.selected === undefined
                                  ? "⏰ Hết giờ — bạn chưa chọn đáp án"
                                  : play.feedback.correct
                                    ? `🎉 CHÍNH XÁC! +${(play.feedback.kahootDelta || 0).toLocaleString("vi-VN")} điểm Kahoot`
                                    : "Chưa chính xác ở câu này"}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {play.teamMode && play.feedback.myTeamRank && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/30 px-3 py-1 text-xs font-extrabold text-emerald-200">
                                    <Swords className="h-3.5 w-3.5" />
                                    {play.myGroupNumber
                                      ? `Tổ ${play.myGroupNumber}`
                                      : "Tổ của bạn"}{" "}
                                    Hạng #{play.feedback.myTeamRank}/{play.feedback.totalTeams}
                                  </span>
                                )}
                                {play.feedback.rank && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-extrabold text-amber-300">
                                    <Award className="h-3.5 w-3.5" />
                                    Cá nhân #{play.feedback.rank}/{play.feedback.totalPlayers}
                                  </span>
                                )}
                              </div>
                            </div>
                            <p className="mt-1.5 text-sm">
                              <strong>Đáp án đúng:</strong> {play.feedback.answer}
                            </p>
                            {play.feedback.why && (
                              <p className="mt-1 text-xs opacity-90">
                                ⚖️ {play.feedback.why}
                              </p>
                            )}
                          </div>

                          {/* Mini Class Statistics Breakdown on Student Phone */}
                          {play.feedback.counts && (play.feedback.totalAnswers || 0) > 0 && (
                            <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
                              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-sky-200">
                                Thống kê cả lớp ({play.feedback.totalAnswers} lượt chọn)
                              </p>
                              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                                {play.feedback.counts.map((cnt, idx) => {
                                  const pct = Math.round(
                                    (cnt * 100) / Math.max(1, play.feedback!.totalAnswers || 1)
                                  );
                                  const tile = KAHOOT_TILES[idx % 4];
                                  return (
                                    <div
                                      key={idx}
                                      className={`rounded-xl px-2 py-2 ${tile.bg} ${
                                        play.feedback!.key === idx
                                          ? "ring-2 ring-amber-300"
                                          : "opacity-60"
                                      }`}
                                    >
                                      <p className="font-black">
                                        {tile.shape} {tile.letter}
                                      </p>
                                      <p className="font-mono text-[11px] font-bold">
                                        {cnt} ({pct}%)
                                      </p>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : play.selected !== undefined ? (
                        <div className="rounded-xl bg-white/10 px-4 py-3 text-center text-sm font-bold text-amber-300">
                          🔒 Đã khóa đáp án {KAHOOT_TILES[play.selected]?.letter}! Chờ cả lớp hoàn
                          tất để xem thống kê...
                        </div>
                      ) : play.topic === 10 && !ready ? (
                        <p className="text-center text-xs text-sky-200">
                          Xem tình huống phía trên để mở khóa các lựa chọn.
                        </p>
                      ) : (
                        <p className="text-center text-xs text-sky-200">
                          Chạm nhanh vào ô màu tương ứng để nhận thưởng tốc độ Kahoot!
                        </p>
                      )}
                    </>
                  )}

                  <div className="border-t border-white/10 pt-3">
                    <button
                      type="button"
                      className="text-xs font-semibold text-slate-300 underline hover:text-white"
                      disabled={busy}
                      onClick={() => {
                        setPlay(null);
                        setReady(false);
                        void run("report");
                      }}
                    >
                      Rời phòng · giữ nguyên điểm chuyên cần đã lưu
                    </button>
                  </div>
                </div>
              </article>
            ) : (
              /* SOLO SELF-PACED MODE (Preserved 100%) */
              <article className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-5">
                <div className="flex flex-wrap justify-between gap-2">
                  <h3 className="text-xl font-bold text-[#004389]">{play.title}</h3>
                  <strong className="rounded-xl bg-blue-50 px-3 py-1 text-sm text-[#004389]">
                    Đã lưu {play.index}/{play.total} · +{fmt(play.points)} điểm
                  </strong>
                </div>
                {play.topic === 10 && <Film onDone={() => setReady(true)} />}
                {feedback && play.feedback ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <b className={play.feedback.correct ? "text-emerald-700" : "text-[#C8102E]"}>
                      {play.feedback.correct ? "Chính xác" : "Chưa đúng"} · {play.feedback.answer}
                    </b>
                    <p className="my-3 text-sm text-slate-700">{play.feedback.why}</p>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => setFeedback(false)}
                    >
                      {play.question ? "Câu tiếp theo" : "Xem kết quả"}
                    </button>
                  </div>
                ) : play.question ? (
                  <>
                    <p className="text-lg font-semibold text-slate-900">
                      {play.index + 1}. {play.question.prompt}
                    </p>
                    {play.topic === 10 && !ready && (
                      <p className="text-xs text-slate-500">
                        Xem hết tình huống để mở các lựa chọn.
                      </p>
                    )}
                    {variant === "eliminate" && (
                      <p className="text-xs text-slate-600">
                        Loại từng phương án chưa phù hợp. Khi còn một phương án, xác nhận để ghi điểm.
                      </p>
                    )}
                    {variant === "vote" && (
                      <p className="text-xs text-slate-600">
                        Chọn một phương án rồi xác nhận lá phiếu. Bạn có thể đổi lựa chọn trước khi gửi.
                      </p>
                    )}
                    {variant === "evidence" && (
                      <p className="text-xs text-slate-600">
                        Chọn thẻ phù hợp. Kiểm tra lại trước khi gửi kết luận.
                      </p>
                    )}
                    {variant === "pair" && (
                      <p className="text-xs text-slate-600">
                        Ghép câu hỏi với thẻ trả lời bằng cách chọn thẻ, sau đó khóa cặp.
                      </p>
                    )}
                    <div className="grid gap-3 sm:grid-cols-2">
                      {play.question.options.map((x, i) => {
                        const tile = KAHOOT_TILES[i % 4];
                        return (
                          <button
                            key={i}
                            type="button"
                            aria-pressed={variant === "eliminate" ? removed.includes(i) : pick === i}
                            className={`${
                              removed.includes(i)
                                ? "opacity-40 line-through "
                                : pick === i
                                  ? "ring-4 ring-amber-400 "
                                  : ""
                            }flex items-center gap-3 rounded-2xl bg-gradient-to-r p-4 text-left font-semibold text-white disabled:opacity-50 ${
                              tile.grad
                            }`}
                            disabled={busy || (play.topic === 10 && !ready)}
                            onClick={() => {
                              if (variant === "eliminate") {
                                discard((old) =>
                                  old.includes(i)
                                    ? old.filter((n) => n !== i)
                                    : old.length < 3
                                      ? [...old, i]
                                      : old
                                );
                                return;
                              }
                              if (["vote", "pair", "evidence"].includes(variant)) {
                                select(i);
                                return;
                              }
                              void run("answer", i);
                            }}
                          >
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-black/25 font-black">
                              {tile.shape}
                            </span>
                            <span>
                              {tile.letter}. {x}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    {variant === "eliminate" && (
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={busy || removed.length !== 3}
                        onClick={() =>
                          run(
                            "answer",
                            [0, 1, 2, 3].find((i) => !removed.includes(i))
                          )
                        }
                      >
                        Xác nhận phương án còn lại
                      </button>
                    )}
                    {["vote", "pair", "evidence"].includes(variant) && (
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={busy || pick === null}
                        onClick={() => run("answer", pick ?? undefined)}
                      >
                        {variant === "vote"
                          ? "Gửi phiếu"
                          : variant === "pair"
                            ? "Khóa cặp"
                            : "Gửi kết luận"}
                      </button>
                    )}
                  </>
                ) : (
                  <strong className="block text-emerald-700">
                    ✓ Đã hoàn thành buổi học. Điểm chuyên cần đã được ghi nhận.
                  </strong>
                )}
                <button
                  type="button"
                  disabled={busy}
                  className="block text-xs font-semibold text-slate-500 underline"
                  onClick={() => {
                    setPlay(null);
                    setReady(false);
                    void run("report");
                  }}
                >
                  Rời phòng · giữ điểm đã lưu
                </button>
              </article>
            )}

            {/* Personal Student History */}
            {groups.map((g) => {
              const rs = report.rooms.filter((r) => `${r.term} · ${r.cohort}` === g);
              return (
                <div key={g} className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
                  <b className="text-[#004389]">
                    {g} · {rs[0].final ? "Tổng điểm trò chơi cuối môn" : "Điểm tích lũy"} +
                    {fmt(rs.reduce((s, x) => s + x.points, 0))}đ
                  </b>
                  <div className="mt-1.5 space-y-1 text-xs text-slate-600">
                    {rs.map((x) => (
                      <p key={x.id}>
                        Buổi {x.slot} · {x.title} · <strong>+{fmt(x.points)}đ</strong>
                      </p>
                    ))}
                  </div>
                </div>
              );
            })}
          </>
        )}
      </div>
    </section>
  );
}
