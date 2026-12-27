export type UserRole = "student" | "lecturer";

export interface User {
  id: string;
  email: string;
  fullName: string;
  studentCode: string;
  className: string;
  gender?: string;
  dob?: string;
  groupNumber?: number | null;
  isGroupLeader?: boolean;
  leaderNomineeId?: string | null;
  role: UserRole;
  passwordHash: string;
  mustChangePassword: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  lastSeenAt?: string | null;
}

export type PublicUser = Omit<User, "passwordHash">;

export interface ClassGroupConfig {
  className: string;
  groupCount: number;
  locked: boolean;
  memberClasses?: string[];
  updatedAt: string;
}

export interface ClassGroupMember {
  id: string;
  fullName: string;
  studentCode: string;
  className?: string;
  email?: string;
  isGroupLeader: boolean;
  leaderNomineeId?: string | null;
  nominationVotes: number;
}

export interface ClassGroupSummary {
  groupNumber: number;
  memberCount: number;
  officialLeaderId: string | null;
  officialLeaderName: string | null;
  proposedLeaderId: string | null;
  proposedLeaderName: string | null;
  proposedVotes: number;
  members?: ClassGroupMember[];
}

export interface Classroom {
  id: string;
  name: string;
  academicYear: string;
  description: string;
  createdAt: string;
}

export interface SlideTextRun {
  face?:string;
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  fontSizePt?: number;
  color?: string;
}

export interface SlideParagraph {
  runs: SlideTextRun[];
  align?: "left" | "center" | "right" | "justify";
  bullet?: string;
  level?: number;
}

export interface SlideElement {
  inset?:number[];
  crop?:number[];
  kind: "shape" | "image" | "table";
  x: number; // % 0..100 of slide width
  y: number; // % 0..100 of slide height
  w: number; // % 0..100
  h: number; // % 0..100
  rot?: number; // degrees
  zIndex: number;
  geom?: string; // rect, roundRect, ellipse, line, etc.
  fill?: string; // CSS color or linear-gradient
  stroke?: string;
  strokeWidthPt?: number;
  vAlign?: "top" | "middle" | "bottom";
  paragraphs?: SlideParagraph[];
  imageSrc?: string;
  tableRows?: Array<
    Array<{
      text: string;
      fill?: string;
      bold?: boolean;
      color?: string;
      align?: "left" | "center" | "right";
    }>
  >;
}

export interface SlideLayoutData {
  revision?:number;
  widthPt: number; // e.g. 960
  heightPt: number; // e.g. 540 (16:9) or 720 (4:3)
  background?: string; // CSS color or gradient
  backgroundImage?: string;
  elements: SlideElement[];
}

export interface SlideData {
  index: number;
  title: string;
  bullets: string[];
  notes?: string;
  images?: string[];
  layout?: SlideLayoutData;
}

export type LessonType = "youtube" | "pptx";

export interface Lesson {
  id: string;
  title: string;
  chapter: string;
  description: string;
  type: LessonType;
  youtubeUrl?: string;
  youtubeId?: string;
  pptxFileName?: string;
  pptxFileData?: string;
  slides: SlideData[];
  durationSeconds: number;
  attendancePoints: number;
  penaltyPoints: number;
  defaultTimeoutSeconds: number;
  maxAttempts?: number; // Số lần xem & làm lại tối đa cho Video/Bài giảng (1..99, mặc định 1; luôn lấy điểm cao nhất)
  targetClass?: string; // "all" hoặc tên lớp cụ thể (cách ly giữa các lớp)
  availableFrom?: string | null; // ISO timestamp thời hạn bắt đầu cho phép học
  availableUntil?: string | null; // ISO timestamp thời hạn kết thúc
  published: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Question {
  id: string;
  lessonId: string;
  orderIndex: number;
  prompt: string;
  options: string[];
  correctOptionIndex: number;
  explanation?: string;
  triggerTimeSeconds: number | null;
  timeLimitSeconds: number;
  points: number;
  penaltyPoints: number;
}

export type AttemptStatus =
  | "answered_correct"
  | "answered_wrong"
  | "timed_out"
  | "skipped";

export interface Attempt {
  id: string;
  studentId: string;
  lessonId: string;
  questionId: string;
  selectedOptionIndex: number | null;
  isCorrect: boolean;
  status: AttemptStatus;
  scoreDelta: number;
  responseTimeMs: number;
  answeredAt: string;
}

export type ProgressStatus = "not_started" | "in_progress" | "completed";

export interface LessonAttemptSummary {
  attemptNumber: number;
  attendanceScore: number;
  correctCount: number;
  wrongCount: number;
  missedCount: number;
  totalPenalty: number;
  completedAt: string;
}

export interface LessonProgress {
  id: string;
  studentId: string;
  lessonId: string;
  watchedSeconds: number;
  viewedSlides: number[];
  completedContent: boolean;
  completedQuiz: boolean;
  attendanceScore: number;
  maxScore: number;
  correctCount: number;
  wrongCount: number;
  missedCount: number;
  totalPenalty: number;
  attemptNumber?: number;
  attemptHistory?: LessonAttemptSummary[];
  status: ProgressStatus;
  updatedAt: string;
}

export interface StudentQuestion {
  id: string;
  studentId: string;
  studentEmail: string;
  studentName: string;
  studentCode: string;
  lessonId: string | null;
  lessonTitle: string | null;
  subject: string;
  content: string;
  status: "pending" | "answered";
  answer: string | null;
  answeredBy: string | null;
  answeredAt: string | null;
  createdAt: string;
}

// =========================================================================
// OFFLINE CLASSROOM INTERACTIVE GAMES (Cộng điểm chuyên cần tại lớp)
// =========================================================================
export type ClassroomGameMode = "lucky_wheel" | "live_quiz" | "true_false_blitz";

export interface GameQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctOptionIndex: number;
  explanation?: string;
  timeSeconds: number;
}

export interface ClassroomGame {
  id: string;
  pinCode: string;
  title: string;
  description: string;
  mode: ClassroomGameMode;
  targetClass: string; // "all" hoặc tên lớp cụ thể
  status: "active" | "finished";
  bonusPoints: number; // Điểm thưởng chuyên cần khi hoàn thành/trả lời đúng
  timePerQuestionSeconds: number;
  questions: GameQuestion[];
  pickedStudentIds: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface GameSubmission {
  id: string;
  gameId: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  className: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  bonusPointsAwarded: number;
  source: "self_play" | "lecturer_award";
  submittedAt: string;
}

// =========================================================================
// HIGH-CONCURRENCY 400-STUDENT EXAM & ANTI-LEAVE LOCKDOWN PROCTORING
// =========================================================================
export interface ExamQuestion {
  id: string;
  orderIndex: number;
  prompt: string;
  options: string[];
  correctOptionIndex: number;
  points: number;
}

export type ExamScoringPolicy = "highest" | "latest" | "average";

export interface ExamAttemptRecord {
  attemptNumber: number;
  startedAt: string;
  submittedAt: string;
  status: "submitted" | "force_submitted";
  score: number;
  correctCount: number;
  totalQuestions: number;
  leaveCount: number;
  totalAwaySeconds: number;
  warning60sTriggered: boolean;
  warningCount: number;
}

export interface Exam {
  id: string;
  title: string;
  description: string;
  durationMinutes: number;
  maxScore: number;
  maxAttempts?: number; // Số lần làm bài tối đa giảng viên cho phép (mặc định 1, tối đa 10)
  scoringPolicy?: ExamScoringPolicy; // Cách tính điểm chính thức khi làm nhiều lần: cao nhất / lần cuối / trung bình
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  awayWarningSeconds: number; // Mặc định 60 giây (1 phút) rời màn hình -> cảnh báo đỏ!
  maxAwayWarnings: number; // Số lần cảnh báo tối đa
  autoSubmitOnMaxWarnings: boolean;
  status: "draft" | "open" | "closed";
  targetClass?: string; // "all" hoặc tên lớp cụ thể (cách ly giữa các lớp)
  accessCode: string;
  questions: ExamQuestion[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExamViolationEvent {
  timestamp: string;
  type: "tab_hidden" | "window_blur" | "fullscreen_exit" | "away_60s_warning";
  durationSeconds: number;
  note: string;
}

export interface ExamSubmission {
  id: string;
  examId: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  studentEmail: string;
  className: string;
  startedAt: string;
  deadlineAt: string;
  submittedAt: string | null;
  status: "in_progress" | "submitted" | "force_submitted";
  answers: Record<string, number>;
  score: number;
  correctCount: number;
  totalQuestions: number;
  leaveCount: number;
  totalAwaySeconds: number;
  maxSingleAwaySeconds: number;
  warning60sTriggered: boolean;
  warningCount: number;
  violations: ExamViolationEvent[];
  attemptNumber?: number; // Lượt làm bài hiện tại (1, 2, 3...)
  attemptHistory?: ExamAttemptRecord[]; // Lịch sử đầy đủ từng lượt thi đã nộp
  lastSyncedAt: string;
}

export interface ChatMessage {
  id: string;
  room: string; // "all", tên lớp ("KTYS K50", "PHCN K52", "TL K52"), hoặc "dm:<studentId>"
  senderId: string;
  senderName: string;
  senderCode: string;
  senderClass: string;
  senderRole: UserRole;
  content: string;
  pinned?: boolean;
  createdAt: string;
}

export interface OnlineMember {
  id: string;
  fullName: string;
  studentCode: string;
  className: string;
  role: UserRole;
  lastSeenAt: string;
}

export interface SystemSettings {
  googleSheetWebhookUrl: string;
  googleSheetAutoSync: boolean;
  lastSheetSyncAt: string | null;
  courseName: string;
  academicYear: string;
  semester: string;
  defaultPenaltyPoints: number;
  defaultQuestionTimeSeconds: number;
}

export interface DatabaseSchema {
  users: User[];
  classrooms?: Classroom[];
  classGroupSettings?: ClassGroupConfig[];
  lessons: Lesson[];
  questions: Question[];
  attempts: Attempt[];
  progress: LessonProgress[];
  qna: StudentQuestion[];
  games: ClassroomGame[];
  gameSubmissions: GameSubmission[];
  exams: Exam[];
  examSubmissions: ExamSubmission[];
  chatMessages: ChatMessage[];
  settings: SystemSettings;
}
