import crypto from "crypto";
import { NextResponse } from "next/server";
import { hashCheckpointSecond } from "@/lib/checkpoint-hash";
import { db, generateId, getLessonScheduleStatus, isAllowedForClass } from "@/lib/db";
import { parsePptxBuffer } from "@/lib/pptx-parser";
import { extractYouTubeId, getSessionFromCookies } from "@/lib/security";
import type { Question } from "@/lib/types";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }
    const user = await db.findUserById(session.userId);
    if (!user || user.mustChangePassword) {
      return NextResponse.json(
        { error: "Vui lòng hoàn tất đổi mật khẩu trước khi học." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    let lesson = await db.getLessonById(id);
    if (!lesson || (!lesson.published && user.role !== "lecturer")) {
      return NextResponse.json({ error: "Không tìm thấy bài giảng." }, { status: 404 });
    }
    if (user.role === "student" && !isAllowedForClass(lesson.targetClass, user.className)) {
      return NextResponse.json(
        { error: "Bài giảng này thuộc lớp học khác — bạn không có quyền truy cập." },
        { status: 403 }
      );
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

    // AUTO-UPGRADE legacy uploaded PPTX lessons stored in DB to faithful 16:9 PowerPoint layout
    if (
      lesson.type === "pptx" &&
      lesson.pptxFileData &&
      lesson.slides.length > 0 &&
      !lesson.slides.some((s) => Boolean(s.layout))
    ) {
      try {
        const buf = Buffer.from(lesson.pptxFileData, "base64");
        const upgradedSlides = await parsePptxBuffer(buf, lesson.title);
        if (upgradedSlides.length > 0 && upgradedSlides.some((s) => Boolean(s.layout))) {
          const upgradedLesson = {
            ...lesson,
            slides: upgradedSlides,
            updatedAt: new Date().toISOString(),
          };
          await db.updateLesson(upgradedLesson);
          lesson = upgradedLesson;
        }
      } catch (upgradeErr) {
        console.warn("[GET /api/lessons/[id] auto-upgrade PPTX layout skipped]", upgradeErr);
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
