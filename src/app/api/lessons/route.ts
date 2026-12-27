import { NextResponse } from "next/server";
import { encryptField, decryptField } from "@/lib/security";
import { DATABASE_CONNECTION_URL, getPgPool, db, generateId, getLessonScheduleStatus, isAllowedForClass } from "@/lib/db";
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
      db.lessonHeaders(isLecturer),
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

    for(const lesson of lessons)if(lesson.chapter==="Chương 2: Pháp luật Y tế & Hành nghề"&&lesson.title.includes("Luật Hiến pháp"))lesson.chapter="Chương 2: Các ngành luật cơ bản"
    const chapters = Array.from(new Set(lessons.map((l) => l.chapter).filter(Boolean))).sort(
      (a, b) => a.localeCompare(b, "vi", { numeric: true })
    );

    const enriched = lessons.map(({countHint,hasSource,...lesson}) => {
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
          ? { ...lesson, pptxFileData: undefined, hasPptxDownload: hasSource??Boolean(lesson.pptxFileData) }
          : { ...studentSafeLesson, hasPptxDownload: false }),
        slides: [],
        scheduleStatus: getLessonScheduleStatus(lesson),
        unstudiedStats,
        slideCount: countHint||lesson.slides?.length||0,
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
  return createLesson(request, false);
}

export async function PUT(request: Request) {
  return createLesson(request, true);
}

async function createLesson(request: Request, checkOnly: boolean) {
  try {
    const session = await getSessionFromCookies();
    if (!session || session.role !== "lecturer") {
      return NextResponse.json(
        { error: "Chỉ giảng viên mới có quyền đăng tải bài giảng." },
        { status: 403 }
      );
    }

    const lecturer = await db.findUserById(session.userId);
    if (lecturer?.role !== "lecturer" || lecturer.mustChangePassword) {
      return NextResponse.json({error:"Vui lòng kiểm tra tài khoản giảng viên."},{status:403});
    }
    const contentType = request.headers.get("content-type") || "";
    let batchId = "";
    let title = "";
    let chapter = "Chương 1";
    let description = "";
    let type: "youtube" | "pptx" = "youtube";
    let youtubeUrl = "";
    let durationSeconds = 300;
    let attendancePoints = 10;
    let penaltyPoints = 2;
    let defaultTimeoutSeconds = 8;
    let maxAttempts = 1;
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
      maxAttempts = Math.max(1, Math.min(99, Math.floor(Number(formData.get("maxAttempts") || 1))));
      targetClass = String(formData.get("targetClass") || "all").trim() || "all";
      const rawFrom = String(formData.get("availableFrom") || "").trim();
      const rawUntil = String(formData.get("availableUntil") || "").trim();
      availableFrom = rawFrom ? new Date(rawFrom).toISOString() : null;
      availableUntil = rawUntil ? new Date(rawUntil).toISOString() : null;
      published = String(formData.get("published") || "true") !== "false";

      const questionsJson = String(formData.get("questions") || "[]");
      rawQuestions = JSON.parse(questionsJson) as IncomingQuestionInput[];

      let file = formData.get("pptxFile") as File | null;
      if(formData.has("restoreLayout")&&(!file?.size||type!=="pptx"))return NextResponse.json({error:"Thiếu PPTX"},{status:400})
      if(formData.get('courseImport')==='1'){
        const match=file?.name.normalize('NFC').match(/^Chương ([234]) - Bài ([1-5]) - (.+)\.pptx$/i)
        if(!match||match[1]==='3'&&Number(match[2])>3||type!=='pptx'||!file?.size)return NextResponse.json({error:'Sai tên tệp.'},{status:400})
        batchId='pldc-pptx-'+match[1]+'-'+match[2]
        title=file.name.normalize('NFC').slice(0,-5)
        chapter=({2:'Chương 2: Các ngành luật cơ bản',3:'Chương 3: Phòng, chống tham nhũng, tiêu cực',4:'Chương 4: Pháp luật về y tế'} as Record<string,string>)[match[1]]
        if(formData.get('part')==='0'||!formData.has('uploadId')){
          const existing=(await db.lessonHeaders(true)).find(l=>l.type==='pptx'&&(l.id===batchId||l.title===title||l.pptxFileName===file?.name))
          if(existing)return NextResponse.json({exists:true,count:existing.countHint})
        }
        attendancePoints=0;penaltyPoints=0;rawQuestions=[]
        description='Bài giảng tự học. Điểm trò chơi được ghi riêng tại phòng học trên lớp.'
      }
      const upload = String(formData.get("uploadId") || "");
      if (upload && type === "pptx") {
        const size = Number(formData.get("fileSize"));
        const partSize = 3 * 1024 * 1024;
        const count = Math.ceil(size / partSize);
        const index = Number(formData.get("part"));
        if (!/^[a-f0-9-]{36}$/i.test(upload) || !Number.isSafeInteger(size) ||
            size < 1 || size > 15 * 1024 * 1024 || !Number.isInteger(index) ||
            index < 0 || index >= count || !file?.name?.toLowerCase().endsWith(".pptx") ||
            file.size !== Math.min(partSize, size - index * partSize)) {
          return NextResponse.json({error: "Phần tệp không hợp lệ."}, {status: 400});
        }
        if (!DATABASE_CONNECTION_URL) {
          return NextResponse.json({error: "Cần PostgreSQL để tải tệp lớn theo từng phần."}, {status: 503});
        }
        const pool = getPgPool();
        await pool.query(`CREATE TABLE IF NOT EXISTS lesson_upload_parts (
          owner_id text, upload_id text, part int, payload text NOT NULL,
          created_at timestamptz DEFAULT now(), PRIMARY KEY(owner_id,upload_id,part))`);
        await pool.query("DELETE FROM lesson_upload_parts WHERE created_at < now() - interval '1 hour'");
        const key = [session.userId, upload];
        await pool.query(`INSERT INTO lesson_upload_parts(owner_id,upload_id,part,payload)
          VALUES ($1,$2,$3,$4) ON CONFLICT(owner_id,upload_id,part)
          DO UPDATE SET payload=EXCLUDED.payload, created_at=now()`,
          [...key,index,encryptField(Buffer.from(await file.arrayBuffer()).toString("base64"))]);
        if (index < count - 1) return NextResponse.json({received:index});
        const { rows } = await pool.query(
          "DELETE FROM lesson_upload_parts WHERE owner_id=$1 AND upload_id=$2 RETURNING part,payload",key);
        rows.sort((a,b)=>a.part-b.part);
        if (rows.length !== count || rows.some((row,i)=>row.part !== i)) {
          return NextResponse.json({error:"Thiếu phần tệp. Vui lòng tải lại."},{status:409});
        }
        file = new File(rows.map(row=>new Uint8Array(Buffer.from(decryptField(row.payload),"base64"))), file.name);
        if (file.size !== size) return NextResponse.json({error:"Sai dung lượng tệp."},{status:400});
      }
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
        if(batchId && (!slides.length||!slides.some(s=>s.layout)))return NextResponse.json({error:"Không đọc được bố cục."},{status:400})
        if(formData.has("restoreLayout")){
          const id=String(formData.get("restoreLayout"))
          const old=await db.getLessonById(id)
          const norm=(t:string)=>t.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]/gu,"")
          const matches=old?.slides.filter((s,i)=>slides[i]&&[s.title,...s.bullets].some(t=>norm(t).length>=6&&norm([slides[i].title,...slides[i].bullets].join(" ")).includes(norm(t)))).length||0
          if(!DATABASE_CONNECTION_URL||!old||old.createdBy!==lecturer.id||old.type!=="pptx"||old.slides.length!==slides.length||matches<slides.length*0.5||slides.filter(s=>s.layout).length<slides.length*0.8)
            return NextResponse.json({error:"Bố cục hoặc nội dung không khớp với bài hiện tại. Chưa lưu."},{status:409})
          if(checkOnly)return NextResponse.json({matches})
          const pool=getPgPool()
          await pool.query("CREATE TABLE IF NOT EXISTS pldc_layouts (lesson_id text PRIMARY KEY REFERENCES lessons(id) ON DELETE CASCADE, payload text NOT NULL)")
          const result=await pool.query(`WITH saved AS (INSERT INTO pldc_layouts(lesson_id,payload) SELECT id,$2 FROM lessons WHERE id=$1 AND created_by=$3 ON CONFLICT DO NOTHING RETURNING lesson_id)
            UPDATE lessons SET updated_at=now() FROM saved WHERE id=saved.lesson_id`,[id,encryptField(JSON.stringify(slides.map(s=>s.layout||null))),lecturer.id])
          if(!result.rowCount)return NextResponse.json({error:"Đã có bố cục riêng. Không ghi đè."},{status:409})
          return NextResponse.json({restored:true})
        }
        if (!batchId && buf.length <= 8 * 1024 * 1024) {
          pptxFileData = buf.toString("base64");
        }
      } else if (type === "pptx") {
        const manualSlidesJson = String(formData.get("slides") || "[]");
        slides = JSON.parse(manualSlidesJson) as SlideData[];
        if (formData.has("sourceName")) pptxFileName = String(formData.get("sourceName")).slice(0,255);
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
      maxAttempts = Math.max(1, Math.min(99, Math.floor(Number(body.maxAttempts || 1))));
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

    const lessonId = batchId||generateId("les");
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
      maxAttempts,
      targetClass,
      availableFrom,
      availableUntil,
      published,
      createdBy: session.userId,
      createdAt: now,
      updatedAt: now,
    };

    await db.createLesson(lesson, questions, checkOnly);
    if (checkOnly) return NextResponse.json({
      checked: true, slides: slides.length, questions: questions.length,
      postgres: Boolean(DATABASE_CONNECTION_URL)
    });

    return NextResponse.json(
      {
        ok: true,
        lesson: { ...lesson, slides: [], pptxFileData: undefined, slideCount: slides.length },
        questions,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[POST /api/lessons]", err);
    return NextResponse.json(
      { error: "Không thể lưu bài giảng. Vui lòng kiểm tra tệp và nhật ký máy chủ." },
      { status: 500 }
    );
  }
}
