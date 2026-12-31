import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import { Pool } from "pg";
import { createInitialSeedData } from "../seed";
import {
  decryptField,
  decryptJson,
  encryptField,
  encryptJson,
  isEncryptedField,
} from "../security";
import type {
  Attempt,
  ChatMessage,
  ClassGroupConfig,
  Classroom,
  ClassroomGame,
  DatabaseSchema,
  Exam,
  ExamSubmission,
  GameSubmission,
  Lesson,
  LessonAttemptSummary,
  LessonProgress,
  OnlineMember,
  PublicUser,
  Question,
  SlideData,
  StudentQuestion,
  SystemSettings,
  User,
} from "../types";

const DATA_DIR =
  process.env.VERCEL === "1"
    ? path.join(os.tmpdir(), "ctump_law_basic_data")
    : path.join(process.cwd(), "data");
const DB_FILE_PATH = path.join(DATA_DIR, "law_basic_db.json");

const RAW_DATABASE_URL =
  process.env.STORAGE_DATABASE_URL ||
  process.env.STORAGE_POSTGRES_URL ||
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.POSTGRES_URL_NON_POOLING ||
  "";

// CRITICAL: Supavisor Session Mode (:5432) caps Free Micro at ~15 total clients and causes
// ECHECKOUTTIMEOUT when students log in / open PPTX slides concurrently.
// Transaction Mode (:6543) supports 200+ concurrent serverless clients cleanly!
export const DATABASE_CONNECTION_URL = RAW_DATABASE_URL.replace(
  /(\.pooler\.supabase\.com):5432(\/|\?|$)/i,
  "$1:6543$2"
);

const USE_POSTGRES = Boolean(DATABASE_CONNECTION_URL);

let pgPool: Pool | null = null;
let pgInitialized = false;

// In-memory presence write throttle & online list cache to cut users-table write/read load by 90%+
const lastPresenceTouchMs = new Map<string, number>();
let onlineMembersCache: { windowSeconds: number; fetchedAt: number; data: OnlineMember[] } | null = null;

function isTransientPgError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; message?: string };
  const code = String(e.code || "");
  const msg = String(e.message || "");
  return (
    code === "08006" ||
    code === "08001" ||
    code === "08003" ||
    code === "57P01" ||
    code === "57P02" ||
    code === "57P03" ||
    code === "53300" ||
    code === "ECONNRESET" ||
    code === "ETIMEDOUT" ||
    code === "EPIPE" ||
    /ECHECKOUTTIMEOUT|ECHECKOUTFAILED|Connection terminated|timeout exceeded|too many clients|MaxClientsInSessionMode|Client has encountered a connection error/i.test(
      msg
    )
  );
}

export function resetPgPool(): void {
  if (pgPool) {
    const old = pgPool;
    pgPool = null;
    old.end().catch(() => {});
  }
}

export function getPgPool(): Pool {
  if (!pgPool) {
    pgPool = new Pool({
      connectionString: DATABASE_CONNECTION_URL,
      max: 2,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 10000,
      statement_timeout: 12000,
      idle_in_transaction_session_timeout: 15000,
      keepAlive: true,
      allowExitOnIdle: true,
      ssl:
        DATABASE_CONNECTION_URL.includes("localhost") ||
        DATABASE_CONNECTION_URL.includes("127.0.0.1")
          ? false
          : { rejectUnauthorized: false },
    });
    pgPool.on("error", (err) => {
      console.warn("[pgPool idle error]", err?.message || err);
    });
  }
  return pgPool;
}

export async function pgQuery(
  text: string,
  params?: unknown[],
  maxRetries = 2
) {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await getPgPool().query(text, params);
    } catch (err) {
      lastErr = err;
      if (!isTransientPgError(err) || attempt >= maxRetries) {
        throw err;
      }
      resetPgPool();
      await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
    }
  }
  throw lastErr;
}

let initializing: Promise<void> | undefined;
async function ensurePgSchema() {
  if (pgInitialized) return;
  initializing ??= prepareDatabase().finally(() => { initializing = undefined; });
  return initializing;
}
async function prepareDatabase() {
  const schemaPath = path.join(process.cwd(), "supabase", "schema.sql");
  const revision = "20261227-1-" + crypto.createHash("sha256").update(fs.existsSync(schemaPath)?fs.readFileSync(schemaPath):"").digest("hex");
  const ready = async () => {
    try {
      return !!(await pgQuery("SELECT 1 FROM pldc_schema_versions WHERE revision=$1",[revision])).rowCount;
    } catch(e) {
      if ((e as {code?:string}).code !== "42P01") throw e;
      return false;
    }
  };
  if (await ready()) { pgInitialized = true; return; }
  const pool = getPgPool();
  const lock = await pool.connect();
  try {
    await lock.query("BEGIN");
    await lock.query("SELECT pg_advisory_xact_lock(33924711)");
    if (!(await ready())) {
      await migrateDatabase(pool, schemaPath);
      await lock.query("CREATE TABLE IF NOT EXISTS pldc_schema_versions (revision text PRIMARY KEY, applied_at timestamptz DEFAULT now())");
      await lock.query("INSERT INTO pldc_schema_versions(revision) VALUES ($1) ON CONFLICT DO NOTHING",[revision]);
    }
    await lock.query("COMMIT");
    pgInitialized = true;
  } catch(e) {
    await lock.query("ROLLBACK").catch(()=>{});
    throw e;
  } finally {lock.release();}
}
async function migrateDatabase(pool:Pool,schemaPath:string) {
  if (fs.existsSync(schemaPath)) {
    const sql = fs.readFileSync(schemaPath, "utf8");
    await pool.query(sql);
  }
  // Seed initial records if users table is empty
  const { rows } = await pool.query("SELECT COUNT(*)::int AS cnt FROM users");
  if (rows[0]?.cnt === 0) {
    const seed = createInitialSeedData();
    for (const u of seed.users) {
      await pool.query(
        `INSERT INTO users (id, email, full_name, student_code, class_name, gender, dob, role, password_hash, must_change_password, created_at, last_login_at, last_seen_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) ON CONFLICT (email) DO NOTHING`,
        [
          u.id,
          u.email,
          u.fullName,
          u.studentCode,
          u.className,
          u.gender || "",
          u.dob || "",
          u.role,
          u.passwordHash,
          u.mustChangePassword,
          u.createdAt,
          u.lastLoginAt,
          u.lastSeenAt || null,
        ]
      );
    }
    for (const l of seed.lessons) {
      await pool.query(
        `INSERT INTO lessons (id, title, chapter, description, type, youtube_url, youtube_id, pptx_file_name, pptx_file_data, slides, duration_seconds, attendance_points, penalty_points, default_timeout_seconds, published, created_by, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) ON CONFLICT (id) DO NOTHING`,
        [
          l.id,
          l.title,
          l.chapter,
          l.description,
          l.type,
          l.youtubeUrl || null,
          l.youtubeId || null,
          l.pptxFileName || null,
          l.pptxFileData || null,
          JSON.stringify(l.slides || []),
          l.durationSeconds,
          l.attendancePoints,
          l.penaltyPoints,
          l.defaultTimeoutSeconds,
          l.published,
          l.createdBy,
          l.createdAt,
          l.updatedAt,
        ]
      );
    }
    for (const q of seed.questions) {
      await pool.query(
        `INSERT INTO questions (id, lesson_id, order_index, prompt, options, correct_option_index, explanation, trigger_time_seconds, time_limit_seconds, points, penalty_points)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT (id) DO NOTHING`,
        [
          q.id,
          q.lessonId,
          q.orderIndex,
          q.prompt,
          JSON.stringify(q.options),
          q.correctOptionIndex,
          q.explanation || "",
          q.triggerTimeSeconds,
          q.timeLimitSeconds,
          q.points,
          q.penaltyPoints,
        ]
      );
    }
    for (const qna of seed.qna) {
      await pool.query(
        `INSERT INTO student_qna (id, student_id, student_email, student_name, student_code, lesson_id, lesson_title, subject, content, status, answer, answered_by, answered_at, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) ON CONFLICT (id) DO NOTHING`,
        [
          qna.id,
          qna.studentId,
          qna.studentEmail,
          qna.studentName,
          qna.studentCode,
          qna.lessonId,
          qna.lessonTitle,
          qna.subject,
          qna.content,
          qna.status,
          qna.answer,
          qna.answeredBy,
          qna.answeredAt,
          qna.createdAt,
        ]
      );
    }
    const s = seed.settings;
    await pool.query(
      `INSERT INTO system_settings (id, google_sheet_webhook_url, google_sheet_auto_sync, last_sheet_sync_at, course_name, academic_year, semester, default_penalty_points, default_question_time_seconds)
       VALUES (1,$1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (id) DO NOTHING`,
      [
        s.googleSheetWebhookUrl,
        s.googleSheetAutoSync,
        s.lastSheetSyncAt,
        s.courseName,
        s.academicYear,
        s.semester,
        s.defaultPenaltyPoints,
        s.defaultQuestionTimeSeconds,
      ]
    );
    for (const g of seed.games) {
      await pool.query(
        `INSERT INTO classroom_games (id, pin_code, title, description, mode, target_class, status, bonus_points, time_per_question_seconds, questions, picked_student_ids, created_by, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) ON CONFLICT (id) DO NOTHING`,
        [
          g.id,
          g.pinCode,
          g.title,
          g.description,
          g.mode,
          g.targetClass,
          g.status,
          g.bonusPoints,
          g.timePerQuestionSeconds,
          JSON.stringify(g.questions),
          JSON.stringify(g.pickedStudentIds),
          g.createdBy,
          g.createdAt,
          g.updatedAt,
        ]
      );
    }
    for (const ex of seed.exams) {
      await pool.query(
        `INSERT INTO exams (id, title, description, duration_minutes, max_score, shuffle_questions, shuffle_options, away_warning_seconds, max_away_warnings, auto_submit_on_max_warnings, status, access_code, questions, created_by, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) ON CONFLICT (id) DO NOTHING`,
        [
          ex.id,
          ex.title,
          ex.description,
          ex.durationMinutes,
          ex.maxScore,
          ex.shuffleQuestions,
          ex.shuffleOptions,
          ex.awayWarningSeconds,
          ex.maxAwayWarnings,
          ex.autoSubmitOnMaxWarnings,
          ex.status,
          ex.accessCode,
          JSON.stringify(ex.questions),
          ex.createdBy,
          ex.createdAt,
          ex.updatedAt,
        ]
      );
    }
    for (const cm of seed.chatMessages) {
      await pool.query(
        `INSERT INTO chat_messages (id, room, sender_id, sender_name, sender_code, sender_class, sender_role, content, pinned, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (id) DO NOTHING`,
        [
          cm.id,
          cm.room,
          cm.senderId,
          cm.senderName,
          cm.senderCode,
          cm.senderClass,
          cm.senderRole,
          cm.content,
          Boolean(cm.pinned),
          cm.createdAt,
        ]
      );
    }
  }
  // Ensure lecturer title is always updated to TS. Nguyễn Phước Tài in existing Postgres DBs
  await pool.query(
    "UPDATE users SET full_name = 'TS. Nguyễn Phước Tài' WHERE id = 'usr_lecturer_01' AND full_name = 'ThS. Nguyễn Phước Tài'"
  );
  await pool.query(
    "UPDATE chat_messages SET sender_name = 'TS. Nguyễn Phước Tài' WHERE sender_id = 'usr_lecturer_01' AND sender_name = 'ThS. Nguyễn Phước Tài'"
  );
  // Non-destructive additive migrations for Multi-Class Isolation & Classrooms (preserves 100% existing data)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS classrooms (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      academic_year TEXT NOT NULL DEFAULT '2026 - 2027',
      description TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(
    "ALTER TABLE lessons ADD COLUMN IF NOT EXISTS target_class TEXT NOT NULL DEFAULT 'all'"
  );
  await pool.query(
    "ALTER TABLE lessons ADD COLUMN IF NOT EXISTS available_from TIMESTAMPTZ"
  );
  await pool.query(
    "ALTER TABLE lessons ADD COLUMN IF NOT EXISTS available_until TIMESTAMPTZ"
  );
  await pool.query(
    "ALTER TABLE lessons ADD COLUMN IF NOT EXISTS slide_count INTEGER NOT NULL DEFAULT 0"
  );
  await pool.query(
    "ALTER TABLE lessons ADD COLUMN IF NOT EXISTS has_source BOOLEAN NOT NULL DEFAULT FALSE"
  );
  await pool.query(
    "ALTER TABLE lessons ADD COLUMN IF NOT EXISTS max_attempts INTEGER NOT NULL DEFAULT 1"
  );
  await pool.query(
    "ALTER TABLE lesson_progress ADD COLUMN IF NOT EXISTS attempt_number INTEGER NOT NULL DEFAULT 1"
  );
  await pool.query(
    "ALTER TABLE lesson_progress ADD COLUMN IF NOT EXISTS attempt_history JSONB NOT NULL DEFAULT '[]'::jsonb"
  );
  await pool.query(
    "ALTER TABLE exams ADD COLUMN IF NOT EXISTS target_class TEXT NOT NULL DEFAULT 'all'"
  );
  await pool.query(
    "ALTER TABLE exams ADD COLUMN IF NOT EXISTS max_attempts INTEGER NOT NULL DEFAULT 1"
  );
  await pool.query(
    "ALTER TABLE exams ADD COLUMN IF NOT EXISTS scoring_policy TEXT NOT NULL DEFAULT 'highest'"
  );
  await pool.query(
    "ALTER TABLE exam_submissions ADD COLUMN IF NOT EXISTS attempt_number INTEGER NOT NULL DEFAULT 1"
  );
  await pool.query(
    "ALTER TABLE exam_submissions ADD COLUMN IF NOT EXISTS attempt_history JSONB NOT NULL DEFAULT '[]'::jsonb"
  );
  await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS group_number INTEGER");
  await pool.query(
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_group_leader BOOLEAN NOT NULL DEFAULT FALSE"
  );
  await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS leader_nominee_id TEXT");
  await pool.query(`
    CREATE TABLE IF NOT EXISTS class_group_settings (
      class_name TEXT PRIMARY KEY,
      group_count INTEGER NOT NULL DEFAULT 6 CHECK (group_count BETWEEN 2 AND 12),
      locked BOOLEAN NOT NULL DEFAULT FALSE,
      member_classes JSONB NOT NULL DEFAULT '[]'::jsonb,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(
    "ALTER TABLE class_group_settings ADD COLUMN IF NOT EXISTS member_classes JSONB NOT NULL DEFAULT '[]'::jsonb"
  );
  await pool.query(
    `INSERT INTO class_group_settings (class_name, group_count, locked, member_classes, updated_at)
     VALUES ('245311A', 10, FALSE, '["KTYS K50", "PHCN K52", "TL K52"]'::jsonb, NOW())
     ON CONFLICT (class_name) DO NOTHING`
  );
  await pool.query(
    `UPDATE lessons SET slide_count = jsonb_array_length(slides)
     WHERE slide_count = 0 AND jsonb_typeof(slides) = 'array'`
  );
  await pool.query(
    `UPDATE lessons SET max_attempts = 3 WHERE type = 'youtube' AND max_attempts < 3`
  );
  await pool.query(`
    CREATE TABLE IF NOT EXISTS justice_arena_rooms (
      room_code TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      cohort TEXT NOT NULL DEFAULT '245311A',
      state_json JSONB NOT NULL,
      status TEXT NOT NULL DEFAULT 'lobby',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '6 hours')
    )
  `);
  await pool.query(
    `CREATE INDEX IF NOT EXISTS idx_justice_arena_rooms_updated ON justice_arena_rooms (updated_at DESC)`
  );
  await pool.query(
    `CREATE INDEX IF NOT EXISTS idx_users_lower_email ON users (LOWER(email))`
  );
  await pool.query(
    `CREATE INDEX IF NOT EXISTS idx_users_last_seen_at ON users (last_seen_at DESC)`
  );
  const defaultSheetUrl =
    process.env.GOOGLE_SHEET_WEBHOOK_URL ||
    "https://script.google.com/macros/s/AKfycbzaStTuJhuc3YTCmPQkKm7XCZSsBe4ZtlsRcA2LydMsggoT3IW4TvuMGFt_mEW_ujZo1A/exec";
  await pool.query(
    `INSERT INTO system_settings (id, google_sheet_webhook_url, google_sheet_auto_sync, course_name, academic_year, semester, default_penalty_points, default_question_time_seconds)
     VALUES (1, $1, TRUE, 'Pháp luật Đại cương', '2026 - 2027', 'Học kỳ 1', 2, 8)
     ON CONFLICT (id) DO UPDATE SET
       google_sheet_webhook_url = CASE WHEN COALESCE(system_settings.google_sheet_webhook_url, '') = '' THEN EXCLUDED.google_sheet_webhook_url ELSE system_settings.google_sheet_webhook_url END,
       google_sheet_auto_sync = CASE WHEN COALESCE(system_settings.google_sheet_webhook_url, '') = '' THEN TRUE ELSE system_settings.google_sheet_auto_sync END`,
    [defaultSheetUrl]
  );
  // Auto-backfill existing student classes into classrooms table without touching any existing rows
  const existingClasses = await pool.query(
    "SELECT DISTINCT class_name FROM users WHERE role = 'student' AND TRIM(class_name) <> ''"
  );
  for (const row of existingClasses.rows) {
    const cname = String(row.class_name || "").trim();
    if (!cname) continue;
    await pool.query(
      `INSERT INTO classrooms (id, name, academic_year, description, created_at)
       VALUES ($1, $2, '2026 - 2027', 'Lớp học phần Pháp luật Đại cương', NOW())
       ON CONFLICT (name) DO NOTHING`,
      [generateId("cls"), cname]
    );
  }

  // Re-encrypt all existing plaintext sensitive records in Neon Postgres in-place (AES-256-GCM, 100% lossless!)
  await reEncryptExistingPgData(pool);
}

async function reEncryptExistingPgData(pool: Pool) {
  // 1. Encrypt users PII (full_name, dob, gender); passwords already use unique-salt scrypt!
  const uRows = await pool.query("SELECT id, full_name, dob, gender FROM users");
  for (const r of uRows.rows) {
    const fn = String(r.full_name || "");
    const dob = String(r.dob || "");
    const gd = String(r.gender || "");
    if ((fn && !isEncryptedField(fn)) || (dob && !isEncryptedField(dob)) || (gd && !isEncryptedField(gd))) {
      await pool.query(
        "UPDATE users SET full_name = $1, dob = $2, gender = $3 WHERE id = $4",
        [encryptField(fn), encryptField(dob), encryptField(gd), r.id]
      );
    }
  }

  // 2. Encrypt lessons content (description, youtube_url, youtube_id, pptx_file_data, slides)
  const lRows = await pool.query(
    `SELECT id, description, youtube_url, youtube_id, pptx_file_data, slides FROM lessons
      WHERE (description <> '' AND description NOT LIKE 'enc:v1:%')
      OR (youtube_url <> '' AND youtube_url NOT LIKE 'enc:v1:%')
      OR (youtube_id <> '' AND youtube_id NOT LIKE 'enc:v1:%')
      OR (pptx_file_data <> '' AND pptx_file_data NOT LIKE 'enc:v1:%')
      OR NOT (slides ? '__enc')`
  );
  for (const r of lRows.rows) {
    const desc = String(r.description || "");
    const ytUrl = r.youtube_url ? String(r.youtube_url) : "";
    const ytId = r.youtube_id ? String(r.youtube_id) : "";
    const pptx = r.pptx_file_data ? String(r.pptx_file_data) : "";
    const slidesNeedsEnc =
      r.slides && !(typeof r.slides === "object" && !Array.isArray(r.slides) && "__enc" in r.slides);
    if (
      (desc && !isEncryptedField(desc)) ||
      (ytUrl && !isEncryptedField(ytUrl)) ||
      (ytId && !isEncryptedField(ytId)) ||
      (pptx && !isEncryptedField(pptx)) ||
      slidesNeedsEnc
    ) {
      await pool.query(
        `UPDATE lessons
         SET description = $1, youtube_url = $2, youtube_id = $3, pptx_file_data = $4, slides = $5
         WHERE id = $6`,
        [
          encryptField(desc),
          ytUrl ? encryptField(ytUrl) : null,
          ytId ? encryptField(ytId) : null,
          pptx ? encryptField(pptx) : null,
          JSON.stringify(slidesNeedsEnc ? encryptJson(r.slides) : r.slides),
          r.id,
        ]
      );
    }
  }

  // 3. Encrypt questions (prompt, options, explanation)
  const qRows = await pool.query("SELECT id, prompt, options, explanation FROM questions");
  for (const r of qRows.rows) {
    const prompt = String(r.prompt || "");
    const expl = String(r.explanation || "");
    const optsNeedsEnc =
      r.options && !(typeof r.options === "object" && !Array.isArray(r.options) && "__enc" in r.options);
    if ((prompt && !isEncryptedField(prompt)) || (expl && !isEncryptedField(expl)) || optsNeedsEnc) {
      await pool.query(
        "UPDATE questions SET prompt = $1, options = $2, explanation = $3 WHERE id = $4",
        [
          encryptField(prompt),
          JSON.stringify(optsNeedsEnc ? encryptJson(r.options) : r.options),
          encryptField(expl),
          r.id,
        ]
      );
    }
  }

  // 4. Encrypt exams (description, access_code, questions)
  const eRows = await pool.query("SELECT id, description, access_code, questions FROM exams");
  for (const r of eRows.rows) {
    const desc = String(r.description || "");
    const code = String(r.access_code || "");
    const qsNeedsEnc =
      r.questions && !(typeof r.questions === "object" && !Array.isArray(r.questions) && "__enc" in r.questions);
    if ((desc && !isEncryptedField(desc)) || (code && !isEncryptedField(code)) || qsNeedsEnc) {
      await pool.query(
        "UPDATE exams SET description = $1, access_code = $2, questions = $3 WHERE id = $4",
        [
          encryptField(desc),
          encryptField(code),
          JSON.stringify(qsNeedsEnc ? encryptJson(r.questions) : r.questions),
          r.id,
        ]
      );
    }
  }

  // 5. Encrypt chat_messages (sender_name, content)
  const cRows = await pool.query("SELECT id, sender_name, content FROM chat_messages");
  for (const r of cRows.rows) {
    const sn = String(r.sender_name || "");
    const ct = String(r.content || "");
    if ((sn && !isEncryptedField(sn)) || (ct && !isEncryptedField(ct))) {
      await pool.query(
        "UPDATE chat_messages SET sender_name = $1, content = $2 WHERE id = $3",
        [encryptField(sn), encryptField(ct), r.id]
      );
    }
  }

  // 6. Encrypt student_qna (student_name, subject, content, answer)
  const qnaRows = await pool.query("SELECT id, student_name, subject, content, answer FROM student_qna");
  for (const r of qnaRows.rows) {
    const sn = String(r.student_name || "");
    const sub = String(r.subject || "");
    const ct = String(r.content || "");
    const ans = r.answer ? String(r.answer) : "";
    if (
      (sn && !isEncryptedField(sn)) ||
      (sub && !isEncryptedField(sub)) ||
      (ct && !isEncryptedField(ct)) ||
      (ans && !isEncryptedField(ans))
    ) {
      await pool.query(
        "UPDATE student_qna SET student_name = $1, subject = $2, content = $3, answer = $4 WHERE id = $5",
        [
          encryptField(sn),
          encryptField(sub),
          encryptField(ct),
          ans ? encryptField(ans) : null,
          r.id,
        ]
      );
    }
  }

  // 7. Encrypt system_settings Google Sheet webhook secret URL
  const sRows = await pool.query("SELECT id, google_sheet_webhook_url FROM system_settings WHERE id = 1");
  if (sRows.rows[0]) {
    const url = String(sRows.rows[0].google_sheet_webhook_url || "");
    if (url && !isEncryptedField(url)) {
      await pool.query(
        "UPDATE system_settings SET google_sheet_webhook_url = $1 WHERE id = 1",
        [encryptField(url)]
      );
    }
  }
}

// =========================================================================
// Local Atomic JSON Store (Zero-config persistent local mode)
// =========================================================================
let localWriteLock: Promise<void> = Promise.resolve();

function ensureLocalDb(): DatabaseSchema {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE_PATH)) {
    const seed = createInitialSeedData();
    saveLocalDb(seed);
    return seed;
  }
  try {
    const raw = fs.readFileSync(DB_FILE_PATH, "utf8");
    const outer = JSON.parse(raw) as Record<string, unknown>;
    let parsed: Partial<DatabaseSchema>;
    if (outer && typeof outer.__vault === "string" && isEncryptedField(outer.__vault)) {
      parsed = JSON.parse(decryptField(outer.__vault)) as Partial<DatabaseSchema>;
    } else {
      parsed = outer as Partial<DatabaseSchema>;
    }
    return {
      users: parsed.users || [],
      classrooms: parsed.classrooms || [],
      classGroupSettings: parsed.classGroupSettings || [],
      lessons: parsed.lessons || [],
      questions: parsed.questions || [],
      attempts: parsed.attempts || [],
      progress: parsed.progress || [],
      qna: parsed.qna || [],
      games: parsed.games || [],
      gameSubmissions: parsed.gameSubmissions || [],
      exams: parsed.exams || [],
      examSubmissions: parsed.examSubmissions || [],
      chatMessages: parsed.chatMessages || [],
      settings: parsed.settings || {
        googleSheetWebhookUrl: process.env.GOOGLE_SHEET_WEBHOOK_URL || "",
        googleSheetAutoSync: false,
        lastSheetSyncAt: null,
        courseName: "Pháp luật Đại cương",
        academicYear: "2026 - 2027",
        semester: "Học kỳ 1",
        defaultPenaltyPoints: 2,
        defaultQuestionTimeSeconds: 8,
      },
    };
  } catch {
    const seed = createInitialSeedData();
    saveLocalDb(seed);
    return seed;
  }
}

function saveLocalDb(data: DatabaseSchema) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${DB_FILE_PATH}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  // Store entire local JSON database inside an AES-256-GCM authenticated vault
  const vaultPayload = JSON.stringify({
    __vault: encryptField(JSON.stringify(data)),
    __alg: "AES-256-GCM",
  });
  fs.writeFileSync(tmpPath, vaultPayload, "utf8");
  fs.renameSync(tmpPath, DB_FILE_PATH);
}

async function withLocalWrite<T>(fn: (db: DatabaseSchema) => T): Promise<T> {
  let result!: T;
  localWriteLock = localWriteLock.then(() => {
    const db = ensureLocalDb();
    result = fn(db);
    saveLocalDb(db);
  });
  await localWriteLock;
  return result;
}

// =========================================================================
// Helpers
// =========================================================================
export function toPublicUser(user: User): PublicUser {
  const { passwordHash: _omit, ...rest } = user;
  void _omit;
  return rest;
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

export function isAllowedForClass(
  targetClass: string | undefined | null,
  studentClass: string | undefined | null
): boolean {
  const t = String(targetClass || "all").trim();
  if (!t || t.toLowerCase() === "all") return true;
  const s = String(studentClass || "").trim();
  if (!s) return false;
  return t.toLowerCase() === s.toLowerCase();
}

export type LessonScheduleStatus = "upcoming" | "open" | "expired";

export function getLessonScheduleStatus(
  lesson: Pick<Lesson, "availableFrom" | "availableUntil">,
  nowMs = Date.now()
): LessonScheduleStatus {
  if (lesson.availableFrom) {
    const startMs = new Date(lesson.availableFrom).getTime();
    if (!Number.isNaN(startMs) && nowMs < startMs) return "upcoming";
  }
  if (lesson.availableUntil) {
    const endMs = new Date(lesson.availableUntil).getTime();
    if (!Number.isNaN(endMs) && nowMs > endMs) return "expired";
  }
  return "open";
}

function mapPgUser(r: Record<string, unknown>): User {
  return {
    id: String(r.id),
    email: String(r.email),
    fullName: decryptField(String(r.full_name || "")),
    studentCode: String(r.student_code || ""),
    className: String(r.class_name || ""),
    gender: r.gender ? decryptField(String(r.gender)) : "",
    dob: r.dob ? decryptField(String(r.dob)) : "",
    groupNumber:
      r.group_number === null || r.group_number === undefined
        ? null
        : Number(r.group_number),
    isGroupLeader: Boolean(r.is_group_leader),
    leaderNomineeId: r.leader_nominee_id ? String(r.leader_nominee_id) : null,
    role: r.role as User["role"],
    passwordHash: String(r.password_hash),
    mustChangePassword: Boolean(r.must_change_password),
    createdAt: new Date(String(r.created_at)).toISOString(),
    lastLoginAt: r.last_login_at ? new Date(String(r.last_login_at)).toISOString() : null,
    lastSeenAt: r.last_seen_at ? new Date(String(r.last_seen_at)).toISOString() : null,
  };
}

function mapPgChat(r: Record<string, unknown>): ChatMessage {
  return {
    id: String(r.id),
    room: String(r.room || "all"),
    senderId: String(r.sender_id),
    senderName: decryptField(String(r.sender_name || "")),
    senderCode: String(r.sender_code || ""),
    senderClass: String(r.sender_class || ""),
    senderRole: r.sender_role as ChatMessage["senderRole"],
    content: decryptField(String(r.content || "")),
    pinned: Boolean(r.pinned),
    createdAt: new Date(String(r.created_at)).toISOString(),
  };
}

type PackedSlidesV2 = {
  v: 2;
  assets: string[];
  slides: SlideData[];
};

/**
 * Deduplicate repeated data:image/... URIs (e.g., CTUMP logo/master graphics on 30-62 slides)
 * into a single deck-level `assets` array before AES-256-GCM encryption.
 * Cuts Postgres storage & egress by 10x-20x with zero visual loss!
 */
function packSlidesForStorage(slides: SlideData[]): PackedSlidesV2 {
  const assets: string[] = [];
  const indexMap = new Map<string, string>();
  const ref = (uri?: string): string | undefined => {
    if (!uri || !uri.startsWith("data:image/")) return uri;
    let token = indexMap.get(uri);
    if (!token) {
      token = `@a:${assets.length}`;
      assets.push(uri);
      indexMap.set(uri, token);
    }
    return token;
  };

  const compactSlides = (slides || []).map((s) => ({
    ...s,
    images: s.images?.map((img) => ref(img) || img),
    layout: s.layout
      ? {
          ...s.layout,
          backgroundImage: ref(s.layout.backgroundImage),
          elements: (s.layout.elements || []).map((el) =>
            el.imageSrc ? { ...el, imageSrc: ref(el.imageSrc) } : el
          ),
        }
      : undefined,
  }));

  return { v: 2, assets, slides: compactSlides };
}

function unpackSlidesFromStorage(raw: unknown): SlideData[] {
  const decoded = decryptJson<SlideData[] | PackedSlidesV2>(raw, []);
  if (Array.isArray(decoded)) return decoded;
  if (decoded && typeof decoded === "object" && decoded.v === 2 && Array.isArray(decoded.slides)) {
    const assets = Array.isArray(decoded.assets) ? decoded.assets : [];
    const resolve = (val?: string): string | undefined => {
      if (!val || !val.startsWith("@a:")) return val;
      const idx = Number(val.slice(3));
      return Number.isInteger(idx) && idx >= 0 && idx < assets.length ? assets[idx] : val;
    };
    return decoded.slides.map((s) => ({
      ...s,
      images: s.images?.map((img) => resolve(img) || img),
      layout: s.layout
        ? {
            ...s.layout,
            backgroundImage: resolve(s.layout.backgroundImage),
            elements: (s.layout.elements || []).map((el) =>
              el.imageSrc ? { ...el, imageSrc: resolve(el.imageSrc) } : el
            ),
          }
        : undefined,
    }));
  }
  return [];
}

function mapPgLesson(r: Record<string, unknown>): Lesson {
  return {
    id: String(r.id),
    title: String(r.title),
    chapter: String(r.chapter || ""),
    description: decryptField(String(r.description || "")),
    type: r.type as Lesson["type"],
    youtubeUrl: r.youtube_url ? decryptField(String(r.youtube_url)) : undefined,
    youtubeId: r.youtube_id ? decryptField(String(r.youtube_id)) : undefined,
    pptxFileName: r.pptx_file_name ? String(r.pptx_file_name) : undefined,
    pptxFileData: r.pptx_file_data ? decryptField(String(r.pptx_file_data)) : undefined,
    slides: unpackSlidesFromStorage(r.slides),
    durationSeconds: Number(r.duration_seconds || 0),
    attendancePoints: Number(r.attendance_points || 10),
    penaltyPoints: Number(r.penalty_points || 2),
    defaultTimeoutSeconds: Number(r.default_timeout_seconds || 8),
    maxAttempts: Math.max(1, Math.min(99, Number(r.max_attempts || 1))),
    targetClass: r.target_class ? String(r.target_class) : "all",
    availableFrom: r.available_from ? new Date(String(r.available_from)).toISOString() : null,
    availableUntil: r.available_until ? new Date(String(r.available_until)).toISOString() : null,
    published: Boolean(r.published),
    createdBy: String(r.created_by),
    createdAt: new Date(String(r.created_at)).toISOString(),
    updatedAt: new Date(String(r.updated_at)).toISOString(),
  };
}

function mapPgQuestion(r: Record<string, unknown>): Question {
  const opts = decryptJson<unknown[]>(r.options, []);
  return {
    id: String(r.id),
    lessonId: String(r.lesson_id),
    orderIndex: Number(r.order_index || 1),
    prompt: decryptField(String(r.prompt || "")),
    options: Array.isArray(opts) ? opts.map(String) : [],
    correctOptionIndex: Number(r.correct_option_index || 0),
    explanation: r.explanation ? decryptField(String(r.explanation)) : "",
    triggerTimeSeconds:
      r.trigger_time_seconds === null || r.trigger_time_seconds === undefined
        ? null
        : Number(r.trigger_time_seconds),
    timeLimitSeconds: Number(r.time_limit_seconds || 8),
    points: Number(r.points || 2),
    penaltyPoints: Number(r.penalty_points || 2),
  };
}

function mapPgAttempt(r: Record<string, unknown>): Attempt {
  return {
    id: String(r.id),
    studentId: String(r.student_id),
    lessonId: String(r.lesson_id),
    questionId: String(r.question_id),
    selectedOptionIndex:
      r.selected_option_index === null || r.selected_option_index === undefined
        ? null
        : Number(r.selected_option_index),
    isCorrect: Boolean(r.is_correct),
    status: r.status as Attempt["status"],
    scoreDelta: Number(r.score_delta || 0),
    responseTimeMs: Number(r.response_time_ms || 0),
    answeredAt: new Date(String(r.answered_at)).toISOString(),
  };
}

function mapPgProgress(r: Record<string, unknown>): LessonProgress {
  return {
    id: String(r.id),
    studentId: String(r.student_id),
    lessonId: String(r.lesson_id),
    watchedSeconds: Number(r.watched_seconds || 0),
    viewedSlides: Array.isArray(r.viewed_slides) ? r.viewed_slides.map(Number) : [],
    completedContent: Boolean(r.completed_content),
    completedQuiz: Boolean(r.completed_quiz),
    attendanceScore: Number(r.attendance_score || 0),
    maxScore: Number(r.max_score || 10),
    correctCount: Number(r.correct_count || 0),
    wrongCount: Number(r.wrong_count || 0),
    missedCount: Number(r.missed_count || 0),
    totalPenalty: Number(r.total_penalty || 0),
    attemptNumber: Math.max(1, Number(r.attempt_number || 1)),
    attemptHistory: Array.isArray(r.attempt_history)
      ? (r.attempt_history as LessonAttemptSummary[])
      : [],
    status: r.status as LessonProgress["status"],
    updatedAt: new Date(String(r.updated_at)).toISOString(),
  };
}

function mapPgQna(r: Record<string, unknown>): StudentQuestion {
  return {
    id: String(r.id),
    studentId: String(r.student_id),
    studentEmail: String(r.student_email),
    studentName: decryptField(String(r.student_name || "")),
    studentCode: String(r.student_code || ""),
    lessonId: r.lesson_id ? String(r.lesson_id) : null,
    lessonTitle: r.lesson_title ? String(r.lesson_title) : null,
    subject: decryptField(String(r.subject || "")),
    content: decryptField(String(r.content || "")),
    status: r.status as StudentQuestion["status"],
    answer: r.answer ? decryptField(String(r.answer)) : null,
    answeredBy: r.answered_by ? String(r.answered_by) : null,
    answeredAt: r.answered_at ? new Date(String(r.answered_at)).toISOString() : null,
    createdAt: new Date(String(r.created_at)).toISOString(),
  };
}

function mapPgGame(r: Record<string, unknown>): ClassroomGame {
  return {
    id: String(r.id),
    pinCode: String(r.pin_code),
    title: String(r.title),
    description: String(r.description || ""),
    mode: r.mode as ClassroomGame["mode"],
    targetClass: String(r.target_class || "all"),
    status: r.status as ClassroomGame["status"],
    bonusPoints: Number(r.bonus_points || 1),
    timePerQuestionSeconds: Number(r.time_per_question_seconds || 15),
    questions: Array.isArray(r.questions) ? r.questions : [],
    pickedStudentIds: Array.isArray(r.picked_student_ids) ? r.picked_student_ids.map(String) : [],
    createdBy: String(r.created_by),
    createdAt: new Date(String(r.created_at)).toISOString(),
    updatedAt: new Date(String(r.updated_at)).toISOString(),
  };
}

function mapPgGameSub(r: Record<string, unknown>): GameSubmission {
  return {
    id: String(r.id),
    gameId: String(r.game_id),
    studentId: String(r.student_id),
    studentCode: String(r.student_code || ""),
    studentName: String(r.student_name || ""),
    className: String(r.class_name || ""),
    score: Number(r.score || 0),
    correctCount: Number(r.correct_count || 0),
    totalQuestions: Number(r.total_questions || 0),
    bonusPointsAwarded: Number(r.bonus_points_awarded || 0),
    source: r.source as GameSubmission["source"],
    submittedAt: new Date(String(r.submitted_at)).toISOString(),
  };
}

function mapPgExam(r: Record<string, unknown>): Exam {
  return {
    id: String(r.id),
    title: String(r.title),
    description: decryptField(String(r.description || "")),
    durationMinutes: Number(r.duration_minutes || 30),
    maxScore: Number(r.max_score || 10),
    maxAttempts: Math.max(1, Math.min(10, Number(r.max_attempts || 1))),
    scoringPolicy: (["highest", "latest", "average"].includes(String(r.scoring_policy || ""))
      ? String(r.scoring_policy)
      : "highest") as Exam["scoringPolicy"],
    shuffleQuestions: Boolean(r.shuffle_questions),
    shuffleOptions: Boolean(r.shuffle_options),
    awayWarningSeconds: Number(r.away_warning_seconds || 60),
    maxAwayWarnings: Number(r.max_away_warnings || 3),
    autoSubmitOnMaxWarnings: Boolean(r.auto_submit_on_max_warnings),
    status: r.status as Exam["status"],
    targetClass: r.target_class ? String(r.target_class) : "all",
    accessCode: decryptField(String(r.access_code || "")),
    questions: decryptJson(r.questions, []),
    createdBy: String(r.created_by),
    createdAt: new Date(String(r.created_at)).toISOString(),
    updatedAt: new Date(String(r.updated_at)).toISOString(),
  };
}

function mapPgExamSub(r: Record<string, unknown>): ExamSubmission {
  return {
    id: String(r.id),
    examId: String(r.exam_id),
    studentId: String(r.student_id),
    studentCode: String(r.student_code || ""),
    studentName: String(r.student_name || ""),
    studentEmail: String(r.student_email || ""),
    className: String(r.class_name || ""),
    startedAt: new Date(String(r.started_at)).toISOString(),
    deadlineAt: new Date(String(r.deadline_at)).toISOString(),
    submittedAt: r.submitted_at ? new Date(String(r.submitted_at)).toISOString() : null,
    status: r.status as ExamSubmission["status"],
    answers: (r.answers && typeof r.answers === "object" ? r.answers : {}) as Record<string, number>,
    score: Number(r.score || 0),
    correctCount: Number(r.correct_count || 0),
    totalQuestions: Number(r.total_questions || 0),
    leaveCount: Number(r.leave_count || 0),
    totalAwaySeconds: Number(r.total_away_seconds || 0),
    maxSingleAwaySeconds: Number(r.max_single_away_seconds || 0),
    warning60sTriggered: Boolean(r.warning_60s_triggered),
    warningCount: Number(r.warning_count || 0),
    violations: Array.isArray(r.violations) ? r.violations : [],
    attemptNumber: Math.max(1, Number(r.attempt_number || 1)),
    attemptHistory: Array.isArray(r.attempt_history) ? r.attempt_history : [],
    lastSyncedAt: new Date(String(r.last_synced_at)).toISOString(),
  };
}

// =========================================================================
// Unified Async Repository API
// =========================================================================
export const db = {
  // ---------- USERS ----------
  async findUserByEmail(email: string): Promise<User | null> {
    const normalized = email.trim().toLowerCase();
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await pgQuery(
        "SELECT * FROM users WHERE LOWER(email) = $1 LIMIT 1",
        [normalized]
      );
      return rows[0] ? mapPgUser(rows[0]) : null;
    }
    const data = ensureLocalDb();
    return data.users.find((u) => u.email.toLowerCase() === normalized) || null;
  },

  async findUserById(id: string): Promise<User | null> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await pgQuery("SELECT * FROM users WHERE id = $1 LIMIT 1", [id]);
      return rows[0] ? mapPgUser(rows[0]) : null;
    }
    const data = ensureLocalDb();
    return data.users.find((u) => u.id === id) || null;
  },

  async listStudents(): Promise<PublicUser[]> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await pgQuery(
        "SELECT * FROM users WHERE role = 'student' ORDER BY student_code ASC, email ASC"
      );
      return rows.map((r) => toPublicUser(mapPgUser(r)));
    }
    const data = ensureLocalDb();
    return data.users
      .filter((u) => u.role === "student")
      .sort((a, b) => a.studentCode.localeCompare(b.studentCode))
      .map(toPublicUser);
  },

  async createUser(user: User): Promise<User> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await pgQuery(
        `INSERT INTO users (id, email, full_name, student_code, class_name, role, password_hash, must_change_password, created_at, last_login_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          user.id,
          user.email.toLowerCase(),
          encryptField(user.fullName),
          user.studentCode,
          user.className,
          user.role,
          user.passwordHash,
          user.mustChangePassword,
          user.createdAt,
          user.lastLoginAt,
        ]
      );
      return user;
    }
    return withLocalWrite((store) => {
      store.users.push({ ...user, email: user.email.toLowerCase() });
      return user;
    });
  },

  async updateUserLogin(userId: string): Promise<void> {
    const now = new Date().toISOString();
    lastPresenceTouchMs.set(userId, Date.now());
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await pgQuery(
        "UPDATE users SET last_login_at = $1, last_seen_at = $1 WHERE id = $2",
        [now, userId]
      );
      return;
    }
    await withLocalWrite((store) => {
      const u = store.users.find((item) => item.id === userId);
      if (u) {
        u.lastLoginAt = now;
        u.lastSeenAt = now;
      }
    });
  },

  async touchUserPresence(userId: string): Promise<void> {
    const nowMs = Date.now();
    const lastMs = lastPresenceTouchMs.get(userId) || 0;
    // Throttle presence DB writes to at most once every 45s per user to prevent write storms
    if (USE_POSTGRES && nowMs - lastMs < 45_000) {
      return;
    }
    lastPresenceTouchMs.set(userId, nowMs);
    if (lastPresenceTouchMs.size > 500) {
      const firstKey = lastPresenceTouchMs.keys().next().value;
      if (firstKey) lastPresenceTouchMs.delete(firstKey);
    }
    const now = new Date(nowMs).toISOString();
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await pgQuery("UPDATE users SET last_seen_at = $1 WHERE id = $2", [now, userId], 1);
      return;
    }
    await withLocalWrite((store) => {
      const u = store.users.find((item) => item.id === userId);
      if (u) u.lastSeenAt = now;
    });
  },

  async listOnlineMembers(windowSeconds = 180): Promise<OnlineMember[]> {
    const nowMs = Date.now();
    if (
      USE_POSTGRES &&
      onlineMembersCache &&
      onlineMembersCache.windowSeconds === windowSeconds &&
      nowMs - onlineMembersCache.fetchedAt < 15_000
    ) {
      return onlineMembersCache.data;
    }
    const cutoffMs = nowMs - windowSeconds * 1000;
    const cutoffIso = new Date(cutoffMs).toISOString();
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await pgQuery(
        `SELECT id, full_name, student_code, class_name, role, last_seen_at
         FROM users
         WHERE last_seen_at IS NOT NULL AND last_seen_at >= $1
         ORDER BY CASE WHEN role='lecturer' THEN 0 ELSE 1 END, last_seen_at DESC`,
        [cutoffIso]
      );
      const result = rows.map((r) => ({
        id: String(r.id),
        fullName: decryptField(String(r.full_name || "")),
        studentCode: String(r.student_code || ""),
        className: String(r.class_name || ""),
        role: r.role as OnlineMember["role"],
        lastSeenAt: new Date(String(r.last_seen_at)).toISOString(),
      }));
      onlineMembersCache = { windowSeconds, fetchedAt: nowMs, data: result };
      return result;
    }
    return ensureLocalDb()
      .users.filter((u) => u.lastSeenAt && new Date(u.lastSeenAt).getTime() >= cutoffMs)
      .sort((a, b) => {
        if (a.role !== b.role) return a.role === "lecturer" ? -1 : 1;
        return (b.lastSeenAt || "").localeCompare(a.lastSeenAt || "");
      })
      .map((u) => ({
        id: u.id,
        fullName: u.fullName,
        studentCode: u.studentCode,
        className: u.className,
        role: u.role,
        lastSeenAt: u.lastSeenAt!,
      }));
  },

  async listChatMessages(room: string, limit = 80): Promise<ChatMessage[]> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query(
        `SELECT * FROM (
           SELECT * FROM chat_messages WHERE room = $1 ORDER BY created_at DESC LIMIT $2
         ) sub ORDER BY created_at ASC`,
        [room, limit]
      );
      return rows.map(mapPgChat);
    }
    return ensureLocalDb()
      .chatMessages.filter((m) => m.room === room)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(-limit);
  },

  /**
   * STRICT CLASS ISOLATION FOR STUDENT CHAT:
   * Returns messages inside the student's own class room PLUS lecturer-only announcements from 'all'.
   * NEVER exposes any message written by a student from another class!
   */
  async listChatMessagesForStudentClass(
    studentClass: string,
    limit = 80
  ): Promise<ChatMessage[]> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query(
        `SELECT * FROM (
           SELECT * FROM chat_messages
           WHERE (room = $1 AND (sender_role = 'lecturer' OR sender_class = $1))
              OR (room = 'all' AND sender_role = 'lecturer')
           ORDER BY created_at DESC LIMIT $2
         ) sub ORDER BY created_at ASC`,
        [studentClass, limit]
      );
      return rows.map(mapPgChat);
    }
    return ensureLocalDb()
      .chatMessages.filter(
        (m) =>
          (m.room === studentClass &&
            (m.senderRole === "lecturer" || m.senderClass === studentClass)) ||
          (m.room === "all" && m.senderRole === "lecturer")
      )
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(-limit);
  },

  async createChatMessage(msg: ChatMessage): Promise<ChatMessage> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await getPgPool().query(
        `INSERT INTO chat_messages (id, room, sender_id, sender_name, sender_code, sender_class, sender_role, content, pinned, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          msg.id,
          msg.room,
          msg.senderId,
          encryptField(msg.senderName),
          msg.senderCode,
          msg.senderClass,
          msg.senderRole,
          encryptField(msg.content),
          Boolean(msg.pinned),
          msg.createdAt,
        ]
      );
      return msg;
    }
    return withLocalWrite((store) => {
      store.chatMessages.push(msg);
      if (store.chatMessages.length > 1000) {
        store.chatMessages = store.chatMessages.slice(-1000);
      }
      return msg;
    });
  },

  async deleteChatMessage(messageId: string): Promise<void> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await getPgPool().query("DELETE FROM chat_messages WHERE id = $1", [messageId]);
      return;
    }
    await withLocalWrite((store) => {
      store.chatMessages = store.chatMessages.filter((m) => m.id !== messageId);
    });
  },

  async togglePinChatMessage(messageId: string): Promise<void> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await getPgPool().query("UPDATE chat_messages SET pinned = NOT pinned WHERE id = $1", [
        messageId,
      ]);
      return;
    }
    await withLocalWrite((store) => {
      const target = store.chatMessages.find((m) => m.id === messageId);
      if (target) target.pinned = !target.pinned;
    });
  },

  async updateUserPassword(
    userId: string,
    newPasswordHash: string,
    mustChangePassword = false
  ): Promise<void> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await getPgPool().query(
        "UPDATE users SET password_hash = $1, must_change_password = $2 WHERE id = $3",
        [newPasswordHash, mustChangePassword, userId]
      );
      return;
    }
    await withLocalWrite((store) => {
      const u = store.users.find((item) => item.id === userId);
      if (u) {
        u.passwordHash = newPasswordHash;
        u.mustChangePassword = mustChangePassword;
      }
    });
  },

  async updateStudent(
    userId: string,
    updates: {
      fullName?: string;
      className?: string;
      studentCode?: string;
      email?: string;
      passwordHash?: string;
      mustChangePassword?: boolean;
    }
  ): Promise<User | null> {
    const existing = await this.findUserById(userId);
    if (!existing || existing.role !== "student") return null;

    const nextFullName =
      updates.fullName !== undefined ? updates.fullName.trim() : existing.fullName;
    const nextClassName =
      updates.className !== undefined ? updates.className.trim() : existing.className;
    const nextStudentCode =
      updates.studentCode !== undefined
        ? updates.studentCode.trim().toUpperCase()
        : existing.studentCode;
    const nextEmail =
      updates.email !== undefined ? updates.email.trim().toLowerCase() : existing.email;
    const nextPasswordHash =
      updates.passwordHash !== undefined ? updates.passwordHash : existing.passwordHash;
    const nextMustChange =
      updates.mustChangePassword !== undefined
        ? updates.mustChangePassword
        : existing.mustChangePassword;

    if (nextClassName) {
      await this.ensureClassroomExists(nextClassName);
    }

    if (USE_POSTGRES) {
      await ensurePgSchema();
      const pool = getPgPool();
      await pool.query(
        `UPDATE users
         SET full_name = $1, class_name = $2, student_code = $3, email = $4,
             password_hash = $5, must_change_password = $6
         WHERE id = $7 AND role = 'student'`,
        [
          encryptField(nextFullName),
          nextClassName,
          nextStudentCode,
          nextEmail,
          nextPasswordHash,
          nextMustChange,
          userId,
        ]
      );
      // Keep denormalized student metadata synced in related records
      await pool.query(
        "UPDATE student_qna SET student_name = $1, student_code = $2, student_email = $3 WHERE student_id = $4",
        [encryptField(nextFullName), nextStudentCode, nextEmail, userId]
      );
      await pool.query(
        "UPDATE game_submissions SET student_name = $1, student_code = $2, class_name = $3 WHERE student_id = $4",
        [nextFullName, nextStudentCode, nextClassName, userId]
      );
      await pool.query(
        "UPDATE exam_submissions SET student_name = $1, student_code = $2, student_email = $3, class_name = $4 WHERE student_id = $5",
        [nextFullName, nextStudentCode, nextEmail, nextClassName, userId]
      );
      await pool.query(
        "UPDATE chat_messages SET sender_name = $1, sender_code = $2, sender_class = $3 WHERE sender_id = $4",
        [encryptField(nextFullName), nextStudentCode, nextClassName, userId]
      );
      return this.findUserById(userId);
    }

    return withLocalWrite((store) => {
      const u = store.users.find((item) => item.id === userId && item.role === "student");
      if (!u) return null;
      u.fullName = nextFullName;
      u.className = nextClassName;
      u.studentCode = nextStudentCode;
      u.email = nextEmail;
      u.passwordHash = nextPasswordHash;
      u.mustChangePassword = nextMustChange;

      store.qna.forEach((q) => {
        if (q.studentId === userId) {
          q.studentName = nextFullName;
          q.studentCode = nextStudentCode;
          q.studentEmail = nextEmail;
        }
      });
      store.gameSubmissions.forEach((gs) => {
        if (gs.studentId === userId) {
          gs.studentName = nextFullName;
          gs.studentCode = nextStudentCode;
          gs.className = nextClassName;
        }
      });
      store.examSubmissions.forEach((es) => {
        if (es.studentId === userId) {
          es.studentName = nextFullName;
          es.studentCode = nextStudentCode;
          es.studentEmail = nextEmail;
          es.className = nextClassName;
        }
      });
      store.chatMessages.forEach((cm) => {
        if (cm.senderId === userId) {
          cm.senderName = nextFullName;
          cm.senderCode = nextStudentCode;
          cm.senderClass = nextClassName;
        }
      });
      return u;
    });
  },

  async deleteStudent(userId: string): Promise<void> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await getPgPool().query("DELETE FROM users WHERE id = $1 AND role = 'student'", [userId]);
      return;
    }
    await withLocalWrite((store) => {
      store.users = store.users.filter((u) => !(u.id === userId && u.role === "student"));
      store.attempts = store.attempts.filter((a) => a.studentId !== userId);
      store.progress = store.progress.filter((p) => p.studentId !== userId);
      store.qna = store.qna.filter((q) => q.studentId !== userId);
      store.gameSubmissions = store.gameSubmissions.filter((g) => g.studentId !== userId);
      store.examSubmissions = store.examSubmissions.filter((e) => e.studentId !== userId);
      store.chatMessages = store.chatMessages.filter((c) => c.senderId !== userId);
    });
  },

  // ---------- CLASSROOMS (MULTI-CLASS MANAGEMENT) ----------
  async listClassrooms(): Promise<Classroom[]> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query(
        "SELECT * FROM classrooms ORDER BY name ASC"
      );
      return rows.map((r) => ({
        id: String(r.id),
        name: String(r.name),
        academicYear: String(r.academic_year || "2026 - 2027"),
        description: String(r.description || ""),
        createdAt: new Date(String(r.created_at)).toISOString(),
      }));
    }
    const store = ensureLocalDb();
    const map = new Map<string, Classroom>();
    for (const c of store.classrooms || []) {
      map.set(c.name.toLowerCase(), c);
    }
    for (const u of store.users) {
      if (u.role === "student" && u.className?.trim()) {
        const key = u.className.trim().toLowerCase();
        if (!map.has(key)) {
          map.set(key, {
            id: `cls_${key.replace(/[^a-z0-9]/g, "_")}`,
            name: u.className.trim(),
            academicYear: "2026 - 2027",
            description: "Lớp học phần Pháp luật Đại cương",
            createdAt: u.createdAt,
          });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, "vi"));
  },

  async ensureClassroomExists(className: string, academicYear = "2026 - 2027"): Promise<void> {
    const clean = className.trim();
    if (!clean || clean.toLowerCase() === "all") return;
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await getPgPool().query(
        `INSERT INTO classrooms (id, name, academic_year, description, created_at)
         VALUES ($1, $2, $3, 'Lớp học phần Pháp luật Đại cương', NOW())
         ON CONFLICT (name) DO NOTHING`,
        [generateId("cls"), clean, academicYear]
      );
      return;
    }
    await withLocalWrite((store) => {
      if (!store.classrooms) store.classrooms = [];
      if (!store.classrooms.some((c) => c.name.toLowerCase() === clean.toLowerCase())) {
        store.classrooms.push({
          id: generateId("cls"),
          name: clean,
          academicYear,
          description: "Lớp học phần Pháp luật Đại cương",
          createdAt: new Date().toISOString(),
        });
      }
    });
  },

  async createClassroom(cls: Classroom): Promise<Classroom> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await getPgPool().query(
        `INSERT INTO classrooms (id, name, academic_year, description, created_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [cls.id, cls.name, cls.academicYear, cls.description, cls.createdAt]
      );
      return cls;
    }
    return withLocalWrite((store) => {
      if (!store.classrooms) store.classrooms = [];
      store.classrooms.push(cls);
      return cls;
    });
  },

  async renameClassroom(
    oldName: string,
    newName: string,
    academicYear?: string,
    description?: string
  ): Promise<void> {
    const cleanOld = oldName.trim();
    const cleanNew = newName.trim();
    if (!cleanOld || !cleanNew) return;

    if (USE_POSTGRES) {
      await ensurePgSchema();
      const pool = getPgPool();
      await pool.query(
        `UPDATE classrooms
         SET name = $1,
             academic_year = COALESCE($2, academic_year),
             description = COALESCE($3, description)
         WHERE name = $4`,
        [cleanNew, academicYear ?? null, description ?? null, cleanOld]
      );
      if (cleanOld !== cleanNew) {
        await pool.query("UPDATE users SET class_name = $1 WHERE class_name = $2", [
          cleanNew,
          cleanOld,
        ]);
        await pool.query("UPDATE lessons SET target_class = $1 WHERE target_class = $2", [
          cleanNew,
          cleanOld,
        ]);
        await pool.query("UPDATE exams SET target_class = $1 WHERE target_class = $2", [
          cleanNew,
          cleanOld,
        ]);
        await pool.query("UPDATE classroom_games SET target_class = $1 WHERE target_class = $2", [
          cleanNew,
          cleanOld,
        ]);
        await pool.query("UPDATE game_submissions SET class_name = $1 WHERE class_name = $2", [
          cleanNew,
          cleanOld,
        ]);
        await pool.query("UPDATE exam_submissions SET class_name = $1 WHERE class_name = $2", [
          cleanNew,
          cleanOld,
        ]);
        await pool.query("UPDATE chat_messages SET room = $1 WHERE room = $2", [
          cleanNew,
          cleanOld,
        ]);
        await pool.query("UPDATE chat_messages SET sender_class = $1 WHERE sender_class = $2", [
          cleanNew,
          cleanOld,
        ]);
      }
      return;
    }

    await withLocalWrite((store) => {
      if (!store.classrooms) store.classrooms = [];
      const existing = store.classrooms.find((c) => c.name === cleanOld);
      if (existing) {
        existing.name = cleanNew;
        if (academicYear !== undefined) existing.academicYear = academicYear;
        if (description !== undefined) existing.description = description;
      } else {
        store.classrooms.push({
          id: generateId("cls"),
          name: cleanNew,
          academicYear: academicYear || "2026 - 2027",
          description: description || "",
          createdAt: new Date().toISOString(),
        });
      }
      if (cleanOld !== cleanNew) {
        store.users.forEach((u) => {
          if (u.className === cleanOld) u.className = cleanNew;
        });
        store.lessons.forEach((l) => {
          if (l.targetClass === cleanOld) l.targetClass = cleanNew;
        });
        store.exams.forEach((e) => {
          if (e.targetClass === cleanOld) e.targetClass = cleanNew;
        });
        store.games.forEach((g) => {
          if (g.targetClass === cleanOld) g.targetClass = cleanNew;
        });
        store.gameSubmissions.forEach((gs) => {
          if (gs.className === cleanOld) gs.className = cleanNew;
        });
        store.examSubmissions.forEach((es) => {
          if (es.className === cleanOld) es.className = cleanNew;
        });
        store.chatMessages.forEach((cm) => {
          if (cm.room === cleanOld) cm.room = cleanNew;
          if (cm.senderClass === cleanOld) cm.senderClass = cleanNew;
        });
      }
    });
  },

  async deleteClassroom(className: string): Promise<void> {
    const clean = className.trim();
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await getPgPool().query("DELETE FROM classrooms WHERE name = $1", [clean]);
      return;
    }
    await withLocalWrite((store) => {
      store.classrooms = (store.classrooms || []).filter((c) => c.name !== clean);
    });
  },

  // ---------- LESSONS ----------
  async lessonHeaders(includeUnpublished:boolean,onlyId?:string):Promise<Array<Lesson & {countHint?:number,hasSource?:boolean}>>{
    if(!USE_POSTGRES)return ensureLocalDb().lessons.filter(l=>(includeUnpublished||l.published)&&(!onlyId||l.id===onlyId))
    await ensurePgSchema()
    // CRITICAL PERFORMANCE: Never read TOASTed `slides` or `pptx_file_data` columns here (even slides->>'count' decompresses 255MB of TOAST!).
    const {rows}=await pgQuery(`SELECT id,title,chapter,description,type,youtube_url,youtube_id,pptx_file_name,duration_seconds,attendance_points,penalty_points,default_timeout_seconds,max_attempts,target_class,available_from,available_until,published,created_by,created_at,updated_at,
      has_source, slide_count AS count_hint
      FROM lessons WHERE ($1::boolean OR published) AND ($2::text IS NULL OR id=$2) ORDER BY created_at DESC`,[includeUnpublished,onlyId||null])
    return rows.map(r=>({...mapPgLesson(r),countHint:Number(r.count_hint)||0,hasSource:Boolean(r.has_source)}))
  },

  async listLessons(includeUnpublished = false): Promise<Lesson[]> {
    // EGRESS OPTIMIZATION: Never SELECT heavy `slides` or `pptx_file_data` columns for list/stats callers!
    return this.lessonHeaders(includeUnpublished);
  },

  async getLessonMetaById(lessonId: string): Promise<(Lesson & { countHint?: number; hasSource?: boolean }) | null> {
    const rows = await this.lessonHeaders(true, lessonId);
    return rows[0] || null;
  },

  async getLessonById(lessonId: string, includeBinary = false): Promise<Lesson | null> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const sql = includeBinary
        ? "SELECT * FROM lessons WHERE id = $1 LIMIT 1"
        : `SELECT id, title, chapter, description, type, youtube_url, youtube_id, pptx_file_name, slides,
           duration_seconds, attendance_points, penalty_points, default_timeout_seconds, max_attempts, target_class,
           available_from, available_until, published, created_by, created_at, updated_at
           FROM lessons WHERE id = $1 LIMIT 1`;
      const { rows } = await pgQuery(sql, [lessonId]);
      return rows[0] ? mapPgLesson(rows[0]) : null;
    }
    const data = ensureLocalDb();
    return data.lessons.find((l) => l.id === lessonId) || null;
  },

  async createLesson(lesson: Lesson, questions: Question[], checkOnly = false): Promise<Lesson> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const pool = await getPgPool().connect();
      try {
        await pool.query("BEGIN");
      await pool.query(
        `INSERT INTO lessons (id, title, chapter, description, type, youtube_url, youtube_id, pptx_file_name, pptx_file_data, slides, slide_count, has_source, duration_seconds, attendance_points, penalty_points, default_timeout_seconds, max_attempts, target_class, available_from, available_until, published, created_by, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)`,
        [
          lesson.id,
          lesson.title,
          lesson.chapter,
          encryptField(lesson.description),
          lesson.type,
          lesson.youtubeUrl ? encryptField(lesson.youtubeUrl) : null,
          lesson.youtubeId ? encryptField(lesson.youtubeId) : null,
          lesson.pptxFileName || null,
          lesson.pptxFileData ? encryptField(lesson.pptxFileData) : null,
          JSON.stringify({ ...encryptJson(packSlidesForStorage(lesson.slides || [])), count: lesson.slides?.length || 0 }),
          lesson.slides?.length || 0,
          Boolean(lesson.pptxFileData),
          lesson.durationSeconds,
          lesson.attendancePoints,
          lesson.penaltyPoints,
          lesson.defaultTimeoutSeconds,
          Math.max(1, Math.min(99, Math.floor(Number(lesson.maxAttempts || 1)))),
          lesson.targetClass || "all",
          lesson.availableFrom || null,
          lesson.availableUntil || null,
          lesson.published,
          lesson.createdBy,
          lesson.createdAt,
          lesson.updatedAt,
        ]
      );
      for (const q of questions) {
        await pool.query(
          `INSERT INTO questions (id, lesson_id, order_index, prompt, options, correct_option_index, explanation, trigger_time_seconds, time_limit_seconds, points, penalty_points)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
          [
            q.id,
            q.lessonId,
            q.orderIndex,
            encryptField(q.prompt),
            JSON.stringify(encryptJson(q.options)),
            q.correctOptionIndex,
            encryptField(q.explanation || ""),
            q.triggerTimeSeconds,
            q.timeLimitSeconds,
            q.points,
            q.penaltyPoints,
          ]
        );
      }
        await pool.query(checkOnly ? "ROLLBACK" : "COMMIT");
        return lesson;
      } catch (error) {
        await pool.query("ROLLBACK").catch(() => undefined);
        throw error;
      } finally {
        pool.release();
      }
    }
    if (checkOnly) return lesson;
    return withLocalWrite((store) => {
      store.lessons.push(lesson);
      store.questions.push(...questions);
      return lesson;
    });
  },

  async updateLesson(lesson: Lesson, questions?: Question[]): Promise<Lesson> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const pool = getPgPool();
      await pool.query(
        `UPDATE lessons
         SET title=$1, chapter=$2, description=$3, youtube_url=$4, youtube_id=$5,
             pptx_file_name=$6, pptx_file_data=COALESCE($7, pptx_file_data), slides=$8,
             slide_count=$9, has_source=(has_source OR $7 IS NOT NULL), duration_seconds=$10,
             attendance_points=$11, penalty_points=$12, default_timeout_seconds=$13,
             max_attempts=$14, target_class=$15, available_from=$16, available_until=$17, published=$18, updated_at=$19
         WHERE id=$20`,
        [
          lesson.title,
          lesson.chapter,
          encryptField(lesson.description),
          lesson.youtubeUrl ? encryptField(lesson.youtubeUrl) : null,
          lesson.youtubeId ? encryptField(lesson.youtubeId) : null,
          lesson.pptxFileName || null,
          lesson.pptxFileData ? encryptField(lesson.pptxFileData) : null,
          JSON.stringify({ ...encryptJson(packSlidesForStorage(lesson.slides || [])), count: lesson.slides?.length || 0 }),
          lesson.slides?.length || 0,
          lesson.durationSeconds,
          lesson.attendancePoints,
          lesson.penaltyPoints,
          lesson.defaultTimeoutSeconds,
          Math.max(1, Math.min(99, Math.floor(Number(lesson.maxAttempts || 1)))),
          lesson.targetClass || "all",
          lesson.availableFrom || null,
          lesson.availableUntil || null,
          lesson.published,
          lesson.updatedAt,
          lesson.id,
        ]
      );
      if (questions) {
        // SAFE UPSERT: Preserve existing question IDs so student attempts (FK question_id) are NEVER cascade-deleted!
        const keepIds = questions.map((q) => q.id).filter(Boolean);
        if (keepIds.length > 0) {
          await pool.query(
            "DELETE FROM questions WHERE lesson_id = $1 AND NOT (id = ANY($2::text[]))",
            [lesson.id, keepIds]
          );
        } else {
          await pool.query("DELETE FROM questions WHERE lesson_id = $1", [lesson.id]);
        }
        for (const q of questions) {
          await pool.query(
            `INSERT INTO questions (id, lesson_id, order_index, prompt, options, correct_option_index, explanation, trigger_time_seconds, time_limit_seconds, points, penalty_points)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
             ON CONFLICT (id) DO UPDATE SET
               order_index = EXCLUDED.order_index,
               prompt = EXCLUDED.prompt,
               options = EXCLUDED.options,
               correct_option_index = EXCLUDED.correct_option_index,
               explanation = EXCLUDED.explanation,
               trigger_time_seconds = EXCLUDED.trigger_time_seconds,
               time_limit_seconds = EXCLUDED.time_limit_seconds,
               points = EXCLUDED.points,
               penalty_points = EXCLUDED.penalty_points`,
            [
              q.id,
              q.lessonId,
              q.orderIndex,
              encryptField(q.prompt),
              JSON.stringify(encryptJson(q.options)),
              q.correctOptionIndex,
              encryptField(q.explanation || ""),
              q.triggerTimeSeconds,
              q.timeLimitSeconds,
              q.points,
              q.penaltyPoints,
            ]
          );
        }
      }
      return lesson;
    }
    return withLocalWrite((store) => {
      const idx = store.lessons.findIndex((l) => l.id === lesson.id);
      if (idx >= 0) store.lessons[idx] = lesson;
      if (questions) {
        store.questions = store.questions.filter((q) => q.lessonId !== lesson.id);
        store.questions.push(...questions);
      }
      return lesson;
    });
  },

  async deleteLesson(lessonId: string): Promise<void> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await getPgPool().query("DELETE FROM lessons WHERE id = $1", [lessonId]);
      return;
    }
    await withLocalWrite((store) => {
      store.lessons = store.lessons.filter((l) => l.id !== lessonId);
      store.questions = store.questions.filter((q) => q.lessonId !== lessonId);
      store.attempts = store.attempts.filter((a) => a.lessonId !== lessonId);
      store.progress = store.progress.filter((p) => p.lessonId !== lessonId);
    });
  },

  // ---------- QUESTIONS ----------
  async listQuestionsByLesson(lessonId: string): Promise<Question[]> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query(
        "SELECT * FROM questions WHERE lesson_id = $1 ORDER BY order_index ASC",
        [lessonId]
      );
      return rows.map(mapPgQuestion);
    }
    const data = ensureLocalDb();
    return data.questions
      .filter((q) => q.lessonId === lessonId)
      .sort((a, b) => a.orderIndex - b.orderIndex);
  },

  async listAllQuestions(): Promise<Question[]> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query(
        "SELECT * FROM questions ORDER BY lesson_id, order_index ASC"
      );
      return rows.map(mapPgQuestion);
    }
    const data = ensureLocalDb();
    return [...data.questions].sort((a, b) => a.orderIndex - b.orderIndex);
  },

  async getQuestionById(questionId: string): Promise<Question | null> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query("SELECT * FROM questions WHERE id = $1 LIMIT 1", [
        questionId,
      ]);
      return rows[0] ? mapPgQuestion(rows[0]) : null;
    }
    const data = ensureLocalDb();
    return data.questions.find((q) => q.id === questionId) || null;
  },

  // ---------- ATTEMPTS & PROGRESS (Strictly scoped per studentId) ----------
  async listStudentAttempts(studentId: string, lessonId?: string): Promise<Attempt[]> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const sql = lessonId
        ? "SELECT * FROM attempts WHERE student_id = $1 AND lesson_id = $2 ORDER BY answered_at ASC"
        : "SELECT * FROM attempts WHERE student_id = $1 ORDER BY answered_at ASC";
      const params = lessonId ? [studentId, lessonId] : [studentId];
      const { rows } = await getPgPool().query(sql, params);
      return rows.map(mapPgAttempt);
    }
    const data = ensureLocalDb();
    return data.attempts.filter(
      (a) => a.studentId === studentId && (!lessonId || a.lessonId === lessonId)
    );
  },

  async listAllAttempts(): Promise<Attempt[]> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query("SELECT * FROM attempts ORDER BY answered_at DESC");
      return rows.map(mapPgAttempt);
    }
    return ensureLocalDb().attempts;
  },

  async upsertAttemptAndRecalculateProgress(attempt: Attempt): Promise<{
    attempt: Attempt;
    progress: LessonProgress;
  }> {
    const lesson = await this.getLessonMetaById(attempt.lessonId);
    const questions = await this.listQuestionsByLesson(attempt.lessonId);
    const maxScore = questions.reduce((sum, q) => sum + q.points, 0) || lesson?.attendancePoints || 10;

    if (USE_POSTGRES) {
      await ensurePgSchema();
      const pool = getPgPool();
      await pool.query(
        `INSERT INTO attempts (id, student_id, lesson_id, question_id, selected_option_index, is_correct, status, score_delta, response_time_ms, answered_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (student_id, question_id) DO NOTHING`,
        [
          attempt.id,
          attempt.studentId,
          attempt.lessonId,
          attempt.questionId,
          attempt.selectedOptionIndex,
          attempt.isCorrect,
          attempt.status,
          attempt.scoreDelta,
          attempt.responseTimeMs,
          attempt.answeredAt,
        ]
      );

      const lessonAttempts = await this.listStudentAttempts(attempt.studentId, attempt.lessonId);
      const existingProgress = await this.getStudentLessonProgress(
        attempt.studentId,
        attempt.lessonId
      );
      const calc = computeProgressMetrics(
        attempt.studentId,
        attempt.lessonId,
        lessonAttempts,
        questions.length,
        maxScore,
        existingProgress
      );

      await pool.query(
        `INSERT INTO lesson_progress (id, student_id, lesson_id, watched_seconds, viewed_slides, completed_content, completed_quiz, attendance_score, max_score, correct_count, wrong_count, missed_count, total_penalty, attempt_number, attempt_history, status, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
         ON CONFLICT (student_id, lesson_id)
         DO UPDATE SET completed_quiz = EXCLUDED.completed_quiz,
                       attendance_score = EXCLUDED.attendance_score,
                       max_score = EXCLUDED.max_score,
                       correct_count = EXCLUDED.correct_count,
                       wrong_count = EXCLUDED.wrong_count,
                       missed_count = EXCLUDED.missed_count,
                       total_penalty = EXCLUDED.total_penalty,
                       attempt_number = EXCLUDED.attempt_number,
                       attempt_history = EXCLUDED.attempt_history,
                       status = EXCLUDED.status,
                       updated_at = EXCLUDED.updated_at`,
        [
          calc.id,
          calc.studentId,
          calc.lessonId,
          calc.watchedSeconds,
          JSON.stringify(calc.viewedSlides),
          calc.completedContent,
          calc.completedQuiz,
          calc.attendanceScore,
          calc.maxScore,
          calc.correctCount,
          calc.wrongCount,
          calc.missedCount,
          calc.totalPenalty,
          calc.attemptNumber || 1,
          JSON.stringify(calc.attemptHistory || []),
          calc.status,
          calc.updatedAt,
        ]
      );
      return { attempt: lessonAttempts.find(a => a.questionId === attempt.questionId) ?? attempt, progress: calc };
    }

    return withLocalWrite((store) => {
      const existingIdx = store.attempts.findIndex(
        (a) => a.studentId === attempt.studentId && a.questionId === attempt.questionId
      );
      if (existingIdx >= 0) {
        attempt = store.attempts[existingIdx];
      } else {
        store.attempts.push(attempt);
      }

      const lessonAttempts = store.attempts.filter(
        (a) => a.studentId === attempt.studentId && a.lessonId === attempt.lessonId
      );
      const existingProgress =
        store.progress.find(
          (p) => p.studentId === attempt.studentId && p.lessonId === attempt.lessonId
        ) || null;

      const calc = computeProgressMetrics(
        attempt.studentId,
        attempt.lessonId,
        lessonAttempts,
        questions.length,
        maxScore,
        existingProgress
      );

      const pIdx = store.progress.findIndex(
        (p) => p.studentId === attempt.studentId && p.lessonId === attempt.lessonId
      );
      if (pIdx >= 0) {
        store.progress[pIdx] = calc;
      } else {
        store.progress.push(calc);
      }
      return { attempt, progress: calc };
    });
  },

  async updateContentProgress(
    studentId: string,
    lessonId: string,
    patch: {
      watchedSeconds?: number;
      viewedSlides?: number[];
      completedContent?: boolean;
    }
  ): Promise<LessonProgress> {
    const questions = await this.listQuestionsByLesson(lessonId);
    const lesson = await this.getLessonMetaById(lessonId);
    const maxScore = questions.reduce((sum, q) => sum + q.points, 0) || lesson?.attendancePoints || 10;
    const now = new Date().toISOString();

    if (USE_POSTGRES) {
      await ensurePgSchema();
      const existing = await this.getStudentLessonProgress(studentId, lessonId);
      const mergedSlides = Array.from(
        new Set([...(existing?.viewedSlides || []), ...(patch.viewedSlides || [])])
      ).sort((a, b) => a - b);
      const watchedSeconds = Math.max(existing?.watchedSeconds || 0, patch.watchedSeconds || 0);
      const completedContent = Boolean(existing?.completedContent || patch.completedContent);
      const completedQuiz = existing?.completedQuiz || false;
      const hadCompletedBefore = (existing?.attemptHistory?.length || 0) > 0;
      const status: LessonProgress["status"] =
        hadCompletedBefore || (completedQuiz && (completedContent || lesson?.type === "youtube"))
          ? "completed"
          : "in_progress";

      const next: LessonProgress = {
        id: existing?.id || generateId("prg"),
        studentId,
        lessonId,
        watchedSeconds,
        viewedSlides: mergedSlides,
        completedContent,
        completedQuiz,
        attendanceScore: existing?.attendanceScore || 0,
        maxScore,
        correctCount: existing?.correctCount || 0,
        wrongCount: existing?.wrongCount || 0,
        missedCount: existing?.missedCount || 0,
        totalPenalty: existing?.totalPenalty || 0,
        attemptNumber: existing?.attemptNumber || 1,
        attemptHistory: existing?.attemptHistory || [],
        status,
        updatedAt: now,
      };

      await getPgPool().query(
        `INSERT INTO lesson_progress (id, student_id, lesson_id, watched_seconds, viewed_slides, completed_content, completed_quiz, attendance_score, max_score, correct_count, wrong_count, missed_count, total_penalty, status, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
         ON CONFLICT (student_id, lesson_id)
         DO UPDATE SET watched_seconds = EXCLUDED.watched_seconds,
                       viewed_slides = EXCLUDED.viewed_slides,
                       completed_content = EXCLUDED.completed_content,
                       status = EXCLUDED.status,
                       updated_at = EXCLUDED.updated_at`,
        [
          next.id,
          next.studentId,
          next.lessonId,
          next.watchedSeconds,
          JSON.stringify(next.viewedSlides),
          next.completedContent,
          next.completedQuiz,
          next.attendanceScore,
          next.maxScore,
          next.correctCount,
          next.wrongCount,
          next.missedCount,
          next.totalPenalty,
          next.status,
          next.updatedAt,
        ]
      );
      return next;
    }

    return withLocalWrite((store) => {
      const idx = store.progress.findIndex(
        (p) => p.studentId === studentId && p.lessonId === lessonId
      );
      const existing = idx >= 0 ? store.progress[idx] : null;
      const mergedSlides = Array.from(
        new Set([...(existing?.viewedSlides || []), ...(patch.viewedSlides || [])])
      ).sort((a, b) => a - b);
      const watchedSeconds = Math.max(existing?.watchedSeconds || 0, patch.watchedSeconds || 0);
      const completedContent = Boolean(existing?.completedContent || patch.completedContent);
      const completedQuiz = existing?.completedQuiz || false;
      const hadCompletedBefore = (existing?.attemptHistory?.length || 0) > 0;
      const status: LessonProgress["status"] =
        hadCompletedBefore || (completedQuiz && (completedContent || lesson?.type === "youtube"))
          ? "completed"
          : "in_progress";

      const next: LessonProgress = {
        id: existing?.id || generateId("prg"),
        studentId,
        lessonId,
        watchedSeconds,
        viewedSlides: mergedSlides,
        completedContent,
        completedQuiz,
        attendanceScore: existing?.attendanceScore || 0,
        maxScore,
        correctCount: existing?.correctCount || 0,
        wrongCount: existing?.wrongCount || 0,
        missedCount: existing?.missedCount || 0,
        totalPenalty: existing?.totalPenalty || 0,
        attemptNumber: existing?.attemptNumber || 1,
        attemptHistory: existing?.attemptHistory || [],
        status,
        updatedAt: now,
      };
      if (idx >= 0) store.progress[idx] = next;
      else store.progress.push(next);
      return next;
    });
  },

  /**
   * Starts a fresh retry attempt for a video/lesson while preserving the student's
   * highest historical score in `attemptHistory` and `lesson_progress`!
   */
  async startLessonRetry(studentId: string, lessonId: string): Promise<LessonProgress> {
    const lesson = await this.getLessonMetaById(lessonId);
    if (!lesson) throw new Error("Không tìm thấy bài giảng.");
    const maxAttempts = Math.max(1, Math.min(99, lesson.maxAttempts || 1));
    const existing = await this.getStudentLessonProgress(studentId, lessonId);
    if (!existing || !existing.completedQuiz) {
      throw new Error("Bạn cần hoàn thành lượt học hiện tại trước khi bắt đầu lượt xem & làm lại mới.");
    }
    const currentAttempt = Math.max(1, existing.attemptNumber || 1);
    if (currentAttempt >= maxAttempts) {
      throw new Error(`Bạn đã sử dụng hết ${maxAttempts}/${maxAttempts} lượt học cho bài giảng này.`);
    }

    const now = new Date().toISOString();
    const existingAttempts = await this.listStudentAttempts(studentId, lessonId);
    const history: LessonAttemptSummary[] = [...(existing.attemptHistory || [])];

    // Ensure the just-finished attempt is snapshotted in history before clearing per-question attempts
    if (!history.some((h) => h.attemptNumber === currentAttempt)) {
      let rawScore = 0;
      let correctCount = 0;
      let wrongCount = 0;
      let missedCount = 0;
      let totalPenalty = 0;
      for (const a of existingAttempts) {
        rawScore += a.scoreDelta;
        if (a.status === "answered_correct") correctCount += 1;
        else if (a.status === "answered_wrong") wrongCount += 1;
        else {
          missedCount += 1;
          totalPenalty += Math.abs(a.scoreDelta);
        }
      }
      history.push({
        attemptNumber: currentAttempt,
        attendanceScore: Math.max(0, Math.round(rawScore * 100) / 100),
        correctCount,
        wrongCount,
        missedCount,
        totalPenalty: Math.round(totalPenalty * 100) / 100,
        completedAt: existing.updatedAt || now,
      });
    }

    const best = pickBestAttemptSummary(history) || {
      attendanceScore: existing.attendanceScore,
      correctCount: existing.correctCount,
      wrongCount: existing.wrongCount,
      missedCount: existing.missedCount,
      totalPenalty: existing.totalPenalty,
    };

    const nextAttemptNum = currentAttempt + 1;
    const nextProgress: LessonProgress = {
      ...existing,
      watchedSeconds: 0,
      completedQuiz: false,
      attendanceScore: best.attendanceScore,
      correctCount: best.correctCount,
      wrongCount: best.wrongCount,
      missedCount: best.missedCount,
      totalPenalty: best.totalPenalty,
      attemptNumber: nextAttemptNum,
      attemptHistory: history,
      status: "completed", // Prior completed attempt remains officially completed with highest score!
      updatedAt: now,
    };

    if (USE_POSTGRES) {
      await ensurePgSchema();
      const client = await getPgPool().connect();
      try {
        await client.query("BEGIN");
        await client.query("DELETE FROM attempts WHERE student_id = $1 AND lesson_id = $2", [
          studentId,
          lessonId,
        ]);
        await client.query(
          `UPDATE lesson_progress
           SET watched_seconds = 0,
               completed_quiz = FALSE,
               attendance_score = $1,
               correct_count = $2,
               wrong_count = $3,
               missed_count = $4,
               total_penalty = $5,
               attempt_number = $6,
               attempt_history = $7,
               status = 'completed',
               updated_at = $8
           WHERE student_id = $9 AND lesson_id = $10`,
          [
            nextProgress.attendanceScore,
            nextProgress.correctCount,
            nextProgress.wrongCount,
            nextProgress.missedCount,
            nextProgress.totalPenalty,
            nextProgress.attemptNumber,
            JSON.stringify(nextProgress.attemptHistory),
            nextProgress.updatedAt,
            studentId,
            lessonId,
          ]
        );
        await client.query("COMMIT");
        return nextProgress;
      } catch (e) {
        await client.query("ROLLBACK").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    }

    return withLocalWrite((store) => {
      store.attempts = store.attempts.filter(
        (a) => !(a.studentId === studentId && a.lessonId === lessonId)
      );
      const pIdx = store.progress.findIndex(
        (p) => p.studentId === studentId && p.lessonId === lessonId
      );
      if (pIdx >= 0) store.progress[pIdx] = nextProgress;
      else store.progress.push(nextProgress);
      return nextProgress;
    });
  },

  /**
   * Safely restores a student's historical lesson progress & matching attempts
   * from a verified attendance backup WITHOUT overwriting newer/higher progress.
   */
  async restoreLessonProgressFromBackup(params: {
    studentId: string;
    lessonId: string;
    status: "completed" | "in_progress";
    correct: number;
    wrong: number;
    missed: number;
    penalty: number;
    score: number;
    watchedSeconds: number;
    updatedAt: string;
  }): Promise<{ status: "restored" | "skipped_newer" | "skipped_missing_lesson" }> {
    const questions = await this.listQuestionsByLesson(params.lessonId);
    const lesson = await this.getLessonMetaById(params.lessonId);
    if (!lesson) return { status: "skipped_missing_lesson" };

    const existing = await this.getStudentLessonProgress(params.studentId, params.lessonId);
    const incomingAnswered = params.correct + params.wrong + params.missed;
    if (existing) {
      const existingAnswered = existing.correctCount + existing.wrongCount + existing.missedCount;
      const isExistingBetter =
        existing.attendanceScore > params.score ||
        (existing.status === "completed" && params.status !== "completed") ||
        (existing.attendanceScore === params.score &&
          existing.status === params.status &&
          existingAnswered >= incomingAnswered);
      if (isExistingBetter) {
        return { status: "skipped_newer" };
      }
    }

    const sortedQs = [...questions].sort((a, b) => {
      const tA = a.triggerTimeSeconds ?? a.orderIndex * 1000;
      const tB = b.triggerTimeSeconds ?? b.orderIndex * 1000;
      return tA - tB || a.orderIndex - b.orderIndex;
    });
    const maxScore =
      Math.round((sortedQs.reduce((sum, q) => sum + q.points, 0) || lesson.attendancePoints || 10) * 100) /
      100;

    const totalToInsert = Math.min(sortedQs.length, incomingAnswered);
    const penaltyPerMissed =
      params.missed > 0 ? Math.round((params.penalty / params.missed) * 100) / 100 : 2;
    const restoredAttempts: Attempt[] = [];
    for (let i = 0; i < totalToInsert; i++) {
      const q = sortedQs[i];
      let attemptStatus: Attempt["status"];
      let isCorrect = false;
      let selectedOptionIndex: number | null = null;
      let scoreDelta = 0;

      if (i < params.correct) {
        attemptStatus = "answered_correct";
        isCorrect = true;
        selectedOptionIndex = q.correctOptionIndex;
        scoreDelta = q.points;
      } else if (i < params.correct + params.wrong) {
        attemptStatus = "answered_wrong";
        isCorrect = false;
        const optLen = Math.max(2, q.options.length);
        selectedOptionIndex = (q.correctOptionIndex + 1) % optLen;
        scoreDelta = 0;
      } else {
        attemptStatus = "timed_out";
        isCorrect = false;
        selectedOptionIndex = null;
        scoreDelta = -Math.abs(penaltyPerMissed);
      }

      restoredAttempts.push({
        id: generateId("att"),
        studentId: params.studentId,
        lessonId: params.lessonId,
        questionId: q.id,
        selectedOptionIndex,
        isCorrect,
        status: attemptStatus,
        scoreDelta,
        responseTimeMs: 3200,
        answeredAt: params.updatedAt,
      });
    }

    const isCompleted = params.status === "completed";
    const attemptHistory: LessonAttemptSummary[] = isCompleted
      ? [
          {
            attemptNumber: 1,
            attendanceScore: params.score,
            correctCount: params.correct,
            wrongCount: params.wrong,
            missedCount: params.missed,
            totalPenalty: params.penalty,
            completedAt: params.updatedAt,
          },
        ]
      : [];

    const nextProgress: LessonProgress = {
      id: existing?.id || generateId("prg"),
      studentId: params.studentId,
      lessonId: params.lessonId,
      watchedSeconds: Math.max(existing?.watchedSeconds || 0, params.watchedSeconds),
      viewedSlides: existing?.viewedSlides || [],
      completedContent: isCompleted,
      completedQuiz: isCompleted,
      attendanceScore: params.score,
      maxScore,
      correctCount: params.correct,
      wrongCount: params.wrong,
      missedCount: params.missed,
      totalPenalty: params.penalty,
      attemptNumber: Math.max(1, existing?.attemptNumber || 1),
      attemptHistory,
      status: params.status,
      updatedAt: params.updatedAt,
    };

    if (USE_POSTGRES) {
      await ensurePgSchema();
      const client = await getPgPool().connect();
      try {
        await client.query("BEGIN");
        await client.query(
          "DELETE FROM attempts WHERE student_id = $1 AND lesson_id = $2",
          [params.studentId, params.lessonId]
        );
        for (const a of restoredAttempts) {
          await client.query(
            `INSERT INTO attempts (id, student_id, lesson_id, question_id, selected_option_index, is_correct, status, score_delta, response_time_ms, answered_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
             ON CONFLICT (student_id, question_id)
             DO UPDATE SET selected_option_index = EXCLUDED.selected_option_index,
                           is_correct = EXCLUDED.is_correct,
                           status = EXCLUDED.status,
                           score_delta = EXCLUDED.score_delta,
                           answered_at = EXCLUDED.answered_at`,
            [
              a.id,
              a.studentId,
              a.lessonId,
              a.questionId,
              a.selectedOptionIndex,
              a.isCorrect,
              a.status,
              a.scoreDelta,
              a.responseTimeMs,
              a.answeredAt,
            ]
          );
        }
        await client.query(
          `INSERT INTO lesson_progress (id, student_id, lesson_id, watched_seconds, viewed_slides, completed_content, completed_quiz, attendance_score, max_score, correct_count, wrong_count, missed_count, total_penalty, attempt_number, attempt_history, status, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
           ON CONFLICT (student_id, lesson_id)
           DO UPDATE SET watched_seconds = GREATEST(lesson_progress.watched_seconds, EXCLUDED.watched_seconds),
                         completed_content = EXCLUDED.completed_content,
                         completed_quiz = EXCLUDED.completed_quiz,
                         attendance_score = EXCLUDED.attendance_score,
                         max_score = EXCLUDED.max_score,
                         correct_count = EXCLUDED.correct_count,
                         wrong_count = EXCLUDED.wrong_count,
                         missed_count = EXCLUDED.missed_count,
                         total_penalty = EXCLUDED.total_penalty,
                         attempt_number = GREATEST(lesson_progress.attempt_number, EXCLUDED.attempt_number),
                         attempt_history = EXCLUDED.attempt_history,
                         status = EXCLUDED.status,
                         updated_at = EXCLUDED.updated_at`,
          [
            nextProgress.id,
            nextProgress.studentId,
            nextProgress.lessonId,
            nextProgress.watchedSeconds,
            JSON.stringify(nextProgress.viewedSlides),
            nextProgress.completedContent,
            nextProgress.completedQuiz,
            nextProgress.attendanceScore,
            nextProgress.maxScore,
            nextProgress.correctCount,
            nextProgress.wrongCount,
            nextProgress.missedCount,
            nextProgress.totalPenalty,
            nextProgress.attemptNumber,
            JSON.stringify(nextProgress.attemptHistory),
            nextProgress.status,
            nextProgress.updatedAt,
          ]
        );
        await client.query("COMMIT");
        return { status: "restored" };
      } catch (e) {
        await client.query("ROLLBACK").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    }

    return withLocalWrite((store) => {
      store.attempts = store.attempts.filter(
        (a) => !(a.studentId === params.studentId && a.lessonId === params.lessonId)
      );
      store.attempts.push(...restoredAttempts);
      const pIdx = store.progress.findIndex(
        (p) => p.studentId === params.studentId && p.lessonId === params.lessonId
      );
      if (pIdx >= 0) store.progress[pIdx] = nextProgress;
      else store.progress.push(nextProgress);
      return { status: "restored" as const };
    });
  },

  async getStudentLessonProgress(
    studentId: string,
    lessonId: string
  ): Promise<LessonProgress | null> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query(
        "SELECT * FROM lesson_progress WHERE student_id = $1 AND lesson_id = $2 LIMIT 1",
        [studentId, lessonId]
      );
      return rows[0] ? mapPgProgress(rows[0]) : null;
    }
    const data = ensureLocalDb();
    return (
      data.progress.find((p) => p.studentId === studentId && p.lessonId === lessonId) || null
    );
  },

  async listStudentProgress(studentId: string): Promise<LessonProgress[]> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query(
        "SELECT * FROM lesson_progress WHERE student_id = $1",
        [studentId]
      );
      return rows.map(mapPgProgress);
    }
    return ensureLocalDb().progress.filter((p) => p.studentId === studentId);
  },

  async listAllProgress(): Promise<LessonProgress[]> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query("SELECT * FROM lesson_progress");
      return rows.map(mapPgProgress);
    }
    return ensureLocalDb().progress;
  },

  // ---------- Q&A (Strictly private per student; lecturer sees all) ----------
  async listQnaForStudent(studentId: string): Promise<StudentQuestion[]> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query(
        "SELECT * FROM student_qna WHERE student_id = $1 ORDER BY created_at DESC",
        [studentId]
      );
      return rows.map(mapPgQna);
    }
    return ensureLocalDb()
      .qna.filter((q) => q.studentId === studentId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async listAllQna(): Promise<StudentQuestion[]> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query(
        "SELECT * FROM student_qna ORDER BY CASE WHEN status='pending' THEN 0 ELSE 1 END, created_at DESC"
      );
      return rows.map(mapPgQna);
    }
    return [...ensureLocalDb().qna].sort((a, b) => {
      if (a.status !== b.status) return a.status === "pending" ? -1 : 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
  },

  async createQna(item: StudentQuestion): Promise<StudentQuestion> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await getPgPool().query(
        `INSERT INTO student_qna (id, student_id, student_email, student_name, student_code, lesson_id, lesson_title, subject, content, status, answer, answered_by, answered_at, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [
          item.id,
          item.studentId,
          item.studentEmail,
          encryptField(item.studentName),
          item.studentCode,
          item.lessonId,
          item.lessonTitle,
          encryptField(item.subject),
          encryptField(item.content),
          item.status,
          item.answer ? encryptField(item.answer) : null,
          item.answeredBy,
          item.answeredAt,
          item.createdAt,
        ]
      );
      return item;
    }
    return withLocalWrite((store) => {
      store.qna.unshift(item);
      return item;
    });
  },

  async answerQna(
    qnaId: string,
    answer: string,
    answeredBy: string
  ): Promise<StudentQuestion | null> {
    const now = new Date().toISOString();
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query(
        `UPDATE student_qna SET answer=$1, answered_by=$2, answered_at=$3, status='answered'
         WHERE id=$4 RETURNING *`,
        [encryptField(answer), answeredBy, now, qnaId]
      );
      return rows[0] ? mapPgQna(rows[0]) : null;
    }
    return withLocalWrite((store) => {
      const target = store.qna.find((q) => q.id === qnaId);
      if (!target) return null;
      target.answer = answer;
      target.answeredBy = answeredBy;
      target.answeredAt = now;
      target.status = "answered";
      return target;
    });
  },

  // ---------- SETTINGS ----------
  async getSettings(): Promise<SystemSettings> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query("SELECT * FROM system_settings WHERE id = 1");
      if (rows[0]) {
        const r = rows[0];
        return {
          googleSheetWebhookUrl: decryptField(String(r.google_sheet_webhook_url || "")),
          googleSheetAutoSync: Boolean(r.google_sheet_auto_sync),
          lastSheetSyncAt: r.last_sheet_sync_at
            ? new Date(String(r.last_sheet_sync_at)).toISOString()
            : null,
          courseName: String(r.course_name || "Pháp luật Đại cương"),
          academicYear: String(r.academic_year || "2026 - 2027"),
          semester: String(r.semester || "Học kỳ 1"),
          defaultPenaltyPoints: Number(r.default_penalty_points || 2),
          defaultQuestionTimeSeconds: Number(r.default_question_time_seconds || 8),
        };
      }
    }
    return ensureLocalDb().settings;
  },

  async updateSettings(patch: Partial<SystemSettings>): Promise<SystemSettings> {
    const current = await this.getSettings();
    const cleanPatch = Object.fromEntries(
      Object.entries(patch).filter(([, v]) => v !== undefined)
    ) as Partial<SystemSettings>;
    const next: SystemSettings = {
      ...current,
      ...cleanPatch,
      courseName: cleanPatch.courseName || current.courseName || "Pháp luật Đại cương",
      academicYear: cleanPatch.academicYear || current.academicYear || "2026 - 2027",
      semester: cleanPatch.semester || current.semester || "Học kỳ 1",
      defaultPenaltyPoints:
        cleanPatch.defaultPenaltyPoints ?? current.defaultPenaltyPoints ?? 2,
      defaultQuestionTimeSeconds:
        cleanPatch.defaultQuestionTimeSeconds ?? current.defaultQuestionTimeSeconds ?? 8,
    };
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await getPgPool().query(
        `INSERT INTO system_settings (id, google_sheet_webhook_url, google_sheet_auto_sync, last_sheet_sync_at, course_name, academic_year, semester, default_penalty_points, default_question_time_seconds)
         VALUES (1,$1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO UPDATE SET
           google_sheet_webhook_url=EXCLUDED.google_sheet_webhook_url,
           google_sheet_auto_sync=EXCLUDED.google_sheet_auto_sync,
           last_sheet_sync_at=EXCLUDED.last_sheet_sync_at,
           course_name=EXCLUDED.course_name,
           academic_year=EXCLUDED.academic_year,
           semester=EXCLUDED.semester,
           default_penalty_points=EXCLUDED.default_penalty_points,
           default_question_time_seconds=EXCLUDED.default_question_time_seconds`,
        [
          encryptField(next.googleSheetWebhookUrl),
          next.googleSheetAutoSync,
          next.lastSheetSyncAt,
          next.courseName,
          next.academicYear,
          next.semester,
          next.defaultPenaltyPoints,
          next.defaultQuestionTimeSeconds,
        ]
      );
      return next;
    }
    return withLocalWrite((store) => {
      store.settings = next;
      return next;
    });
  },

  // ---------- CLASSROOM GAMES ----------
  async listGames(): Promise<ClassroomGame[]> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query(
        "SELECT * FROM classroom_games WHERE id NOT LIKE 'law-%' ORDER BY created_at DESC"
      );
      return rows.map(mapPgGame);
    }
    return [...ensureLocalDb().games].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async getGameById(gameId: string): Promise<ClassroomGame | null> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query("SELECT * FROM classroom_games WHERE id=$1 LIMIT 1", [
        gameId,
      ]);
      return rows[0] ? mapPgGame(rows[0]) : null;
    }
    return ensureLocalDb().games.find((g) => g.id === gameId) || null;
  },

  async getGameByPin(pinCode: string): Promise<ClassroomGame | null> {
    const pin = pinCode.trim().toUpperCase();
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query(
        "SELECT * FROM classroom_games WHERE UPPER(pin_code)=$1 LIMIT 1",
        [pin]
      );
      return rows[0] ? mapPgGame(rows[0]) : null;
    }
    return ensureLocalDb().games.find((g) => g.pinCode.toUpperCase() === pin) || null;
  },

  async createGame(game: ClassroomGame): Promise<ClassroomGame> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await getPgPool().query(
        `INSERT INTO classroom_games (id, pin_code, title, description, mode, target_class, status, bonus_points, time_per_question_seconds, questions, picked_student_ids, created_by, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [
          game.id,
          game.pinCode.toUpperCase(),
          game.title,
          game.description,
          game.mode,
          game.targetClass,
          game.status,
          game.bonusPoints,
          game.timePerQuestionSeconds,
          JSON.stringify(game.questions),
          JSON.stringify(game.pickedStudentIds),
          game.createdBy,
          game.createdAt,
          game.updatedAt,
        ]
      );
      return game;
    }
    return withLocalWrite((store) => {
      store.games.unshift({ ...game, pinCode: game.pinCode.toUpperCase() });
      return game;
    });
  },

  async updateGame(game: ClassroomGame): Promise<ClassroomGame> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await getPgPool().query(
        `UPDATE classroom_games SET title=$1, description=$2, status=$3, bonus_points=$4, time_per_question_seconds=$5, questions=$6, picked_student_ids=$7, updated_at=$8 WHERE id=$9`,
        [
          game.title,
          game.description,
          game.status,
          game.bonusPoints,
          game.timePerQuestionSeconds,
          JSON.stringify(game.questions),
          JSON.stringify(game.pickedStudentIds),
          game.updatedAt,
          game.id,
        ]
      );
      return game;
    }
    return withLocalWrite((store) => {
      const idx = store.games.findIndex((g) => g.id === game.id);
      if (idx >= 0) store.games[idx] = game;
      return game;
    });
  },

  async deleteGame(gameId: string): Promise<void> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await getPgPool().query("DELETE FROM classroom_games WHERE id=$1", [gameId]);
      return;
    }
    await withLocalWrite((store) => {
      store.games = store.games.filter((g) => g.id !== gameId);
      store.gameSubmissions = store.gameSubmissions.filter((s) => s.gameId !== gameId);
    });
  },

  async listGameSubmissionsByGame(gameId: string): Promise<GameSubmission[]> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query(
        "SELECT * FROM game_submissions WHERE game_id=$1 ORDER BY score DESC, submitted_at ASC",
        [gameId]
      );
      return rows.map(mapPgGameSub);
    }
    return ensureLocalDb()
      .gameSubmissions.filter((s) => s.gameId === gameId)
      .sort((a, b) => b.score - a.score || a.submittedAt.localeCompare(b.submittedAt));
  },

  async listGameSubmissionsByStudent(studentId: string): Promise<GameSubmission[]> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query(
        "SELECT * FROM game_submissions WHERE student_id=$1 ORDER BY submitted_at DESC",
        [studentId]
      );
      return rows.map(mapPgGameSub);
    }
    return ensureLocalDb()
      .gameSubmissions.filter((s) => s.studentId === studentId)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  },

  async listAllGameSubmissions(): Promise<GameSubmission[]> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query(
        "SELECT * FROM game_submissions ORDER BY submitted_at DESC"
      );
      return rows.map(mapPgGameSub);
    }
    return ensureLocalDb().gameSubmissions;
  },

  async upsertGameSubmission(sub: GameSubmission): Promise<GameSubmission> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await getPgPool().query(
        `INSERT INTO game_submissions (id, game_id, student_id, student_code, student_name, class_name, score, correct_count, total_questions, bonus_points_awarded, source, submitted_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         ON CONFLICT (game_id, student_id)
         DO UPDATE SET score = GREATEST(game_submissions.score, EXCLUDED.score),
                       correct_count = GREATEST(game_submissions.correct_count, EXCLUDED.correct_count),
                       bonus_points_awarded = GREATEST(game_submissions.bonus_points_awarded, EXCLUDED.bonus_points_awarded),
                       submitted_at = EXCLUDED.submitted_at`,
        [
          sub.id,
          sub.gameId,
          sub.studentId,
          sub.studentCode,
          sub.studentName,
          sub.className,
          sub.score,
          sub.correctCount,
          sub.totalQuestions,
          sub.bonusPointsAwarded,
          sub.source,
          sub.submittedAt,
        ]
      );
      return sub;
    }
    return withLocalWrite((store) => {
      const idx = store.gameSubmissions.findIndex(
        (s) => s.gameId === sub.gameId && s.studentId === sub.studentId
      );
      if (idx >= 0) {
        const prev = store.gameSubmissions[idx];
        store.gameSubmissions[idx] = {
          ...sub,
          score: Math.max(prev.score, sub.score),
          correctCount: Math.max(prev.correctCount, sub.correctCount),
          bonusPointsAwarded: Math.max(prev.bonusPointsAwarded, sub.bonusPointsAwarded),
        };
      } else {
        store.gameSubmissions.push(sub);
      }
      return sub;
    });
  },

  // ---------- 400-STUDENT EXAMS & ANTI-LEAVE PROCTORING ----------
  async listExams(onlyOpen = false): Promise<Exam[]> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const sql = onlyOpen
        ? "SELECT * FROM exams WHERE status='open' ORDER BY created_at DESC"
        : "SELECT * FROM exams ORDER BY created_at DESC";
      const { rows } = await getPgPool().query(sql);
      return rows.map(mapPgExam);
    }
    return ensureLocalDb()
      .exams.filter((e) => (onlyOpen ? e.status === "open" : true))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async getExamById(examId: string): Promise<Exam | null> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query("SELECT * FROM exams WHERE id=$1 LIMIT 1", [examId]);
      return rows[0] ? mapPgExam(rows[0]) : null;
    }
    return ensureLocalDb().exams.find((e) => e.id === examId) || null;
  },

  async createExam(exam: Exam): Promise<Exam> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await getPgPool().query(
        `INSERT INTO exams (id, title, description, duration_minutes, max_score, max_attempts, scoring_policy, shuffle_questions, shuffle_options, away_warning_seconds, max_away_warnings, auto_submit_on_max_warnings, status, target_class, access_code, questions, created_by, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
        [
          exam.id,
          exam.title,
          encryptField(exam.description),
          exam.durationMinutes,
          exam.maxScore,
          Math.max(1, Math.min(10, Number(exam.maxAttempts || 1))),
          exam.scoringPolicy || "highest",
          exam.shuffleQuestions,
          exam.shuffleOptions,
          exam.awayWarningSeconds,
          exam.maxAwayWarnings,
          exam.autoSubmitOnMaxWarnings,
          exam.status,
          exam.targetClass || "all",
          encryptField(exam.accessCode),
          JSON.stringify(encryptJson(exam.questions)),
          exam.createdBy,
          exam.createdAt,
          exam.updatedAt,
        ]
      );
      return exam;
    }
    return withLocalWrite((store) => {
      store.exams.unshift(exam);
      return exam;
    });
  },

  async updateExam(exam: Exam): Promise<Exam> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await getPgPool().query(
        `UPDATE exams SET title=$1, description=$2, duration_minutes=$3, max_score=$4, max_attempts=$5, scoring_policy=$6, shuffle_questions=$7, shuffle_options=$8, away_warning_seconds=$9, max_away_warnings=$10, auto_submit_on_max_warnings=$11, status=$12, target_class=$13, access_code=$14, questions=$15, updated_at=$16 WHERE id=$17`,
        [
          exam.title,
          encryptField(exam.description),
          exam.durationMinutes,
          exam.maxScore,
          Math.max(1, Math.min(10, Number(exam.maxAttempts || 1))),
          exam.scoringPolicy || "highest",
          exam.shuffleQuestions,
          exam.shuffleOptions,
          exam.awayWarningSeconds,
          exam.maxAwayWarnings,
          exam.autoSubmitOnMaxWarnings,
          exam.status,
          exam.targetClass || "all",
          encryptField(exam.accessCode),
          JSON.stringify(encryptJson(exam.questions)),
          exam.updatedAt,
          exam.id,
        ]
      );
      return exam;
    }
    return withLocalWrite((store) => {
      const idx = store.exams.findIndex((e) => e.id === exam.id);
      if (idx >= 0) store.exams[idx] = exam;
      return exam;
    });
  },

  async deleteExam(examId: string): Promise<void> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await getPgPool().query("DELETE FROM exams WHERE id=$1", [examId]);
      return;
    }
    await withLocalWrite((store) => {
      store.exams = store.exams.filter((e) => e.id !== examId);
      store.examSubmissions = store.examSubmissions.filter((s) => s.examId !== examId);
    });
  },

  async getExamSubmission(examId: string, studentId: string): Promise<ExamSubmission | null> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query(
        "SELECT * FROM exam_submissions WHERE exam_id=$1 AND student_id=$2 LIMIT 1",
        [examId, studentId]
      );
      return rows[0] ? mapPgExamSub(rows[0]) : null;
    }
    return (
      ensureLocalDb().examSubmissions.find(
        (s) => s.examId === examId && s.studentId === studentId
      ) || null
    );
  },

  async listExamSubmissionsByExam(examId: string): Promise<ExamSubmission[]> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query(
        "SELECT * FROM exam_submissions WHERE exam_id=$1 ORDER BY warning_60s_triggered DESC, total_away_seconds DESC, score DESC",
        [examId]
      );
      return rows.map(mapPgExamSub);
    }
    return ensureLocalDb()
      .examSubmissions.filter((s) => s.examId === examId)
      .sort(
        (a, b) =>
          Number(b.warning60sTriggered) - Number(a.warning60sTriggered) ||
          b.totalAwaySeconds - a.totalAwaySeconds ||
          b.score - a.score
      );
  },

  async listExamSubmissionsByStudent(studentId: string): Promise<ExamSubmission[]> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query(
        "SELECT * FROM exam_submissions WHERE student_id=$1 ORDER BY started_at DESC",
        [studentId]
      );
      return rows.map(mapPgExamSub);
    }
    return ensureLocalDb()
      .examSubmissions.filter((s) => s.studentId === studentId)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  },

  async listAllExamSubmissions(): Promise<ExamSubmission[]> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await getPgPool().query(
        "SELECT * FROM exam_submissions ORDER BY last_synced_at DESC"
      );
      return rows.map(mapPgExamSub);
    }
    return ensureLocalDb().examSubmissions;
  },

  async upsertExamSubmission(sub: ExamSubmission): Promise<ExamSubmission> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await getPgPool().query(
        `INSERT INTO exam_submissions (id, exam_id, student_id, student_code, student_name, student_email, class_name, started_at, deadline_at, submitted_at, status, answers, score, correct_count, total_questions, leave_count, total_away_seconds, max_single_away_seconds, warning_60s_triggered, warning_count, violations, attempt_number, attempt_history, last_synced_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
         ON CONFLICT (exam_id, student_id)
         DO UPDATE SET started_at=EXCLUDED.started_at,
                       deadline_at=EXCLUDED.deadline_at,
                       submitted_at=EXCLUDED.submitted_at,
                       status=EXCLUDED.status,
                       answers=EXCLUDED.answers,
                       score=EXCLUDED.score,
                       correct_count=EXCLUDED.correct_count,
                       leave_count=EXCLUDED.leave_count,
                       total_away_seconds=EXCLUDED.total_away_seconds,
                       max_single_away_seconds=EXCLUDED.max_single_away_seconds,
                       warning_60s_triggered=EXCLUDED.warning_60s_triggered,
                       warning_count=EXCLUDED.warning_count,
                       violations=EXCLUDED.violations,
                       attempt_number=EXCLUDED.attempt_number,
                       attempt_history=EXCLUDED.attempt_history,
                       last_synced_at=EXCLUDED.last_synced_at`,
        [
          sub.id,
          sub.examId,
          sub.studentId,
          sub.studentCode,
          sub.studentName,
          sub.studentEmail,
          sub.className,
          sub.startedAt,
          sub.deadlineAt,
          sub.submittedAt,
          sub.status,
          JSON.stringify(sub.answers),
          sub.score,
          sub.correctCount,
          sub.totalQuestions,
          sub.leaveCount,
          sub.totalAwaySeconds,
          sub.maxSingleAwaySeconds,
          sub.warning60sTriggered,
          sub.warningCount,
          JSON.stringify(sub.violations),
          Math.max(1, Number(sub.attemptNumber || 1)),
          JSON.stringify(sub.attemptHistory || []),
          sub.lastSyncedAt,
        ]
      );
      return sub;
    }
    return withLocalWrite((store) => {
      const idx = store.examSubmissions.findIndex(
        (s) => s.examId === sub.examId && s.studentId === sub.studentId
      );
      if (idx >= 0) store.examSubmissions[idx] = sub;
      else store.examSubmissions.push(sub);
      return sub;
    });
  },

  // ---------- STUDENT GROUPS & TEAM LEADER NOMINATIONS ----------
  async listClassGroupConfigs(): Promise<ClassGroupConfig[]> {
    const default245311A: ClassGroupConfig = {
      className: "245311A",
      groupCount: 10,
      locked: false,
      memberClasses: ["KTYS K50", "PHCN K52", "TL K52"],
      updatedAt: new Date().toISOString(),
    };
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const { rows } = await pgQuery(
        "SELECT class_name, group_count, locked, member_classes, updated_at FROM class_group_settings ORDER BY class_name ASC"
      );
      const list: ClassGroupConfig[] = rows.map((r) => ({
        className: String(r.class_name),
        groupCount: Math.max(2, Math.min(12, Number(r.group_count || 6))),
        locked: Boolean(r.locked),
        memberClasses: Array.isArray(r.member_classes)
          ? r.member_classes.map((c: unknown) => String(c || "").trim()).filter(Boolean)
          : [],
        updatedAt: new Date(String(r.updated_at)).toISOString(),
      }));
      if (!list.some((c) => c.className.toLowerCase() === "245311a")) {
        list.unshift(default245311A);
      }
      return list;
    }
    const list = [...(ensureLocalDb().classGroupSettings || [])];
    if (!list.some((c) => c.className.toLowerCase() === "245311a")) {
      list.unshift(default245311A);
    }
    return list;
  },

  async resolveGroupCohort(
    classOrCohortName: string
  ): Promise<ClassGroupConfig & { memberClasses: string[] }> {
    const clean = classOrCohortName.trim();
    const configs = await this.listClassGroupConfigs();
    const lower = clean.toLowerCase();

    // 1. Prioritize merged large cohort match FIRST (either by cohort name like "245311A"
    //    OR if this sub-class like "KTYS K50" / "PHCN K52" / "TL K52" belongs to a merged cohort!)
    const mergedParent = configs.find(
      (c) =>
        (c.memberClasses || []).length > 1 &&
        (c.className.toLowerCase() === lower ||
          (c.memberClasses || []).some((m) => m.toLowerCase() === lower))
    );
    if (mergedParent) {
      return {
        ...mergedParent,
        memberClasses: mergedParent.memberClasses!,
      };
    }

    // 2. Direct standalone class match
    const direct = configs.find((c) => c.className.toLowerCase() === lower);
    if (direct) {
      const members =
        direct.memberClasses && direct.memberClasses.length > 0
          ? direct.memberClasses
          : [direct.className];
      return { ...direct, memberClasses: members };
    }

    // 3. Standalone future class (strictly isolated)
    return {
      className: clean,
      groupCount: 6,
      locked: false,
      memberClasses: clean ? [clean] : [],
      updatedAt: new Date().toISOString(),
    };
  },

  async getClassGroupConfig(className: string): Promise<ClassGroupConfig> {
    return this.resolveGroupCohort(className);
  },

  async upsertClassGroupConfig(
    className: string,
    groupCount: number,
    locked: boolean,
    memberClasses?: string[]
  ): Promise<ClassGroupConfig & { memberClasses: string[] }> {
    const clean = className.trim();
    const safeCount = Math.max(2, Math.min(12, Math.floor(groupCount || 6)));
    const now = new Date().toISOString();
    const existing = await this.resolveGroupCohort(clean);
    const finalMembers =
      memberClasses !== undefined
        ? Array.from(new Set(memberClasses.map((m) => m.trim()).filter(Boolean)))
        : existing.className.toLowerCase() === clean.toLowerCase()
          ? existing.memberClasses
          : [clean];
    const effectiveMembers = finalMembers.length > 0 ? finalMembers : [clean];

    if (USE_POSTGRES) {
      await ensurePgSchema();
      await pgQuery(
        `INSERT INTO class_group_settings (class_name, group_count, locked, member_classes, updated_at)
         VALUES ($1, $2, $3, $4::jsonb, $5)
         ON CONFLICT (class_name) DO UPDATE SET
           group_count = EXCLUDED.group_count,
           locked = EXCLUDED.locked,
           member_classes = EXCLUDED.member_classes,
           updated_at = EXCLUDED.updated_at`,
        [clean, safeCount, locked, JSON.stringify(effectiveMembers), now]
      );
      // If group_count was shrunk, unassign students across all member classes whose group_number > safeCount
      await pgQuery(
        `UPDATE users
         SET group_number = NULL, is_group_leader = FALSE, leader_nominee_id = NULL
         WHERE role = 'student' AND LOWER(class_name) = ANY($1::text[]) AND group_number > $2`,
        [effectiveMembers.map((m) => m.toLowerCase()), safeCount]
      );
      return {
        className: clean,
        groupCount: safeCount,
        locked,
        memberClasses: effectiveMembers,
        updatedAt: now,
      };
    }
    return withLocalWrite((store) => {
      store.classGroupSettings = store.classGroupSettings || [];
      const cfg: ClassGroupConfig & { memberClasses: string[] } = {
        className: clean,
        groupCount: safeCount,
        locked,
        memberClasses: effectiveMembers,
        updatedAt: now,
      };
      const idx = store.classGroupSettings.findIndex(
        (c) => c.className.toLowerCase() === clean.toLowerCase()
      );
      if (idx >= 0) store.classGroupSettings[idx] = cfg;
      else store.classGroupSettings.push(cfg);
      const memberSet = new Set(effectiveMembers.map((m) => m.toLowerCase()));
      for (const u of store.users) {
        if (
          u.role === "student" &&
          memberSet.has(u.className.toLowerCase()) &&
          (u.groupNumber || 0) > safeCount
        ) {
          u.groupNumber = null;
          u.isGroupLeader = false;
          u.leaderNomineeId = null;
        }
      }
      return cfg;
    });
  },

  async setStudentGroup(studentId: string, groupNumber: number | null): Promise<PublicUser | null> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      const current = await this.findUserById(studentId);
      if (!current || current.role !== "student") return null;
      const changed = (current.groupNumber ?? null) !== groupNumber;
      if (changed) {
        // Clear any nominations in the old group pointing to this student
        await pgQuery("UPDATE users SET leader_nominee_id = NULL WHERE leader_nominee_id = $1", [
          studentId,
        ]);
        await pgQuery(
          `UPDATE users
           SET group_number = $1, is_group_leader = FALSE, leader_nominee_id = NULL
           WHERE id = $2`,
          [groupNumber, studentId]
        );
      }
      const updated = await this.findUserById(studentId);
      return updated ? toPublicUser(updated) : null;
    }
    return withLocalWrite((store) => {
      const u = store.users.find((x) => x.id === studentId && x.role === "student");
      if (!u) return null;
      if ((u.groupNumber ?? null) !== groupNumber) {
        for (const other of store.users) {
          if (other.leaderNomineeId === studentId) other.leaderNomineeId = null;
        }
        u.groupNumber = groupNumber;
        u.isGroupLeader = false;
        u.leaderNomineeId = null;
      }
      return toPublicUser(u);
    });
  },

  async nominateGroupLeader(
    studentId: string,
    nomineeStudentId: string | null
  ): Promise<PublicUser | null> {
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await pgQuery("UPDATE users SET leader_nominee_id = $1 WHERE id = $2", [
        nomineeStudentId,
        studentId,
      ]);
      const updated = await this.findUserById(studentId);
      return updated ? toPublicUser(updated) : null;
    }
    return withLocalWrite((store) => {
      const u = store.users.find((x) => x.id === studentId && x.role === "student");
      if (!u) return null;
      u.leaderNomineeId = nomineeStudentId;
      return toPublicUser(u);
    });
  },

  async setOfficialGroupLeader(
    classOrCohortName: string,
    groupNumber: number,
    leaderStudentId: string | null
  ): Promise<void> {
    const cohort = await this.resolveGroupCohort(classOrCohortName);
    const memberLowers = cohort.memberClasses.map((m) => m.toLowerCase());
    if (USE_POSTGRES) {
      await ensurePgSchema();
      await pgQuery(
        `UPDATE users SET is_group_leader = FALSE
         WHERE role = 'student' AND LOWER(class_name) = ANY($1::text[]) AND group_number = $2`,
        [memberLowers, groupNumber]
      );
      if (leaderStudentId) {
        await pgQuery(
          `UPDATE users SET is_group_leader = TRUE
           WHERE id = $1 AND role = 'student' AND LOWER(class_name) = ANY($2::text[]) AND group_number = $3`,
          [leaderStudentId, memberLowers, groupNumber]
        );
      }
      return;
    }
    const memberSet = new Set(memberLowers);
    await withLocalWrite((store) => {
      for (const u of store.users) {
        if (
          u.role === "student" &&
          memberSet.has(u.className.toLowerCase()) &&
          u.groupNumber === groupNumber
        ) {
          u.isGroupLeader = Boolean(leaderStudentId && u.id === leaderStudentId);
        }
      }
    });
  },
};

function pickBestAttemptSummary(
  entries: Array<{
    attendanceScore: number;
    correctCount: number;
    wrongCount: number;
    missedCount: number;
    totalPenalty: number;
  }>
) {
  if (entries.length === 0) return null;
  return entries.reduce((best, cur) => {
    if (cur.attendanceScore > best.attendanceScore) return cur;
    if (cur.attendanceScore < best.attendanceScore) return best;
    if (cur.totalPenalty < best.totalPenalty) return cur;
    if (cur.totalPenalty > best.totalPenalty) return best;
    return cur.correctCount > best.correctCount ? cur : best;
  });
}

function computeProgressMetrics(
  studentId: string,
  lessonId: string,
  attempts: Attempt[],
  totalQuestions: number,
  maxScore: number,
  existing: LessonProgress | null
): LessonProgress {
  let rawScore = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let missedCount = 0;
  let totalPenalty = 0;

  for (const a of attempts) {
    rawScore += a.scoreDelta;
    if (a.status === "answered_correct") correctCount += 1;
    else if (a.status === "answered_wrong") wrongCount += 1;
    else {
      missedCount += 1;
      totalPenalty += Math.abs(a.scoreDelta);
    }
  }

  const now = new Date().toISOString();
  const currentAttemptNum = Math.max(1, existing?.attemptNumber || 1);
  const currentScore = Math.max(0, Math.round(rawScore * 100) / 100);
  const currentPenalty = Math.round(totalPenalty * 100) / 100;
  const completedQuiz = totalQuestions > 0 && attempts.length >= totalQuestions;

  const history: LessonAttemptSummary[] = [...(existing?.attemptHistory || [])];
  if (completedQuiz) {
    const summary: LessonAttemptSummary = {
      attemptNumber: currentAttemptNum,
      attendanceScore: currentScore,
      correctCount,
      wrongCount,
      missedCount,
      totalPenalty: currentPenalty,
      completedAt: now,
    };
    const hIdx = history.findIndex((h) => h.attemptNumber === currentAttemptNum);
    if (hIdx >= 0) history[hIdx] = summary;
    else history.push(summary);
  }

  // HIGHEST SCORE POLICY: Always record the highest score achieved across completed history + current attempt!
  const candidates = [
    ...history,
    {
      attendanceScore: currentScore,
      correctCount,
      wrongCount,
      missedCount,
      totalPenalty: currentPenalty,
    },
  ];
  const best = pickBestAttemptSummary(candidates)!;
  const status: LessonProgress["status"] =
    completedQuiz || history.length > 0 ? "completed" : "in_progress";

  return {
    id: existing?.id || generateId("prg"),
    studentId,
    lessonId,
    watchedSeconds: existing?.watchedSeconds || 0,
    viewedSlides: existing?.viewedSlides || [],
    completedContent: existing?.completedContent || completedQuiz,
    completedQuiz,
    attendanceScore: best.attendanceScore,
    maxScore: Math.round(maxScore * 100) / 100,
    correctCount: best.correctCount,
    wrongCount: best.wrongCount,
    missedCount: best.missedCount,
    totalPenalty: best.totalPenalty,
    attemptNumber: currentAttemptNum,
    attemptHistory: history,
    status,
    updatedAt: now,
  };
}
