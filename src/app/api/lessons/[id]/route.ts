import crypto from "crypto";
import { NextResponse } from "next/server";
import { hashCheckpointSecond } from "@/lib/checkpoint-hash";
import { DATABASE_CONNECTION_URL, getPgPool, db, generateId, getLessonScheduleStatus, isAllowedForClass } from "@/lib/db";
import { parsePptxBuffer } from "@/lib/pptx-parser";
import { decryptField, extractYouTubeId, getSessionFromCookies } from "@/lib/security";
import type { Question } from "@/lib/types";

interface LessonMediaCacheEntry {
  id: string;
  stamp: string;
  targetClass: string;
  published: boolean;
  assets: string[];
  preparedSlides: import("@/lib/types").SlideData[];
  cachedAt: number;
}

const MAX_MEDIA_CACHE = 20;
const MEDIA_CACHE_TTL_MS = 4 * 60 * 60 * 1000;
const mediaCacheMap = new Map<string, LessonMediaCacheEntry>();
const inFlightLessonLoads = new Map<string, Promise<import("@/lib/types").Lesson | null>>();

function getCachedMedia(id: string): LessonMediaCacheEntry | undefined {
  const entry = mediaCacheMap.get(id);
  if (!entry) return undefined;
  if (Date.now() - entry.cachedAt > MEDIA_CACHE_TTL_MS) {
    mediaCacheMap.delete(id);
    return undefined;
  }
  return entry;
}

function setCachedMedia(entry: LessonMediaCacheEntry): void {
  mediaCacheMap.delete(entry.id);
  mediaCacheMap.set(entry.id, entry);
  if (mediaCacheMap.size > MAX_MEDIA_CACHE) {
    const oldestKey = mediaCacheMap.keys().next().value;
    if (oldestKey) mediaCacheMap.delete(oldestKey);
  }
}

async function loadLessonDeduplicated(id: string): Promise<import("@/lib/types").Lesson | null> {
  const existing = inFlightLessonLoads.get(id);
  if (existing) return existing;
  const p = db.getLessonById(id).finally(() => {
    inFlightLessonLoads.delete(id);
  });
  inFlightLessonLoads.set(id, p);
  return p;
}

function imageReply(uri?: string) {
  const match = uri?.match(/^data:(image\/(?:png|jpeg|gif|webp|svg\+xml));base64,/i);
  if (!match || !uri) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(uri.slice(match[0].length), "base64")), {
    headers: {
      "Content-Type": match[1],
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      // Browser caches immutable versioned slide images for 24 hours so flipping slides NEVER re-hits Supabase!
      "Cache-Control": "private, max-age=86400, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

let recent: { key: string; slides: import("@/lib/types").SlideData[] } | undefined;

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }
    if (session.mustChangePassword) {
      return NextResponse.json(
        { error: "Vui lòng hoàn tất đổi mật khẩu trước khi học." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const reqUrl = new URL(_request.url);
    const img = reqUrl.searchParams.get("media");
    const cached = getCachedMedia(id);

    // ULTRA-FAST ZERO-DB PATH for cached slide images (?media=N):
    // Authenticated session + public-to-all-classes or lecturer -> serve directly from RAM in <2ms!
    if (
      img !== null &&
      cached &&
      (session.role === "lecturer" ||
        (cached.published && (!cached.targetClass || cached.targetClass.toLowerCase() === "all")))
    ) {
      return imageReply(cached.assets[Number(img)]);
    }

    const user = await db.findUserById(session.userId);
    if (!user || user.mustChangePassword) {
      return NextResponse.json(
        { error: "Vui lòng hoàn tất đổi mật khẩu trước khi học." },
        { status: 403 }
      );
    }

    // Fast path for class-restricted cached media after verifying user's class
    if (img !== null && cached) {
      if (
        (cached.published || user.role === "lecturer") &&
        (user.role === "lecturer" || isAllowedForClass(cached.targetClass, user.className))
      ) {
        return imageReply(cached.assets[Number(img)]);
      }
    }

    // Always check lightweight metadata first (ZERO TOAST `slides` read!):
    // - YouTube lessons have NO slides -> never query `lessons.slides` at all!
    // - PPTX lessons reuse warm RAM cache when `updatedAt` matches!
    const meta = (await db.lessonHeaders(true, id))[0];
    if (!meta || (!meta.published && user.role !== "lecturer")) {
      return NextResponse.json({ error: "Không tìm thấy bài giảng." }, { status: 404 });
    }
    if (user.role === "student" && !isAllowedForClass(meta.targetClass, user.className)) {
      return NextResponse.json(
        { error: "Bài giảng này thuộc lớp học khác — bạn không có quyền truy cập." },
        { status: 403 }
      );
    }

    let lesson: import("@/lib/types").Lesson | null = null;
    if (meta.type === "youtube") {
      lesson = { ...meta, slides: [] };
    } else if (cached && meta.updatedAt === cached.stamp) {
      lesson = { ...meta, slides: cached.preparedSlides };
    } else {
      lesson = await loadLessonDeduplicated(id);
    }
    if (!lesson || (!lesson.published && user.role !== "lecturer")) {
      return NextResponse.json({ error: "Không tìm thấy bài giảng." }, { status: 404 });
    }

    // Enforce start & end schedule deadlines for students
    if (user.role === "student") {
      const sched = getLessonScheduleStatus(lesson);
      if (sched === "upcoming") {
        const fromStr = lesson.availableFrom
          ? new Date(lesson.availableFrom).toLocaleString("vi-VN")
          : "";
        return NextResponse.json(
          { error: `Bài học này chưa mở. Thời gian bắt đầu: ${fromStr}.` },
          { status: 403 }
        );
      }
      if (sched === "expired") {
        const existingProg = await db.getStudentLessonProgress(user.id, id);
        if (existingProg?.status !== "completed") {
          const untilStr = lesson.availableUntil
            ? new Date(lesson.availableUntil).toLocaleString("vi-VN")
            : "";
          return NextResponse.json(
            {
              error: `Đã hết thời hạn học bài này (Hạn chót: ${untilStr}). Vui lòng liên hệ giảng viên nếu có lý do chính đáng.`,
            },
            { status: 403 }
          );
        }
      }
    }

    // Never rewrite a stored lesson during a student read.
    if (lesson.type === "pptx") {
      const alreadyPrepared = Boolean(cached && cached.stamp === lesson.updatedAt);
      if (!alreadyPrepared) {
        if (lesson.pptxFileData && !lesson.slides.some((x) => x.layout?.revision === 2)) {
          try {
            const key = crypto.createHash("sha256").update(lesson.pptxFileData).digest("hex");
            let slides = recent?.key === key ? recent.slides : undefined;
            if (!slides) {
              slides = await parsePptxBuffer(Buffer.from(lesson.pptxFileData, "base64"), lesson.title);
              recent = { key, slides };
            }
            if (slides.length === lesson.slides.length && slides.some((x) => x.layout)) {
              lesson = { ...lesson, slides };
            }
          } catch {
            console.warn("PPTX fallback");
          }
        }
        if (DATABASE_CONNECTION_URL && !lesson.slides.some((s) => s.layout?.revision === 2)) {
          try {
            const { rows } = await getPgPool().query(
              "SELECT payload FROM pldc_layouts WHERE lesson_id=$1",
              [id]
            );
            if (rows[0]) {
              const layouts = JSON.parse(decryptField(rows[0].payload));
              if (layouts.length === lesson.slides.length) {
                lesson = {
                  ...lesson,
                  slides: lesson.slides.map((s, i) =>
                    layouts[i] ? { ...s, images: undefined, layout: layouts[i] } : s
                  ),
                };
              }
            }
          } catch (e) {
            if ((e as { code?: string }).code !== "42P01") console.warn("Layout fallback");
          }
        }
        const assets: string[] = [];
        const lookup = new Map<string, number>();
        const versionTag = encodeURIComponent(lesson.updatedAt || "1");
        const src = (uri?: string) => {
          if (!uri || !uri.startsWith("data:image/")) return uri;
          if (!lookup.has(uri)) {
            lookup.set(uri, assets.length);
            assets.push(uri);
          }
          return `/api/lessons/${encodeURIComponent(id)}?media=${lookup.get(uri)}&v=${versionTag}`;
        };
        const preparedSlides = lesson.slides.map((s) => ({
          ...s,
          images: s.images?.map((x) => src(x)!),
          layout: s.layout
            ? {
                ...s.layout,
                backgroundImage: src(s.layout.backgroundImage),
                elements: s.layout.elements.map((el) => ({ ...el, imageSrc: src(el.imageSrc) })),
              }
            : undefined,
        }));
        lesson = { ...lesson, slides: preparedSlides };
        setCachedMedia({
          id,
          stamp: lesson.updatedAt,
          targetClass: lesson.targetClass || "all",
          published: Boolean(lesson.published),
          assets,
          preparedSlides,
          cachedAt: Date.now(),
        });
        if (img !== null) return imageReply(assets[Number(img)]);
      } else if (img !== null && cached) {
        return imageReply(cached.assets[Number(img)]);
      }
    }
    const questions = await db.listQuestionsByLesson(id);
    const {
      pptxFileData,
      youtubeUrl: _omitYtUrl,
      createdBy: _omitCreator,
      pptxFileName: _omitPptxName,
      ...studentSafeLesson
    } = lesson;
    void _omitYtUrl;
    void _omitCreator;
    void _omitPptxName;

    if (user.role === "lecturer") {
      const { pptxFileData: _bin, ...lecturerLesson } = lesson;
      void _bin;
      return NextResponse.json({
        lesson: { ...lecturerLesson, hasPptxDownload: Boolean(pptxFileData) },
        questions,
      });
    }

    // STRICT STUDENT ISOLATION: Only fetch this student's own attempts & progress
    const [myAttempts, myProgress] = await Promise.all([
      db.listStudentAttempts(user.id, id),
      db.getStudentLessonProgress(user.id, id),
    ]);

    const answeredQuestionIds = new Set(myAttempts.map((a) => a.questionId));

    // SECURITY: Strip private lecturer speaker notes from every slide returned to students!
    const studentSafeSlides = (studentSafeLesson.slides || []).map((slide) => {
      const { notes: _omitNotes, ...publicSlide } = slide;
      void _omitNotes;
      return publicSlide;
    });

    // SECURITY FOR YOUTUBE LESSONS:
    // NEVER send triggerTimeSeconds or unanswered question prompts/options in GET /api/lessons/[id]!
    // Instead send opaque per-request salted SHA-256 checkpoint hashes so DevTools inspection reveals ZERO timestamps or questions!
    if (lesson.type === "youtube") {
      const checkpointHashes = questions
        .filter((q) => q.triggerTimeSeconds !== null && !answeredQuestionIds.has(q.id))
        .sort((a, b) => (a.triggerTimeSeconds ?? 0) - (b.triggerTimeSeconds ?? 0))
        .map((q) => {
          const salt = crypto.randomBytes(4).toString("hex");
          return {
            questionId: q.id,
            salt,
            hash: hashCheckpointSecond(salt, Math.floor(q.triggerTimeSeconds ?? 0)),
          };
        });

      return NextResponse.json({
        lesson: {
          ...studentSafeLesson,
          slides: studentSafeSlides,
          hasPptxDownload: false,
        },
        questions: [], // Loaded on-demand via POST /api/lessons/[id]/checkpoint ONLY when timestamp is reached
        totalQuestionCount: questions.length,
        checkpointHashes,
        myAttempts,
        myProgress,
      });
    }

    // PPTX lessons: Hide correctOptionIndex & explanation for unanswered questions
    const sanitizedQuestions = questions.map((q) => {
      if (answeredQuestionIds.has(q.id)) {
        return { ...q, triggerTimeSeconds: null };
      }
      return {
        ...q,
        triggerTimeSeconds: null,
        correctOptionIndex: -1,
        explanation: "",
      };
    });

    return NextResponse.json({
      lesson: {
        ...studentSafeLesson,
        slides: studentSafeSlides,
        hasPptxDownload: false,
      },
      questions: sanitizedQuestions,
      totalQuestionCount: questions.length,
      myAttempts,
      myProgress,
    });
  } catch (err) {
    console.error("[GET /api/lessons/[id]]", err);
    return NextResponse.json({ error: "Không thể tải chi tiết bài giảng." }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json({ error: "Không có quyền chỉnh sửa." }, { status: 403 });
    }

    const { id } = await context.params;
    const existing = await db.getLessonById(id);
    if (!existing) {
      return NextResponse.json({ error: "Không tìm thấy bài giảng." }, { status: 404 });
    }

    const body = await request.json();
    let youtubeId = existing.youtubeId;
    let youtubeUrl = existing.youtubeUrl;

    if (existing.type === "youtube" && body.youtubeUrl) {
      const parsed = extractYouTubeId(String(body.youtubeUrl));
      if (!parsed) {
        return NextResponse.json({ error: "Đường link YouTube không hợp lệ." }, { status: 400 });
      }
      youtubeId = parsed;
      youtubeUrl = String(body.youtubeUrl).trim();
    }

    const nextFrom =
      body.availableFrom !== undefined
        ? body.availableFrom
          ? new Date(String(body.availableFrom)).toISOString()
          : null
        : existing.availableFrom ?? null;
    const nextUntil =
      body.availableUntil !== undefined
        ? body.availableUntil
          ? new Date(String(body.availableUntil)).toISOString()
          : null
        : existing.availableUntil ?? null;

    if (
      nextFrom &&
      nextUntil &&
      new Date(nextUntil).getTime() <= new Date(nextFrom).getTime()
    ) {
      return NextResponse.json(
        { error: "Thời hạn kết thúc phải sau thời hạn bắt đầu." },
        { status: 400 }
      );
    }

    const updatedLesson = {
      ...existing,
      title: body.title ? String(body.title).trim() : existing.title,
      chapter: body.chapter ? String(body.chapter).trim() : existing.chapter,
      description:
        body.description !== undefined ? String(body.description).trim() : existing.description,
      youtubeUrl,
      youtubeId,
      durationSeconds:
        body.durationSeconds !== undefined
          ? Math.max(0, Math.floor(Number(body.durationSeconds) || 0))
          : existing.durationSeconds,
      attendancePoints:
        body.attendancePoints !== undefined
          ? Number(body.attendancePoints)
          : existing.attendancePoints,
      penaltyPoints:
        body.penaltyPoints !== undefined ? Number(body.penaltyPoints) : existing.penaltyPoints,
      defaultTimeoutSeconds:
        body.defaultTimeoutSeconds !== undefined
          ? Math.max(5, Math.min(60, Number(body.defaultTimeoutSeconds)))
          : existing.defaultTimeoutSeconds,
      maxAttempts:
        body.maxAttempts !== undefined
          ? Math.max(1, Math.min(99, Math.floor(Number(body.maxAttempts) || 1)))
          : existing.maxAttempts ?? 1,
      targetClass:
        body.targetClass !== undefined
          ? String(body.targetClass || "all").trim() || "all"
          : existing.targetClass || "all",
      availableFrom: nextFrom,
      availableUntil: nextUntil,
      published: body.published !== undefined ? Boolean(body.published) : existing.published,
      updatedAt: new Date().toISOString(),
    };

    let updatedQuestions: Question[] | undefined;
    if (Array.isArray(body.questions)) {
      updatedQuestions = body.questions
        .filter((q: Question) => q.prompt?.trim() && Array.isArray(q.options))
        .map((q: Question, idx: number) => ({
          id: q.id || generateId("q"),
          lessonId: id,
          orderIndex: idx + 1,
          prompt: String(q.prompt).trim(),
          options: q.options.map((o) => String(o || "").trim()),
          correctOptionIndex: Math.max(
            0,
            Math.min(q.options.length - 1, Number(q.correctOptionIndex || 0))
          ),
          explanation: String(q.explanation || "").trim(),
          triggerTimeSeconds:
            existing.type === "youtube"
              ? Math.max(3, Number(q.triggerTimeSeconds ?? (idx + 1) * 15))
              : null,
          timeLimitSeconds: Math.max(
            5,
            Math.min(60, Number(q.timeLimitSeconds || updatedLesson.defaultTimeoutSeconds || 8))
          ),
          points: Number(q.points || 2),
          penaltyPoints: Number(q.penaltyPoints ?? updatedLesson.penaltyPoints),
        }));
    }

    await db.updateLesson(updatedLesson, updatedQuestions);
    return NextResponse.json({ ok: true, lesson: { ...updatedLesson, pptxFileData: undefined } });
  } catch (err) {
    console.error("[PUT /api/lessons/[id]]", err);
    return NextResponse.json({ error: "Không thể cập nhật bài giảng." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json({ error: "Chỉ giảng viên được phép xóa bài giảng." }, { status: 403 });
    }
    const { id } = await context.params;
    await db.deleteLesson(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/lessons/[id]]", err);
    return NextResponse.json({ error: "Không thể xóa bài giảng." }, { status: 500 });
  }
}
