"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ClipboardCopy,
  CloudUpload,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  FolderPlus,
  Gamepad2,
  HelpCircle,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  MessageSquare,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Settings,
  Swords,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Video,
  X,
} from "lucide-react";
import { BrandHeader } from "./BrandHeader";
import { DropdownMenuBar, type DropdownGroup } from "./DropdownMenuBar";
import {TeacherSlides} from "./PptxLessonViewer";
import {VideoImport} from "./CourseVideo";
import CourseImport from "./CourseImport";
import LawRoom from "./LawRoom";
import { ClassroomGameLecturer } from "./ClassroomGameLecturer";
import { JusticeArena3DGame } from "./JusticeArena3DGame";
import { ReviewBankCh1Ch2 } from "./ReviewBankCh1Ch2";
import { ExamLecturerManager } from "./ExamLecturerManager";
import { ClassroomChatPanel } from "./ClassroomChatPanel";
import { UnstudiedReminderPanel } from "./UnstudiedReminderPanel";
import { StudentGroupPanel } from "./StudentGroupPanel";
import type {
  Classroom,
  Lesson,
  PublicUser,
  StudentQuestion,
  SystemSettings,
} from "@/lib/types";
import type { AttendanceExportRow } from "@/lib/google-sheet";

type LecturerView =
  | "lessons_list"
  | "upload_pptx"
  | "upload_youtube"
  | "classroom_games"
  | "justice_arena_3d"
  | "review_ch1_ch2"
  | "exams_manage"
  | "attendance_table"
  | "unstudied_reminders"
  | "student_groups"
  | "students_manage"
  | "students_import"
  | "google_sheet"
  | "chat_online"
  | "qna_manage"
  | "account_password";

interface DraftQuestion {
  prompt: string;
  options: [string, string, string, string];
  correctOptionIndex: number;
  explanation: string;
  triggerTimeSeconds: number;
  timeLimitSeconds: number;
  points: number;
  penaltyPoints: number;
}

function createEmptyQuestion(idx: number, defaultTime = 8): DraftQuestion {
  return {
    prompt: "",
    options: ["", "", "", ""],
    correctOptionIndex: 0,
    explanation: "",
    triggerTimeSeconds: (idx + 1) * 15,
    timeLimitSeconds: defaultTime,
    points: 2,
    penaltyPoints: 2,
  };
}

interface LecturerPortalProps {
  user: PublicUser;
  onUserUpdated: (user: PublicUser) => void;
  onLogout: () => void;
}

export function LecturerPortal({
  user,
  onUserUpdated,
  onLogout,
}: LecturerPortalProps) {
  const [slidePreview,setSlidePreview]=useState<string|null>(null)
  const [activeView, setActiveView] = useState<LecturerView>("lessons_list");

  // Lessons data & filters
  const [lessons, setLessons] = useState<
    Array<
      Lesson & {
        slideCount: number;
        questionCount: number;
        hasPptxDownload?: boolean;
        scheduleStatus?: "upcoming" | "open" | "expired";
        unstudiedStats?: {
          totalEligible: number;
          completedCount: number;
          unstudiedCount: number;
        };
      }
    >
  >([]);
  const [unstudiedInitialLessonId, setUnstudiedInitialLessonId] = useState<string>("");
  const [editingScheduleLesson, setEditingScheduleLesson] = useState<{
    id: string;
    type: "youtube" | "pptx";
    title: string;
    chapter: string;
    youtubeUrl: string;
    durationSeconds: number;
    targetClass: string;
    maxAttempts: number;
    availableFrom: string;
    availableUntil: string;
    loadingQuestions?: boolean;
    questionsEdited?: boolean;
    questions: Array<{
      id?: string;
      prompt: string;
      options: [string, string, string, string];
      correctOptionIndex: number;
      explanation: string;
      triggerTimeSeconds: number;
      timeLimitSeconds: number;
      points: number;
      penaltyPoints: number;
    }>;
  } | null>(null);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [scheduleErr, setScheduleErr] = useState<string | null>(null);
  const [chapters, setChapters] = useState<string[]>([]);
  const [lessonSearch, setLessonSearch] = useState("");
  const [lessonTypeFilter, setLessonTypeFilter] = useState<"all" | "youtube" | "pptx">("all");
  const [lessonChapterFilter, setLessonChapterFilter] = useState("all");

  // Create Lesson Form (PPTX & YouTube)
  const [formTitle, setFormTitle] = useState("");
  const [formChapter, setFormChapter] = useState("Chương 1: Đại cương Nhà nước & Pháp luật");
  const [formCustomChapterMode, setFormCustomChapterMode] = useState(false);
  const [formLessonNumber, setFormLessonNumber] = useState<number>(2);
  const [formDescription, setFormDescription] = useState("");
  const [formYoutubeUrl, setFormYoutubeUrl] = useState("");
  const [formPptxFile, setFormPptxFile] = useState<File | null>(null);
  const [formAttendancePoints, setFormAttendancePoints] = useState(10);
  const [formPenaltyPoints, setFormPenaltyPoints] = useState(2);
  const [formDefaultTimeout, setFormDefaultTimeout] = useState(8);
  const [formMaxAttempts, setFormMaxAttempts] = useState(2);
  const [formTargetClass, setFormTargetClass] = useState("all");
  const [formAvailableFrom, setFormAvailableFrom] = useState("");
  const [formAvailableUntil, setFormAvailableUntil] = useState("");
  const [draftQuestions, setDraftQuestions] = useState<DraftQuestion[]>([
    createEmptyQuestion(0, 8),
    createEmptyQuestion(1, 8),
    createEmptyQuestion(2, 8),
    createEmptyQuestion(3, 8),
  ]);
  const [submittingLesson, setSubmittingLesson] = useState(false);
  const [lessonFeedback, setLessonFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Students & Attendance data
  const [students, setStudents] = useState<
    Array<PublicUser & { attendance: AttendanceExportRow | null }>
  >([]);
  const [classes, setClasses] = useState<string[]>([]);
  const [classrooms, setClassrooms] = useState<
    Array<
      Classroom & {
        studentCount: number;
        lessonCount: number;
        examCount: number;
        gameCount: number;
      }
    >
  >([]);
  const [newClassName, setNewClassName] = useState("");
  const [newClassYear, setNewClassYear] = useState("2026 - 2027");
  const [newClassDesc, setNewClassDesc] = useState("");
  const [renamingClass, setRenamingClass] = useState<{
    oldName: string;
    newName: string;
    academicYear: string;
  } | null>(null);
  const [classNotice, setClassNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Edit Student Modal state
  const [editingStudent, setEditingStudent] = useState<{
    id: string;
    fullName: string;
    studentCode: string;
    email: string;
    className: string;
    newPassword: string;
    mustChangePassword: boolean;
  } | null>(null);
  const [savingStudentEdit, setSavingStudentEdit] = useState(false);
  const [editStudentErr, setEditStudentErr] = useState<string | null>(null);

  const [studentSearch, setStudentSearch] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [uploadTargetClass, setUploadTargetClass] = useState("auto");
  const [attendanceRows, setAttendanceRows] = useState<AttendanceExportRow[]>([]);
  const [onlyPenalized, setOnlyPenalized] = useState(false);

  // Add/Import Student
  const [newStEmail, setNewStEmail] = useState("");
  const [newStName, setNewStName] = useState("");
  const [newStClass, setNewStClass] = useState("KTYS K50");
  const [bulkText, setBulkText] = useState(
    "2453110099@student.ctump.edu.vn, Nguyễn Văn A, KTYS K50"
  );
  const [rosterFile, setRosterFile] = useState<File | null>(null);
  const [uploadingRoster, setUploadingRoster] = useState(false);
  const [studentNotice, setStudentNotice] = useState<string | null>(null);
  const [onlineCount, setOnlineCount] = useState<number>(1);

  // Presence heartbeat every 75s (skips hidden tabs to minimize DB load)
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

  // Google Sheet Settings
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [appsScriptCode, setAppsScriptCode] = useState("");
  const [sheetUrl, setSheetUrl] = useState("");
  const [sheetAutoSync, setSheetAutoSync] = useState(false);
  const [sheetStatus, setSheetStatus] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );
  const [syncingSheet, setSyncingSheet] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);

  // Q&A management
  const [qnaList, setQnaList] = useState<StudentQuestion[]>([]);
  const [qnaSearch, setQnaSearch] = useState("");
  const [qnaFilter, setQnaFilter] = useState("all");
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Change password
  const [currPw, setCurrPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwMsg, setPwMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Live Justice Arena 3D quick status banner for Lecturer Dashboard
  const [activeArenaRoom, setActiveArenaRoom] = useState<{
    roomCode: string;
    cohort: string;
    memberCount: number;
    activeMatches: number;
    round: number;
    rounds: number;
    questionCount: number;
  } | null>(null);

  const loadArenaQuickStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/justice-arena", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setActiveArenaRoom(data.activeRoom || null);
      }
    } catch {
      // ignore transient error
    }
  }, []);

  const loadLessons = useCallback(async () => {
    const params = new URLSearchParams();
    if (lessonSearch.trim()) params.set("search", lessonSearch.trim());
    if (lessonTypeFilter !== "all") params.set("type", lessonTypeFilter);
    if (lessonChapterFilter !== "all") params.set("chapter", lessonChapterFilter);
    const res = await fetch(`/api/lessons?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setLessons(data.lessons || []);
      setChapters(data.chapters || []);
    }else{setLessonFeedback({type:"err",text:"Không đọc được danh sách. Hãy tải lại trang."})}
  }, [lessonSearch, lessonTypeFilter, lessonChapterFilter]);

  const loadClasses = useCallback(async () => {
    const res = await fetch("/api/lecturer/classes");
    if (res.ok) {
      const data = await res.json();
      setClassrooms(data.classrooms || []);
    }
  }, []);

  const loadStudents = useCallback(async () => {
    const params = new URLSearchParams();
    if (studentSearch.trim()) params.set("search", studentSearch.trim());
    if (classFilter !== "all") params.set("className", classFilter);
    const res = await fetch(`/api/lecturer/students?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setStudents(data.students || []);
      setClasses(data.classes || []);
    }
  }, [studentSearch, classFilter]);

  const loadAttendance = useCallback(async () => {
    const res = await fetch("/api/lecturer/attendance");
    if (res.ok) {
      const data = await res.json();
      setAttendanceRows(data.rows || []);
    }
  }, []);

  const loadGoogleSheetSettings = useCallback(async () => {
    const res = await fetch("/api/lecturer/google-sheet");
    if (res.ok) {
      const data = await res.json();
      setSettings(data.settings);
      setSheetUrl(data.settings?.googleSheetWebhookUrl || "");
      setSheetAutoSync(Boolean(data.settings?.googleSheetAutoSync));
      setAppsScriptCode(data.appsScriptTemplate || "");
    }
  }, []);

  const loadQna = useCallback(async () => {
    const params = new URLSearchParams();
    if (qnaSearch.trim()) params.set("search", qnaSearch.trim());
    if (qnaFilter !== "all") params.set("status", qnaFilter);
    const res = await fetch(`/api/qna?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setQnaList(data.items || []);
    }
  }, [qnaSearch, qnaFilter]);

  useEffect(() => {
    void loadLessons();
  }, [loadLessons]);

  useEffect(() => {
    void loadArenaQuickStatus();
  }, [loadArenaQuickStatus, activeView]);

  useEffect(() => {
    void loadStudents();
    void loadAttendance();
    void loadClasses();
  }, [loadStudents, loadAttendance, loadClasses]);

  useEffect(() => {
    void loadGoogleSheetSettings();
    void loadQna();
  }, [loadGoogleSheetSettings, loadQna]);

  const pendingQnaCount = useMemo(
    () => qnaList.filter((q) => q.status === "pending").length,
    [qnaList]
  );

  const filteredAttendance = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return attendanceRows.filter((r) => {
      if (classFilter !== "all" && r.className !== classFilter) return false;
      if (onlyPenalized && r.totalPenalty <= 0) return false;
      if (q) {
        const hay = `${r.studentCode} ${r.fullName} ${r.email} ${r.className}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [attendanceRows, studentSearch, classFilter, onlyPenalized]);

  const allChapterOptions = useMemo(() => {
    const defaults = [
      "Chương 1: Đại cương Nhà nước & Pháp luật",
      "Chương 2: Các ngành luật cơ bản",
      "Chương 3: Phòng, chống tham nhũng, tiêu cực",
      "Chương 4: Pháp luật về y tế",
    ];
    return Array.from(new Set([...defaults, ...chapters])).sort((a, b) =>
      a.localeCompare(b, "vi", { numeric: true })
    );
  }, [chapters]);

  const groupedLessonsByChapter = useMemo(() => {
    const map = new Map<string, typeof lessons>();
    if (lessonChapterFilter !== "all" && !map.has(lessonChapterFilter)) {
      map.set(lessonChapterFilter, []);
    }
    for (const l of lessons) {
      const ch = l.chapter || "Khác";
      const arr = map.get(ch) || [];
      arr.push(l);
      map.set(ch, arr);
    }
    return Array.from(map.entries()).sort(([a], [b]) =>
      a.localeCompare(b, "vi", { numeric: true })
    );
  }, [lessons, lessonChapterFilter]);

  const openAddLessonForChapter = (
    type: "pptx" | "youtube",
    preferredChapter?: string
  ) => {
    const chosenChapter =
      preferredChapter ||
      (lessonChapterFilter !== "all" ? lessonChapterFilter : allChapterOptions[0]);
    const sameChapterCount = lessons.filter(
      (l) => l.chapter === chosenChapter && l.type === type
    ).length;
    const nextNum = sameChapterCount + 1;
    const prefix = type === "pptx" ? `Bài ${nextNum}: ` : `Video ${nextNum}: `;
    resetLessonForm(type === "pptx" ? 4 : 5);
    setFormChapter(chosenChapter);
    setFormCustomChapterMode(false);
    setFormLessonNumber(nextNum);
    setFormTitle(prefix);
    setActiveView(type === "pptx" ? "upload_pptx" : "upload_youtube");
  };

  const applyLessonNumberPrefix = (num: number, type: "pptx" | "youtube") => {
    setFormLessonNumber(num);
    const label = type === "pptx" ? `Bài ${num}` : `Video ${num}`;
    const cleaned = formTitle
      .replace(/^(?:Bài|Video)\s*\d+\s*[:\-_.]?\s*/i, "")
      .trim();
    setFormTitle(cleaned ? `${label}: ${cleaned}` : `${label}: `);
  };

  const resetLessonForm = (count = 4) => {
    setFormTitle("");
    setFormDescription("");
    setFormYoutubeUrl("");
    setFormPptxFile(null);
    setFormAvailableFrom("");
    setFormAvailableUntil("");
    setFormCustomChapterMode(false);
    setLessonFeedback(null);
    setDraftQuestions(
      Array.from({ length: count }, (_, i) => createEmptyQuestion(i, formDefaultTimeout))
    );
  };

  const handleCreateLesson = async (e: React.SyntheticEvent, type: "pptx" | "youtube", checkOnly = false) => {
    e.preventDefault();
    setLessonFeedback(null);
    const validQs = draftQuestions.filter(
      (q) => q.prompt.trim() && q.options.filter((o) => o.trim()).length >= 2
    );
    if (validQs.length === 0) {
      setLessonFeedback({
        type: "err",
        text: "Vui lòng nhập ít nhất 1 câu hỏi kèm đáp án để chấm điểm chuyên cần.",
      });
      return;
    }

    setSubmittingLesson(true);
    try {
      let res: Response;
      if (type === "pptx") {
        if (!formPptxFile) {
          setLessonFeedback({ type: "err", text: "Vui lòng chọn tệp bài giảng .pptx." });
          setSubmittingLesson(false);
          return;
        }
        const fd = new FormData();
        fd.set("type", "pptx");
        fd.set("title", formTitle);
        fd.set("chapter", formChapter);
        fd.set("description", formDescription);
        fd.set("attendancePoints", String(formAttendancePoints));
        fd.set("penaltyPoints", String(formPenaltyPoints));
        fd.set("defaultTimeoutSeconds", String(formDefaultTimeout));
        fd.set("maxAttempts", String(Math.max(1, Math.min(99, Math.floor(formMaxAttempts || 1)))));
        fd.set("targetClass", formTargetClass);
        if (formAvailableFrom) fd.set("availableFrom", new Date(formAvailableFrom).toISOString());
        if (formAvailableUntil) fd.set("availableUntil", new Date(formAvailableUntil).toISOString());
        fd.set("pptxFile", formPptxFile);
        fd.set("questions", JSON.stringify(validQs));
        const step = 3 * 1024 * 1024;
        const size = formPptxFile.size;
        if (!size || size > 15 * 1024 * 1024) {
          setLessonFeedback({type:"err",text:"Tệp phải có dữ liệu và không quá 15 MB."});
          return;
        }
        // The server already omits originals over 8 MiB. Send the same extracted slides instead.
        if (size > 8 * 1024 * 1024) {
          try {
            const { parsePptxBuffer } = await import("@/lib/pptx-parser");
            const slides = await parsePptxBuffer(new Uint8Array(await formPptxFile.arrayBuffer()), formTitle);
            const data = JSON.stringify(slides);
            if (new Blob([data]).size < step) {
              fd.delete("pptxFile");
              fd.set("sourceName", formPptxFile.name);
              fd.set("slides", data);
            }
          } catch {
            setLessonFeedback({type:"err",text:"Không đọc được nội dung PowerPoint trên trình duyệt. Hãy kiểm tra tệp."});
            return;
          }
        }
        const method = checkOnly ? "PUT" : "POST";
        if (fd.has("slides")) {
          res = await fetch("/api/lessons", {method, body:fd});
        } else {
        if (size > step) {
          fd.set("uploadId", crypto.randomUUID());
          fd.set("fileSize", String(size));
        }
        let response: Response;
        let offset = 0;
        do {
          const part = offset / step;
          fd.set("part", String(part));
          fd.set("pptxFile", formPptxFile.slice(offset, offset + step), formPptxFile.name);
          response = await fetch("/api/lessons", { method, body: fd });
          offset += step;
          if (!response.ok || offset >= size) break;
          if (response.status !== 200 || (await response.json()).received !== part) {
            setLessonFeedback({type:"err",text:"Máy chủ chưa xác nhận phần tệp. Kiểm tra danh sách trước khi thử lại."});
            return;
          }
        } while (offset < size);
        res = response;
        }
      } else {
        res = await fetch("/api/lessons", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "youtube",
            title: formTitle,
            chapter: formChapter,
            description: formDescription,
            youtubeUrl: formYoutubeUrl,
            attendancePoints: formAttendancePoints,
            penaltyPoints: formPenaltyPoints,
            defaultTimeoutSeconds: formDefaultTimeout,
            maxAttempts: Math.max(1, Math.min(99, Math.floor(formMaxAttempts || 1))),
            targetClass: formTargetClass,
            availableFrom: formAvailableFrom ? new Date(formAvailableFrom).toISOString() : null,
            availableUntil: formAvailableUntil ? new Date(formAvailableUntil).toISOString() : null,
            questions: validQs,
          }),
        });
      }

      const data = await res.json().catch(() => null);
      if (!data) {
        setLessonFeedback({type:"err",text:res.status === 413 ? "Máy chủ từ chối do vượt dung lượng (413)." : "Phản hồi không hợp lệ (HTTP " + res.status + "). Hãy kiểm tra danh sách học liệu."});
        return;
      }
      if (checkOnly && res.ok && data.checked) {
        setLessonFeedback({type:"ok", text: "Kiểm tra thành công: " + data.slides + " slide, " + data.questions + " câu hỏi. " + (data.postgres ? "Đã hoàn tác ghi thử. " : "Chỉ kiểm tra dữ liệu. ") + "Chưa đăng bài."});
        return;
      }
      if (!res.ok) {
        setLessonFeedback({ type: "err", text: data.error || "Không thể tạo bài giảng." });
      } else {
        setLessonFeedback({
          type: "ok",
          text:
            type === "pptx"
              ? `Đã tải lên thành công bài giảng PPTX (${data.lesson.slideCount} slides) cùng ${validQs.length} câu hỏi!`
              : `Đã thêm thành công video YouTube cùng ${validQs.length} mốc câu hỏi tương tác!`,
        });
        await loadLessons();
        resetLessonForm(4);
      }
    } catch {
      setLessonFeedback({ type: "err", text: "Lỗi kết nối khi lưu bài giảng." });
    } finally {
      setSubmittingLesson(false);
    }
  };

  const handleDeleteLesson = async (id: string, title: string) => {
    if (!window.confirm(`Xác nhận xóa bài giảng "${title}"?`)) return;
    const res = await fetch(`/api/lessons/${id}`, { method: "DELETE" });
    if (res.ok) {
      await loadLessons();
      await loadAttendance();
    }
  };

  const toDatetimeLocalInput = (iso?: string | null): string => {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const formatSecMMSS = (sec: number): string => {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  };

  const openLessonEditor = async (l: (typeof lessons)[number]) => {
    setScheduleErr(null);
    setEditingScheduleLesson({
      id: l.id,
      type: l.type,
      title: l.title,
      chapter: l.chapter,
      youtubeUrl: l.youtubeUrl || (l.youtubeId ? `https://youtu.be/${l.youtubeId}` : ""),
      durationSeconds: l.durationSeconds || 0,
      targetClass: l.targetClass || "all",
      maxAttempts: Math.max(1, l.maxAttempts || 1),
      availableFrom: toDatetimeLocalInput(l.availableFrom),
      availableUntil: toDatetimeLocalInput(l.availableUntil),
      loadingQuestions: true,
      questionsEdited: false,
      questions: [],
    });

    try {
      const res = await fetch(`/api/lessons/${l.id}`);
      if (res.ok) {
        const detail = await res.json();
        const qs = Array.isArray(detail.questions) ? detail.questions : [];
        const fullLesson = detail.lesson || l;
        setEditingScheduleLesson((prev) =>
          prev && prev.id === l.id
            ? {
                ...prev,
                youtubeUrl:
                  fullLesson.youtubeUrl ||
                  (fullLesson.youtubeId ? `https://youtu.be/${fullLesson.youtubeId}` : prev.youtubeUrl),
                durationSeconds: fullLesson.durationSeconds || prev.durationSeconds,
                loadingQuestions: false,
                questions: qs.map(
                  (q: {
                    id?: string;
                    prompt?: string;
                    options?: string[];
                    correctOptionIndex?: number;
                    explanation?: string;
                    triggerTimeSeconds?: number | null;
                    timeLimitSeconds?: number;
                    points?: number;
                    penaltyPoints?: number;
                  }) => ({
                    id: q.id,
                    prompt: String(q.prompt || ""),
                    options: [
                      String(q.options?.[0] || ""),
                      String(q.options?.[1] || ""),
                      String(q.options?.[2] || ""),
                      String(q.options?.[3] || ""),
                    ] as [string, string, string, string],
                    correctOptionIndex: Number(q.correctOptionIndex || 0),
                    explanation: String(q.explanation || ""),
                    triggerTimeSeconds: Number(q.triggerTimeSeconds ?? 60),
                    timeLimitSeconds: Number(q.timeLimitSeconds || 8),
                    points: Number(q.points || 1.25),
                    penaltyPoints: Number(q.penaltyPoints ?? 2),
                  })
                ),
              }
            : prev
        );
      } else {
        setEditingScheduleLesson((prev) =>
          prev && prev.id === l.id ? { ...prev, loadingQuestions: false } : prev
        );
      }
    } catch {
      setEditingScheduleLesson((prev) =>
        prev && prev.id === l.id ? { ...prev, loadingQuestions: false } : prev
      );
    }
  };

  const handleSaveLessonSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingScheduleLesson) return;
    setScheduleErr(null);
    setSavingSchedule(true);
    try {
      const payload: Record<string, unknown> = {
        title: editingScheduleLesson.title,
        chapter: editingScheduleLesson.chapter,
        targetClass: editingScheduleLesson.targetClass,
        maxAttempts: Math.max(1, Math.min(99, Math.floor(editingScheduleLesson.maxAttempts || 1))),
        availableFrom: editingScheduleLesson.availableFrom
          ? new Date(editingScheduleLesson.availableFrom).toISOString()
          : null,
        availableUntil: editingScheduleLesson.availableUntil
          ? new Date(editingScheduleLesson.availableUntil).toISOString()
          : null,
      };
      if (editingScheduleLesson.type === "youtube") {
        if (editingScheduleLesson.youtubeUrl.trim()) {
          payload.youtubeUrl = editingScheduleLesson.youtubeUrl.trim();
        }
        if (editingScheduleLesson.durationSeconds > 0) {
          payload.durationSeconds = Math.floor(editingScheduleLesson.durationSeconds);
        }
      }
      if (editingScheduleLesson.questionsEdited && !editingScheduleLesson.loadingQuestions) {
        payload.questions = editingScheduleLesson.questions;
      }

      const res = await fetch(`/api/lessons/${editingScheduleLesson.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setScheduleErr(data.error || "Không thể lưu thay đổi bài giảng.");
      } else {
        setEditingScheduleLesson(null);
        await loadLessons();
      }
    } catch {
      setScheduleErr("Lỗi kết nối khi lưu thay đổi.");
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleAddSingleStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setStudentNotice(null);
    const res = await fetch("/api/lecturer/students", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: newStEmail,
        fullName: newStName,
        className: newStClass,
      }),
    });
    const data = await res.json();
    if (res.ok && data.createdCount > 0) {
      setNewStEmail("");
      setNewStName("");
      setStudentNotice("Đã tạo tài khoản sinh viên mới với mật khẩu mặc định 123456 (đã băm scrypt).");
      await loadStudents();
      await loadAttendance();
      await loadClasses();
    } else {
      setStudentNotice(
        data.skipped?.[0]?.reason || data.error || "Không thể thêm sinh viên."
      );
    }
  };

  const handleUploadRosterFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rosterFile) return;
    setStudentNotice(null);
    setUploadingRoster(true);
    try {
      const fd = new FormData();
      fd.set("file", rosterFile);
      if (uploadTargetClass && uploadTargetClass !== "auto") {
        fd.set("overrideClassName", uploadTargetClass);
      }
      const res = await fetch("/api/lecturer/students/upload", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (res.ok) {
        setRosterFile(null);
        setStudentNotice(
          `Upload file thành công! Đọc được ${data.totalRows} dòng: Tạo mới ${data.createdCount} sinh viên (mật khẩu mặc định 123456), bỏ qua ${data.skippedCount} dòng trùng/không hợp lệ. Toàn bộ dữ liệu lớp cũ được giữ nguyên.`
        );
        await loadStudents();
        await loadAttendance();
        await loadClasses();
      } else {
        setStudentNotice(data.error || "Không thể đọc tệp danh sách sinh viên.");
      }
    } finally {
      setUploadingRoster(false);
    }
  };

  const handleDownloadSampleRosterCsv = () => {
    const csv =
      "\uFEFFMSSV,Họ và tên,Email,Lớp\r\n" +
      "2153010010,Nguyễn Quốc An,2153010010@student.ctump.edu.vn,YK47-A\r\n" +
      "2153010011,Lê Minh Anh,2153010011@student.ctump.edu.vn,YK47-A\r\n" +
      "2153010012,Trần Mỹ Duyên,2153010012@student.ctump.edu.vn,DH47-B\r\n";
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Mau_DanhSach_SinhVien_CTUMP.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBulkImportStudents = async (e: React.FormEvent) => {
    e.preventDefault();
    setStudentNotice(null);
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const parsed = lines.map((line) => {
      const parts = line.split(/[,\t;]+/).map((p) => p.trim());
      return {
        email: parts[0] || "",
        fullName: parts[1] || "",
        className: parts[2] || "CTUMP",
      };
    });

    const res = await fetch("/api/lecturer/students", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ students: parsed }),
    });
    const data = await res.json();
    if (res.ok) {
      setStudentNotice(
        `Import hoàn tất: Tạo mới ${data.createdCount} sinh viên, bỏ qua ${data.skippedCount} dòng.`
      );
      await loadStudents();
      await loadAttendance();
    } else {
      setStudentNotice(data.error || "Import thất bại.");
    }
  };

  const handleResetStudentPassword = async (studentId: string, email: string) => {
    if (!window.confirm(`Đặt lại mật khẩu mặc định 123456 cho ${email}?`)) return;
    const res = await fetch("/api/lecturer/students", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset_password", studentId }),
    });
    const data = await res.json();
    if (res.ok) {
      setStudentNotice(data.message);
      await loadStudents();
    }
  };

  const handleDeleteStudent = async (studentId: string, fullName: string, email: string) => {
    if (
      !window.confirm(
        `Xác nhận xóa học viên/sinh viên "${fullName}" (${email})?\nHành động này sẽ xóa tài khoản khỏi hệ thống.`
      )
    )
      return;
    const res = await fetch(`/api/lecturer/students?id=${studentId}`, { method: "DELETE" });
    if (res.ok) {
      setStudentNotice(`Đã xóa tài khoản sinh viên ${fullName} (${email}).`);
      await loadStudents();
      await loadAttendance();
      await loadClasses();
    }
  };

  const handleSaveStudentEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;
    setEditStudentErr(null);
    setSavingStudentEdit(true);
    try {
      const res = await fetch("/api/lecturer/students", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: editingStudent.id,
          fullName: editingStudent.fullName,
          studentCode: editingStudent.studentCode,
          email: editingStudent.email,
          className: editingStudent.className,
          newPassword: editingStudent.newPassword,
          mustChangePassword: editingStudent.mustChangePassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditStudentErr(data.error || "Không thể cập nhật sinh viên.");
      } else {
        setStudentNotice(data.message);
        setEditingStudent(null);
        await loadStudents();
        await loadAttendance();
        await loadClasses();
      }
    } catch {
      setEditStudentErr("Lỗi kết nối khi lưu thông tin sinh viên.");
    } finally {
      setSavingStudentEdit(false);
    }
  };

  const handleCreateClassroom = async (e: React.FormEvent) => {
    e.preventDefault();
    setClassNotice(null);
    const res = await fetch("/api/lecturer/classes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newClassName,
        academicYear: newClassYear,
        description: newClassDesc,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setClassNotice({ type: "err", text: data.error || "Không thể tạo lớp mới." });
    } else {
      setClassNotice({ type: "ok", text: data.message });
      setNewClassName("");
      setNewClassDesc("");
      await loadClasses();
      await loadStudents();
    }
  };

  const handleSaveRenameClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingClass) return;
    setClassNotice(null);
    const res = await fetch("/api/lecturer/classes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(renamingClass),
    });
    const data = await res.json();
    if (!res.ok) {
      setClassNotice({ type: "err", text: data.error || "Không thể cập nhật lớp." });
    } else {
      setClassNotice({ type: "ok", text: data.message });
      if (classFilter === renamingClass.oldName) setClassFilter(renamingClass.newName);
      setRenamingClass(null);
      await loadClasses();
      await loadStudents();
      await loadAttendance();
      await loadLessons();
    }
  };

  const handleDeleteClassroom = async (name: string) => {
    if (!window.confirm(`Xóa lớp trống "${name}"?`)) return;
    setClassNotice(null);
    const res = await fetch(`/api/lecturer/classes?name=${encodeURIComponent(name)}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) {
      setClassNotice({ type: "err", text: data.error || "Không thể xóa lớp." });
    } else {
      setClassNotice({ type: "ok", text: data.message });
      if (classFilter === name) setClassFilter("all");
      await loadClasses();
      await loadStudents();
    }
  };

  const handleSaveGoogleSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    setSheetStatus(null);
    const res = await fetch("/api/lecturer/google-sheet", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        googleSheetWebhookUrl: sheetUrl,
        googleSheetAutoSync: sheetAutoSync,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setSettings(data.settings);
      setSheetStatus({ type: "ok", text: "Đã lưu cấu hình đồng bộ Google Sheet thành công!" });
    } else {
      setSheetStatus({ type: "err", text: data.error || "Không thể lưu cấu hình." });
    }
  };

  const handleSyncNow = async () => {
    setSheetStatus(null);
    setSyncingSheet(true);
    try {
      const res = await fetch("/api/lecturer/google-sheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ webhookUrl: sheetUrl }),
      });
      const data = await res.json();
      if (res.ok) {
        setSheetStatus({ type: "ok", text: data.message });
        await loadGoogleSheetSettings();
      } else {
        setSheetStatus({ type: "err", text: data.error || "Đồng bộ thất bại." });
      }
    } finally {
      setSyncingSheet(false);
    }
  };

  const handleReplyQna = async (qnaId: string) => {
    const answer = (replyDrafts[qnaId] || "").trim();
    if (!answer) return;
    const res = await fetch(`/api/qna/${qnaId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answer }),
    });
    if (res.ok) {
      setReplyDrafts((prev) => ({ ...prev, [qnaId]: "" }));
      await loadQna();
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

  // Dropdown Menu Bar Groups — mỗi chức năng quản trị mở qua menu sổ!
  const menuGroups: DropdownGroup[] = [
    {
      id: "content",
      label: "Quản lý Học liệu",
      icon: <BookOpen className="h-4 w-4" />,
      items: [
        {
          id: "lessons_list",
          label: "Danh sách Bài giảng & Video",
          description: "Tìm kiếm, lọc và quản lý toàn bộ học liệu",
          icon: <BookOpen className="h-4 w-4" />,
          onSelect: () => setActiveView("lessons_list"),
        },
        {
          id: "upload_pptx",
          label: "Upload Bài giảng PPTX + Câu hỏi",
          description: "Tải lên file .pptx tự trích xuất slide & bộ câu hỏi chuyên cần",
          icon: <Upload className="h-4 w-4" />,
          onSelect: () => openAddLessonForChapter("pptx"),
        },
        {
          id: "upload_youtube",
          label: "Thêm Video YouTube (Dừng 5–10s)",
          description: "Dán link YouTube & cài đặt 4–5 câu hỏi dừng đúng giây",
          icon: <Video className="h-4 w-4" />,
          onSelect: () => openAddLessonForChapter("youtube"),
        },
      ],
    },
    {
      id: "games_exams",
      label: "Trò chơi & Kiểm tra",
      icon: <Gamepad2 className="h-4 w-4" />,
      items: [
        {
          id: "classroom_games",
          label: "Đấu trường Kahoot & Trò chơi trên lớp",
          description: "Thi đố cả lớp kiểu Kahoot (đồng hồ + thống kê A/B/C/D), Vòng quay gọi tên & tình huống 3D",
          icon: <Gamepad2 className="h-4 w-4" />,
          onSelect: () => setActiveView("classroom_games"),
        },
        {
          id: "justice_arena_3d",
          label: "Đấu trường Công lý 3D (Đối kháng nhóm)",
          description: "166 câu chuẩn CTUMP 2026 (4 chương), 6 kịch bản buổi đấu, 10 nhân vật 3D & báo cáo Excel 7 trang",
          icon: <Swords className="h-4 w-4" />,
          onSelect: () => setActiveView("justice_arena_3d"),
        },
        {
          id: "review_ch1_ch2",
          label: "Ôn tập 100 câu Chương 1 & 2 (TN + Điền từ)",
          description: "70 câu trắc nghiệm + 30 câu điền từ chuẩn giáo trình 2026, kèm xuất Excel/CSV",
          icon: <BookOpen className="h-4 w-4" />,
          onSelect: () => setActiveView("review_ch1_ch2"),
        },
        {
          id: "exams_manage",
          label: "Kiểm tra 400 SV & Giám sát rời màn hình",
          description: "Tạo đề trộn tự động, khóa màn hình & cảnh báo thoát ≥ 1 phút",
          icon: <ClipboardCheck className="h-4 w-4" />,
          onSelect: () => setActiveView("exams_manage"),
        },
      ],
    },
    {
      id: "students",
      label: "Sinh viên & Chuyên cần",
      icon: <Users className="h-4 w-4" />,
      items: [
        {
          id: "attendance_table",
          label: "Bảng điểm danh & Chuyên cần",
          description: "Theo dõi điểm bài giảng, thưởng trò chơi, điểm trừ & kiểm tra",
          icon: <FileSpreadsheet className="h-4 w-4" />,
          onSelect: () => {
            void loadAttendance();
            setActiveView("attendance_table");
          },
        },
        {
          id: "unstudied_reminders",
          label: "SV chưa học & Gửi Mail nhắc nhở",
          description: "Thống kê số lượng SV chưa học từng video, copy & gửi email BCC",
          icon: <Mail className="h-4 w-4" />,
          onSelect: () => setActiveView("unstudied_reminders"),
        },
        {
          id: "student_groups",
          label: "Quản lý Nhóm học tập & Nhóm trưởng",
          description: "Cấu hình số nhóm từng lớp (mặc định 6 nhóm), xem đề xuất & duyệt Nhóm trưởng",
          icon: <Users className="h-4 w-4" />,
          onSelect: () => setActiveView("student_groups"),
        },
        {
          id: "students_manage",
          label: "Quản lý tài khoản Sinh viên",
          description: "Thêm SV @student.ctump.edu.vn, đặt lại mật khẩu 123456",
          icon: <Users className="h-4 w-4" />,
          onSelect: () => setActiveView("students_manage"),
        },
        {
          id: "students_import",
          label: "Upload File Excel / CSV Danh sách SV",
          description: "Tải lên tệp .xlsx/.csv lên tới 400+ sinh viên chỉ trong 1 lần",
          icon: <UserPlus className="h-4 w-4" />,
          onSelect: () => setActiveView("students_import"),
        },
      ],
    },
    {
      id: "sheets",
      label: "Google Sheet & Xuất điểm",
      icon: <FileSpreadsheet className="h-4 w-4" />,
      accent: "red",
      items: [
        {
          id: "google_sheet",
          label: "Đồng bộ Google Sheet tự động",
          description: "Ghi nhận điểm danh & cộng điểm trực tiếp sang Google Sheets",
          icon: <CloudUpload className="h-4 w-4" />,
          onSelect: () => setActiveView("google_sheet"),
        },
        {
          id: "export_csv",
          label: "Tải file CSV (Mở Google Sheets/Excel)",
          description: "Xuất toàn bộ bảng điểm chuyên cần chuẩn tiếng Việt UTF-8",
          icon: <Download className="h-4 w-4" />,
          onSelect: () => {
            window.location.href = "/api/lecturer/attendance?format=csv";
          },
        },
      ],
    },
    {
      id: "qna_sys",
      label: "Chat, Hỏi đáp & Tài khoản",
      icon: <MessageSquare className="h-4 w-4" />,
      badge: pendingQnaCount,
      items: [
        {
          id: "chat_online",
          label: "Phòng Chat & Xem Sinh viên Online",
          description: "Theo dõi sinh viên đang trực tuyến & trao đổi lớp học",
          icon: <MessageCircle className="h-4 w-4" />,
          badge: onlineCount,
          onSelect: () => setActiveView("chat_online"),
        },
        {
          id: "qna_manage",
          label: "Trả lời câu hỏi Sinh viên",
          description: "Giải đáp thắc mắc riêng tư sinh viên gửi lên",
          icon: <HelpCircle className="h-4 w-4" />,
          badge: pendingQnaCount,
          onSelect: () => setActiveView("qna_manage"),
        },
        {
          id: "account_password",
          label: "Đổi mật khẩu Giảng viên",
          description: "Cập nhật mật khẩu tài khoản quản trị",
          icon: <KeyRound className="h-4 w-4" />,
          onSelect: () => setActiveView("account_password"),
        },
        {
          id: "logout",
          label: "Đăng xuất",
          description: "Thoát khỏi cổng Giảng viên",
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
        onOpenChat={() => setActiveView("chat_online")}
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
        helperText="Cổng Quản trị Giảng viên · Click các menu sổ để mở từng chức năng"
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:py-8">
        {slidePreview&&<TeacherSlides id={slidePreview} close={()=>setSlidePreview(null)}/>} 
        {/* KPI Overview Ribbon */}
        <section className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="card-surface flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-bold uppercase text-slate-400">Tổng học liệu</p>
              <p className="mt-1 text-2xl font-extrabold text-[#004389]">{lessons.length}</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-[#004389]">
              <BookOpen className="h-5 w-5" />
            </div>
          </div>
          <div className="card-surface flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-bold uppercase text-slate-400">Tổng sinh viên</p>
              <p className="mt-1 text-2xl font-extrabold text-[#004389]">{students.length}</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-[#004389]">
              <Users className="h-5 w-5" />
            </div>
          </div>
          <div className="card-surface flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-bold uppercase text-slate-400">Câu hỏi chờ trả lời</p>
              <p className="mt-1 text-2xl font-extrabold text-[#C8102E]">{pendingQnaCount}</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-[#C8102E]">
              <HelpCircle className="h-5 w-5" />
            </div>
          </div>
          <div className="card-surface flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-bold uppercase text-slate-400">Google Sheet</p>
              <p className="mt-1 text-sm font-extrabold text-emerald-700">
                {settings?.googleSheetWebhookUrl ? "Đã kết nối" : "Chưa cấu hình"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveView("google_sheet")}
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 transition hover:bg-emerald-100"
            >
              <FileSpreadsheet className="h-5 w-5" />
            </button>
          </div>
        </section>

        {/* QUICK-ACCESS BANNER: ĐẤU TRƯỜNG CÔNG LÝ 3D (Luôn hiển thị rõ cho Giảng viên ở màn hình chính) */}
        {activeView === "lessons_list" && (
          <section className="mb-6 overflow-hidden rounded-2xl border border-amber-300/60 bg-gradient-to-r from-[#0F1E33] via-[#1B3355] to-[#7A1C28] p-4 text-white shadow-md">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300 ring-1 ring-amber-300/40">
                  <Swords className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-extrabold tracking-tight sm:text-base">
                      Đấu Trường Công Lý 3D — Đối Kháng Theo Nhóm &amp; Chuyên Đề Y Dược
                    </h2>
                    {activeArenaRoom ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-200 ring-1 ring-emerald-300/40">
                        ● Phòng {activeArenaRoom.roomCode} đang mở · {activeArenaRoom.cohort} ·{" "}
                        {activeArenaRoom.memberCount} SV · {activeArenaRoom.questionCount} câu
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                        166 câu chuẩn CTUMP 2026 · 6 kịch bản · 10 nhân vật 3D
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-blue-100/90">
                    Xem song song <b>Sân Đấu 3D trực tiếp + Bảng Điều Khiển Giảng Viên</b>, giám
                    sát tất cả các nhóm, xem trước 166 câu hỏi &amp; đáp án và cộng điểm chuyên cần
                    lên Google Sheet.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveView("justice_arena_3d")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-sm transition hover:bg-amber-300"
                >
                  <Swords className="h-4 w-4" />
                  {activeArenaRoom
                    ? `Vào Xem Sân 3D & Điều hành (${activeArenaRoom.roomCode})`
                    : "Mở Đấu Trường Công Lý 3D"}
                </button>
                {activeArenaRoom && (
                  <a
                    href={`/games/dau-truong-cong-ly-3d/index.html?lms=live&seat=screen&room=${encodeURIComponent(
                      activeArenaRoom.roomCode
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-white/25"
                  >
                    Mở Máy chiếu 3D (Tab riêng)
                  </a>
                )}
              </div>
            </div>
          </section>
        )}

        {/* VIEW 1: LESSONS LIST */}
        {activeView === "lessons_list" && (
          <div className="space-y-4">
            <div className="card-surface flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={lessonSearch}
                  onChange={(e) => setLessonSearch(e.target.value)}
                  placeholder="Tìm kiếm bài giảng PPTX hoặc Video YouTube..."
                  className="input-field pl-10"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={lessonTypeFilter}
                  onChange={(e) =>
                    setLessonTypeFilter(e.target.value as "all" | "youtube" | "pptx")
                  }
                  className="input-field w-auto"
                >
                  <option value="all">Mọi loại học liệu</option>
                  <option value="pptx">Bài giảng PPTX</option>
                  <option value="youtube">Video YouTube</option>
                </select>
                <select
                  value={lessonChapterFilter}
                  onChange={(e) => setLessonChapterFilter(e.target.value)}
                  className="input-field w-auto"
                >
                  <option value="all">Tất cả chương</option>
                  {allChapterOptions.map((ch) => (
                    <option key={ch} value={ch}>
                      {ch}
                    </option>
                  ))}
                </select>
                <CourseImport done={loadLessons}/><VideoImport/>
                <button
                  type="button"
                  onClick={() => openAddLessonForChapter("pptx")}
                  className="btn-primary py-2 text-xs"
                >
                  <Upload className="h-4 w-4" />
                  Upload PPTX
                </button>
                <button
                  type="button"
                  onClick={() => openAddLessonForChapter("youtube")}
                  className="btn-crimson py-2 text-xs"
                >
                  <Video className="h-4 w-4" />
                  Thêm YouTube
                </button>
              </div>
            </div>

            {/* LESSONS GROUPED BY CHAPTER WITH 1-CLICK "+ THÊM BÀI GIẢNG" & "+ THÊM VIDEO" PER CHAPTER */}
            <div className="space-y-6">
              {groupedLessonsByChapter.map(([chapterName, chapterLessons]) => (
                <div key={chapterName} className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#004389]/20 bg-gradient-to-r from-[#004389]/10 via-blue-50/70 to-white px-4 py-3">
                    <div className="flex items-center gap-2">
                      <BookOpen className="h-4 w-4 text-[#004389]" />
                      <h3 className="text-sm font-extrabold text-[#004389] sm:text-base">
                        {chapterName}
                      </h3>
                      <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-extrabold text-[#004389] ring-1 ring-[#004389]/20">
                        {chapterLessons.length} học liệu
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openAddLessonForChapter("pptx", chapterName)}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#004389] px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#00336E]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Thêm Bài giảng PPTX
                      </button>
                      <button
                        type="button"
                        onClick={() => openAddLessonForChapter("youtube", chapterName)}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#C8102E] px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-red-700"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Thêm Video YouTube
                      </button>
                    </div>
                  </div>

                  {chapterLessons.length === 0 ? (
                    <div className="card-surface p-6 text-center text-xs font-semibold text-slate-500">
                      Chưa có bài giảng hay video nào trong <strong>{chapterName}</strong>. Nhấn nút{" "}
                      <strong>+ Thêm Bài giảng PPTX</strong> hoặc{" "}
                      <strong>+ Thêm Video YouTube</strong> ở thanh trên để thêm ngay!
                    </div>
                  ) : (
                    <div className="grid gap-4 md:grid-cols-2">
                      {chapterLessons.map((l) => (
                        <div key={l.id} className="card-surface p-5">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                  l.type === "youtube"
                                    ? "bg-red-50 text-[#C8102E]"
                                    : "bg-blue-50 text-[#004389]"
                                }`}
                              >
                                {l.type === "youtube" ? (
                                  <PlayCircle className="h-3.5 w-3.5" />
                                ) : (
                                  <FileText className="h-3.5 w-3.5" />
                                )}
                                {l.type === "youtube" ? "Video YouTube" : "Bài giảng PPTX"}
                              </span>
                              <span className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                                <Lock className="h-3 w-3 text-[#004389]" />
                                {l.targetClass && l.targetClass !== "all"
                                  ? `Riêng lớp ${l.targetClass}`
                                  : "Tất cả lớp"}
                              </span>
                              <p className="mt-2 text-xs font-semibold text-slate-400">{l.chapter}</p>
                              <h3 className="mt-0.5 text-base font-extrabold text-[#004389]">
                                {l.title}
                              </h3>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteLesson(l.id, l.title)}
                              title="Xóa bài giảng"
                              className="rounded-lg p-2 text-slate-400 transition hover:bg-red-50 hover:text-[#C8102E]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                          <p className="mt-2 line-clamp-2 text-xs text-slate-600">{l.description}</p>
                          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs font-semibold text-slate-600">
                            <span className="rounded-lg bg-slate-100 px-2.5 py-1">
                              {l.questionCount} câu hỏi
                            </span>
                            <span className="rounded-lg bg-slate-100 px-2.5 py-1">
                              Dừng {l.defaultTimeoutSeconds}s/câu
                            </span>
                            <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-[#004389]">
                              Tối đa {l.attendancePoints}đ
                            </span>
                            <span className="rounded-lg bg-red-50 px-2.5 py-1 text-[#C8102E]">
                              Trừ -{l.penaltyPoints}đ nếu bỏ lỡ
                            </span>
                            {l.type === "youtube" && (
                              <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-bold text-emerald-800">
                                {(l.maxAttempts || 1) > 1
                                  ? `Cho xem & làm lại: ${l.maxAttempts} lượt (Điểm cao nhất)`
                                  : "Làm bài: 1 lượt"}
                              </span>
                            )}
                            {l.type === "pptx" && (
                              <span className="rounded-lg bg-slate-100 px-2.5 py-1">
                                {l.slideCount ? l.slideCount+" slides" : "PowerPoint"}
                              </span>
                            )}
                          </div>

                          {/* Schedule Deadline & Unstudied Student Quick Actions */}
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/90 px-3 py-2 text-xs">
                            <div className="flex flex-wrap items-center gap-2 text-slate-600">
                              <CalendarClock className="h-3.5 w-3.5 text-[#004389]" />
                              {l.availableFrom || l.availableUntil ? (
                                <span>
                                  {l.availableFrom
                                    ? `Mở: ${new Date(l.availableFrom).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })}`
                                    : "Mở ngay"}
                                  {l.availableUntil
                                    ? ` → Hạn: ${new Date(l.availableUntil).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })}`
                                    : ""}
                                </span>
                              ) : (
                                <span className="text-slate-400">Chưa giới hạn thời gian</span>
                              )}
                              {l.scheduleStatus === "expired" && (
                                <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-extrabold text-[#C8102E]">
                                  Hết hạn
                                </span>
                              )}
                              {l.scheduleStatus === "upcoming" && (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                                  Sắp mở
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void openLessonEditor(l)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#004389] hover:bg-blue-50"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                {l.type === "youtube"
                                  ? "Sửa Link, Mốc câu hỏi & Thời hạn"
                                  : "Sửa bài / Số lần & Thời hạn"}
                              </button>
                              {l.type==="pptx"&&<button type="button" className="rounded-lg bg-blue-800 px-3 py-1 text-xs font-bold text-white" onClick={()=>setSlidePreview(l.id)}>Xem trước slide</button>}
                              <button
                                type="button"
                                onClick={() => {
                                  setUnstudiedInitialLessonId(l.id);
                                  setActiveView("unstudied_reminders");
                                }}
                                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                                  (l.unstudiedStats?.unstudiedCount || 0) > 0
                                    ? "bg-red-50 text-[#C8102E] ring-1 ring-red-200 hover:bg-[#C8102E] hover:text-white"
                                    : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                                }`}
                              >
                                <Mail className="h-3.5 w-3.5" />
                                Chưa học: {l.unstudiedStats?.unstudiedCount ?? 0}/
                                {l.unstudiedStats?.totalEligible ?? 0} SV
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* MODAL: EDIT YOUTUBE LINK, QUESTION TIMESTAMPS, SCHEDULE & CLASS SCOPE */}
            {editingScheduleLesson && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
                <form
                  onSubmit={handleSaveLessonSchedule}
                  className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
                    <h4 className="flex items-center gap-2 text-base font-extrabold text-[#004389]">
                      <Pencil className="h-4 w-4 text-[#C8102E]" />
                      {editingScheduleLesson.type === "youtube"
                        ? "Chỉnh sửa Link YouTube, Mốc câu hỏi & Thời hạn"
                        : "Chỉnh sửa Bài giảng, Chương & Thời hạn"}
                    </h4>
                    <button
                      type="button"
                      onClick={() => setEditingScheduleLesson(null)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-600">
                          Tiêu đề bài giảng / video *
                        </label>
                        <input
                          type="text"
                          required
                          value={editingScheduleLesson.title}
                          onChange={(e) =>
                            setEditingScheduleLesson({
                              ...editingScheduleLesson,
                              title: e.target.value,
                            })
                          }
                          className="input-field text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-600">
                          Thuộc Chương / Chủ đề *
                        </label>
                        <input
                          type="text"
                          required
                          list="ctump-chapters-datalist"
                          value={editingScheduleLesson.chapter}
                          onChange={(e) =>
                            setEditingScheduleLesson({
                              ...editingScheduleLesson,
                              chapter: e.target.value,
                            })
                          }
                          className="input-field text-xs"
                        />
                        <datalist id="ctump-chapters-datalist">
                          {allChapterOptions.map((ch) => (
                            <option key={ch} value={ch} />
                          ))}
                        </datalist>
                      </div>
                    </div>

                    {editingScheduleLesson.type === "youtube" && (
                      <div className="grid gap-3 rounded-xl border border-red-100 bg-red-50/40 p-3.5 sm:grid-cols-12">
                        <div className="sm:col-span-9">
                          <label className="mb-1 block text-xs font-extrabold text-[#C8102E]">
                            Đường link Video YouTube *
                          </label>
                          <input
                            type="url"
                            required
                            value={editingScheduleLesson.youtubeUrl}
                            onChange={(e) =>
                              setEditingScheduleLesson({
                                ...editingScheduleLesson,
                                youtubeUrl: e.target.value,
                              })
                            }
                            placeholder="https://youtu.be/..."
                            className="input-field font-mono text-xs"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="mb-1 block text-xs font-bold text-slate-600">
                            Thời lượng ({formatSecMMSS(editingScheduleLesson.durationSeconds)})
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={editingScheduleLesson.durationSeconds}
                            onChange={(e) =>
                              setEditingScheduleLesson({
                                ...editingScheduleLesson,
                                durationSeconds: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="input-field font-mono text-xs"
                          />
                        </div>
                      </div>
                    )}

                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-600">
                          Thời hạn bắt đầu
                        </label>
                        <input
                          type="datetime-local"
                          value={editingScheduleLesson.availableFrom}
                          onChange={(e) =>
                            setEditingScheduleLesson({
                              ...editingScheduleLesson,
                              availableFrom: e.target.value,
                            })
                          }
                          className="input-field text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-600">
                          Thời hạn kết thúc / Hạn chót
                        </label>
                        <input
                          type="datetime-local"
                          value={editingScheduleLesson.availableUntil}
                          onChange={(e) =>
                            setEditingScheduleLesson({
                              ...editingScheduleLesson,
                              availableUntil: e.target.value,
                            })
                          }
                          className="input-field text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-600">
                          Phạm vi lớp được xem
                        </label>
                        <select
                          value={editingScheduleLesson.targetClass}
                          onChange={(e) =>
                            setEditingScheduleLesson({
                              ...editingScheduleLesson,
                              targetClass: e.target.value,
                            })
                          }
                          className="input-field text-xs"
                        >
                          <option value="all">Tất cả các lớp</option>
                          {classes.map((c) => (
                            <option key={c} value={c}>
                              Chỉ riêng lớp {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                      <label className="mb-1 block text-xs font-extrabold text-emerald-900">
                        Số lần xem &amp; làm lại tối đa (Điểm số lấy cao nhất)
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          max={99}
                          value={editingScheduleLesson.maxAttempts}
                          onChange={(e) =>
                            setEditingScheduleLesson({
                              ...editingScheduleLesson,
                              maxAttempts: Math.max(1, Math.min(99, Number(e.target.value) || 1)),
                            })
                          }
                          className="w-24 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-center font-mono text-sm font-extrabold text-[#004389]"
                        />
                        {[1, 2, 3, 5, 10].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() =>
                              setEditingScheduleLesson({
                                ...editingScheduleLesson,
                                maxAttempts: n,
                              })
                            }
                            className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                              editingScheduleLesson.maxAttempts === n
                                ? "bg-[#004389] text-white shadow-sm"
                                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-blue-50"
                            }`}
                          >
                            {n} lần
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* CHECKPOINT TIMESTAMPS & QUESTIONS EDITOR FOR YOUTUBE VIDEOS */}
                    {editingScheduleLesson.type === "youtube" && (
                      <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h5 className="text-xs font-extrabold uppercase tracking-wider text-[#004389]">
                              Bảng mốc dừng Video &amp; Câu hỏi ({editingScheduleLesson.questions.length} câu)
                            </h5>
                            <p className="text-[11px] text-slate-500">
                              Chỉnh giây dừng, thời gian làm bài (5–10s) hoặc nội dung câu hỏi. Dữ
                              liệu bài làm trước đó của sinh viên vẫn được bảo toàn.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setEditingScheduleLesson((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      questionsEdited: true,
                                      questions: [
                                        ...prev.questions,
                                        {
                                          prompt: "",
                                          options: ["", "", "", ""],
                                          correctOptionIndex: 0,
                                          explanation: "",
                                          triggerTimeSeconds:
                                            (prev.questions[prev.questions.length - 1]
                                              ?.triggerTimeSeconds || 60) + 120,
                                          timeLimitSeconds: 8,
                                          points: 1,
                                          penaltyPoints: 2,
                                        },
                                      ],
                                    }
                                  : prev
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[#004389] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-blue-900"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Thêm mốc câu hỏi
                          </button>
                        </div>

                        {editingScheduleLesson.loadingQuestions ? (
                          <p className="py-4 text-center text-xs text-slate-500">
                            Đang tải danh sách mốc dừng &amp; câu hỏi...
                          </p>
                        ) : (
                          <div className="space-y-2.5">
                            {editingScheduleLesson.questions.map((q, qIdx) => (
                              <div
                                key={q.id || `new_${qIdx}`}
                                className="rounded-xl border border-slate-200 bg-white p-3 text-xs"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                                  <span className="font-extrabold text-[#004389]">
                                    Câu {qIdx + 1} · Dừng tại{" "}
                                    <span className="rounded bg-red-50 px-1.5 py-0.5 font-mono text-[#C8102E]">
                                      {formatSecMMSS(q.triggerTimeSeconds)}
                                    </span>
                                  </span>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <label className="flex items-center gap-1 text-[11px] font-bold text-slate-600">
                                      Giây dừng:
                                      <input
                                        type="number"
                                        min={3}
                                        value={q.triggerTimeSeconds}
                                        onChange={(e) => {
                                          const val = Math.max(3, Number(e.target.value) || 3);
                                          setEditingScheduleLesson((prev) =>
                                            prev
                                              ? {
                                                  ...prev,
                                                  questionsEdited: true,
                                                  questions: prev.questions.map((item, idx) =>
                                                    idx === qIdx
                                                      ? { ...item, triggerTimeSeconds: val }
                                                      : item
                                                  ),
                                                }
                                              : prev
                                          );
                                        }}
                                        className="w-20 rounded border border-slate-300 px-2 py-0.5 font-mono text-xs font-bold text-[#004389]"
                                      />
                                    </label>
                                    <label className="flex items-center gap-1 text-[11px] font-bold text-slate-600">
                                      Làm bài (s):
                                      <input
                                        type="number"
                                        min={5}
                                        max={60}
                                        value={q.timeLimitSeconds}
                                        onChange={(e) => {
                                          const val = Math.max(
                                            5,
                                            Math.min(60, Number(e.target.value) || 8)
                                          );
                                          setEditingScheduleLesson((prev) =>
                                            prev
                                              ? {
                                                  ...prev,
                                                  questionsEdited: true,
                                                  questions: prev.questions.map((item, idx) =>
                                                    idx === qIdx
                                                      ? { ...item, timeLimitSeconds: val }
                                                      : item
                                                  ),
                                                }
                                              : prev
                                          );
                                        }}
                                        className="w-16 rounded border border-slate-300 px-2 py-0.5 font-mono text-xs font-bold text-emerald-700"
                                      />
                                    </label>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditingScheduleLesson((prev) =>
                                          prev
                                            ? {
                                                ...prev,
                                                questionsEdited: true,
                                                questions: prev.questions.filter(
                                                  (_, idx) => idx !== qIdx
                                                ),
                                              }
                                            : prev
                                        )
                                      }
                                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-[#C8102E]"
                                      title="Xóa câu hỏi này"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>

                                <input
                                  type="text"
                                  value={q.prompt}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setEditingScheduleLesson((prev) =>
                                      prev
                                        ? {
                                            ...prev,
                                            questionsEdited: true,
                                            questions: prev.questions.map((item, idx) =>
                                              idx === qIdx ? { ...item, prompt: val } : item
                                            ),
                                          }
                                        : prev
                                    );
                                  }}
                                  placeholder="Nội dung câu hỏi..."
                                  className="input-field mt-2 py-1.5 text-xs font-semibold"
                                />

                                <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                                  {q.options.map((opt, oIdx) => (
                                    <div key={oIdx} className="flex items-center gap-1.5">
                                      <input
                                        type="radio"
                                        name={`edit_q_ans_${qIdx}`}
                                        checked={q.correctOptionIndex === oIdx}
                                        onChange={() =>
                                          setEditingScheduleLesson((prev) =>
                                            prev
                                              ? {
                                                  ...prev,
                                                  questionsEdited: true,
                                                  questions: prev.questions.map((item, idx) =>
                                                    idx === qIdx
                                                      ? { ...item, correctOptionIndex: oIdx }
                                                      : item
                                                  ),
                                                }
                                              : prev
                                          )
                                        }
                                        className="accent-emerald-600"
                                      />
                                      <span className="font-bold text-[#004389]">
                                        {"ABCD"[oIdx]}.
                                      </span>
                                      <input
                                        type="text"
                                        value={opt}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          setEditingScheduleLesson((prev) =>
                                            prev
                                              ? {
                                                  ...prev,
                                                  questionsEdited: true,
                                                  questions: prev.questions.map((item, idx) => {
                                                    if (idx !== qIdx) return item;
                                                    const nextOpts = [...item.options] as [
                                                      string,
                                                      string,
                                                      string,
                                                      string,
                                                    ];
                                                    nextOpts[oIdx] = val;
                                                    return { ...item, options: nextOpts };
                                                  }),
                                                }
                                              : prev
                                          );
                                        }}
                                        className="input-field py-1 text-xs"
                                      />
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {scheduleErr && (
                      <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-[#C8102E]">
                        {scheduleErr}
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end gap-2 border-t border-slate-100 px-6 py-4">
                    <button
                      type="button"
                      onClick={() => setEditingScheduleLesson(null)}
                      className="btn-outline"
                    >
                      Hủy
                    </button>
                    <button type="submit" disabled={savingSchedule} className="btn-crimson">
                      <Save className="h-4 w-4" />
                      {savingSchedule ? "Đang lưu..." : "Lưu thay đổi"}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* VIEW 2 & 3: UPLOAD PPTX OR YOUTUBE LESSON + DYNAMIC QUESTIONS */}
        {(activeView === "upload_pptx" || activeView === "upload_youtube") && (
          <form
            onSubmit={(e) =>
              handleCreateLesson(e, activeView === "upload_pptx" ? "pptx" : "youtube")
            }
            className="space-y-6"
          >
            <div className="card-surface p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="flex items-center gap-2 text-lg font-extrabold text-[#004389]">
                    {activeView === "upload_pptx" ? (
                      <Upload className="h-5 w-5 text-[#004389]" />
                    ) : (
                      <Video className="h-5 w-5 text-[#C8102E]" />
                    )}
                    {activeView === "upload_pptx"
                      ? "Upload Bài giảng PowerPoint (.pptx) & Bộ câu hỏi chuyên cần"
                      : "Thêm Video YouTube Tương tác (Dừng đúng giây trả lời 5–10s)"}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {activeView === "upload_pptx"
                      ? "Hệ thống tự động trích xuất toàn bộ slide từ tệp .pptx để sinh viên xem trực tuyến trước khi làm bài điểm danh."
                      : "Dán đường link YouTube và thiết lập số lượng câu hỏi linh hoạt (mặc định 4–5 câu), mốc giây dừng và thời gian làm bài 5–10 giây."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveView("lessons_list")}
                  className="btn-outline py-2 text-xs"
                >
                  Danh sách học liệu
                </button>
              </div>

              <div className="mt-5 grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Chọn Chương / Chủ đề *
                  </label>
                  <select
                    value={formCustomChapterMode ? "__new__" : formChapter}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === "__new__") {
                        setFormCustomChapterMode(true);
                        setFormChapter("");
                      } else {
                        setFormCustomChapterMode(false);
                        setFormChapter(val);
                      }
                    }}
                    className="input-field font-bold text-[#004389]"
                  >
                    {allChapterOptions.map((ch) => (
                      <option key={ch} value={ch}>
                        {ch}
                      </option>
                    ))}
                    <option value="__new__">+ Tạo Chương mới (Chương 5, Chương 6...)</option>
                  </select>
                  {formCustomChapterMode && (
                    <input
                      type="text"
                      required
                      value={formChapter}
                      onChange={(e) => setFormChapter(e.target.value)}
                      placeholder="Nhập tên Chương mới (VD: Chương 5: Pháp luật Lao động & BHYT)"
                      className="input-field mt-2 text-xs"
                    />
                  )}
                </div>

                <div>
                  <label className="mb-1 flex items-center justify-between text-xs font-bold text-slate-600">
                    <span>Tiêu đề {activeView === "upload_pptx" ? "bài giảng" : "video"} *</span>
                    <span className="text-[11px] font-semibold text-[#004389]">
                      Chọn nhanh số bài:
                    </span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder={
                      activeView === "upload_pptx"
                        ? "Ví dụ: Bài 2: Bộ máy Nhà nước CHXHCN Việt Nam"
                        : "Ví dụ: Video 3: Pháp luật về Phòng chống tham nhũng"
                    }
                    className="input-field"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {[1, 2, 3, 4, 5, 6].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() =>
                          applyLessonNumberPrefix(
                            num,
                            activeView === "upload_pptx" ? "pptx" : "youtube"
                          )
                        }
                        className={`rounded-md px-2 py-0.5 text-[11px] font-bold transition ${
                          formLessonNumber === num
                            ? "bg-[#004389] text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-blue-50 hover:text-[#004389]"
                        }`}
                      >
                        {activeView === "upload_pptx" ? `Bài ${num}` : `Video ${num}`}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Phạm vi lớp được xem (cách ly giữa các lớp)
                  </label>
                  <select
                    value={formTargetClass}
                    onChange={(e) => setFormTargetClass(e.target.value)}
                    className="input-field"
                  >
                    <option value="all">Tất cả các lớp (dùng chung)</option>
                    {classes.map((c) => (
                      <option key={c} value={c}>
                        Chỉ riêng lớp {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Thời hạn bắt đầu mở học (tùy chọn)
                  </label>
                  <input
                    type="datetime-local"
                    value={formAvailableFrom}
                    onChange={(e) => setFormAvailableFrom(e.target.value)}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Thời hạn kết thúc / Hạn chót học (tùy chọn)
                  </label>
                  <input
                    type="datetime-local"
                    value={formAvailableUntil}
                    onChange={(e) => setFormAvailableUntil(e.target.value)}
                    className="input-field"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Mô tả tóm tắt
                  </label>
                  <textarea
                    rows={2}
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Mục tiêu học tập, yêu cầu tự nghiên cứu..."
                    className="input-field"
                  />
                </div>

                {activeView === "upload_pptx" ? (
                  <div className="md:col-span-2">
                    <label className="mb-1.5 block text-xs font-bold text-slate-600">
                      Chọn tệp bài giảng PowerPoint (.pptx, tối đa 15MB) *
                    </label>
                    <input
                      type="file"
                      accept=".pptx"
                      required
                      onChange={(e) => setFormPptxFile(e.target.files?.[0] || null)}
                      className="block w-full cursor-pointer rounded-xl border-2 border-dashed border-[#004389]/30 bg-blue-50/40 p-4 text-sm text-slate-700 file:mr-4 file:rounded-lg file:border-0 file:bg-[#004389] file:px-4 file:py-2 file:text-xs file:font-bold file:text-white hover:border-[#004389]"
                    />
                  </div>
                ) : (
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Đường link Video YouTube *
                    </label>
                    <input
                      type="url"
                      required
                      value={formYoutubeUrl}
                      onChange={(e) => setFormYoutubeUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=..."
                      className="input-field"
                    />
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 md:col-span-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Tổng điểm chuyên cần
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      step={0.5}
                      value={formAttendancePoints}
                      onChange={(e) => setFormAttendancePoints(Number(e.target.value))}
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Điểm trừ khi không làm bài
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      step={0.5}
                      value={formPenaltyPoints}
                      onChange={(e) => setFormPenaltyPoints(Number(e.target.value))}
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-600">
                      Thời gian dừng làm bài (5–10 giây)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={30}
                      value={formDefaultTimeout}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setFormDefaultTimeout(val);
                        setDraftQuestions((prev) =>
                          prev.map((q) => ({ ...q, timeLimitSeconds: val }))
                        );
                      }}
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-emerald-800">
                      Số lần xem &amp; làm lại (Điểm cao nhất)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={formMaxAttempts}
                      onChange={(e) =>
                        setFormMaxAttempts(Math.max(1, Math.min(99, Number(e.target.value) || 1)))
                      }
                      className="input-field border-emerald-300 font-bold text-[#004389]"
                    />
                    <div className="mt-1 flex flex-wrap gap-1">
                      {[1, 2, 3, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setFormMaxAttempts(n)}
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            formMaxAttempts === n
                              ? "bg-[#004389] text-white"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                          }`}
                        >
                          {n} lần
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Dynamic Questions Builder (4-5 or custom number of questions!) */}
            <div className="card-surface p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-base font-extrabold text-[#004389]">
                    Danh sách câu hỏi chuyên cần ({draftQuestions.length} câu — linh hoạt thay đổi)
                  </h4>
                  <p className="text-xs text-slate-500">
                    Giảng viên có thể thêm/bớt số câu tùy từng bài giảng hoặc video (khuyến nghị 4–5
                    câu/video).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDraftQuestions((prev) => [
                      ...prev,
                      createEmptyQuestion(prev.length, formDefaultTimeout),
                    ])
                  }
                  className="btn-outline py-2 text-xs"
                >
                  <Plus className="h-4 w-4 text-[#004389]" />
                  Thêm câu hỏi
                </button>
              </div>

              <div className="mt-4 space-y-4">
                {draftQuestions.map((q, qIdx) => (
                  <div
                    key={qIdx}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-lg bg-[#004389] px-2.5 py-1 text-xs font-bold text-white">
                        Câu hỏi #{qIdx + 1}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {activeView === "upload_youtube" && (
                          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                            Dừng tại giây:
                            <input
                              type="number"
                              min={3}
                              value={q.triggerTimeSeconds}
                              onChange={(e) => {
                                const v = Number(e.target.value);
                                setDraftQuestions((prev) =>
                                  prev.map((item, idx) =>
                                    idx === qIdx ? { ...item, triggerTimeSeconds: v } : item
                                  )
                                );
                              }}
                              className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold"
                            />
                          </label>
                        )}
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                          Thời gian (s):
                          <input
                            type="number"
                            min={5}
                            max={30}
                            value={q.timeLimitSeconds}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setDraftQuestions((prev) =>
                                prev.map((item, idx) =>
                                  idx === qIdx ? { ...item, timeLimitSeconds: v } : item
                                )
                              );
                            }}
                            className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold"
                          />
                        </label>
                        {draftQuestions.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraftQuestions((prev) => prev.filter((_, idx) => idx !== qIdx))
                            }
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#C8102E]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <input
                      type="text"
                      value={q.prompt}
                      onChange={(e) => {
                        const v = e.target.value;
                        setDraftQuestions((prev) =>
                          prev.map((item, idx) => (idx === qIdx ? { ...item, prompt: v } : item))
                        );
                      }}
                      placeholder={`Nhập nội dung câu hỏi #${qIdx + 1}...`}
                      className="input-field mt-3"
                    />

                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {q.options.map((opt, oIdx) => (
                        <div key={oIdx} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name={`correct-${qIdx}`}
                            checked={q.correctOptionIndex === oIdx}
                            onChange={() =>
                              setDraftQuestions((prev) =>
                                prev.map((item, idx) =>
                                  idx === qIdx ? { ...item, correctOptionIndex: oIdx } : item
                                )
                              )
                            }
                            className="h-4 w-4 accent-[#004389]"
                            title="Chọn làm đáp án đúng"
                          />
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => {
                              const v = e.target.value;
                              setDraftQuestions((prev) =>
                                prev.map((item, idx) => {
                                  if (idx !== qIdx) return item;
                                  const nextOpts = [...item.options] as [
                                    string,
                                    string,
                                    string,
                                    string,
                                  ];
                                  nextOpts[oIdx] = v;
                                  return { ...item, options: nextOpts };
                                })
                              );
                            }}
                            placeholder={`Đáp án ${String.fromCharCode(65 + oIdx)}`}
                            className="input-field py-2 text-xs"
                          />
                        </div>
                      ))}
                    </div>

                    <input
                      type="text"
                      value={q.explanation}
                      onChange={(e) => {
                        const v = e.target.value;
                        setDraftQuestions((prev) =>
                          prev.map((item, idx) =>
                            idx === qIdx ? { ...item, explanation: v } : item
                          )
                        );
                      }}
                      placeholder="Giải thích ngắn sau khi sinh viên trả lời (không bắt buộc)..."
                      className="input-field mt-2.5 py-2 text-xs"
                    />
                  </div>
                ))}
              </div>

              {lessonFeedback && (
                <div
                  className={`mt-4 flex items-center gap-2 rounded-xl border p-3.5 text-sm font-semibold ${
                    lessonFeedback.type === "ok"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-red-200 bg-red-50 text-[#C8102E]"
                  }`}
                >
                  {lessonFeedback.type === "ok" ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0" />
                  )}
                  <span>{lessonFeedback.text}</span>
                </div>
              )}

              <div className="mt-5 flex justify-end gap-2">
                {activeView === "upload_pptx" && (
                  <button type="button" className="btn-outline" disabled={submittingLesson}
                    onClick={e => handleCreateLesson(e, "pptx", true)}>
                    Kiểm tra lưu thử (không đăng)
                  </button>
                )}
                <button
                  type="submit"
                  disabled={submittingLesson}
                  className={activeView === "upload_youtube" ? "btn-crimson" : "btn-primary"}
                >
                  {submittingLesson
                    ? "Đang xử lý & lưu..."
                    : activeView === "upload_pptx"
                      ? "Tải lên Bài giảng PPTX & Câu hỏi"
                      : "Lưu Video YouTube & Câu hỏi tương tác"}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* VIEW: JUSTICE ARENA 3D */}
        {activeView === "justice_arena_3d" && (
          <JusticeArena3DGame
            role="lecturer"
            classes={classes}
            onRewardSaved={() => void loadAttendance()}
          />
        )}

        {/* VIEW: REVIEW 100 QUESTIONS CH1 & CH2 */}
        {activeView === "review_ch1_ch2" && <ReviewBankCh1Ch2 role="lecturer" />}

        {/* VIEW: OFFLINE CLASSROOM GAMES */}
        {activeView === "classroom_games" && (<><LawRoom classes={classes} refresh={()=>void loadAttendance()} />
          <ClassroomGameLecturer
            students={students}
            classes={classes}
            onOpenStudentUpload={() => setActiveView("students_import")}
            onScoresChanged={() => {
              void loadStudents();
              void loadAttendance();
            }}
          /></>
        )}

        {/* VIEW: 400-STUDENT EXAM & PROCTOR MONITOR */}
        {activeView === "exams_manage" && <ExamLecturerManager classes={classes} />}

        {/* VIEW: UNSTUDIED STUDENTS & EMAIL REMINDER */}
        {activeView === "unstudied_reminders" && (
          <UnstudiedReminderPanel
            lessons={lessons}
            classes={classes}
            initialLessonId={unstudiedInitialLessonId}
          />
        )}

        {/* VIEW 4: ATTENDANCE SUMMARY TABLE */}
        {activeView === "attendance_table" && (
          <div className="space-y-4">
            <div className="card-surface flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Tìm kiếm MSSV, họ tên, email sinh viên..."
                  className="input-field pl-10"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="input-field w-auto"
                >
                  <option value="all">Tất cả các lớp</option>
                  {classes.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setOnlyPenalized((v) => !v)}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    onlyPenalized
                      ? "border-[#C8102E] bg-[#C8102E] text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <Filter className="mr-1 inline h-3.5 w-3.5" />
                  Chỉ SV bị trừ điểm
                </button>
                <a
                  href="/api/lecturer/attendance?format=csv"
                  className="btn-outline py-2 text-xs"
                >
                  <Download className="h-4 w-4 text-[#004389]" />
                  Xuất CSV
                </a>
                <button
                  type="button"
                  onClick={() => setActiveView("google_sheet")}
                  className="btn-crimson py-2 text-xs"
                >
                  <CloudUpload className="h-4 w-4" />
                  Đồng bộ Google Sheet
                </button>
              </div>
            </div>

            <div className="card-surface overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#004389] text-xs font-bold uppercase text-white">
                    <tr>
                      <th className="px-4 py-3">MSSV</th>
                      <th className="px-4 py-3">Họ và tên</th>
                      <th className="px-4 py-3">Lớp</th>
                      <th className="px-4 py-3 text-center">Hoàn thành</th>
                      <th className="px-4 py-3 text-center">Đúng / Sai / Bỏ lỡ</th>
                      <th className="px-4 py-3 text-center">Điểm trừ</th>
                      <th className="px-4 py-3 text-center">Thưởng Game</th>
                      <th className="px-4 py-3 text-center">Tổng CC</th>
                      <th className="px-4 py-3 text-center">Điểm cộng (2.0)</th>
                      <th className="px-4 py-3 text-center">Kiểm tra</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAttendance.map((r) => (
                      <tr key={r.email} className="hover:bg-blue-50/40">
                        <td className="px-4 py-3 font-mono text-xs font-bold text-[#004389]">
                          {r.studentCode}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-800">{r.fullName}</p>
                          <p className="text-xs text-slate-400">{r.email}</p>
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-slate-600">
                          {(() => {
                            const stMatch = students.find(
                              (s) => s.email.toLowerCase() === r.email.toLowerCase()
                            );
                            return (
                              <div className="flex flex-wrap items-center gap-1">
                                <span>{r.className}</span>
                                {stMatch?.groupNumber && (
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                                      stMatch.isGroupLeader
                                        ? "bg-amber-100 text-amber-900"
                                        : "bg-emerald-50 text-emerald-700"
                                    }`}
                                  >
                                    {stMatch.isGroupLeader ? "👑 NT " : ""}Nhóm {stMatch.groupNumber}
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="px-4 py-3 text-center text-xs font-bold">
                          {r.completedLessons}/{r.totalLessons}
                        </td>
                        <td className="px-4 py-3 text-center text-xs font-bold">
                          <span className="text-emerald-600">{r.correctAnswers}</span> /{" "}
                          <span className="text-amber-600">{r.wrongAnswers}</span> /{" "}
                          <span className="text-[#C8102E]">{r.missedAnswers}</span>
                        </td>
                        <td className="px-4 py-3 text-center font-bold text-[#C8102E]">
                          -{r.totalPenalty}
                        </td>
                        <td className="px-4 py-3 text-center font-bold text-emerald-700">
                          +{r.gameBonusPoints}
                        </td>
                        <td className="px-4 py-3 text-center font-extrabold text-[#004389]">
                          {r.totalAttendanceScore}/{r.maxPossibleScore} ({r.attendancePercent}%)
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-extrabold text-emerald-700">
                            +{r.bonusGrade}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center text-xs font-bold">
                          {r.latestExamScore !== null ? (
                            <span className="text-[#004389]">{r.latestExamScore}đ</span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                          {r.examWarningCount > 0 && (
                            <span className="ml-1 rounded bg-red-100 px-1.5 py-0.5 text-[10px] text-[#C8102E]">
                              !{r.examWarningCount}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* VIEW: MANAGE STUDENT GROUPS & TEAM LEADERS */}
        {activeView === "student_groups" && (
          <StudentGroupPanel role="lecturer" currentUser={user} classes={classes} />
        )}

        {/* VIEW 5: MANAGE CLASSES & STUDENTS (PRESERVE DATA, EDIT NAME/PASSWORD/CLASS, DELETE, STRICT CLASS ISOLATION) */}
        {activeView === "students_manage" && (
          <div className="space-y-5">
            {/* CLASSROOM MANAGEMENT SECTION (CURRENT & NEW FUTURE CLASSES) */}
            <div className="card-surface p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="flex items-center gap-2 text-base font-extrabold text-[#004389]">
                    <FolderPlus className="h-5 w-5 text-[#C8102E]" />
                    Quản lý Lớp học (Lớp hiện tại &amp; Tạo lớp mới — Cách ly tuyệt đối giữa các lớp)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Mỗi lớp có không gian học tập, phòng chat, danh sách online, học liệu và kiểm tra riêng biệt — sinh viên lớp này{" "}
                    <strong>không thể xem</strong> thông tin lớp khác. Toàn bộ dữ liệu lớp cũ được bảo toàn 100%.
                  </p>
                </div>
                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-extrabold text-[#004389]">
                  {classrooms.length} lớp đang hoạt động
                </span>
              </div>

              {/* Create New Class Form */}
              <form
                onSubmit={handleCreateClassroom}
                className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 md:grid-cols-12 md:items-end"
              >
                <div className="md:col-span-4">
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Tên lớp mới *
                  </label>
                  <input
                    type="text"
                    required
                    value={newClassName}
                    onChange={(e) => setNewClassName(e.target.value)}
                    placeholder="VD: YK51-A, Dược K53, ĐD K52..."
                    className="input-field py-2 text-xs"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="mb-1 block text-xs font-bold text-slate-600">Năm học</label>
                  <input
                    type="text"
                    value={newClassYear}
                    onChange={(e) => setNewClassYear(e.target.value)}
                    className="input-field py-2 text-xs"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="mb-1 block text-xs font-bold text-slate-600">Ghi chú</label>
                  <input
                    type="text"
                    value={newClassDesc}
                    onChange={(e) => setNewClassDesc(e.target.value)}
                    placeholder="Học kỳ / Khoa..."
                    className="input-field py-2 text-xs"
                  />
                </div>
                <div className="md:col-span-2">
                  <button type="submit" className="btn-crimson w-full py-2 text-xs">
                    <Plus className="h-3.5 w-3.5" />
                    Tạo lớp mới
                  </button>
                </div>
              </form>

              {classNotice && (
                <div
                  className={`mt-3 rounded-xl border px-3.5 py-2 text-xs font-bold ${
                    classNotice.type === "ok"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-red-200 bg-red-50 text-[#C8102E]"
                  }`}
                >
                  {classNotice.text}
                </div>
              )}

              {/* Registered Classes Cards */}
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {classrooms.map((cls) => {
                  const isSelected = classFilter === cls.name;
                  const isRenaming = renamingClass?.oldName === cls.name;
                  return (
                    <div
                      key={cls.id}
                      className={`rounded-xl border p-3.5 transition ${
                        isSelected
                          ? "border-[#004389] bg-blue-50/70 shadow-sm"
                          : "border-slate-200 bg-white hover:border-[#004389]/40"
                      }`}
                    >
                      {isRenaming ? (
                        <form onSubmit={handleSaveRenameClass} className="space-y-2">
                          <input
                            type="text"
                            required
                            value={renamingClass.newName}
                            onChange={(e) =>
                              setRenamingClass({ ...renamingClass, newName: e.target.value })
                            }
                            className="input-field py-1.5 text-xs font-bold"
                          />
                          <input
                            type="text"
                            value={renamingClass.academicYear}
                            onChange={(e) =>
                              setRenamingClass({ ...renamingClass, academicYear: e.target.value })
                            }
                            className="input-field py-1.5 text-xs"
                          />
                          <div className="flex gap-1.5">
                            <button type="submit" className="btn-primary py-1 text-[11px]">
                              <Save className="h-3 w-3" />
                              Lưu tên lớp
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingClass(null)}
                              className="btn-outline py-1 text-[11px]"
                            >
                              Hủy
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setClassFilter(isSelected ? "all" : cls.name)
                              }
                              className="text-left"
                            >
                              <p className="text-sm font-extrabold text-[#004389]">{cls.name}</p>
                              <p className="text-[11px] text-slate-500">{cls.academicYear}</p>
                            </button>
                            <span className="rounded-full bg-[#004389] px-2.5 py-0.5 text-xs font-extrabold text-white">
                              {cls.studentCount} SV
                            </span>
                          </div>
                          <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2">
                            <button
                              type="button"
                              onClick={() => setClassFilter(isSelected ? "all" : cls.name)}
                              className="text-[11px] font-bold text-[#004389] hover:underline"
                            >
                              {isSelected ? "✓ Đang lọc lớp này" : "Xem SV lớp này"}
                            </button>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setRenamingClass({
                                    oldName: cls.name,
                                    newName: cls.name,
                                    academicYear: cls.academicYear,
                                  })
                                }
                                title="Đổi tên lớp"
                                className="rounded p-1 text-slate-400 hover:bg-blue-50 hover:text-[#004389]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteClassroom(cls.name)}
                                title={
                                  cls.studentCount > 0
                                    ? "Chỉ xóa được khi lớp trống (0 SV)"
                                    : "Xóa lớp trống"
                                }
                                className={`rounded p-1 ${
                                  cls.studentCount > 0
                                    ? "cursor-not-allowed text-slate-300"
                                    : "text-slate-400 hover:bg-red-50 hover:text-[#C8102E]"
                                }`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ADD SINGLE STUDENT FORM */}
            <form
              onSubmit={handleAddSingleStudent}
              className="card-surface grid gap-3 p-5 md:grid-cols-4 md:items-end"
            >
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Email sinh viên (@student.ctump.edu.vn)
                </label>
                <input
                  type="email"
                  required
                  value={newStEmail}
                  onChange={(e) => setNewStEmail(e.target.value)}
                  placeholder="2453110099@student.ctump.edu.vn"
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Họ và tên</label>
                <input
                  type="text"
                  required
                  value={newStName}
                  onChange={(e) => setNewStName(e.target.value)}
                  placeholder="Nguyễn Văn A"
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Lớp học</label>
                <input
                  type="text"
                  list="ctump-classes-datalist"
                  required
                  value={newStClass}
                  onChange={(e) => setNewStClass(e.target.value)}
                  placeholder="Chọn hoặc nhập tên lớp..."
                  className="input-field"
                />
                <datalist id="ctump-classes-datalist">
                  {classes.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <button type="submit" className="btn-primary h-[42px]">
                <UserPlus className="h-4 w-4" />
                Thêm sinh viên
              </button>
            </form>

            {studentNotice && (
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm font-semibold text-[#004389]">
                {studentNotice}
              </div>
            )}

            <div className="card-surface overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Lọc sinh viên theo tên, MSSV, email..."
                    className="input-field pl-10"
                  />
                </div>
                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="input-field w-auto text-xs font-bold"
                >
                  <option value="all">Tất cả các lớp ({students.length} hiển thị)</option>
                  {classes.map((c) => (
                    <option key={c} value={c}>
                      Lớp {c}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setActiveView("students_import")}
                  className="btn-outline py-2 text-xs"
                >
                  <Upload className="h-4 w-4 text-[#004389]" />
                  Import Excel lớp mới
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Học viên / Sinh viên</th>
                      <th className="px-4 py-3">Lớp</th>
                      <th className="px-4 py-3">Trạng thái mật khẩu</th>
                      <th className="px-4 py-3 text-right">Chỉnh sửa / Xóa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {students.map((st) => (
                      <tr key={st.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-800">{st.fullName}</p>
                          <p className="font-mono text-xs text-slate-500">
                            {st.studentCode} · {st.email}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-[#004389]">
                              {st.className}
                            </span>
                            {st.groupNumber && (
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                                  st.isGroupLeader
                                    ? "bg-amber-100 text-amber-900"
                                    : "bg-emerald-50 text-emerald-700"
                                }`}
                              >
                                {st.isGroupLeader ? "👑 NT " : ""}Nhóm {st.groupNumber}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs font-bold">
                          {st.mustChangePassword ? (
                            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-700">
                              Đang dùng mặc định / chờ đổi
                            </span>
                          ) : (
                            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">
                              ✓ Đã đổi &amp; mã hóa scrypt
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditStudentErr(null);
                                setEditingStudent({
                                  id: st.id,
                                  fullName: st.fullName,
                                  studentCode: st.studentCode,
                                  email: st.email,
                                  className: st.className,
                                  newPassword: "",
                                  mustChangePassword: false,
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#004389]/30 bg-blue-50/60 px-2.5 py-1 text-xs font-bold text-[#004389] hover:bg-[#004389] hover:text-white"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Sửa
                            </button>
                            <button
                              type="button"
                              onClick={() => handleResetStudentPassword(st.id, st.email)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-blue-50 hover:text-[#004389]"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Reset 123456
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteStudent(st.id, st.fullName, st.email)
                              }
                              title="Xóa tài khoản sinh viên"
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-1 text-xs font-semibold text-[#C8102E] hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Xóa
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* EDIT STUDENT MODAL (NAME, PASSWORD, CLASS, CODE, EMAIL) */}
            {editingStudent && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
                <form
                  onSubmit={handleSaveStudentEdit}
                  className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <h4 className="flex items-center gap-2 text-base font-extrabold text-[#004389]">
                      <Pencil className="h-4 w-4 text-[#C8102E]" />
                      Chỉnh sửa thông tin Học viên / Sinh viên
                    </h4>
                    <button
                      type="button"
                      onClick={() => setEditingStudent(null)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <div className="mt-4 space-y-3.5">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        Họ và tên học viên / sinh viên *
                      </label>
                      <input
                        type="text"
                        required
                        value={editingStudent.fullName}
                        onChange={(e) =>
                          setEditingStudent({ ...editingStudent, fullName: e.target.value })
                        }
                        className="input-field"
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">
                          Mã số sinh viên (MSSV)
                        </label>
                        <input
                          type="text"
                          required
                          value={editingStudent.studentCode}
                          onChange={(e) =>
                            setEditingStudent({
                              ...editingStudent,
                              studentCode: e.target.value.toUpperCase(),
                            })
                          }
                          className="input-field font-mono"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700">
                          Lớp học *
                        </label>
                        <input
                          type="text"
                          required
                          list="ctump-classes-datalist"
                          value={editingStudent.className}
                          onChange={(e) =>
                            setEditingStudent({ ...editingStudent, className: e.target.value })
                          }
                          className="input-field"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        Email đăng nhập (@student.ctump.edu.vn) *
                      </label>
                      <input
                        type="email"
                        required
                        value={editingStudent.email}
                        onChange={(e) =>
                          setEditingStudent({ ...editingStudent, email: e.target.value })
                        }
                        className="input-field font-mono text-xs"
                      />
                    </div>

                    <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
                      <label className="mb-1 block text-xs font-bold text-[#004389]">
                        <KeyRound className="mr-1 inline h-3.5 w-3.5 text-[#C8102E]" />
                        Đặt mật khẩu mới (để trống nếu giữ nguyên mật khẩu cũ)
                      </label>
                      <input
                        type="text"
                        minLength={6}
                        value={editingStudent.newPassword}
                        onChange={(e) =>
                          setEditingStudent({ ...editingStudent, newPassword: e.target.value })
                        }
                        placeholder="Nhập mật khẩu mới (tối thiểu 6 ký tự, tự động băm scrypt)..."
                        className="input-field bg-white text-xs"
                      />
                      <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          checked={editingStudent.mustChangePassword}
                          onChange={(e) =>
                            setEditingStudent({
                              ...editingStudent,
                              mustChangePassword: e.target.checked,
                            })
                          }
                          className="h-3.5 w-3.5 accent-[#004389]"
                        />
                        Yêu cầu sinh viên tự đổi lại mật khẩu ở lần đăng nhập kế tiếp
                      </label>
                    </div>

                    {editStudentErr && (
                      <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-[#C8102E]">
                        {editStudentErr}
                      </div>
                    )}
                  </div>

                  <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
                    <button
                      type="button"
                      onClick={() => setEditingStudent(null)}
                      className="btn-outline"
                    >
                      Hủy bỏ
                    </button>
                    <button
                      type="submit"
                      disabled={savingStudentEdit}
                      className="btn-crimson"
                    >
                      <Save className="h-4 w-4" />
                      {savingStudentEdit ? "Đang lưu..." : "Lưu thay đổi"}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* VIEW 6: UPLOAD EXCEL / CSV & BULK IMPORT STUDENTS */}
        {activeView === "students_import" && (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Direct File Upload (.xlsx / .csv) */}
            <form
              onSubmit={handleUploadRosterFile}
              className="card-surface space-y-4 p-6 lg:col-span-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-lg font-extrabold text-[#004389]">
                  <Upload className="h-5 w-5 text-[#C8102E]" />
                  Upload File Danh sách Sinh viên (.xlsx / .csv)
                </h3>
                <button
                  type="button"
                  onClick={handleDownloadSampleRosterCsv}
                  className="btn-outline py-1.5 text-xs"
                >
                  <Download className="h-3.5 w-3.5" />
                  Tải file mẫu
                </button>
              </div>
              <p className="text-xs leading-relaxed text-slate-500">
                Hỗ trợ trực tiếp file <strong>Excel (.xlsx)</strong> và <strong>CSV (.csv)</strong>{" "}
                xuất từ phòng Đào tạo (tự động nhận diện cột <code>MSSV</code>,{" "}
                <code>Họ và tên</code>, <code>Email</code>, <code>Lớp</code>; nếu chỉ có MSSV sẽ
                tự tạo email <code>@student.ctump.edu.vn</code>). Mật khẩu mặc định{" "}
                <strong>123456</strong> (mã hóa scrypt) và sẵn sàng dùng cho Trò chơi trên lớp &amp;
                Phòng thi 400 sinh viên.
              </p>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Gán sinh viên vào lớp (giữ nguyên toàn bộ lớp cũ)
                </label>
                <select
                  value={uploadTargetClass}
                  onChange={(e) => setUploadTargetClass(e.target.value)}
                  className="input-field py-2 text-xs font-bold"
                >
                  <option value="auto">
                    Tự động đọc theo cột &quot;Lớp&quot; trong tệp Excel/CSV
                  </option>
                  {classes.map((c) => (
                    <option key={c} value={c}>
                      Gán tất cả vào lớp: {c}
                    </option>
                  ))}
                </select>
              </div>

              <input
                type="file"
                accept=".xlsx,.csv,.txt"
                required
                onChange={(e) => setRosterFile(e.target.files?.[0] || null)}
                className="block w-full cursor-pointer rounded-xl border-2 border-dashed border-[#004389]/30 bg-blue-50/40 p-5 text-sm text-slate-700 file:mr-4 file:rounded-lg file:border-0 file:bg-[#004389] file:px-4 file:py-2 file:text-xs file:font-bold file:text-white hover:border-[#004389]"
              />

              <button
                type="submit"
                disabled={uploadingRoster || !rosterFile}
                className="btn-crimson w-full"
              >
                <Upload className="h-4 w-4" />
                {uploadingRoster
                  ? "Đang đọc file & mã hóa tài khoản..."
                  : "Tải lên danh sách sinh viên ngay"}
              </button>
            </form>

            {/* Quick Paste Import */}
            <form
              onSubmit={handleBulkImportStudents}
              className="card-surface space-y-4 p-6 lg:col-span-6"
            >
              <h3 className="flex items-center gap-2 text-lg font-extrabold text-[#004389]">
                <UserPlus className="h-5 w-5 text-[#004389]" />
                Hoặc dán nhanh danh sách văn bản
              </h3>
              <p className="text-xs text-slate-500">
                Mỗi dòng 1 sinh viên theo định dạng:{" "}
                <code>email@student.ctump.edu.vn, Họ và tên, Lớp</code>.
              </p>
              <textarea
                rows={6}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                className="input-field font-mono text-xs"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveView("students_manage")}
                  className="btn-outline"
                >
                  Danh sách sinh viên
                </button>
                <button type="submit" className="btn-primary">
                  <UserPlus className="h-4 w-4" />
                  Import từ văn bản
                </button>
              </div>
            </form>

            {studentNotice && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800 lg:col-span-12">
                {studentNotice}
              </div>
            )}
          </div>
        )}

        {/* VIEW 7: GOOGLE SHEET SYNC & APPS SCRIPT */}
        {activeView === "google_sheet" && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="card-surface min-w-0 p-6 lg:col-span-6">
              <h3 className="flex items-center gap-2 text-lg font-extrabold text-[#004389]">
                <Settings className="h-5 w-5 text-[#C8102E]" />
                Cấu hình đồng bộ điểm danh sang Google Sheet
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Kết nối trực tiếp với Google Sheet của giảng viên qua Google Apps Script Web App để
                tổng kết điểm chuyên cần và điểm cộng cuối kỳ.
              </p>

              <form onSubmit={handleSaveGoogleSheet} className="mt-5 space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Google Apps Script Web App URL
                  </label>
                  <input
                    type="url"
                    value={sheetUrl}
                    onChange={(e) => setSheetUrl(e.target.value)}
                    placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                    className="input-field font-mono text-xs"
                  />
                </div>

                <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={sheetAutoSync}
                    onChange={(e) => setSheetAutoSync(e.target.checked)}
                    className="h-4 w-4 accent-[#004389]"
                  />
                  Tự động đẩy cập nhật lên Google Sheet ngay khi sinh viên hoàn thành bài
                </label>

                {settings?.lastSheetSyncAt && (
                  <p className="text-xs text-slate-500">
                    Lần đồng bộ gần nhất:{" "}
                    <strong>{new Date(settings.lastSheetSyncAt).toLocaleString("vi-VN")}</strong>
                  </p>
                )}

                {sheetStatus && (
                  <div
                    className={`flex items-start gap-2 rounded-xl border p-3 text-sm font-semibold ${
                      sheetStatus.type === "ok"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-red-200 bg-red-50 text-[#C8102E]"
                    }`}
                  >
                    {sheetStatus.type === "ok" ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <span>{sheetStatus.text}</span>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-2">
                  <button type="submit" className="btn-primary">
                    Lưu cấu hình
                  </button>
                  <button
                    type="button"
                    disabled={syncingSheet || !sheetUrl}
                    onClick={handleSyncNow}
                    className="btn-crimson"
                  >
                    <RefreshCw className={`h-4 w-4 ${syncingSheet ? "animate-spin" : ""}`} />
                    {syncingSheet ? "Đang đồng bộ..." : "Đồng bộ Google Sheet ngay"}
                  </button>
                  <a href="/api/lecturer/attendance?format=csv" className="btn-outline">
                    <Download className="h-4 w-4" />
                    Xuất CSV dự phòng
                  </a>
                </div>
              </form>
            </div>

            <div className="card-surface min-w-0 p-6 lg:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-extrabold text-[#004389]">
                  Mã Google Apps Script (Copy dán vào Google Sheet 1 lần duy nhất)
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(appsScriptCode);
                    setCopiedScript(true);
                    setTimeout(() => setCopiedScript(false), 2500);
                  }}
                  className="btn-outline py-1.5 text-xs"
                >
                  <ClipboardCopy className="h-3.5 w-3.5" />
                  {copiedScript ? "Đã copy!" : "Copy mã Script"}
                </button>
              </div>
              <pre className="mt-3 max-h-[380px] overflow-auto rounded-xl bg-slate-900 p-4 font-mono text-[11px] leading-relaxed text-sky-100">
                {appsScriptCode}
              </pre>
            </div>
          </div>
        )}

        {/* VIEW: LIVE CLASSROOM CHAT & ONLINE STUDENTS */}
        {activeView === "chat_online" && (
          <ClassroomChatPanel
            user={user}
            onOnlineCountChange={(cnt) => setOnlineCount(cnt)}
          />
        )}

        {/* VIEW 8: Q&A MANAGEMENT */}
        {activeView === "qna_manage" && (
          <div className="space-y-4">
            <div className="card-surface flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={qnaSearch}
                  onChange={(e) => setQnaSearch(e.target.value)}
                  placeholder="Tìm theo tên sinh viên, MSSV, nội dung câu hỏi..."
                  className="input-field pl-10"
                />
              </div>
              <select
                value={qnaFilter}
                onChange={(e) => setQnaFilter(e.target.value)}
                className="input-field w-auto"
              >
                <option value="all">Tất cả câu hỏi</option>
                <option value="pending">Chờ trả lời</option>
                <option value="answered">Đã trả lời</option>
              </select>
            </div>

            <div className="space-y-4">
              {qnaList.map((item) => (
                <div key={item.id} className="card-surface p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="font-extrabold text-[#004389]">{item.subject}</h4>
                      <p className="text-xs text-slate-500">
                        Từ: <strong>{item.studentName}</strong> ({item.studentEmail})
                        {item.lessonTitle ? ` · ${item.lessonTitle}` : ""}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                        item.status === "answered"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-red-50 text-[#C8102E]"
                      }`}
                    >
                      {item.status === "answered" ? "Đã phản hồi" : "Chờ giảng viên trả lời"}
                    </span>
                  </div>
                  <p className="mt-3 rounded-xl bg-slate-50 p-3.5 text-sm text-slate-700">
                    {item.content}
                  </p>

                  {item.answer && (
                    <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-sm text-emerald-900">
                      <p className="text-xs font-bold">Đã trả lời bởi {item.answeredBy}:</p>
                      <p className="mt-1">{item.answer}</p>
                    </div>
                  )}

                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={replyDrafts[item.id] || ""}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      placeholder={
                        item.answer
                          ? "Cập nhật câu trả lời mới cho sinh viên..."
                          : "Nhập phản hồi giải đáp cho sinh viên..."
                      }
                      className="input-field flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => handleReplyQna(item.id)}
                      className="btn-primary shrink-0"
                    >
                      <Send className="h-4 w-4" />
                      Gửi phản hồi
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* VIEW 9: CHANGE LECTURER PASSWORD */}
        {activeView === "account_password" && (
          <div className="mx-auto max-w-lg card-surface p-6">
            <h3 className="flex items-center gap-2 text-lg font-extrabold text-[#004389]">
              <KeyRound className="h-5 w-5 text-[#C8102E]" />
              Đổi mật khẩu Giảng viên
            </h3>
            <form onSubmit={handleChangePassword} className="mt-4 space-y-4">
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
                  className={`rounded-xl border p-3 text-sm font-semibold ${
                    pwMsg.type === "ok"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-red-200 bg-red-50 text-[#C8102E]"
                  }`}
                >
                  {pwMsg.text}
                </div>
              )}
              <button type="submit" className="btn-primary w-full">
                Lưu mật khẩu mới
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
