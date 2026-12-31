"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Award,
  BookOpen,
  CheckCircle2,
  Columns2,
  ExternalLink,
  Eye,
  Gamepad2,
  Layers,
  Maximize2,
  Minimize2,
  Monitor,
  Play,
  Plus,
  RefreshCw,
  Search,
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

interface LecturerTeamMember {
  id: string;
  name: string;
  mssv: string;
  cls: string;
  isLeader: boolean;
  online: boolean;
  bot: boolean;
}

interface LecturerTeamDetail {
  id: number;
  rank: number;
  name: string;
  charId: string | null;
  charName: string | null;
  charTitle: string | null;
  points: number;
  locked: number;
  wins: number;
  draws: number;
  losses: number;
  correct: number;
  answered: number;
  inMatch: boolean;
  onlineCount: number;
  members: LecturerTeamMember[];
}

interface LecturerMatchDetail {
  id: string;
  a: number;
  b: number;
  nameA: string;
  nameB: string;
  wager: number;
  status: string;
  phase: string;
  settled: boolean;
  idx: number;
  total: number;
  maxHp: number;
  hpA: number;
  hpB: number;
  scoreA: number;
  scoreB: number;
  focused: boolean;
  winnerName: string | null;
  resultReason: string | null;
  currentQuestionText: string | null;
}

interface LecturerRoomDetail {
  teams: LecturerTeamDetail[];
  matches: LecturerMatchDetail[];
  pendingChallenges: Array<{
    id: string;
    fromName: string;
    toName: string;
    wager: number;
    status: string;
  }>;
  recentNotes: Array<{ t: number; text: string }>;
}

interface PackPreviewQuestion {
  id: string;
  chapter: string;
  topic: string;
  level: string;
  text: string;
  options: string[];
  correct: string;
  explain: string;
  basis: string;
  law: string;
}

interface RoomSummary {
  roomCode: string;
  cohort: string;
  status: string;
  round: number;
  rounds: number;
  roundStatus: string;
  ended: boolean;
  paused?: boolean;
  focusMatchId?: string | null;
  mode?: string;
  answerMode?: string;
  course?: string;
  teamsCount: number;
  memberCount: number;
  activeMatches: number;
  questionCount: number;
  topTeams: TopTeamSummary[];
  updatedAt: string;
  expiresAt: string;
  lecturerDetail?: LecturerRoomDetail;
}

interface PackCatalogItem {
  id: string;
  name: string;
  shortName: string;
  description: string;
  badge: string;
  count: number;
}

interface SessionPresetItem {
  id: string;
  name: string;
  subtitle: string;
  cfg: {
    mode: string;
    answerMode: string;
    rounds: number;
    qPerMatch: number;
    skills: boolean;
    explainEach: boolean;
    shortAnim: boolean;
  };
  recommendedPack?: string;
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
}

const DEFAULT_PACKS: PackCatalogItem[] = [
  {
    id: "ctump_all",
    name: "Toàn học phần CTUMP 2026 (Chương 1–4)",
    shortName: "Toàn học phần (166 câu)",
    description: "166 câu chuẩn 15 bài giảng chính thức (Chương 1, 2, 3, 4).",
    badge: "Chuẩn CTUMP 2026",
    count: 166,
  },
  {
    id: "ctump_c1_c2",
    name: "Ôn tập Chương 1 & Chương 2 (Giữa kỳ)",
    shortName: "Ôn tập C1 & C2 (86 câu)",
    description: "86 câu Chương 1 và 5 ngành luật Chương 2.",
    badge: "Ôn tập C1–C2",
    count: 86,
  },
  {
    id: "ctump_c1",
    name: "Buổi chuyên đề Chương 1 — Nhà nước & Pháp luật",
    shortName: "Chương 1 (36 câu)",
    description: "Nguồn gốc Mác – Lênin, CQĐP 2 cấp, Luật VBQPPL 2025, QPPL, QHPL.",
    badge: "Chương 1",
    count: 36,
  },
  {
    id: "ctump_c2",
    name: "Buổi chuyên đề Chương 2 — 5 Ngành luật cơ bản",
    shortName: "Chương 2 (50 câu)",
    description: "Hiến pháp, Dân sự, Hình sự (BLHS 2026), HN&GĐ và Lao động.",
    badge: "Chương 2",
    count: 50,
  },
  {
    id: "ctump_c3",
    name: "Buổi chuyên đề Chương 3 — Phòng, chống Tham nhũng, Tiêu cực",
    shortName: "Chương 3 (32 câu)",
    description: "Luật PCTN 2018 & 132/2025, 12+3 hành vi, Klitgaard, y tế liêm chính.",
    badge: "Chương 3",
    count: 32,
  },
  {
    id: "ctump_c4",
    name: "Buổi chuyên đề Chương 4 — 5 Đạo luật Y Dược CTUMP",
    shortName: "Chương 4 Y Dược (48 câu)",
    description: "Luật KCB 2023, BHYT 51/2024, Hiến ghép mô tạng, Dược 44/2024, Đấu thầu 90/2025.",
    badge: "Chương 4 · Y Dược",
    count: 48,
  },
  {
    id: "ctump_medical",
    name: "Chuyên đề Lâm sàng, Y đức & Rủi ro Nghề nghiệp",
    shortName: "Tình huống Y tế (98 câu)",
    description: "Tình huống bệnh viện, nhà thuốc, phòng xét nghiệm xuyên suốt 4 chương.",
    badge: "Lâm sàng & Y đức",
    count: 98,
  },
];

const DEFAULT_PRESETS: SessionPresetItem[] = [
  {
    id: "classic_duel",
    name: "⚔️ Đối kháng Kinh điển (30 phút)",
    subtitle: "Thách đấu tự do · Thương lượng cược · Bật kỹ năng nhân vật",
    cfg: { mode: "free", answerMode: "leader", rounds: 3, qPerMatch: 6, skills: true, explainEach: true, shortAnim: false },
  },
  {
    id: "quick_warmup",
    name: "⚡ Khởi động Đầu giờ (15 phút)",
    subtitle: "Ghép cặp nhanh · Biểu quyết đa số · Hoạt ảnh gọn · Kiểm tra tự học",
    cfg: { mode: "battle", answerMode: "vote", rounds: 2, qPerMatch: 4, skills: false, explainEach: true, shortAnim: true },
  },
  {
    id: "hunt_champion",
    name: "👑 Săn Nhà Vô Địch (25 phút)",
    subtitle: "Các nhóm tranh quyền thách đấu đội hạng #1 · Kỹ năng chiến thuật",
    cfg: { mode: "champion", answerMode: "leader", rounds: 3, qPerMatch: 6, skills: true, explainEach: true, shortAnim: false },
  },
  {
    id: "justice_cup",
    name: "🏆 Tranh Cúp Công Lý (40 phút)",
    subtitle: "Vòng loại tính điểm → Bán kết & Chung kết loại trực tiếp",
    cfg: { mode: "cup", answerMode: "leader", rounds: 3, qPerMatch: 6, skills: true, explainEach: false, shortAnim: false },
  },
  {
    id: "team_rotation",
    name: "🤝 Liên Minh Luân Phiên (30 phút)",
    subtitle: "Hệ thống ghép cặp · Luân phiên từng sinh viên trả lời (100% SV tham gia)",
    cfg: { mode: "alliance", answerMode: "rotate", rounds: 3, qPerMatch: 6, skills: true, explainEach: true, shortAnim: false },
  },
  {
    id: "clinical_deep",
    name: "🩺 Chuyên đề Lâm sàng & Y đức (25 phút)",
    subtitle: "Tình huống bệnh viện · Biểu quyết nhóm · Giải thích điều luật chi tiết",
    cfg: { mode: "battle", answerMode: "vote", rounds: 2, qPerMatch: 6, skills: true, explainEach: true, shortAnim: false },
    recommendedPack: "ctump_medical",
  },
];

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
  const [lecturerSeat, setLecturerSeat] = useState<"split" | "screen" | "teacher">("split");
  const [fullscreen, setFullscreen] = useState(false);

  // Lecturer live monitor & pack question bank preview
  const [showLiveMonitor, setShowLiveMonitor] = useState(true);
  const [monitorTab, setMonitorTab] = useState<"teams" | "matches">("teams");
  const [quickBusy, setQuickBusy] = useState(false);
  const [showPackPreview, setShowPackPreview] = useState(false);
  const [packPreviewLoading, setPackPreviewLoading] = useState(false);
  const [packPreviewQuestions, setPackPreviewQuestions] = useState<PackPreviewQuestion[]>([]);
  const [packPreviewLoadedId, setPackPreviewLoadedId] = useState<string>("");
  const [packSearch, setPackSearch] = useState("");
  const [packLevelFilter, setPackLevelFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [packs, setPacks] = useState<PackCatalogItem[]>(DEFAULT_PACKS);
  const [presets, setPresets] = useState<SessionPresetItem[]>(DEFAULT_PRESETS);
  const [activeRoomCode, setActiveRoomCode] = useState<string>(
    initialRoomCode.trim().toUpperCase()
  );
  const [myProfile, setMyProfile] = useState<MyProfile | null>(null);
  const [manualCode, setManualCode] = useState(initialRoomCode.trim().toUpperCase());

  // Session preset & question pack builder (used for BOTH live room creation AND demo playtest!)
  const [selectedPresetId, setSelectedPresetId] = useState<string>("classic_duel");
  const [selectedPackId, setSelectedPackId] = useState<string>("ctump_all");
  const [cohorts, setCohorts] = useState<CohortOption[]>([]);
  const [selectedCohort, setSelectedCohort] = useState<string>("245311A");
  const [teamsCount, setTeamsCount] = useState<number>(10);
  const [roundsCount, setRoundsCount] = useState<number>(3);
  const [qPerMatch, setQPerMatch] = useState<number>(6);
  const [gameMode, setGameMode] = useState<string>("free");
  const [answerMode, setAnswerMode] = useState<string>("leader");
  const [skillsOn, setSkillsOn] = useState<boolean>(true);
  const [explainEach, setExplainEach] = useState<boolean>(true);
  const [shortAnim, setShortAnim] = useState<boolean>(false);
  const [creating, setCreating] = useState(false);

  // Award winning teams → Attendance + Google Sheet
  const [selectedAwardTeams, setSelectedAwardTeams] = useState<number[]>([]);
  const [awardBonus, setAwardBonus] = useState<number>(1.0);
  const [awarding, setAwarding] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const applyPreset = (preset: SessionPresetItem) => {
    setSelectedPresetId(preset.id);
    setGameMode(preset.cfg.mode);
    setAnswerMode(preset.cfg.answerMode);
    setRoundsCount(preset.cfg.rounds);
    setQPerMatch(preset.cfg.qPerMatch);
    setSkillsOn(preset.cfg.skills);
    setExplainEach(preset.cfg.explainEach);
    setShortAnim(preset.cfg.shortAnim);
    if (preset.recommendedPack) {
      setSelectedPackId(preset.recommendedPack);
    }
  };

  const fetchDiscovery = useCallback(async () => {
    try {
      const res = await fetch("/api/justice-arena", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const list: RoomSummary[] = data.rooms || [];
      setRooms(list);
      if (Array.isArray(data.packs) && data.packs.length > 0) setPacks(data.packs);
      if (Array.isArray(data.presets) && data.presets.length > 0) setPresets(data.presets);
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

  const selectedPack = useMemo(
    () => packs.find((p) => p.id === selectedPackId) || packs[0],
    [packs, selectedPackId]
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
          qPerMatch,
          mode: gameMode,
          answerMode,
          skills: skillsOn,
          explainEach,
          shortAnim,
          packId: selectedPackId,
          presetId: selectedPresetId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Không thể tạo phòng đấu trường." });
        return;
      }
      setActiveRoomCode(data.roomCode);
      setLecturerSeat("split");
      setViewMode("live");
      setNotice({
        type: "ok",
        text: `Đã mở phòng Đấu trường Công lý 3D mã ${data.roomCode} (${teamsCount} nhóm · ${selectedCohort} · ${selectedPack?.shortName}). Màn hình Sân 3D và Bảng điều khiển đang hiển thị song song bên dưới!`,
      });
      await fetchDiscovery();
    } catch {
      setNotice({ type: "err", text: "Lỗi kết nối khi tạo phòng mới." });
    } finally {
      setCreating(false);
    }
  };

  // Quick dispatch helper for Lecturer live monitor (Start Round, Auto-Pair, Focus 3D, Finish)
  const handleQuickDispatch = async (payload: Record<string, unknown>, okText: string) => {
    if (!activeRoomCode || role !== "lecturer") return;
    setQuickBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/justice-arena", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "dispatch",
          roomCode: activeRoomCode,
          seat: "teacher",
          payload,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setNotice({ type: "err", text: data.error || "Không thể thực hiện thao tác." });
      } else {
        setNotice({ type: "ok", text: okText });
        await fetchDiscovery();
      }
    } catch {
      setNotice({ type: "err", text: "Lỗi kết nối máy chủ phòng đấu." });
    } finally {
      setQuickBusy(false);
    }
  };

  // Load Lecturer preview of selected question pack
  const loadPackPreview = useCallback(async (packId: string) => {
    setPackPreviewLoading(true);
    try {
      const res = await fetch(
        `/api/justice-arena?packPreview=${encodeURIComponent(packId)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = await res.json();
        setPackPreviewQuestions(Array.isArray(data.questions) ? data.questions : []);
        setPackPreviewLoadedId(packId);
      }
    } finally {
      setPackPreviewLoading(false);
    }
  }, []);

  useEffect(() => {
    if (role === "lecturer" && showPackPreview && selectedPackId && selectedPackId !== packPreviewLoadedId) {
      void loadPackPreview(selectedPackId);
    }
  }, [role, showPackPreview, selectedPackId, packPreviewLoadedId, loadPackPreview]);

  const filteredPreviewQuestions = useMemo(() => {
    const q = packSearch.trim().toLowerCase();
    return packPreviewQuestions.filter((item) => {
      if (packLevelFilter && item.level !== packLevelFilter) return false;
      if (!q) return true;
      return (
        item.text.toLowerCase().includes(q) ||
        item.topic.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        item.law.toLowerCase().includes(q) ||
        item.options.some((o) => o.toLowerCase().includes(q))
      );
    });
  }, [packPreviewQuestions, packSearch, packLevelFilter]);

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

  const teacherIframeSrc = activeRoomCode
    ? `/games/dau-truong-cong-ly-3d/index.html?lms=live&seat=teacher&room=${encodeURIComponent(
        activeRoomCode
      )}`
    : "";

  const screenIframeSrc = activeRoomCode
    ? `/games/dau-truong-cong-ly-3d/index.html?lms=live&seat=screen&room=${encodeURIComponent(
        activeRoomCode
      )}`
    : "";

  const iframeSrc = useMemo(() => {
    if (viewMode === "demo") {
      return `/games/dau-truong-cong-ly-3d/index.html?lms=demo&pack=${encodeURIComponent(
        selectedPackId
      )}&preset=${encodeURIComponent(selectedPresetId)}`;
    }
    if (!activeRoomCode) return "";
    if (role === "lecturer") {
      return lecturerSeat === "teacher" ? teacherIframeSrc : screenIframeSrc;
    }
    return `/games/dau-truong-cong-ly-3d/index.html?lms=live&seat=student&room=${encodeURIComponent(
      activeRoomCode
    )}`;
  }, [
    viewMode,
    activeRoomCode,
    role,
    lecturerSeat,
    selectedPackId,
    selectedPresetId,
    teacherIframeSrc,
    screenIframeSrc,
  ]);

  const projectorTabUrl = screenIframeSrc;

  return (
    <div className="space-y-4">
      {/* HERO BANNER */}
      <div className="overflow-hidden rounded-3xl border border-amber-300/40 bg-gradient-to-r from-[#0F1E33] via-[#1B3355] to-[#7A1C28] p-5 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-extrabold text-amber-200 ring-1 ring-amber-300/40">
                <Swords className="h-3.5 w-3.5" />
                ĐẤU TRƯỜNG CÔNG LÝ 3D · CHUẨN GIÁO TRÌNH CTUMP 2026
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-blue-100">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                166 câu bám sát 15 bài giảng (Chương 1–4) · 6 kịch bản buổi đấu · 10 nhân vật 3D
              </span>
            </div>
            <h3 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              Đấu Trường Công Lý 3D — Đối Kháng Theo Nhóm &amp; Chuyên Đề Y Dược
            </h3>
            <p className="max-w-3xl text-xs text-blue-100/90 sm:text-sm">
              Chọn 1 trong 6 kịch bản buổi đấu (Khởi động 15p, Đối kháng, Săn Vô Địch, Tranh Cúp,
              Liên Minh Luân Phiên, Lâm sàng &amp; Y đức) và 7 bộ câu hỏi chuẩn 15 bài giảng CTUMP
              2026 (hoặc nạp thêm từ Excel/Word).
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

      {/* DEMO MODE PACK & PRESET BAR (for both Lecturer and Student when in Demo mode) */}
      {viewMode === "demo" && (
        <div className="card-surface space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#004389]">
              <BookOpen className="h-4 w-4 text-[#C8102E]" />
              Chọn chủ đề câu hỏi &amp; kịch bản chơi thử 3D (bám sát 15 bài giảng CTUMP 2026)
            </div>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900">
              Đang nạp: {selectedPack?.shortName}
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {packs.slice(0, 7).map((pk) => (
              <button
                key={pk.id}
                type="button"
                onClick={() => setSelectedPackId(pk.id)}
                className={`rounded-xl border p-2.5 text-left transition ${
                  selectedPackId === pk.id
                    ? "border-[#004389] bg-blue-50 ring-2 ring-[#004389]/20"
                    : "border-slate-200 bg-white hover:border-blue-200"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="rounded bg-[#004389]/10 px-1.5 py-0.5 text-[10px] font-extrabold text-[#004389]">
                    {pk.badge}
                  </span>
                  <span className="text-[10px] font-bold text-slate-500">{pk.count} câu</span>
                </div>
                <p className="mt-1 line-clamp-1 text-xs font-extrabold text-slate-800">{pk.name}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* LIVE CLASSROOM CONTROL BAR — LECTURER */}
      {role === "lecturer" && viewMode === "live" && (
        <div className="card-surface space-y-4 p-4 sm:p-5">
          {/* 1. 6 KỊCH BẢN BUỔI ĐẤU ĐA DẠNG (1-CLICK PRESETS) */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#004389]">
              <Layers className="h-4 w-4 text-[#C8102E]" />
              Bước 1 · Chọn Kịch Bản Buổi Đấu (6 hình thức thi đấu trên lớp)
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {presets.map((pr) => (
                <button
                  key={pr.id}
                  type="button"
                  onClick={() => applyPreset(pr)}
                  className={`rounded-2xl border p-3 text-left transition ${
                    selectedPresetId === pr.id
                      ? "border-[#C8102E] bg-red-50/70 shadow-sm ring-2 ring-[#C8102E]/20"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <p className="text-xs font-extrabold text-slate-900">{pr.name}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">{pr.subtitle}</p>
                </button>
              ))}
            </div>
          </div>

          {/* 2. CHỌN BỘ CÂU HỎI CHUẨN GIÁO TRÌNH CTUMP 2026 */}
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#004389]">
                <BookOpen className="h-4 w-4 text-[#C8102E]" />
                Bước 2 · Chọn Bộ Câu Hỏi Chuẩn Giáo Trình CTUMP 2026 (15 bài giảng)
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {selectedPack && (
                  <span className="text-xs font-bold text-slate-600">
                    {selectedPack.description}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setShowPackPreview((v) => !v)}
                  className={
                    showPackPreview
                      ? "inline-flex items-center gap-1.5 rounded-xl bg-[#004389] px-3 py-1.5 text-xs font-extrabold text-white"
                      : "inline-flex items-center gap-1.5 rounded-xl border border-[#004389]/30 bg-blue-50 px-3 py-1.5 text-xs font-extrabold text-[#004389] hover:bg-blue-100"
                  }
                >
                  <Eye className="h-3.5 w-3.5" />
                  {showPackPreview
                    ? "Ẩn danh sách câu hỏi"
                    : `Xem trước ${selectedPack?.count || 0} câu & đáp án`}
                </button>
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {packs.map((pk) => (
                <button
                  key={pk.id}
                  type="button"
                  onClick={() => setSelectedPackId(pk.id)}
                  className={`rounded-xl border p-2.5 text-left transition ${
                    selectedPackId === pk.id
                      ? "border-[#004389] bg-blue-50 ring-2 ring-[#004389]/20"
                      : "border-slate-200 bg-white hover:border-blue-200"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="rounded bg-[#004389]/10 px-1.5 py-0.5 text-[10px] font-extrabold text-[#004389]">
                      {pk.badge}
                    </span>
                    <span className="text-[11px] font-extrabold text-[#C8102E]">{pk.count} câu</span>
                  </div>
                  <p className="mt-1 line-clamp-1 text-xs font-extrabold text-slate-800">
                    {pk.shortName}
                  </p>
                </button>
              ))}
            </div>

            {showPackPreview && (
              <div className="mt-3 rounded-2xl border border-blue-200 bg-slate-50/90 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
                  <div>
                    <p className="text-xs font-extrabold text-[#004389]">
                      Ngân hàng câu hỏi gói: {selectedPack?.name} ({filteredPreviewQuestions.length}/
                      {packPreviewQuestions.length} câu)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Chỉ giảng viên nhìn thấy đáp án đúng, giải thích &amp; căn cứ pháp luật.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={packSearch}
                        onChange={(e) => setPackSearch(e.target.value)}
                        placeholder="Tìm câu hỏi, điều luật..."
                        className="w-52 rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2.5 text-xs"
                      />
                    </div>
                    <select
                      value={packLevelFilter}
                      onChange={(e) => setPackLevelFilter(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700"
                    >
                      <option value="">Tất cả mức độ</option>
                      <option value="NB">Nhận biết (NB)</option>
                      <option value="TH">Thông hiểu (TH)</option>
                      <option value="VD">Vận dụng (VD)</option>
                      <option value="VDC">Vận dụng cao (VDC)</option>
                    </select>
                  </div>
                </div>

                {packPreviewLoading ? (
                  <p className="py-6 text-center text-xs font-bold text-slate-500">
                    Đang tải ngân hàng câu hỏi chuẩn CTUMP 2026...
                  </p>
                ) : (
                  <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                    {filteredPreviewQuestions.map((q, idx) => (
                      <div
                        key={q.id || idx}
                        className="rounded-xl border border-slate-200 bg-white p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-blue-100 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-[#004389]">
                            #{idx + 1} · {q.id}
                          </span>
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-900">
                            {q.level}
                          </span>
                          {q.chapter && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                              Chương {q.chapter}
                            </span>
                          )}
                          {q.topic && (
                            <span className="text-[11px] font-semibold text-slate-500">
                              · {q.topic}
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 font-bold text-slate-900">{q.text}</p>
                        <div className="mt-1.5 grid gap-1 sm:grid-cols-2">
                          {q.options.map((opt, oi) => {
                            const letter = "ABCD"[oi] || String(oi + 1);
                            const isRight = q.correct === letter;
                            return (
                              <div
                                key={oi}
                                className={`rounded-lg border px-2 py-1 text-[11px] ${
                                  isRight
                                    ? "border-emerald-300 bg-emerald-50 font-extrabold text-emerald-900"
                                    : "border-slate-100 bg-slate-50 text-slate-600"
                                }`}
                              >
                                <span className="mr-1 font-extrabold">{letter}.</span>
                                {opt}
                              </div>
                            );
                          })}
                        </div>
                        {(q.explain || q.law) && (
                          <div className="mt-1.5 rounded-lg bg-blue-50/70 px-2.5 py-1.5 text-[11px] text-slate-700">
                            {q.explain && (
                              <div>
                                <b className="text-[#004389]">Giải thích:</b> {q.explain}
                              </div>
                            )}
                            {q.law && (
                              <div className="text-slate-500">
                                <b>Căn cứ:</b> {q.law}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. TÙY CHỈNH LỚP & TẠO PHÒNG */}
          <div className="flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-3">
            <div className="grid flex-1 gap-3 sm:grid-cols-3 lg:grid-cols-6">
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
                  Câu / trận
                </span>
                <input
                  type="number"
                  min={2}
                  max={12}
                  value={qPerMatch}
                  onChange={(e) =>
                    setQPerMatch(Math.max(2, Math.min(12, Number(e.target.value) || 6)))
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
                  <option value="alliance">Liên minh chủ đề</option>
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
                  <option value="leader">Trưởng nhóm chốt</option>
                  <option value="vote">Biểu quyết đa số</option>
                  <option value="rotate">Luân phiên từng SV</option>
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
              {creating ? "Đang tạo phòng..." : "Mở phòng Đấu trường 3D"}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-600">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={skillsOn}
                onChange={(e) => setSkillsOn(e.target.checked)}
                className="rounded border-slate-300"
              />
              Bật kỹ năng chiến thuật nhân vật
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={explainEach}
                onChange={(e) => setExplainEach(e.target.checked)}
                className="rounded border-slate-300"
              />
              Hiện giải thích &amp; điều luật sau mỗi câu
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={shortAnim}
                onChange={(e) => setShortAnim(e.target.checked)}
                className="rounded border-slate-300"
              />
              Hoạt ảnh nhanh (tiết kiệm thời gian)
            </label>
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
                        · {r.cohort} · {r.questionCount} câu · {r.memberCount} SV · Lượt {r.round}/
                        {r.rounds}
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
                    onClick={() => setLecturerSeat("split")}
                    className={
                      lecturerSeat === "split"
                        ? "btn-crimson py-1.5 text-xs"
                        : "btn-outline py-1.5 text-xs"
                    }
                  >
                    <Columns2 className="h-3.5 w-3.5" />
                    Song song (Sân 3D + Điều hành)
                  </button>
                  <button
                    type="button"
                    onClick={() => setLecturerSeat("screen")}
                    className={
                      lecturerSeat === "screen"
                        ? "btn-primary py-1.5 text-xs"
                        : "btn-outline py-1.5 text-xs"
                    }
                  >
                    <Monitor className="h-3.5 w-3.5" />
                    Chỉ Màn hình 3D
                  </button>
                  <button
                    type="button"
                    onClick={() => setLecturerSeat("teacher")}
                    className={
                      lecturerSeat === "teacher"
                        ? "btn-primary py-1.5 text-xs"
                        : "btn-outline py-1.5 text-xs"
                    }
                  >
                    Chỉ Bảng điều khiển GV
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

          {/* LIVE LECTURER MONITOR: ALL TEAMS, ONLINE MEMBERS & ACTIVE MATCHES */}
          {currentRoom?.lecturerDetail && (
            <div className="rounded-2xl border border-blue-200 bg-gradient-to-br from-slate-50 via-white to-blue-50/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#004389]">
                    <Eye className="h-4 w-4 text-[#C8102E]" />
                    Giám sát trực tiếp phòng {currentRoom.roomCode}
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                    {currentRoom.memberCount} SV đã vào · {currentRoom.activeMatches} trận đang đấu
                  </span>
                  <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-bold text-[#004389]">
                    Lượt {currentRoom.round}/{currentRoom.rounds}
                    {currentRoom.roundStatus === "open" ? " (Đang mở)" : ""}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {currentRoom.roundStatus !== "open" && !currentRoom.ended && (
                    <button
                      type="button"
                      disabled={quickBusy}
                      onClick={() =>
                        void handleQuickDispatch(
                          { type: "startRound" },
                          `Đã mở lượt ${currentRoom.round + 1} cho phòng ${currentRoom.roomCode}!`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <Play className="h-3 w-3" />
                      Bắt đầu lượt {currentRoom.round + 1}
                    </button>
                  )}
                  {currentRoom.roundStatus === "open" && (
                    <button
                      type="button"
                      disabled={quickBusy}
                      onClick={() =>
                        void handleQuickDispatch(
                          { type: "autoPair" },
                          "Đã tự động ghép cặp các nhóm còn sẵn sàng!"
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#004389] px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#003166] disabled:opacity-50"
                    >
                      <Swords className="h-3 w-3" />
                      Ghép cặp tự động
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setMonitorTab("teams")}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                      monitorTab === "teams"
                        ? "bg-[#004389] text-white"
                        : "border border-slate-200 bg-white text-slate-600"
                    }`}
                  >
                    Các nhóm ({currentRoom.lecturerDetail.teams.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMonitorTab("matches")}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                      monitorTab === "matches"
                        ? "bg-[#C8102E] text-white"
                        : "border border-slate-200 bg-white text-slate-600"
                    }`}
                  >
                    Trận đấu ({currentRoom.lecturerDetail.matches.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLiveMonitor((v) => !v)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-50"
                  >
                    {showLiveMonitor ? "Thu gọn" : "Mở rộng"}
                  </button>
                </div>
              </div>

              {showLiveMonitor && monitorTab === "teams" && (
                <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                  {currentRoom.lecturerDetail.teams.map((t) => (
                    <div
                      key={t.id}
                      className={`rounded-xl border p-2.5 text-xs ${
                        t.inMatch
                          ? "border-[#C8102E]/40 bg-red-50/40"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-extrabold text-slate-900">
                          #{t.rank} {t.name}
                        </span>
                        <span className="font-mono font-extrabold text-[#004389]">
                          {t.points.toLocaleString("vi-VN")}đ
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                        <span className="truncate">
                          {t.charName ? `🛡️ ${t.charName}` : "Chưa chọn NV 3D"}
                        </span>
                        <span className="shrink-0 font-bold">
                          {t.wins}T-{t.draws}H-{t.losses}B
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1 border-t border-slate-100 pt-1.5">
                        {t.members.length === 0 ? (
                          <span className="text-[10px] italic text-slate-400">
                            Chưa có SV vào phòng
                          </span>
                        ) : (
                          t.members.slice(0, 4).map((m) => (
                            <span
                              key={m.id}
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                m.isLeader
                                  ? "bg-amber-100 text-amber-900"
                                  : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  m.online ? "bg-emerald-500" : "bg-slate-300"
                                }`}
                              />
                              {m.name.split(" ").slice(-2).join(" ")}
                            </span>
                          ))
                        )}
                        {t.members.length > 4 && (
                          <span className="text-[10px] font-bold text-slate-500">
                            +{t.members.length - 4} SV
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {showLiveMonitor && monitorTab === "matches" && (
                <div className="mt-3 space-y-2">
                  {currentRoom.lecturerDetail.matches.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 bg-white p-4 text-center text-xs text-slate-500">
                      Chưa có trận đấu nào diễn ra trong phòng {currentRoom.roomCode}. Khi sinh viên
                      vào nhóm và thầy bấm <b>Bắt đầu lượt</b>, các trận đấu sẽ hiển thị trực tiếp
                      tại đây kèm nút <b>Chiếu lên 3D</b>.
                    </p>
                  ) : (
                    <div className="grid gap-2 md:grid-cols-2">
                      {currentRoom.lecturerDetail.matches.map((m) => {
                        const hpPctA = Math.max(0, Math.round((m.hpA / Math.max(1, m.maxHp)) * 100));
                        const hpPctB = Math.max(0, Math.round((m.hpB / Math.max(1, m.maxHp)) * 100));
                        return (
                          <div
                            key={m.id}
                            className={`rounded-xl border p-3 text-xs ${
                              m.focused
                                ? "border-amber-400 bg-amber-50/70 ring-1 ring-amber-300"
                                : "border-slate-200 bg-white"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-extrabold text-slate-900">
                                {m.nameA}{" "}
                                <span className="mx-1 rounded bg-[#004389] px-1.5 py-0.5 text-white">
                                  {m.scoreA} – {m.scoreB}
                                </span>{" "}
                                {m.nameB}
                              </span>
                              {!m.settled && (
                                <button
                                  type="button"
                                  disabled={quickBusy}
                                  onClick={() =>
                                    void handleQuickDispatch(
                                      { type: "focus", match: m.focused ? null : m.id },
                                      m.focused
                                        ? "Đã bỏ ghim trận trên màn hình 3D."
                                        : `Đang chiếu trận ${m.nameA} vs ${m.nameB} lên Sân 3D!`
                                    )
                                  }
                                  className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                                    m.focused
                                      ? "bg-amber-500 text-slate-950"
                                      : "bg-slate-800 text-white hover:bg-slate-700"
                                  }`}
                                >
                                  {m.focused ? "★ Đang chiếu 3D" : "Chiếu lên 3D"}
                                </button>
                              )}
                            </div>
                            <div className="mt-2 grid grid-cols-2 gap-2">
                              <div>
                                <div className="mb-0.5 flex justify-between text-[10px] font-bold text-rose-700">
                                  <span>{m.nameA}</span>
                                  <span>{m.hpA} HP</span>
                                </div>
                                <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                                  <div
                                    className="h-full bg-rose-500 transition-all"
                                    style={{ width: `${hpPctA}%` }}
                                  />
                                </div>
                              </div>
                              <div>
                                <div className="mb-0.5 flex justify-between text-[10px] font-bold text-blue-700">
                                  <span>{m.nameB}</span>
                                  <span>{m.hpB} HP</span>
                                </div>
                                <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                                  <div
                                    className="h-full bg-blue-600 transition-all"
                                    style={{ width: `${hpPctB}%` }}
                                  />
                                </div>
                              </div>
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500">
                              <span>
                                Cược {m.wager}đ · Câu {Math.min(m.idx + 1, m.total)}/{m.total}
                              </span>
                              <span>
                                {m.winnerName
                                  ? `🏆 Thắng: ${m.winnerName}`
                                  : m.settled
                                    ? m.resultReason || "Hòa"
                                    : "Đang thi đấu"}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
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
                  : 'Khi giảng viên mở phòng trên lớp, phòng sẽ tự hiện tại đây — hoặc bấm "Bản Chơi Thử 3D" ở trên để tự luyện ngay theo từng chương!'}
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
                  Mã phòng {r.roomCode} · {r.cohort} · {r.questionCount} câu · {r.memberCount} SV ·
                  Lượt {r.round}/{r.rounds}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* EMBEDDED 3D ARENA IFRAME(S) */}
      {iframeSrc ? (
        <div
          className={
            fullscreen
              ? "fixed inset-0 z-50 flex flex-col bg-[#0b1322] p-2 sm:p-3"
              : "overflow-hidden rounded-3xl border-2 border-[#004389]/20 bg-[#0b1322] shadow-xl"
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#122036] px-4 py-2 text-xs text-amber-100">
            <div className="flex items-center gap-2 font-bold">
              <Swords className="h-4 w-4 text-amber-400" />
              <span>
                {viewMode === "demo"
                  ? `Đấu trường Công lý 3D — Chơi thử tại chỗ (${selectedPack?.shortName})`
                  : `Đấu trường Công lý 3D — Phòng trực tuyến ${activeRoomCode} (${
                      role === "lecturer"
                        ? lecturerSeat === "split"
                          ? "Song song: Sân Đấu 3D + Bảng Điều Khiển GV"
                          : lecturerSeat === "screen"
                            ? "Màn hình Máy chiếu 3D"
                            : "Bảng điều khiển Giảng viên"
                        : "Thiết bị Sinh viên"
                    })`}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {viewMode === "live" && role === "lecturer" && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setLecturerSeat((cur) =>
                        cur === "split" ? "screen" : cur === "screen" ? "teacher" : "split"
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-white/20"
                  >
                    <Columns2 className="h-3.5 w-3.5" />
                    {lecturerSeat === "split"
                      ? "Phóng to Sân 3D"
                      : lecturerSeat === "screen"
                        ? "Chỉ Điều khiển"
                        : "Xem Song Song 3D"}
                  </button>
                  {projectorTabUrl && (
                    <a
                      href={projectorTabUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-400/20 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-400/30"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Tab Máy chiếu
                    </a>
                  )}
                </>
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

          {viewMode === "live" && role === "lecturer" && lecturerSeat === "split" ? (
            <div
              className={
                fullscreen
                  ? "grid flex-1 grid-cols-1 gap-2 bg-[#0b1322] xl:grid-cols-12"
                  : "grid grid-cols-1 gap-0 bg-[#0b1322] xl:grid-cols-12"
              }
            >
              <div className="flex flex-col border-b border-white/10 xl:col-span-7 xl:border-b-0 xl:border-r">
                <div className="flex items-center justify-between bg-[#162844] px-3 py-1.5 text-[11px] font-bold text-amber-200">
                  <span>🏟️ Sân Đấu 3D Trực Tiếp (Góc nhìn Máy chiếu)</span>
                  <span className="text-[10px] text-blue-200/80">
                    Tự động cập nhật theo thời gian thực
                  </span>
                </div>
                <iframe
                  key={`split-screen-${screenIframeSrc}`}
                  src={screenIframeSrc}
                  title="Đấu trường Công lý 3D — Màn hình 3D"
                  className={
                    fullscreen
                      ? "w-full flex-1 border-0 bg-[#0b1322]"
                      : "h-[68vh] min-h-[580px] w-full border-0 bg-[#0b1322]"
                  }
                  allow="fullscreen"
                />
              </div>
              <div className="flex flex-col xl:col-span-5">
                <div className="flex items-center justify-between bg-[#162844] px-3 py-1.5 text-[11px] font-bold text-blue-100">
                  <span>🎛️ Bảng Điều Khiển Giảng Viên</span>
                  <span className="text-[10px] text-blue-200/80">
                    Điều hành · Nhóm · Câu hỏi · Excel 7 trang
                  </span>
                </div>
                <iframe
                  key={`split-teacher-${teacherIframeSrc}`}
                  src={teacherIframeSrc}
                  title="Đấu trường Công lý 3D — Điều hành Giảng viên"
                  className={
                    fullscreen
                      ? "w-full flex-1 border-0 bg-[#0b1322]"
                      : "h-[68vh] min-h-[580px] w-full border-0 bg-[#0b1322]"
                  }
                  allow="fullscreen"
                />
              </div>
            </div>
          ) : (
            <iframe
              key={iframeSrc}
              src={iframeSrc}
              title="Đấu trường Công lý 3D"
              className={
                fullscreen
                  ? "w-full flex-1 border-0 bg-[#0b1322]"
                  : "h-[78vh] min-h-[640px] w-full border-0 bg-[#0b1322]"
              }
              allow="fullscreen"
            />
          )}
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
              ? 'Chọn Kịch bản buổi đấu & Bộ câu hỏi ở trên rồi bấm "Mở phòng Đấu trường 3D", hoặc chuyển sang Bản Chơi Thử 3D để thử trước.'
              : 'Khi giảng viên mở phòng trên lớp, phòng sẽ xuất hiện tại đây. Trong lúc chờ, bạn có thể bấm nút bên dưới để tự luyện trên Bản Chơi Thử 3D theo từng chương!'}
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
                Mở phòng Đấu trường 3D ngay ({selectedPack?.shortName})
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
