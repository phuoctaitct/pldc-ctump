import { NextResponse } from "next/server";
import { db, generateId, getLessonScheduleStatus, isAllowedForClass } from "@/lib/db";
import { parsePptxBuffer } from "@/lib/pptx-parser";
import { extractYouTubeId, getSessionFromCookies } from "@/lib/security";
import type { Lesson, Question, SlideData } from "@/lib/types";

export async function GET(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }
    const currentUser = await db.findUserById(session.userId);
    if (!currentUser) {
      return NextResponse.json({ error: "Phiên đăng nhập không hợp lệ." }, { status: 401 });
    }
    if (currentUser.mustChangePassword) {
      return NextResponse.json(
        { error: "Bạn cần đổi mật khẩu mặc định trước khi truy cập học liệu." },
        { status: 403 }
      );
    }

    const url = new URL(request.url);
    const search = (url.searchParams.get("search") || "").trim().toLowerCase();
    const typeFilter = url.searchParams.get("type") || "all";
    const chapterFilter = url.searchParams.get("chapter") || "all";
    const statusFilter = url.searchParams.get("status") || "all";

    const isLecturer = currentUser.role === "lecturer";
    const [allLessons, allQuestions, allStudents, allProgress] = await Promise.all([
      db.listLessons(isLecturer),
      db.listAllQuestions(),
      isLecturer ? db.listStudents() : Promise.resolve([]),
      isLecturer ? db.listAllProgress() : Promise.resolve([]),
    ]);

    // STRICT MULTI-CLASS ISOLATION: Student ONLY sees lessons for "all" or their own class!
    const lessons = isLecturer
      ? allLessons
      : allLessons.filter((l) => isAllowedForClass(l.targetClass, currentUser.className));

    // STRICT PRIVACY ISOLATION: Student ONLY ever fetches their own progress
    const myProgress = isLecturer
      ? []
      : await db.listStudentProgress(currentUser.id);

    const chapters = Array.from(new Set(lessons.map((l) => l.chapter).filter(Boolean))).sort(
      (a, b) => a.localeCompare(b, "vi", { numeric: true })
    );

    const enriched = lessons.map((lesson) => {
      const qs = allQuestions.filter((q) => q.lessonId === lesson.id);
      const progress = isLecturer
        ? null
        : myProgress.find((p) => p.lessonId === lesson.id) || null;

      // Strip raw binary pptxFileData from list payloads to keep API ultra-fast
      // For students: ALSO strip youtubeUrl, youtubeId, pptxFileName, createdBy to prevent link/author leaking!
      const {
        pptxFileData: _omitBinary,
        youtubeUrl: _omitYtUrl,
        youtubeId: _omitYtId,
        pptxFileName: _omitPptxName,
        createdBy: _omitCreator,
        ...studentSafeLesson
      } = lesson;
      void _omitBinary;
      void _omitYtUrl;
      void _omitYtId;
      void _omitPptxName;
      void _omitCreator;

      // Compute quick unstudied summary per lesson for Lecturer dashboard
      let unstudiedStats:
        | { totalEligible: number; completedCount: number; unstudiedCount: number }
        | undefined;
      if (isLecturer) {
        const eligible = allStudents.filter((s) => isAllowedForClass(lesson.targetClass, s.className));
        const completedIds = new Set(
          allProgress
            .filter((p) => p.lessonId === lesson.id && p.status === "completed")
            .map((p) => p.studentId)
        );
        const completedCount = eligible.filter((s) => completedIds.has(s.id)).length;
        unstudiedStats = {
          totalEligible: eligible.length,
          completedCount,
          unstudiedCount: Math.max(0, eligible.length - completedCount),
        };
      }

      return {
        ...(isLecturer
          ? { ...lesson, pptxFileData: undefined, hasPptxDownload: Boolean(lesson.pptxFileData) }
          : { ...studentSafeLesson, hasPptxDownload: false }),
        scheduleStatus: getLessonScheduleStatus(lesson),
        unstudiedStats,
        slideCount: lesson.slides?.length || 0,
        questionCount: qs.length,
        myProgress: progress,
      };
    });

    const filtered = enriched
      .filter((item) => {
        if (typeFilter !== "all" && item.type !== typeFilter) return false;
        if (chapterFilter !== "all" && item.chapter !== chapterFilter) return false;
        if (search) {
          const hay = `${item.title} ${item.chapter} ${item.description}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        if (!isLecturer && statusFilter !== "all") {
          const st = item.myProgress?.status || "not_started";
          if (st !== statusFilter) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          (a.chapter || "").localeCompare(b.chapter || "", "vi", { numeric: true }) ||
          (a.title || "").localeCompare(b.title || "", "vi", { numeric: true })
      );

    return NextResponse.json({
      lessons: filtered,
      chapters,
      summary: !isLecturer
        ? {
            totalLessons: lessons.length,
            completedLessons: myProgress.filter((p) => p.status === "completed").length,
            totalAttendanceScore:
              Math.round(myProgress.reduce((s, p) => s + p.attendanceScore, 0) * 100) / 100,
            totalPenalty:
              Math.round(myProgress.reduce((s, p) => s + p.totalPenalty, 0) * 100) / 100,
          }
        : undefined,
    });
  } catch (err) {
    console.error("[GET /api/lessons]", err);
    return NextResponse.json({ error: "Không thể tải danh sách bài giảng." }, { status: 500 });
  }
}

interface IncomingQuestionInput {
  prompt: string;
  options: string[];
  correctOptionIndex: number;
  explanation?: string;
  triggerTimeSeconds?: number | null;
  timeLimitSeconds?: number;
  points?: number;
  penaltyPoints?: number;
}

export async function POST(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json(
        { error: "Chỉ giảng viên mới có quyền đăng tải bài giảng." },
        { status: 403 }
      );
    }

    const contentType = request.headers.get("content-type") || "";
    let title = "";
    let chapter = "Chương 1";
    let description = "";
    let type: "youtube" | "pptx" = "youtube";
    let youtubeUrl = "";
    let durationSeconds = 300;
    let attendancePoints = 10;
    let penaltyPoints = 2;
    let defaultTimeoutSeconds = 8;
    let targetClass = "all";
    let availableFrom: string | null = null;
    let availableUntil: string | null = null;
    let published = true;
    let pptxFileName: string | undefined;
    let pptxFileData: string | undefined;
    let slides: SlideData[] = [];
    let rawQuestions: IncomingQuestionInput[] = [];

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      title = String(formData.get("title") || "").trim();
      chapter = String(formData.get("chapter") || "Chương 1").trim();
      description = String(formData.get("description") || "").trim();
      type = (String(formData.get("type") || "pptx") === "youtube" ? "youtube" : "pptx");
      youtubeUrl = String(formData.get("youtubeUrl") || "").trim();
      durationSeconds = Number(formData.get("durationSeconds") || 300);
      attendancePoints = Number(formData.get("attendancePoints") || 10);
      penaltyPoints = Number(formData.get("penaltyPoints") || 2);
      defaultTimeoutSeconds = Math.max(
        5,
        Math.min(60, Number(formData.get("defaultTimeoutSeconds") || 8))
      );
      targetClass = String(formData.get("targetClass") || "all").trim() || "all";
      const rawFrom = String(formData.get("availableFrom") || "").trim();
      const rawUntil = String(formData.get("availableUntil") || "").trim();
      availableFrom = rawFrom ? new Date(rawFrom).toISOString() : null;
      availableUntil = rawUntil ? new Date(rawUntil).toISOString() : null;
      published = String(formData.get("published") || "true") !== "false";

      const questionsJson = String(formData.get("questions") || "[]");
      rawQuestions = JSON.parse(questionsJson) as IncomingQuestionInput[];

      const file = formData.get("pptxFile") as File | null;
      if (type === "pptx" && file && file.size > 0) {
        if (!file.name.toLowerCase().endsWith(".pptx")) {
          return NextResponse.json(
            { error: "Vui lòng chọn tệp bài giảng định dạng .pptx hợp lệ." },
            { status: 400 }
          );
        }
        if (file.size > 15 * 1024 * 1024) {
          return NextResponse.json(
            { error: "Kích thước tệp PPTX tối đa 15MB." },
            { status: 400 }
          );
        }
        const arrayBuf = await file.arrayBuffer();
        const buf = Buffer.from(arrayBuf);
        pptxFileName = file.name;
        slides = await parsePptxBuffer(buf, title || file.name);
        if (buf.length <= 8 * 1024 * 1024) {
          pptxFileData = buf.toString("base64");
        }
      } else if (type === "pptx") {
        const manualSlidesJson = String(formData.get("slides") || "[]");
        slides = JSON.parse(manualSlidesJson) as SlideData[];
      }
    } else {
      const body = await request.json();
      title = String(body.title || "").trim();
      chapter = String(body.chapter || "Chương 1").trim();
      description = String(body.description || "").trim();
      type = body.type === "pptx" ? "pptx" : "youtube";
      youtubeUrl = String(body.youtubeUrl || "").trim();
      durationSeconds = Number(body.durationSeconds || 300);
      attendancePoints = Number(body.attendancePoints || 10);
      penaltyPoints = Number(body.penaltyPoints || 2);
      defaultTimeoutSeconds = Math.max(
        5,
        Math.min(60, Number(body.defaultTimeoutSeconds || 8))
      );
      targetClass = String(body.targetClass || "all").trim() || "all";
      availableFrom = body.availableFrom ? new Date(String(body.availableFrom)).toISOString() : null;
      availableUntil = body.availableUntil ? new Date(String(body.availableUntil)).toISOString() : null;
      published = body.published !== false;
      slides = Array.isArray(body.slides) ? body.slides : [];
      rawQuestions = Array.isArray(body.questions) ? body.questions : [];
    }

    if (!title) {
      return NextResponse.json({ error: "Vui lòng nhập tiêu đề bài giảng." }, { status: 400 });
    }
    if (
      availableFrom &&
      availableUntil &&
      new Date(availableUntil).getTime() <= new Date(availableFrom).getTime()
    ) {
      return NextResponse.json(
        { error: "Thời hạn kết thúc phải sau thời hạn bắt đầu." },
        { status: 400 }
      );
    }

    let youtubeId: string | undefined;
    if (type === "youtube") {
      const parsedId = extractYouTubeId(youtubeUrl);
      if (!parsedId) {
        return NextResponse.json(
          { error: "Đường link YouTube không hợp lệ. Vui lòng kiểm tra lại URL." },
          { status: 400 }
        );
      }
      youtubeId = parsedId;
    } else if (slides.length === 0) {
      return NextResponse.json(
        { error: "Vui lòng tải lên tệp .pptx hoặc nhập ít nhất 1 slide bài giảng." },
        { status: 400 }
      );
    }

    const lessonId = generateId("les");
    const now = new Date().toISOString();
    const validQuestions = rawQuestions.filter(
      (q) => q.prompt?.trim() && Array.isArray(q.options) && q.options.filter(Boolean).length >= 2
    );

    const perQuestionPoints =
      validQuestions.length > 0
        ? Math.round((attendancePoints / validQuestions.length) * 100) / 100
        : 2;

    const questions: Question[] = validQuestions.map((q, idx) => ({
      id: generateId("q"),
      lessonId,
      orderIndex: idx + 1,
      prompt: q.prompt.trim(),
      options: q.options.map((o) => String(o || "").trim()),
      correctOptionIndex: Math.max(0, Math.min(q.options.length - 1, Number(q.correctOptionIndex || 0))),
      explanation: String(q.explanation || "").trim(),
      triggerTimeSeconds:
        type === "youtube"
          ? Math.max(3, Number(q.triggerTimeSeconds ?? (idx + 1) * 15))
          : null,
      timeLimitSeconds: Math.max(
        5,
        Math.min(60, Number(q.timeLimitSeconds || defaultTimeoutSeconds || 8))
      ),
      points: Number(q.points || perQuestionPoints),
      penaltyPoints: Number(q.penaltyPoints ?? penaltyPoints),
    }));

    const lesson: Lesson = {
      id: lessonId,
      title,
      chapter,
      description,
      type,
      youtubeUrl: type === "youtube" ? youtubeUrl : undefined,
      youtubeId,
      pptxFileName,
      pptxFileData,
      slides,
      durationSeconds,
      attendancePoints,
      penaltyPoints,
      defaultTimeoutSeconds,
      targetClass,
      availableFrom,
      availableUntil,
      published,
      createdBy: session.userId,
      createdAt: now,
      updatedAt: now,
    };

    await db.createLesson(lesson, questions);

    return NextResponse.json(
      {
        ok: true,
        lesson: { ...lesson, pptxFileData: undefined, slideCount: slides.length },
        questions,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[POST /api/lessons]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Không thể tạo bài giảng mới." },
      { status: 500 }
    );
  }
}
