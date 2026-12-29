"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Clock,
  FileText,
  Filter,
  Gamepad2,
  HelpCircle,
  KeyRound,
  Lock,
  LogOut,
  MessageCircle,
  MessageSquarePlus,
  PlayCircle,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Swords,
  UserCircle2,
  Users,
} from "lucide-react";
import { BrandHeader } from "./BrandHeader";
import { DropdownMenuBar, type DropdownGroup } from "./DropdownMenuBar";
import { YouTubeInteractivePlayer, type BlindCheckpointHash } from "./YouTubeInteractivePlayer";
import { PptxLessonViewer } from "./PptxLessonViewer";
import {CourseVideo} from "./CourseVideo";
import LawRoom from "./LawRoom";
import { ClassroomGameStudent } from "./ClassroomGameStudent";
import { JusticeArena3DGame } from "./JusticeArena3DGame";
import { ReviewBankCh1Ch2 } from "./ReviewBankCh1Ch2";
import { ExamStudentRunner } from "./ExamStudentRunner";
import { ClassroomChatPanel } from "./ClassroomChatPanel";
import { StudentGroupPanel } from "./StudentGroupPanel";
import { GlowingCtumpLogo } from "./GlowingCtumpLogo";
import type {
  Attempt,
  Lesson,
  LessonProgress,
  PublicUser,
  Question,
  StudentQuestion,
} from "@/lib/types";

type EnrichedLesson = Lesson & {
  hasPptxDownload?: boolean;
  scheduleStatus?: "upcoming" | "open" | "expired";
  slideCount: number;
  questionCount: number;
  myProgress: LessonProgress | null;
};

type StudentView =
  | "lessons_all"
  | "lessons_youtube"
  | "lessons_pptx"
  | "classroom_games"
  | "justice_arena_3d"
  | "review_ch1_ch2"
  | "online_exam"
  | "student_groups"
  | "attendance"
  | "chat_online"
  | "qna_list"
  | "qna_new"
  | "account_password"
  | "account_privacy";

interface StudentPortalProps {
  user: PublicUser;
  onUserUpdated: (user: PublicUser) => void;
  onLogout: () => void;
}

export function StudentPortal({
  user,
  onUserUpdated,
  onLogout,
}: StudentPortalProps) {
  const [activeView, setActiveView] = useState<StudentView>("lessons_all");
  const [jaInitialRoom, setJaInitialRoom] = useState<string>("");
  useEffect(() => {
    const openRoom = () => {
      const params = new URLSearchParams(location.search);
      const jaRoom = (params.get("ja_room") || "").trim().toUpperCase();
      if (jaRoom || location.hash === "#dau-truong-3d") {
        if (jaRoom) setJaInitialRoom(jaRoom);
        setSelectedLessonId(null);
        setLessonDetail(null);
        setActiveView("justice_arena_3d");
        return;
      }
      if (location.hash === "#phong-hoc") {
        setSelectedLessonId(null);
        setLessonDetail(null);
        setActiveView("classroom_games");
      }
    };
    openRoom();
    window.addEventListener("hashchange", openRoom);
    return () => window.removeEventListener("hashchange", openRoom);
  }, []);
  const [lessons, setLessons] = useState<EnrichedLesson[]>([]);
  const [chapters, setChapters] = useState<string[]>([]);
  const [summary, setSummary] = useState({
    totalLessons: 0,
    completedLessons: 0,
    totalAttendanceScore: 0,
    totalPenalty: 0,
  });

  // Search & Filter states (collapsible filter menu!)
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "youtube" | "pptx">("all");
  const [chapterFilter, setChapterFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [filterPanelOpen, setFilterPanelOpen] = useState(false);

  // Active lesson study workspace
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [lessonDetail, setLessonDetail] = useState<{
    lesson: Lesson & { hasPptxDownload?: boolean };
    questions: Question[];
    checkpointHashes?: BlindCheckpointHash[];
    totalQuestionCount?: number;
    myAttempts: Attempt[];
    myProgress: LessonProgress | null;
  } | null>(null);
  const [loadingLesson, setLoadingLesson] = useState(false);
  const [lessonOpenError, setLessonOpenError] = useState<string | null>(null);

  // Private Q&A state
  const [qnaList, setQnaList] = useState<StudentQuestion[]>([]);
  const [qnaSearch, setQnaSearch] = useState("");
  const [qnaStatusFilter, setQnaStatusFilter] = useState("all");
  const [qnaSubject, setQnaSubject] = useState("");
  const [qnaContent, setQnaContent] = useState("");
  const [qnaLessonId, setQnaLessonId] = useState("");
  const [qnaNotice, setQnaNotice] = useState<string | null>(null);

  // Change password state
  const [currPw, setCurrPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwMsg, setPwMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [onlineCount, setOnlineCount] = useState<number>(1);

  // Presence heartbeat every 75s (skips hidden tabs to save DB load under 400 concurrent students)
  useEffect(() => {
    const ping = () => {
      if (document.hidden) return;
      fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ heartbeatOnly: true }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && typeof d.onlineCount === "number") setOnlineCount(d.onlineCount);
        })
        .catch(() => {});
    };
    ping();
    const timer = setInterval(ping, 75000);
    return () => clearInterval(timer);
  }, []);

  const fetchLessons = useCallback(async () => {
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set("search", searchQuery.trim());
    if (typeFilter !== "all") params.set("type", typeFilter);
    if (chapterFilter !== "all") params.set("chapter", chapterFilter);
    if (statusFilter !== "all") params.set("status", statusFilter);

    const res = await fetch(`/api/lessons?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setLessons(data.lessons || []);
      setChapters(data.chapters || []);
      if (data.summary) setSummary(data.summary);
    }
  }, [searchQuery, typeFilter, chapterFilter, statusFilter]);

  const fetchQna = useCallback(async () => {
    const params = new URLSearchParams();
    if (qnaSearch.trim()) params.set("search", qnaSearch.trim());
    if (qnaStatusFilter !== "all") params.set("status", qnaStatusFilter);
    const res = await fetch(`/api/qna?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setQnaList(data.items || []);
    }
  }, [qnaSearch, qnaStatusFilter]);

  useEffect(() => {
    void fetchLessons();
  }, [fetchLessons]);

  useEffect(() => {
    void fetchQna();
  }, [fetchQna]);

  const openLesson = async (id: string) => {
    setLessonOpenError(null);
    setSelectedLessonId(id);
    setLoadingLesson(true);
    try {
      const res = await fetch(`/api/lessons/${id}`);
      const data = await res.json();
      if (res.ok) {
        setLessonDetail(data);
      } else {
        setSelectedLessonId(null);
        setLessonDetail(null);
        setLessonOpenError(data.error || "Không thể mở bài giảng này lúc này.");
      }
    } finally {
      setLoadingLesson(false);
    }
  };

  const handleSubmitQna = async (e: React.FormEvent) => {
    e.preventDefault();
    setQnaNotice(null);
    const res = await fetch("/api/qna", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subject: qnaSubject,
        content: qnaContent,
        lessonId: qnaLessonId || null,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setQnaSubject("");
      setQnaContent("");
      setQnaLessonId("");
      setQnaNotice("Đã gửi câu hỏi riêng tư đến giảng viên thành công!");
      await fetchQna();
      setActiveView("qna_list");
    } else {
      setQnaNotice(data.error || "Không thể gửi câu hỏi.");
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    const res = await fetch("/api/auth/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        currentPassword: currPw,
        newPassword: newPw,
        confirmPassword: confirmPw,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setCurrPw("");
      setNewPw("");
      setConfirmPw("");
      setPwMsg({ type: "ok", text: data.message });
      if (data.user) onUserUpdated(data.user);
    } else {
      setPwMsg({ type: "err", text: data.error || "Không thể đổi mật khẩu." });
    }
  };

  const answeredQnaCount = useMemo(
    () => qnaList.filter((q) => q.status === "answered").length,
    [qnaList]
  );

  // Dropdown Menu Bar Groups — mỗi chức năng chỉ hiện khi người dùng click menu sổ!
  const menuGroups: DropdownGroup[] = [
    {
      id: "study",
      label: "Học tập & Bài giảng",
      icon: <BookOpen className="h-4 w-4" />,
      items: [
        {
          id: "lessons_all",
          label: "Tất cả bài giảng & Video",
          description: "Xem toàn bộ học liệu tự học học phần Pháp luật Đại cương",
          icon: <BookOpen className="h-4 w-4" />,
          onSelect: () => {
            setSelectedLessonId(null);
            setTypeFilter("all");
            setActiveView("lessons_all");
          },
        },
        {
          id: "lessons_youtube",
          label: "Video YouTube tương tác",
          description: "Dừng đúng mốc thời gian, trả lời trong 5–10 giây",
          icon: <PlayCircle className="h-4 w-4" />,
          onSelect: () => {
            setSelectedLessonId(null);
            setTypeFilter("youtube");
            setActiveView("lessons_youtube");
          },
        },
        {
          id: "lessons_pptx",
          label: "Bài giảng Slide PPTX",
          description: "Đọc slide trực tuyến và làm câu hỏi điểm danh cuối bài",
          icon: <FileText className="h-4 w-4" />,
          onSelect: () => {
            setSelectedLessonId(null);
            setTypeFilter("pptx");
            setActiveView("lessons_pptx");
          },
        },
      ],
    },
    {
      id: "games_exams",
      label: "Trò chơi & Kiểm tra",
      icon: <Gamepad2 className="h-4 w-4" />,
      accent: "red",
      items: [
        {
          id: "classroom_games",
          label: "Đấu trường Kahoot & Trò chơi trên lớp",
          description: "Nhập mã PIN / quét QR trả lời cùng cả lớp kiểu Kahoot & tự luyện tình huống 3D",
          icon: <Gamepad2 className="h-4 w-4" />,
          onSelect: () => {
            setSelectedLessonId(null);
            setActiveView("classroom_games");
          },
        },
        {
          id: "justice_arena_3d",
          label: "Đấu trường Công lý 3D (Đối kháng nhóm)",
          description: "Vào phòng đối kháng 3D theo nhóm (166 câu chuẩn CTUMP 2026) hoặc chơi thử 9 nhóm mô phỏng",
          icon: <Swords className="h-4 w-4" />,
          onSelect: () => {
            setSelectedLessonId(null);
            setActiveView("justice_arena_3d");
          },
        },
        {
          id: "review_ch1_ch2",
          label: "Ôn tập 100 câu Chương 1 & 2 (TN + Điền từ)",
          description: "70 trắc nghiệm + 30 điền từ đúng giáo trình 2026, thi thử chấm điểm tự động",
          icon: <BookOpen className="h-4 w-4" />,
          onSelect: () => {
            setSelectedLessonId(null);
            setActiveView("review_ch1_ch2");
          },
        },
        {
          id: "online_exam",
          label: "Làm bài Kiểm tra tập trung",
          description: "Phòng thi khóa toàn màn hình, cảnh báo rời màn hình 1 phút",
          icon: <ClipboardCheck className="h-4 w-4" />,
          onSelect: () => {
            setSelectedLessonId(null);
            setActiveView("online_exam");
          },
        },
      ],
    },
    {
      id: "attendance",
      label: "Chuyên cần cá nhân",
      icon: <Award className="h-4 w-4" />,
      items: [
        {
          id: "attendance",
          label: "Bảng điểm chuyên cần của tôi",
          description: "Theo dõi điểm cộng, số câu đúng và điểm bị trừ (riêng tư)",
          icon: <Award className="h-4 w-4" />,
          onSelect: () => {
            setSelectedLessonId(null);
            setActiveView("attendance");
          },
        },
      ],
    },
    {
      id: "qna",
      label: "Chat & Hỏi đáp",
      icon: <MessageCircle className="h-4 w-4" />,
      accent: "red",
      badge: answeredQnaCount,
      items: [
        {
          id: "chat_online",
          label: "Phòng Chat & Sinh viên Online",
          description: `Trò chuyện lớp ${user.className} và xem bạn học đang trực tuyến`,
          icon: <MessageCircle className="h-4 w-4" />,
          badge: onlineCount,
          onSelect: () => {
            setSelectedLessonId(null);
            setActiveView("chat_online");
          },
        },
        {
          id: "qna_new",
          label: "Đặt câu hỏi riêng cho Giảng viên",
          description: "Gửi thắc mắc bài học trực tiếp đến giảng viên phụ trách",
          icon: <MessageSquarePlus className="h-4 w-4" />,
          onSelect: () => {
            setSelectedLessonId(null);
            setActiveView("qna_new");
          },
        },
        {
          id: "qna_list",
          label: "Câu hỏi & Phản hồi của tôi",
          description: "Theo dõi các câu hỏi đã gửi cho giảng viên",
          icon: <HelpCircle className="h-4 w-4" />,
          badge: answeredQnaCount,
          onSelect: () => {
            setSelectedLessonId(null);
            setActiveView("qna_list");
          },
        },
      ],
    },
    {
      id: "account",
      label: "Nhóm học & Tài khoản",
      icon: <UserCircle2 className="h-4 w-4" />,
      items: [
        {
          id: "student_groups",
          label: user.groupNumber
            ? `Nhóm học của tôi (Nhóm ${user.groupNumber}${user.isGroupLeader ? " · 👑" : ""})`
            : "Chọn Nhóm học tập & Đề xuất Nhóm trưởng",
          description: "Mỗi sinh viên chọn 1 nhóm trong lớp để thi đấu nhóm & bình chọn Nhóm trưởng",
          icon: <Users className="h-4 w-4" />,
          onSelect: () => {
            setSelectedLessonId(null);
            setActiveView("student_groups");
          },
        },
        {
          id: "account_password",
          label: "Đổi mật khẩu cá nhân",
          description: "Cập nhật mật khẩu mới được mã hóa hàm băm scrypt",
          icon: <KeyRound className="h-4 w-4" />,
          onSelect: () => {
            setSelectedLessonId(null);
            setActiveView("account_password");
          },
        },
        {
          id: "account_privacy",
          label: "Thông tin bảo mật & Riêng tư",
          description: "Xem cơ chế cách ly tài khoản và mã hóa hàm băm scrypt",
          icon: <ShieldCheck className="h-4 w-4" />,
          onSelect: () => {
            setSelectedLessonId(null);
            setActiveView("account_privacy");
          },
        },
        {
          id: "logout",
          label: "Đăng xuất an toàn",
          description: "Kết thúc phiên học tập hiện tại",
          icon: <LogOut className="h-4 w-4" />,
          danger: true,
          onSelect: onLogout,
        },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <BrandHeader
        user={user}
        onlineCount={onlineCount}
        onOpenChat={() => {
          setSelectedLessonId(null);
          setActiveView("chat_online");
        }}
        rightSlot={
          <button
            type="button"
            onClick={onLogout}
            className="btn-outline px-3 py-2 text-xs sm:text-sm"
          >
            <LogOut className="h-4 w-4 text-[#C8102E]" />
            <span className="hidden sm:inline">Đăng xuất</span>
          </button>
        }
      />

      <DropdownMenuBar
        groups={menuGroups}
        activeItemId={activeView}
        helperText="Click vào từng menu sổ để mở chức năng học tập, chuyên cần hoặc hỏi đáp"
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:py-8">
        {/* Privacy & Quick Stats Banner */}
        <section className="mb-6 overflow-hidden rounded-2xl bg-gradient-to-r from-[#002B5C] via-[#004389] to-[#9B0A22] p-5 text-white shadow-md sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold">
                  <Lock className="h-3 w-3 text-emerald-300" />
                  Không gian học tập riêng tư của {user.fullName} ({user.studentCode})
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLessonId(null);
                    setActiveView("student_groups");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-[11px] font-extrabold text-slate-950 shadow-sm transition hover:bg-amber-300"
                >
                  <Users className="h-3 w-3" />
                  {user.groupNumber
                    ? `Nhóm ${user.groupNumber}${user.isGroupLeader ? " · 👑 Nhóm trưởng" : ""}`
                    : "Chọn Nhóm học tập →"}
                </button>
              </div>
              <h2 className="mt-2 text-lg font-extrabold sm:text-2xl">
                Thượng tôn pháp luật – Vững vàng y đức.
              </h2>
              <p className="mt-1 text-xs text-blue-100 sm:text-sm">
                Dữ liệu học tập, điểm chuyên cần và câu hỏi của bạn được tách biệt hoàn toàn — sinh
                viên khác không thể nhìn thấy.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              <div className="rounded-xl bg-white/15 px-3.5 py-2.5 text-center backdrop-blur-sm">
                <p className="text-[11px] font-medium text-blue-100">Hoàn thành</p>
                <p className="mt-0.5 text-lg font-extrabold">
                  {summary.completedLessons}/{summary.totalLessons}
                </p>
              </div>
              <div className="rounded-xl bg-white/15 px-3.5 py-2.5 text-center backdrop-blur-sm">
                <p className="text-[11px] font-medium text-blue-100">Điểm CC</p>
                <p className="mt-0.5 text-lg font-extrabold text-emerald-300">
                  {summary.totalAttendanceScore}
                </p>
              </div>
              <div className="rounded-xl bg-white/15 px-3.5 py-2.5 text-center backdrop-blur-sm">
                <p className="text-[11px] font-medium text-blue-100">Bị trừ</p>
                <p className="mt-0.5 text-lg font-extrabold text-amber-300">
                  -{summary.totalPenalty}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ACTIVE LESSON PLAYER / VIEWER */}
        {selectedLessonId ? (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => {
                setSelectedLessonId(null);
                setLessonDetail(null);
                void fetchLessons();
              }}
              className="btn-outline py-2 text-xs sm:text-sm"
            >
              <ArrowLeft className="h-4 w-4" />
              Quay lại danh sách bài giảng
            </button>

            {loadingLesson || !lessonDetail ? (
              <div className="card-surface p-12 text-center text-sm text-slate-500">
                Đang tải nội dung bài giảng...
              </div>
            ) : (
              <div className="space-y-5">
                <div className="card-surface p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                        lessonDetail.lesson.type === "youtube"
                          ? "bg-red-50 text-[#C8102E]"
                          : "bg-blue-50 text-[#004389]"
                      }`}
                    >
                      {lessonDetail.lesson.type === "youtube" ? (
                        <PlayCircle className="h-3.5 w-3.5" />
                      ) : (
                        <FileText className="h-3.5 w-3.5" />
                      )}
                      {lessonDetail.lesson.type === "youtube"
                        ? "Video YouTube Tương tác"
                        : "Bài giảng Slide PPTX"}
                    </span>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                      {lessonDetail.lesson.chapter}
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-xl font-extrabold text-[#004389]">
                    {lessonDetail.lesson.title}
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">{lessonDetail.lesson.description}</p>
                </div>

                {lessonDetail.lesson.type === "youtube" ? (
                  <YouTubeInteractivePlayer
                    lesson={lessonDetail.lesson}
                    checkpointHashes={lessonDetail.checkpointHashes || []}
                    totalQuestionCount={lessonDetail.totalQuestionCount}
                    initialAttempts={lessonDetail.myAttempts}
                    initialProgress={lessonDetail.myProgress}
                    studentWatermark={`${user.studentCode} · ${user.fullName} · ${user.className}`}
                    onProgressUpdated={() => void fetchLessons()}
                  />
                ) : (
                  <><CourseVideo key={lessonDetail.lesson.id} id={lessonDetail.lesson.id}/><PptxLessonViewer
                    lesson={lessonDetail.lesson}
                    studentWatermark={`${user.studentCode} · ${user.fullName} · ${user.className}`}
                    questions={lessonDetail.questions}
                    initialAttempts={lessonDetail.myAttempts}
                    initialProgress={lessonDetail.myProgress}
                    onProgressUpdated={() => void fetchLessons()}
                  /></>
                )}
              </div>
            )}
          </div>
        ) : (
          <>
            {/* VIEW 1: LESSONS LIST WITH SEARCH & COLLAPSIBLE FILTER */}
            {(activeView === "lessons_all" ||
              activeView === "lessons_youtube" ||
              activeView === "lessons_pptx") && (
              <div className="space-y-5">
                <div className="card-surface p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Tìm kiếm bài giảng PPTX, video YouTube, chủ đề pháp luật..."
                        className="input-field pl-10"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => setFilterPanelOpen((v) => !v)}
                      className="btn-outline shrink-0"
                    >
                      <Filter className="h-4 w-4 text-[#004389]" />
                      Bộ lọc nâng cao
                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${
                          filterPanelOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                  </div>

                  {/* Click-to-open Filter Dropdown Drawer */}
                  {filterPanelOpen && (
                    <div className="animate-dropdown mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-600">
                          Loại học liệu
                        </label>
                        <select
                          value={typeFilter}
                          onChange={(e) =>
                            setTypeFilter(e.target.value as "all" | "youtube" | "pptx")
                          }
                          className="input-field"
                        >
                          <option value="all">Tất cả học liệu</option>
                          <option value="youtube">Video YouTube tương tác</option>
                          <option value="pptx">Bài giảng Slide PPTX</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-600">
                          Chương / Chủ đề
                        </label>
                        <select
                          value={chapterFilter}
                          onChange={(e) => setChapterFilter(e.target.value)}
                          className="input-field"
                        >
                          <option value="all">Tất cả các chương</option>
                          {chapters.map((ch) => (
                            <option key={ch} value={ch}>
                              {ch}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-600">
                          Trạng thái học tập
                        </label>
                        <select
                          value={statusFilter}
                          onChange={(e) => setStatusFilter(e.target.value)}
                          className="input-field"
                        >
                          <option value="all">Mọi trạng thái</option>
                          <option value="not_started">Chưa học</option>
                          <option value="in_progress">Đang học</option>
                          <option value="completed">Đã hoàn thành</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>

                {lessonOpenError && (
                  <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-[#C8102E]">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{lessonOpenError}</span>
                  </div>
                )}

                {lessons.length === 0 ? (
                  <div className="card-surface p-12 text-center">
                    <p className="text-base font-bold text-slate-700">
                      Không tìm thấy bài giảng phù hợp bộ lọc.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setTypeFilter("all");
                        setChapterFilter("all");
                        setStatusFilter("all");
                      }}
                      className="btn-outline mt-3"
                    >
                      Đặt lại bộ lọc
                    </button>
                  </div>
                ) : (
                  <div className="grid gap-5 md:grid-cols-2">
                    {lessons.map((lesson) => {
                      const st = lesson.myProgress?.status || "not_started";
                      return (
                        <article
                          key={lesson.id}
                          className="card-surface group flex flex-col justify-between overflow-hidden transition hover:-translate-y-0.5 hover:border-[#004389]/40 hover:shadow-md"
                        >
                          <div>
                            <div
                              className={`h-1.5 w-full ${
                                lesson.type === "youtube"
                                  ? "bg-gradient-to-r from-[#C8102E] to-[#E5243F]"
                                  : "bg-gradient-to-r from-[#004389] to-[#0B5ED7]"
                              }`}
                            />
                            <div className="p-5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${
                                    lesson.type === "youtube"
                                      ? "bg-red-50 text-[#C8102E]"
                                      : "bg-blue-50 text-[#004389]"
                                  }`}
                                >
                                  {lesson.type === "youtube" ? (
                                    <PlayCircle className="h-3.5 w-3.5" />
                                  ) : (
                                    <FileText className="h-3.5 w-3.5" />
                                  )}
                                  {lesson.type === "youtube" ? "Video YouTube" : "Slide PPTX"}
                                </span>

                                <span
                                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                    st === "completed"
                                      ? "bg-emerald-50 text-emerald-700"
                                      : st === "in_progress"
                                        ? "bg-amber-50 text-amber-700"
                                        : "bg-slate-100 text-slate-600"
                                  }`}
                                >
                                  {st === "completed"
                                    ? "✓ Đã hoàn thành"
                                    : st === "in_progress"
                                      ? "Đang học"
                                      : "Chưa học"}
                                </span>
                              </div>

                              <p className="mt-2.5 text-xs font-bold text-slate-400">
                                {lesson.chapter}
                              </p>
                              <h3 className="mt-1 text-lg font-extrabold leading-snug text-[#004389] group-hover:text-[#0B5ED7]">
                                {lesson.title}
                              </h3>
                              <p className="mt-2 line-clamp-2 text-sm text-slate-600">
                                {lesson.description}
                              </p>

                              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-semibold">
                                  <HelpCircle className="h-3.5 w-3.5 text-[#004389]" />
                                  {lesson.questionCount} câu hỏi
                                </span>
                                <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-semibold">
                                  <Clock className="h-3.5 w-3.5 text-[#C8102E]" />
                                  {lesson.defaultTimeoutSeconds}s / câu
                                </span>
                                {lesson.type === "youtube" && (lesson.maxAttempts || 1) > 1 && (
                                  <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 font-bold text-emerald-800">
                                    Lượt {lesson.myProgress?.attemptNumber || 1}/{lesson.maxAttempts} · Lấy điểm cao nhất
                                  </span>
                                )}
                                {lesson.type === "pptx" && (
                                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-semibold">
                                    {lesson.slideCount ? lesson.slideCount+" slides" : "PowerPoint"}
                                  </span>
                                )}
                              </div>

                              {(lesson.availableFrom || lesson.availableUntil) && (
                                <div
                                  className={`mt-3 rounded-xl border px-3 py-2 text-[11px] font-semibold ${
                                    lesson.scheduleStatus === "expired" && st !== "completed"
                                      ? "border-red-200 bg-red-50 text-[#C8102E]"
                                      : lesson.scheduleStatus === "upcoming"
                                        ? "border-amber-200 bg-amber-50 text-amber-800"
                                        : "border-blue-100 bg-blue-50/70 text-[#004389]"
                                  }`}
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-1">
                                    <span>
                                      {lesson.availableFrom
                                        ? `Mở: ${new Date(lesson.availableFrom).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" })}`
                                        : "Đang mở"}
                                      {lesson.availableUntil
                                        ? ` · Hạn chót: ${new Date(lesson.availableUntil).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" })}`
                                        : ""}
                                    </span>
                                    {lesson.scheduleStatus === "upcoming" && (
                                      <span className="rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-900">
                                        Chưa đến giờ
                                      </span>
                                    )}
                                    {lesson.scheduleStatus === "expired" && st !== "completed" && (
                                      <span className="rounded bg-[#C8102E] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                                        Đã hết hạn
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
                            <div className="text-xs font-semibold text-slate-600">
                              Điểm CC:{" "}
                              <strong className="text-[#004389]">
                                {lesson.myProgress?.attendanceScore ?? 0}/{lesson.attendancePoints}
                              </strong>
                              {(lesson.myProgress?.totalPenalty ?? 0) > 0 && (
                                <span className="ml-2 font-bold text-[#C8102E]">
                                  (Trừ -{lesson.myProgress?.totalPenalty})
                                </span>
                              )}
                            </div>
                            {lesson.scheduleStatus === "upcoming" ? (
                              <span className="inline-flex items-center gap-1 rounded-xl bg-amber-100 px-3 py-2 text-xs font-bold text-amber-900">
                                <Lock className="h-3.5 w-3.5" />
                                Chưa mở học
                              </span>
                            ) : lesson.scheduleStatus === "expired" && st !== "completed" ? (
                              <span className="inline-flex items-center gap-1 rounded-xl bg-red-100 px-3 py-2 text-xs font-bold text-[#C8102E]">
                                <Lock className="h-3.5 w-3.5" />
                                Đã hết hạn
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openLesson(lesson.id)}
                                className={
                                  lesson.type === "youtube"
                                    ? "btn-crimson py-2 text-xs"
                                    : "btn-primary py-2 text-xs"
                                }
                              >
                                {lesson.type === "youtube" ? "Vào xem & làm bài" : "Mở bài giảng"}
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* VIEW: JUSTICE ARENA 3D */}
            {activeView === "justice_arena_3d" && (
              <JusticeArena3DGame
                role="student"
                initialRoomCode={jaInitialRoom}
                onRewardSaved={() => void fetchLessons()}
              />
            )}

            {/* VIEW: REVIEW 100 QUESTIONS CH1 & CH2 */}
            {activeView === "review_ch1_ch2" && <ReviewBankCh1Ch2 role="student" />}

            {/* VIEW: OFFLINE CLASSROOM GAMES */}
            {activeView === "classroom_games" && (<><LawRoom refresh={()=>void fetchLessons()} />
              <details className="rounded-xl bg-white p-4"><summary className="cursor-pointer font-bold text-blue-900">Tự luyện và phòng cũ có mã bắt đầu bằng CT</summary><ClassroomGameStudent onBonusEarned={() => void fetchLessons()} /></details></>
            )}

            {/* VIEW: LOCKDOWN 400-STUDENT ONLINE EXAM */}
            {activeView === "online_exam" && <ExamStudentRunner />}

            {/* VIEW: LIVE CLASSROOM CHAT & ONLINE PRESENCE */}
            {activeView === "chat_online" && (
              <ClassroomChatPanel
                user={user}
                onOnlineCountChange={(cnt) => setOnlineCount(cnt)}
              />
            )}

            {/* VIEW 2: PERSONAL ATTENDANCE TABLE */}
            {activeView === "attendance" && (
              <div className="card-surface overflow-hidden">
                <div className="border-b border-slate-200 bg-gradient-to-r from-[#004389]/5 to-transparent p-5">
                  <h3 className="text-lg font-extrabold text-[#004389]">
                    Bảng điểm chuyên cần cá nhân
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Dữ liệu riêng của {user.fullName} ({user.email}). Điểm chuyên cần sẽ được giảng
                    viên tổng hợp xuất Google Sheet để cộng điểm quá trình.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
                      <tr>
                        <th className="px-5 py-3">Bài giảng</th>
                        <th className="px-4 py-3">Loại</th>
                        <th className="px-4 py-3 text-center">Đúng / Sai / Bỏ lỡ</th>
                        <th className="px-4 py-3 text-center">Điểm bị trừ</th>
                        <th className="px-4 py-3 text-center">Điểm chuyên cần</th>
                        <th className="px-5 py-3 text-right">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {lessons.map((l) => (
                        <tr key={l.id} className="hover:bg-blue-50/30">
                          <td className="px-5 py-3.5 font-semibold text-slate-800">{l.title}</td>
                          <td className="px-4 py-3.5 text-xs font-bold">
                            {l.type === "youtube" ? "Video YouTube" : "Slide PPTX"}
                          </td>
                          <td className="px-4 py-3.5 text-center text-xs font-bold">
                            <span className="text-emerald-600">
                              {l.myProgress?.correctCount ?? 0}
                            </span>{" "}
                            /{" "}
                            <span className="text-amber-600">
                              {l.myProgress?.wrongCount ?? 0}
                            </span>{" "}
                            /{" "}
                            <span className="text-[#C8102E]">
                              {l.myProgress?.missedCount ?? 0}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-center font-bold text-[#C8102E]">
                            -{l.myProgress?.totalPenalty ?? 0}
                          </td>
                          <td className="px-4 py-3.5 text-center font-extrabold text-[#004389]">
                            {l.myProgress?.attendanceScore ?? 0} / {l.attendancePoints}
                          </td>
                          <td className="px-5 py-3.5 text-right text-xs font-bold">
                            {l.myProgress?.status === "completed" ? (
                              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">
                                Hoàn thành
                              </span>
                            ) : l.myProgress?.status === "in_progress" ? (
                              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-700">
                                Đang học
                              </span>
                            ) : (
                              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-500">
                                Chưa học
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* VIEW 3: ASK NEW QUESTION TO LECTURER */}
            {activeView === "qna_new" && (
              <div className="mx-auto max-w-2xl card-surface p-6">
                <h3 className="flex items-center gap-2 text-lg font-extrabold text-[#004389]">
                  <MessageSquarePlus className="h-5 w-5 text-[#C8102E]" />
                  Đặt câu hỏi riêng tư cho Giảng viên
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Câu hỏi của bạn chỉ gửi trực tiếp đến giảng viên phụ trách môn Pháp luật Đại
                  cương; các sinh viên khác hoàn toàn không thấy.
                </p>

                <form onSubmit={handleSubmitQna} className="mt-5 space-y-4">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Liên quan đến bài giảng (không bắt buộc)
                    </label>
                    <select
                      value={qnaLessonId}
                      onChange={(e) => setQnaLessonId(e.target.value)}
                      className="input-field"
                    >
                      <option value="">-- Câu hỏi chung về học phần --</option>
                      {lessons.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Tiêu đề câu hỏi
                    </label>
                    <input
                      type="text"
                      required
                      value={qnaSubject}
                      onChange={(e) => setQnaSubject(e.target.value)}
                      placeholder="Ví dụ: Thắc mắc về trách nhiệm dân sự trong khám chữa bệnh"
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Nội dung chi tiết
                    </label>
                    <textarea
                      rows={5}
                      required
                      value={qnaContent}
                      onChange={(e) => setQnaContent(e.target.value)}
                      placeholder="Trình bày rõ câu hỏi của em để thầy/cô giải đáp chi tiết..."
                      className="input-field"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveView("qna_list")}
                      className="btn-outline"
                    >
                      Xem câu hỏi đã gửi
                    </button>
                    <button type="submit" className="btn-crimson">
                      <Send className="h-4 w-4" />
                      Gửi câu hỏi cho Giảng viên
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* VIEW 4: MY PRIVATE QNA LIST */}
            {activeView === "qna_list" && (
              <div className="space-y-4">
                <div className="card-surface flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={qnaSearch}
                      onChange={(e) => setQnaSearch(e.target.value)}
                      placeholder="Tìm kiếm trong các câu hỏi của bạn..."
                      className="input-field pl-10"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={qnaStatusFilter}
                      onChange={(e) => setQnaStatusFilter(e.target.value)}
                      className="input-field w-auto"
                    >
                      <option value="all">Tất cả trạng thái</option>
                      <option value="pending">Đang chờ trả lời</option>
                      <option value="answered">Đã có phản hồi</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setActiveView("qna_new")}
                      className="btn-crimson shrink-0"
                    >
                      <MessageSquarePlus className="h-4 w-4" />
                      Đặt câu hỏi
                    </button>
                  </div>
                </div>

                {qnaNotice && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-700">
                    {qnaNotice}
                  </div>
                )}

                {qnaList.length === 0 ? (
                  <div className="card-surface p-10 text-center text-sm text-slate-500">
                    Bạn chưa gửi câu hỏi nào. Nhấn <strong>Đặt câu hỏi</strong> để trao đổi riêng
                    với giảng viên.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {qnaList.map((item) => (
                      <div key={item.id} className="card-surface p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="font-extrabold text-[#004389]">{item.subject}</h4>
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                              item.status === "answered"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-700"
                            }`}
                          >
                            {item.status === "answered"
                              ? "✓ Giảng viên đã trả lời"
                              : "Đang chờ giảng viên phản hồi"}
                          </span>
                        </div>
                        {item.lessonTitle && (
                          <p className="mt-1 text-xs font-semibold text-slate-400">
                            Bài học: {item.lessonTitle}
                          </p>
                        )}
                        <p className="mt-2.5 text-sm leading-relaxed text-slate-700">
                          {item.content}
                        </p>
                        {item.answer && (
                          <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/70 p-4 text-sm text-slate-800">
                            <p className="text-xs font-extrabold text-[#004389]">
                              Phản hồi từ {item.answeredBy || "Giảng viên"}:
                            </p>
                            <p className="mt-1 leading-relaxed">{item.answer}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* VIEW 5: CHANGE PASSWORD */}
            {activeView === "account_password" && (
              <div className="mx-auto max-w-lg card-surface p-6">
                <h3 className="flex items-center gap-2 text-lg font-extrabold text-[#004389]">
                  <KeyRound className="h-5 w-5 text-[#C8102E]" />
                  Đổi mật khẩu tài khoản
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Mật khẩu mới được mã hóa bằng thuật toán hàm băm <code>scrypt</code> có muối ngẫu
                  nhiên trước khi lưu vào cơ sở dữ liệu.
                </p>

                <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Mật khẩu hiện tại
                    </label>
                    <input
                      type="password"
                      required
                      value={currPw}
                      onChange={(e) => setCurrPw(e.target.value)}
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Mật khẩu mới (ít nhất 8 ký tự, gồm chữ và số)
                    </label>
                    <input
                      type="password"
                      required
                      value={newPw}
                      onChange={(e) => setNewPw(e.target.value)}
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Xác nhận mật khẩu mới
                    </label>
                    <input
                      type="password"
                      required
                      value={confirmPw}
                      onChange={(e) => setConfirmPw(e.target.value)}
                      className="input-field"
                    />
                  </div>
                  {pwMsg && (
                    <div
                      className={`flex items-center gap-2 rounded-xl border p-3 text-sm font-medium ${
                        pwMsg.type === "ok"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-red-200 bg-red-50 text-[#C8102E]"
                      }`}
                    >
                      {pwMsg.type === "ok" ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                      ) : (
                        <AlertCircle className="h-4 w-4 shrink-0" />
                      )}
                      <span>{pwMsg.text}</span>
                    </div>
                  )}
                  <button type="submit" className="btn-primary w-full">
                    Lưu mật khẩu mới
                  </button>
                </form>
              </div>
            )}

            {/* VIEW: STUDENT GROUP SELECTION & TEAM LEADER NOMINATION */}
            {activeView === "student_groups" && (
              <StudentGroupPanel
                role="student"
                currentUser={user}
                onGroupUpdated={(groupNumber, isGroupLeader) => {
                  if (
                    user.groupNumber !== groupNumber ||
                    Boolean(user.isGroupLeader) !== isGroupLeader
                  ) {
                    onUserUpdated({ ...user, groupNumber, isGroupLeader });
                  }
                }}
              />
            )}

            {/* VIEW 6: PRIVACY & CTUMP BRAND SHOWCASE */}
            {activeView === "account_privacy" && (
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="card-surface p-6 lg:col-span-7">
                  <h3 className="flex items-center gap-2 text-lg font-extrabold text-[#004389]">
                    <ShieldCheck className="h-5 w-5 text-emerald-600" />
                    Cam kết bảo mật &amp; Riêng tư tuyệt đối
                  </h3>
                  <ul className="mt-4 space-y-3 text-sm text-slate-700">
                    <li className="rounded-xl bg-slate-50 p-3">
                      <strong className="text-[#004389]">1. Cách ly không gian sinh viên:</strong>{" "}
                      Mọi truy vấn dữ liệu học tập, điểm chuyên cần và câu hỏi Q&amp;A đều khóa cứng
                      theo phiên đăng nhập cá nhân của bạn (<code>{user.email}</code>). Sinh viên A
                      hoàn toàn không thể xem dữ liệu của sinh viên B.
                    </li>
                    <li className="rounded-xl bg-slate-50 p-3">
                      <strong className="text-[#004389]">2. Mã hóa mật khẩu hàm băm:</strong> Mật
                      khẩu không bao giờ lưu dạng văn bản thuần, sử dụng hàm băm{" "}
                      <code>scrypt</code> + 16-byte random salt &amp; so sánh hằng thời gian.
                    </li>
                    <li className="rounded-xl bg-slate-50 p-3">
                      <strong className="text-[#004389]">3. Phòng thi chống gian lận:</strong> Trộn
                      đề &amp; đáp án riêng từng sinh viên, khóa toàn màn hình và cảnh báo khi thoát
                      màn hình ≥ 1 phút.
                    </li>
                  </ul>
                </div>

                <div className="card-surface flex flex-col items-center justify-center p-6 text-center lg:col-span-5">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-xs font-bold text-[#C8102E]">
                    <Sparkles className="h-3.5 w-3.5" />
                    Thượng tôn pháp luật – Vững vàng y đức.
                  </div>
                  <GlowingCtumpLogo size="lg" className="mt-5" />
                  <p className="mt-4 text-sm font-extrabold text-[#004389]">
                    Trường Đại học Y Dược Cần Thơ
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">Học phần Pháp luật Đại cương</p>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
