import { randomInt, randomUUID } from "node:crypto";
import { DATABASE_CONNECTION_URL, db, generateId, getPgPool } from "@/lib/db";
import {
  getSessionFromCookies,
  encryptJson,
  decryptJson,
  decryptField,
} from "@/lib/security";
import { pushAttendanceToGoogleSheet } from "@/lib/google-sheet";
import { lessons } from "./cards";

type Card = { prompt: string; options: string[]; key: number; why: string };

interface CustomCardInput {
  prompt?: string;
  options?: string[];
  correctOptionIndex?: number;
  explanation?: string;
}

interface LeaderboardEntry {
  uid: string;
  code: string;
  name: string;
  className?: string;
  groupNumber?: number | null;
  kahootPts: number;
  correctCount: number;
  streak: number;
  lastDelta: number;
}

interface TeamLeaderboardEntry {
  groupNumber: number;
  label: string;
  memberCount: number;
  totalKahootPts: number;
  avgKahootPts: number;
  correctCount: number;
  totalAnswers: number;
  accuracyPct: number;
  leaderName: string | null;
}

interface CohortOption {
  name: string;
  label: string;
  memberClasses: string[];
  studentCount: number;
}

function normalizeClasses(raw: unknown, fallbackCohort: string): string[] {
  const arr = Array.isArray(raw)
    ? raw.map((x) => String(x || "").trim()).filter(Boolean)
    : [];
  if (arr.length > 0) return Array.from(new Set(arr));
  return fallbackCohort ? [fallbackCohort] : [];
}

function isClassAllowedInRoom(
  studentClass: string,
  roomCohort: string,
  allowedClasses: unknown
): boolean {
  const s = String(studentClass || "").trim().toLowerCase();
  if (!s) return false;
  if (s === String(roomCohort || "").trim().toLowerCase()) return true;
  const list = normalizeClasses(allowedClasses, roomCohort);
  return list.some((c) => c.toLowerCase() === s);
}

async function buildHostCohortMetadata(): Promise<{
  cohortOptions: CohortOption[];
  rawClasses: string[];
}> {
  const [allStudents, allConfigs, classrooms] = await Promise.all([
    db.listStudents(),
    db.listClassGroupConfigs(),
    db.listClassrooms(),
  ]);

  const rawClasses = Array.from(
    new Set([
      ...classrooms.map((c) => c.name),
      ...allStudents.map((s) => s.className),
    ].filter((c) => Boolean(c && c.trim() && c !== "all")))
  ).sort((a, b) => a.localeCompare(b, "vi"));

  const mergedSubs = new Set<string>();
  const cohortOptions: CohortOption[] = [];

  for (const cfg of allConfigs) {
    const members = (cfg.memberClasses || []).filter(Boolean);
    if (members.length > 1) {
      const lowers = new Set(members.map((m) => m.toLowerCase()));
      const cnt = allStudents.filter((s) => lowers.has(s.className.toLowerCase())).length;
      members.forEach((m) => mergedSubs.add(m.toLowerCase()));
      cohortOptions.push({
        name: cfg.className,
        label: `${cfg.className} (Gộp: ${members.join(" + ")})`,
        memberClasses: members,
        studentCount: cnt,
      });
    }
  }

  for (const cls of rawClasses) {
    if (mergedSubs.has(cls.toLowerCase())) continue;
    const cnt = allStudents.filter((s) => s.className.toLowerCase() === cls.toLowerCase()).length;
    cohortOptions.push({
      name: cls,
      label: cls,
      memberClasses: [cls],
      studentCount: cnt,
    });
  }

  return { cohortOptions, rawClasses };
}

function buildTeamLeaderboardFromRows(
  rows: Array<{
    uid: string;
    groupNumber: number | null;
    isGroupLeader?: boolean;
    name: string;
    kahootPts: number;
    correctCount: number;
    totalAnswers: number;
  }>
): TeamLeaderboardEntry[] {
  const byGroup = new Map<
    number,
    {
      members: Set<string>;
      totalKahootPts: number;
      correctCount: number;
      totalAnswers: number;
      leaderName: string | null;
    }
  >();

  for (const r of rows) {
    const g = r.groupNumber && r.groupNumber > 0 ? r.groupNumber : 0;
    const entry = byGroup.get(g) || {
      members: new Set<string>(),
      totalKahootPts: 0,
      correctCount: 0,
      totalAnswers: 0,
      leaderName: null,
    };
    entry.members.add(r.uid);
    entry.totalKahootPts += r.kahootPts;
    entry.correctCount += r.correctCount;
    entry.totalAnswers += r.totalAnswers;
    if (r.isGroupLeader && !entry.leaderName) {
      entry.leaderName = r.name;
    }
    byGroup.set(g, entry);
  }

  return Array.from(byGroup.entries())
    .map(([groupNumber, e]) => {
      const memberCount = Math.max(1, e.members.size);
      const avgKahootPts = Math.round(e.totalKahootPts / memberCount);
      const accuracyPct =
        e.totalAnswers > 0 ? Math.round((e.correctCount * 100) / e.totalAnswers) : 0;
      return {
        groupNumber,
        label: groupNumber > 0 ? `Tổ / Nhóm ${groupNumber}` : "Chưa vào tổ",
        memberCount,
        totalKahootPts: e.totalKahootPts,
        avgKahootPts,
        correctCount: e.correctCount,
        totalAnswers: e.totalAnswers,
        accuracyPct,
        leaderName: e.leaderName,
      };
    })
    .sort((a, b) => {
      // Keep "Chưa vào tổ" (groupNumber === 0) below numbered teams if tied
      if (a.groupNumber === 0 && b.groupNumber > 0 && a.avgKahootPts === b.avgKahootPts) return 1;
      if (b.groupNumber === 0 && a.groupNumber > 0 && a.avgKahootPts === b.avgKahootPts) return -1;
      return (
        b.avgKahootPts - a.avgKahootPts ||
        b.totalKahootPts - a.totalKahootPts ||
        b.accuracyPct - a.accuracyPct ||
        a.groupNumber - b.groupNumber
      );
    });
}

function shuffleCard(prompt: string, rawOptions: string[], correctIdx: number, why: string): Card {
  const opts = rawOptions.map((o) => String(o || "").trim()).filter(Boolean);
  const safeCorrectIdx = Math.max(0, Math.min(opts.length - 1, correctIdx));
  const correctText = opts[safeCorrectIdx];
  const indexed = opts.map((text, idx) => ({ text, isCorrect: idx === safeCorrectIdx }));
  for (let n = indexed.length - 1; n > 0; n--) {
    const j = randomInt(n + 1);
    [indexed[j], indexed[n]] = [indexed[n], indexed[j]];
  }
  const newKey = indexed.findIndex((x) => x.isCorrect);
  return {
    prompt: prompt.trim(),
    options: indexed.map((x) => x.text),
    key: newKey >= 0 ? newKey : Math.max(0, opts.indexOf(correctText)),
    why: why.trim(),
  };
}

function deckFromLesson(i: number): Card[] {
  return lessons[i].slice(2).map((line) => {
    const [prompt, ...options] = line.split("|");
    const why = options.pop()!;
    return shuffleCard(prompt, options, 0, why);
  });
}

function deckFromCustom(items: CustomCardInput[]): Card[] {
  const result: Card[] = [];
  for (const item of items.slice(0, 30)) {
    const prompt = String(item?.prompt || "").trim();
    const opts = Array.isArray(item?.options)
      ? item.options.map((o) => String(o || "").trim()).filter(Boolean).slice(0, 4)
      : [];
    if (!prompt || opts.length < 2) continue;
    const correctIdx = Number(item?.correctOptionIndex ?? 0);
    const why = String(item?.explanation || "").trim();
    result.push(shuffleCard(prompt, opts, Number.isInteger(correctIdx) ? correctIdx : 0, why));
  }
  return result;
}

function computeKahootPoints(
  isCorrect: boolean,
  msLeft: number,
  timeSec: number,
  newStreak: number,
  isDoubleNow: boolean
): number {
  if (!isCorrect) return 0;
  const totalMs = Math.max(1000, timeSec * 1000);
  const ratio = Math.max(0, Math.min(1, msLeft / totalMs));
  const base = 500 + Math.round(500 * ratio);
  const streakBonus = newStreak >= 2 ? Math.min(300, (newStreak - 1) * 100) : 0;
  return (base + streakBonus) * (isDoubleNow ? 2 : 1);
}

const schema = `
 CREATE TABLE IF NOT EXISTS law_rounds(
 id text primary key references classroom_games(id) on delete restrict,
 cohort text not null, term text not null, slot int not null, topic int not null,
 pin text unique not null, owner_id text not null, cards jsonb not null,
 cents int not null check(cents between 1 and 100),
 expires timestamptz not null default now()+interval '120 minutes',
 closed boolean not null default false, final boolean not null default false,
 unique(cohort,term,slot), unique(cohort,term,topic));
 ALTER TABLE law_rounds ADD COLUMN IF NOT EXISTS synced boolean NOT NULL DEFAULT false;
 ALTER TABLE law_rounds ADD COLUMN IF NOT EXISTS step int NOT NULL DEFAULT -1;
 ALTER TABLE law_rounds ADD COLUMN IF NOT EXISTS deadline timestamptz;
 ALTER TABLE law_rounds ADD COLUMN IF NOT EXISTS time_sec int NOT NULL DEFAULT 30;
 ALTER TABLE law_rounds ADD COLUMN IF NOT EXISTS double_last boolean NOT NULL DEFAULT true;
 ALTER TABLE law_rounds ADD COLUMN IF NOT EXISTS custom_title text;
 ALTER TABLE law_rounds ADD COLUMN IF NOT EXISTS allowed_classes jsonb NOT NULL DEFAULT '[]'::jsonb;
 ALTER TABLE law_rounds ADD COLUMN IF NOT EXISTS team_mode boolean NOT NULL DEFAULT false;
 CREATE TABLE IF NOT EXISTS law_seats(room text references law_rounds(id), learner text,primary key(room,learner));
 ALTER TABLE law_seats ENABLE ROW LEVEL SECURITY;
 CREATE TABLE IF NOT EXISTS law_answers(
 room text references law_rounds(id), learner text not null,
 ordinal int not null, choice int not null, earned int not null,
 recorded timestamptz default now(), primary key(room,learner,ordinal));
 ALTER TABLE law_answers ADD COLUMN IF NOT EXISTS kahoot_pts int NOT NULL DEFAULT 0;
 ALTER TABLE law_answers ADD COLUMN IF NOT EXISTS streak int NOT NULL DEFAULT 0;
 ALTER TABLE law_answers ADD COLUMN IF NOT EXISTS ms_left int NOT NULL DEFAULT 0;
 CREATE TABLE IF NOT EXISTS law_pin_limits(
 learner text primary key, since timestamptz not null, tries int not null);
 ALTER TABLE law_rounds ENABLE ROW LEVEL SECURITY;
 ALTER TABLE law_answers ENABLE ROW LEVEL SECURITY;
 ALTER TABLE law_pin_limits ENABLE ROW LEVEL SECURITY;`;

let ready: Promise<void> | undefined;
const reply = (body: unknown, status = 200) => Response.json(body, { status });
const fail = (error: string, status = 400) => reply({ error }, status);

async function awardKahootWinningTeam(
  cohortLabel: string,
  allowedClasses: string[],
  groupNumber: number,
  bonusPoints: number
) {
  const safeBonus = Math.max(0.1, Math.min(3, Number(bonusPoints || 0.5)));
  const allStudents = await db.listStudents();
  const allowedLowers = new Set(allowedClasses.map((c) => c.toLowerCase()));
  const members = allStudents.filter(
    (s) =>
      allowedLowers.has(s.className.toLowerCase()) &&
      s.groupNumber === groupNumber
  );
  if (members.length === 0) {
    return { ok: false, error: `Không tìm thấy sinh viên nào thuộc Tổ / Nhóm ${groupNumber} trong lớp ${cohortLabel}.` };
  }

  const gameId = "game_builtin_kahoot_team";
  let builtinGame = await db.getGameById(gameId);
  if (!builtinGame) {
    const now = new Date().toISOString();
    builtinGame = await db.createGame({
      id: gameId,
      pinCode: "KHTEAM",
      title: "Thưởng Tổ Vô Địch — Đấu Trường Kahoot CTUMP",
      description: "Điểm thưởng cộng thêm cho toàn bộ thành viên Tổ/Nhóm chiến thắng Đấu Trường Kahoot.",
      mode: "live_quiz",
      targetClass: "all",
      status: "active",
      bonusPoints: 1.0,
      timePerQuestionSeconds: 30,
      questions: [],
      pickedStudentIds: [],
      createdBy: "usr_lecturer_01",
      createdAt: now,
      updatedAt: now,
    });
  }

  for (const st of members) {
    await db.upsertGameSubmission({
      id: generateId("gsub"),
      gameId,
      studentId: st.id,
      studentCode: st.studentCode,
      studentName: st.fullName,
      className: st.className,
      score: 100,
      correctCount: 1,
      totalQuestions: 1,
      bonusPointsAwarded: safeBonus,
      source: "lecturer_award",
      submittedAt: new Date().toISOString(),
    });
  }

  const settings = await db.getSettings();
  let sheetSynced = false;
  if (settings.googleSheetAutoSync && settings.googleSheetWebhookUrl) {
    try {
      await pushAttendanceToGoogleSheet();
      sheetSynced = true;
    } catch {
      // non-blocking
    }
  }

  return {
    ok: true,
    awardedCount: members.length,
    sheetSynced,
    message: `Đã cộng thưởng +${safeBonus}đ chuyên cần cho toàn bộ ${members.length} thành viên Tổ / Nhóm ${groupNumber} (${cohortLabel})!${sheetSynced ? " (Đã tự đồng bộ Google Sheet)" : ""}`,
  };
}

// =========================================================================
// Lightweight in-memory fallback ONLY for local dev/testing without Postgres
// =========================================================================
interface LocalRoom {
  id: string;
  cohort: string;
  allowedClasses: string[];
  teamMode: boolean;
  term: string;
  slot: number;
  topic: number;
  title: string;
  pin: string;
  ownerId: string;
  cards: Card[];
  cents: number;
  timeSec: number;
  doubleLast: boolean;
  synced: boolean;
  step: number;
  deadlineMs: number;
  expiresMs: number;
  closed: boolean;
  final: boolean;
  seats: Map<
    string,
    { code: string; name: string; className: string; groupNumber: number | null; isGroupLeader: boolean }
  >;
  answers: Array<{
    learner: string;
    code: string;
    name: string;
    className: string;
    groupNumber: number | null;
    isGroupLeader: boolean;
    ordinal: number;
    choice: number;
    earned: number;
    kahootPts: number;
    streak: number;
    msLeft: number;
    savedAt: string;
  }>;
}

const localStoreKey = "__ctump_local_law_rooms__";
function getLocalRooms(): Map<string, LocalRoom> {
  const g = globalThis as unknown as Record<string, Map<string, LocalRoom> | undefined>;
  if (!g[localStoreKey]) g[localStoreKey] = new Map<string, LocalRoom>();
  return g[localStoreKey]!;
}

function buildLocalLeaderboard(room: LocalRoom, currentOrdinal: number): LeaderboardEntry[] {
  const byUser = new Map<string, LeaderboardEntry>();
  for (const [uid, info] of room.seats.entries()) {
    byUser.set(uid, {
      uid,
      code: info.code,
      name: info.name,
      className: info.className,
      groupNumber: info.groupNumber,
      kahootPts: 0,
      correctCount: 0,
      streak: 0,
      lastDelta: 0,
    });
  }
  const sorted = [...room.answers].sort((a, b) => a.ordinal - b.ordinal);
  for (const a of sorted) {
    const entry = byUser.get(a.learner) || {
      uid: a.learner,
      code: a.code,
      name: a.name,
      className: a.className,
      groupNumber: a.groupNumber,
      kahootPts: 0,
      correctCount: 0,
      streak: 0,
      lastDelta: 0,
    };
    entry.kahootPts += a.kahootPts;
    if (a.earned > 0) entry.correctCount += 1;
    entry.streak = a.streak;
    if (a.ordinal === currentOrdinal) entry.lastDelta = a.kahootPts;
    byUser.set(a.learner, entry);
  }
  return Array.from(byUser.values()).sort(
    (a, b) => b.kahootPts - a.kahootPts || b.correctCount - a.correctCount
  );
}

function buildLocalTeamLeaderboard(room: LocalRoom): TeamLeaderboardEntry[] {
  const byUser = new Map<
    string,
    {
      uid: string;
      groupNumber: number | null;
      isGroupLeader: boolean;
      name: string;
      kahootPts: number;
      correctCount: number;
      totalAnswers: number;
    }
  >();
  for (const [uid, info] of room.seats.entries()) {
    byUser.set(uid, {
      uid,
      groupNumber: info.groupNumber,
      isGroupLeader: info.isGroupLeader,
      name: info.name,
      kahootPts: 0,
      correctCount: 0,
      totalAnswers: 0,
    });
  }
  for (const a of room.answers) {
    const cur = byUser.get(a.learner) || {
      uid: a.learner,
      groupNumber: a.groupNumber,
      isGroupLeader: a.isGroupLeader,
      name: a.name,
      kahootPts: 0,
      correctCount: 0,
      totalAnswers: 0,
    };
    cur.kahootPts += a.kahootPts;
    cur.totalAnswers += 1;
    if (a.earned > 0) cur.correctCount += 1;
    byUser.set(a.learner, cur);
  }
  return buildTeamLeaderboardFromRows(Array.from(byUser.values()));
}

async function handleLocalFallback(
  u: {
    id: string;
    role: string;
    className: string;
    studentCode: string;
    fullName: string;
    groupNumber?: number | null;
    isGroupLeader?: boolean;
  },
  body: Record<string, unknown>
): Promise<Response> {
  const teacher = u.role === "lecturer";
  const rooms = getLocalRooms();
  const action = String(body.action || "");
  const cohort = typeof body.cohort === "string" ? body.cohort.trim() : "";
  const term = typeof body.term === "string" ? body.term.trim() : "";
  const slot = Number(body.slot);
  const topic = Number(body.topic);
  const cents = Number(body.cents);
  const timeSecInput = Number(body.timeSec);
  const doubleLastInput = body.doubleLast !== false;
  const synced = body.synced === true;
  const teamModeInput = body.teamMode === true;
  const rawSelectedClasses = Array.isArray(body.selectedClasses)
    ? body.selectedClasses.map((x) => String(x || "").trim()).filter(Boolean)
    : [];
  const id = String(body.id || "");
  const pin = String(body.pin || "");
  const index = Number(body.index);
  const choice = Number(body.choice);

  if (action === "report") {
    const now = Date.now();
    const list = Array.from(rooms.values())
      .filter((r) =>
        teacher ? r.ownerId === u.id : isClassAllowedInRoom(u.className, r.cohort, r.allowedClasses)
      )
      .map((r) => {
        const closed = r.closed || r.expiresMs <= now;
        const myAns = r.answers.filter((a) => a.learner === u.id);
        const myEarned = myAns.reduce((s, a) => s + a.earned, 0) / 100;
        const distinctLearners = new Set(r.answers.map((a) => a.learner)).size;
        return {
          id: r.id,
          term: r.term,
          slot: r.slot,
          cohort: r.cohort,
          allowedClasses: r.allowedClasses,
          teamMode: r.teamMode,
          topic: r.topic,
          synced: r.synced,
          final: r.final,
          cents: r.cents,
          timeSec: r.timeSec,
          doubleLast: r.doubleLast,
          title: r.title,
          expires: new Date(r.expiresMs).toISOString(),
          closed,
          pin: teacher && !closed ? r.pin : undefined,
          participants: teacher ? Math.max(distinctLearners, r.seats.size) : myAns.length ? 1 : 0,
          points: teacher ? r.answers.reduce((s, a) => s + a.earned, 0) / 100 : myEarned,
        };
      });

    const activeCohortRooms = !teacher
      ? Array.from(rooms.values())
          .filter(
            (r) =>
              isClassAllowedInRoom(u.className, r.cohort, r.allowedClasses) &&
              !r.closed &&
              r.expiresMs > now
          )
          .map((r) => ({
            slot: r.slot,
            title: r.title,
            synced: r.synced,
            teamMode: r.teamMode,
            cohort: r.cohort,
            expires: new Date(r.expiresMs).toISOString(),
          }))
      : [];

    const totalsMap = new Map<
      string,
      { uid: string; name: string; code: string; points: number; sessions: number; cohort: string; term: string }
    >();
    if (teacher) {
      for (const r of rooms.values()) {
        if (r.ownerId !== u.id) continue;
        const perStudent = new Map<string, { code: string; name: string; earned: number }>();
        for (const a of r.answers) {
          const cur = perStudent.get(a.learner) || { code: a.code, name: a.name, earned: 0 };
          cur.earned += a.earned;
          perStudent.set(a.learner, cur);
        }
        for (const [uid, st] of perStudent.entries()) {
          const k = `${r.term}|${r.cohort}|${uid}`;
          const cur = totalsMap.get(k) || {
            uid,
            name: st.name,
            code: st.code,
            points: 0,
            sessions: 0,
            cohort: r.cohort,
            term: r.term,
          };
          cur.points += st.earned / 100;
          cur.sessions += 1;
          totalsMap.set(k, cur);
        }
      }
    }

    const hostMeta = teacher ? await buildHostCohortMetadata() : null;

    return reply({
      rooms: list,
      totals: Array.from(totalsMap.values()).sort((a, b) => b.points - a.points),
      topics: teacher ? lessons.map(([name, unit]) => `${name} · ${unit}`) : [],
      topicCounts: teacher ? lessons.map((l) => Math.max(1, l.length - 2)) : [],
      ...(hostMeta ? { cohortOptions: hostMeta.cohortOptions, rawClasses: hostMeta.rawClasses } : {}),
      myGroupNumber: !teacher ? (u.groupNumber ?? null) : undefined,
      activeCohortRooms,
    });
  }

  if (action === "award_team" && teacher) {
    const room = rooms.get(id);
    if (!room || room.ownerId !== u.id) return fail("Không tìm thấy phòng.", 404);
    const groupNumber = Number(body.groupNumber);
    const bonusPoints = Number(body.bonusPoints || 0.5);
    if (!Number.isInteger(groupNumber) || groupNumber < 1) {
      return fail("Chọn Tổ / Nhóm hợp lệ để cộng thưởng.");
    }
    const res = await awardKahootWinningTeam(room.cohort, room.allowedClasses, groupNumber, bonusPoints);
    if (!res.ok) return fail(res.error || "Không thể cộng thưởng tổ.", 400);
    return reply(res);
  }

  if (action === "export" && teacher) {
    const detail: Array<Record<string, unknown>> = [];
    for (const r of rooms.values()) {
      if (r.ownerId !== u.id || r.cohort !== cohort || r.term !== term) continue;
      const byStudent = new Map<string, typeof r.answers>();
      for (const a of r.answers) {
        const arr = byStudent.get(a.learner) || [];
        arr.push(a);
        byStudent.set(a.learner, arr);
      }
      for (const arr of byStudent.values()) {
        const earned = arr.reduce((s, a) => s + a.earned, 0);
        detail.push({
          term: r.term,
          cohort: r.cohort,
          slot: r.slot,
          title: r.title,
          code: arr[0].code,
          name: arr[0].name,
          correct: earned / r.cents,
          total: r.cards.length,
          points: earned / 100,
          saved: arr[arr.length - 1].savedAt,
        });
      }
    }
    return reply({ detail });
  }

  if (teacher && ["screen", "advance", "reveal"].includes(action)) {
    const room = rooms.get(id);
    if (!room || room.ownerId !== u.id || !room.synced || room.closed || room.expiresMs <= Date.now()) {
      return fail("Phòng đã đóng.", 409);
    }
    if (action !== "screen") {
      if (index !== room.step) return fail("Màn hình đã đổi câu.", 409);
      if (action === "advance") {
        if (room.step + 1 >= room.cards.length || room.deadlineMs > Date.now()) {
          return fail("Hãy kết thúc câu đang mở.");
        }
        room.step += 1;
        room.deadlineMs = Date.now() + room.timeSec * 1000;
      } else {
        if (room.step >= 0) room.deadlineMs = Date.now();
      }
      return reply({ ok: true });
    }
    const a = room.cards[room.step];
    const stepAnswers = room.answers.filter((x) => x.ordinal === room.step);
    const left = room.step < 0 ? 0 : Math.max(0, Math.ceil((room.deadlineMs - Date.now()) / 1000));
    const counts = a ? a.options.map((_, i) => stepAnswers.filter((x) => x.choice === i).length) : [];
    const totalAns = stepAnswers.length;
    const isDoubleNow = room.doubleLast && room.step === room.cards.length - 1 && room.cards.length > 1;
    const leaderboard = buildLocalLeaderboard(room, room.step);
    const teamLeaderboard = buildLocalTeamLeaderboard(room);
    const results =
      a && !left
        ? {
            key: a.key,
            why: a.why,
            counts,
            percents: counts.map((c) => (totalAns > 0 ? Math.round((c * 100) / totalAns) : 0)),
            correctCount: counts[a.key] || 0,
            totalAnswers: totalAns,
          }
        : null;
    return reply({
      index: room.step,
      total: room.cards.length,
      seats: room.seats.size,
      roster: Array.from(room.seats.values()).slice(0, 60),
      left,
      timeSec: room.timeSec,
      doubleLast: room.doubleLast,
      isDoubleNow,
      teamMode: room.teamMode,
      allowedClasses: room.allowedClasses,
      results,
      leaderboard: results ? leaderboard.slice(0, 10) : [],
      teamLeaderboard: results || room.teamMode ? teamLeaderboard : [],
      answers: totalAns,
      prompt: a?.prompt,
      options: a?.options,
      serverNow: Date.now(),
    });
  }

  if (teacher) {
    if (!cohort || cohort.length > 160 || !/^\d{4}-[123]$/.test(term)) {
      return fail("Chọn lớp và học kỳ.");
    }
    if (!["open", "close", "finish"].includes(action)) return fail("Thao tác không hợp lệ.");
    const groupRooms = Array.from(rooms.values()).filter((r) => r.cohort === cohort && r.term === term);
    if (groupRooms.some((r) => r.ownerId !== u.id || r.final)) {
      return fail("Lớp đã chốt hoặc do giảng viên khác quản lý.", 403);
    }
    if (action === "open") {
      const isCustom = topic === -1;
      const storedTopic = isCustom ? -slot : topic;
      if (!Number.isInteger(slot) || slot < 1 || slot > 99 || !Number.isInteger(cents) || cents < 1 || cents > 100) {
        return fail("Kiểm tra buổi, bài và điểm.");
      }
      if (!isCustom && (!Number.isInteger(topic) || !lessons[topic])) {
        return fail("Chủ đề bài học không hợp lệ.");
      }
      if (
        groupRooms.some(
          (r) =>
            (!r.closed && r.expiresMs > Date.now()) ||
            r.slot === slot ||
            (!isCustom && r.topic === storedTopic)
        )
      ) {
        return fail("Đóng phòng đang mở và chọn buổi cùng trò chơi chưa sử dụng.");
      }
      const resolvedCohort = await db.resolveGroupCohort(cohort);
      const allowedClasses =
        rawSelectedClasses.length > 0
          ? Array.from(new Set(rawSelectedClasses))
          : resolvedCohort.memberClasses.length > 0
            ? resolvedCohort.memberClasses
            : [cohort];
      const cards = isCustom
        ? deckFromCustom((body.customCards as CustomCardInput[]) || [])
        : deckFromLesson(topic);
      if (cards.length === 0) {
        return fail("Vui lòng tải lên ít nhất 1 câu hỏi hợp lệ.");
      }
      const customTitle = String(body.customTitle || "").trim().slice(0, 120);
      const title = isCustom ? customTitle || `Đấu trường Kahoot Buổi ${slot}` : lessons[topic][0];
      const defaultSec = !isCustom && topic === 10 ? 75 : 30;
      const timeSec =
        Number.isInteger(timeSecInput) && timeSecInput >= 10 && timeSecInput <= 90
          ? timeSecInput
          : defaultSec;
      const roomId = "law-" + randomUUID();
      const code = String(randomInt(10000000, 100000000));
      rooms.set(roomId, {
        id: roomId,
        cohort,
        allowedClasses,
        teamMode: teamModeInput,
        term,
        slot,
        topic: storedTopic,
        title,
        pin: code,
        ownerId: u.id,
        cards,
        cents,
        timeSec,
        doubleLast: doubleLastInput,
        synced,
        step: -1,
        deadlineMs: 0,
        expiresMs: Date.now() + 120 * 60 * 1000,
        closed: false,
        final: false,
        seats: new Map(),
        answers: [],
      });
    } else if (action === "close") {
      const r = rooms.get(id);
      if (r && r.ownerId === u.id) r.closed = true;
    } else {
      if (!groupRooms.length || groupRooms.some((r) => !r.closed && r.expiresMs > Date.now())) {
        return fail("Hãy đóng phòng trước khi chốt điểm.");
      }
      for (const r of groupRooms) {
        r.final = true;
        r.closed = true;
      }
    }
    return reply({ ok: true });
  }

  // Student actions (join / answer / pulse)
  if (!["join", "answer", "pulse"].includes(action) || !/^\d{8}$/.test(pin)) {
    return fail("Mã phòng gồm 8 chữ số.");
  }
  const room = Array.from(rooms.values()).find(
    (r) =>
      r.pin === pin &&
      isClassAllowedInRoom(u.className, r.cohort, r.allowedClasses) &&
      !r.closed &&
      !r.final &&
      r.expiresMs > Date.now() &&
      (action !== "pulse" || r.id === id)
  );
  if (!room) {
    return fail(
      action === "pulse" ? "Phòng đã kết thúc." : "Mã không đúng, phòng đã đóng hoặc khác lớp.",
      action === "pulse" ? 410 : 403
    );
  }

  const past = room.answers.filter((a) => a.learner === u.id).sort((a, b) => a.ordinal - b.ordinal);
  let n = past.length;
  let earned = past.reduce((s, r) => s + r.earned, 0);

  if (room.synced) {
    if (action === "join") {
      room.seats.set(u.id, {
        code: u.studentCode,
        name: u.fullName,
        className: u.className,
        groupNumber: u.groupNumber ?? null,
        isGroupLeader: Boolean(u.isGroupLeader),
      });
    }
    n = room.step;
    if (action === "answer" && (room.deadlineMs <= Date.now() || past.some((r) => r.ordinal === n))) {
      return fail("Hết giờ hoặc đã ghi câu trả lời.", 409);
    }
  }

  if (action === "answer") {
    if (index !== n || !room.cards[n] || !Number.isInteger(choice) || choice < 0 || choice >= room.cards[n].options.length) {
      return fail("Lượt đã thay đổi. Vào lại bằng mã phòng để tiếp tục.", 409);
    }
    const isCorrect = choice === room.cards[n].key;
    const delta = isCorrect ? room.cents : 0;
    const msLeft = room.synced ? Math.max(0, room.deadlineMs - Date.now()) : room.timeSec * 500;
    const prevStreak = past.length > 0 ? past[past.length - 1].streak : 0;
    const newStreak = isCorrect ? prevStreak + 1 : 0;
    const isDoubleNow = room.doubleLast && n === room.cards.length - 1 && room.cards.length > 1;
    const kahootPts = computeKahootPoints(isCorrect, msLeft, room.timeSec, newStreak, isDoubleNow);
    room.answers.push({
      learner: u.id,
      code: u.studentCode,
      name: u.fullName,
      className: u.className,
      groupNumber: u.groupNumber ?? null,
      isGroupLeader: Boolean(u.isGroupLeader),
      ordinal: n,
      choice,
      earned: delta,
      kahootPts,
      streak: newStreak,
      msLeft,
      savedAt: new Date().toISOString(),
    });
    earned += delta;
    n += 1;
  }

  if (room.synced) {
    const k = room.step;
    const a = room.cards[k];
    const left = k < 0 ? 0 : Math.max(0, Math.ceil((room.deadlineMs - Date.now()) / 1000));
    const myCur = room.answers.find((r) => r.learner === u.id && r.ordinal === k);
    const selected = myCur?.choice;
    const stepAnswers = room.answers.filter((r) => r.ordinal === k);
    const counts = a ? a.options.map((_, i) => stepAnswers.filter((x) => x.choice === i).length) : [];
    const lb = buildLocalLeaderboard(room, k);
    const myRankIdx = lb.findIndex((x) => x.uid === u.id);
    const myLb = myRankIdx >= 0 ? lb[myRankIdx] : null;
    const teamLb = room.teamMode ? buildLocalTeamLeaderboard(room) : [];
    const myGrp = u.groupNumber ?? 0;
    const myTeamIdx = room.teamMode ? teamLb.findIndex((t) => t.groupNumber === myGrp) : -1;
    const myTeam = myTeamIdx >= 0 ? teamLb[myTeamIdx] : null;
    const isDoubleNow = room.doubleLast && k === room.cards.length - 1 && room.cards.length > 1;

    return reply({
      synced: true,
      id: room.id,
      title: room.title,
      cohort: room.cohort,
      teamMode: room.teamMode,
      myGroupNumber: u.groupNumber ?? null,
      myTeamRank: myTeamIdx >= 0 ? myTeamIdx + 1 : null,
      totalTeams: teamLb.length,
      myTeamAvgPts: myTeam?.avgKahootPts ?? 0,
      topic: room.topic,
      index: k,
      total: room.cards.length,
      points: earned / 100,
      timeSec: room.timeSec,
      doubleLast: room.doubleLast,
      isDoubleNow,
      kahootTotal: myLb?.kahootPts ?? 0,
      streak: myLb?.streak ?? 0,
      rank: myRankIdx >= 0 ? myRankIdx + 1 : null,
      totalPlayers: lb.length,
      left,
      selected,
      question: a ? { prompt: a.prompt, options: a.options } : null,
      feedback:
        a && !left
          ? {
              correct: selected === a.key,
              why: a.why,
              answer: a.options[a.key],
              key: a.key,
              counts,
              totalAnswers: stepAnswers.length,
              kahootDelta: myCur?.kahootPts ?? 0,
              streak: myLb?.streak ?? 0,
              rank: myRankIdx >= 0 ? myRankIdx + 1 : null,
              totalPlayers: lb.length,
              myTeamRank: myTeamIdx >= 0 ? myTeamIdx + 1 : null,
              totalTeams: teamLb.length,
            }
          : null,
    });
  }

  const q = room.cards[n];
  const prev = room.cards[n - 1];
  const prevChoice = action === "answer" ? choice : past[n - 1]?.choice;
  return reply({
    title: room.title,
    cohort: room.cohort,
    teamMode: room.teamMode,
    myGroupNumber: u.groupNumber ?? null,
    topic: room.topic,
    index: n,
    total: room.cards.length,
    points: earned / 100,
    question: q ? { prompt: q.prompt, options: q.options } : null,
    feedback: prev
      ? { correct: prev.key === prevChoice, why: prev.why, answer: prev.options[prev.key] }
      : null,
  });
}

// =========================================================================
// Production PostgreSQL Handler (Supabase Transaction Pooler :6543)
// =========================================================================
export async function POST(req: Request) {
  try {
    if (!req.headers.get("content-type")?.startsWith("application/json")) {
      return fail("Dữ liệu không hợp lệ.");
    }
    const auth = await getSessionFromCookies();
    const u = auth && (await db.findUserById(auth.userId));
    if (!u || u.mustChangePassword || u.role !== auth?.role) {
      return fail("Hãy đăng nhập lại.", 403);
    }
    const teacher = u.role === "lecturer";
    const maxBytes = teacher ? 128 * 1024 : 2048;
    if (Number(req.headers.get("content-length")) > maxBytes) {
      return fail("Dữ liệu vượt quá kích thước cho phép.");
    }

    const body = (await req.json()) as Record<string, unknown>;

    if (!DATABASE_CONNECTION_URL) {
      return handleLocalFallback(u, body);
    }

    const {
      synced,
      teamMode: rawTeamMode,
      selectedClasses: rawSelectedClasses,
      action,
      cohort,
      term,
      slot,
      topic,
      cents,
      timeSec: rawTimeSec,
      doubleLast: rawDoubleLast,
      customTitle: rawCustomTitle,
      customCards: rawCustomCards,
      id,
      pin,
      index,
      choice,
      groupNumber: rawGroupNumber,
      bonusPoints: rawBonusPoints,
    } = body as {
      synced?: boolean;
      teamMode?: boolean;
      selectedClasses?: string[];
      action: string;
      cohort?: string;
      term?: string;
      slot?: number;
      topic?: number;
      cents?: number;
      timeSec?: number;
      doubleLast?: boolean;
      customTitle?: string;
      customCards?: CustomCardInput[];
      id?: string;
      pin?: string;
      index?: number;
      choice?: number;
      groupNumber?: number;
      bonusPoints?: number;
    };

    const pool = getPgPool();
    ready ??= (async () => {
      // Lock-free fast check first: avoid running ALTER TABLE DDL locks on every serverless cold start!
      const chk = await pool.query(
        `SELECT 1 FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'law_rounds' AND column_name = 'team_mode'
         LIMIT 1`
      );
      if (chk.rowCount && chk.rowCount > 0) return;

      const p = await pool.connect();
      try {
        await p.query("BEGIN");
        await p.query("SELECT pg_advisory_xact_lock(512806)");
        await p.query(schema);
        await p.query("COMMIT");
      } catch (e) {
        await p.query("ROLLBACK");
        throw e;
      } finally {
        p.release();
      }
    })().catch((e) => {
      ready = undefined;
      throw e;
    });
    await ready;

    if (action === "award_team" && teacher) {
      const rRow = (
        await pool.query(
          "SELECT cohort, allowed_classes FROM law_rounds WHERE id=$1 AND owner_id=$2 LIMIT 1",
          [id, u.id]
        )
      ).rows[0];
      if (!rRow) return fail("Không tìm thấy phòng Đấu trường.", 404);
      const groupNum = Number(rawGroupNumber);
      if (!Number.isInteger(groupNum) || groupNum < 1) {
        return fail("Vui lòng chọn Tổ / Nhóm hợp lệ.");
      }
      const allowed = normalizeClasses(rRow.allowed_classes, rRow.cohort);
      const res = await awardKahootWinningTeam(
        String(rRow.cohort),
        allowed,
        groupNum,
        Number(rawBonusPoints || 0.5)
      );
      if (!res.ok) return fail(res.error || "Không thể cộng thưởng tổ.", 400);
      return reply(res);
    }

    if (action === "export" && teacher) {
      const detail = (
        await pool.query(
          `SELECT r.term,r.cohort,r.slot,g.title,s.student_code AS code,s.student_name AS name,
           s.correct_count AS correct,s.total_questions AS total,s.bonus_points_awarded AS points,s.submitted_at AS saved
           FROM law_rounds r JOIN classroom_games g ON g.id=r.id JOIN game_submissions s ON s.game_id=r.id
           WHERE r.owner_id=$1 AND r.cohort=$2 AND r.term=$3 ORDER BY s.student_code,r.slot`,
          [u.id, cohort, term]
        )
      ).rows;
      return reply({ detail });
    }

    if (action === "report") {
      const rooms = (
        await pool.query(
          `SELECT r.id,r.term,r.slot,r.cohort,r.allowed_classes AS "allowedClasses",r.team_mode AS "teamMode",
           r.topic,r.synced,r.final,r.cents,r.time_sec AS "timeSec",r.double_last AS "doubleLast",
           g.title,r.expires,
           (r.closed OR r.expires<=now()) AS closed,CASE WHEN $1 AND NOT r.closed AND r.expires>now() THEN r.pin END AS pin,
           count(s.id)::int AS participants,coalesce(sum(s.bonus_points_awarded),0)::float AS points
           FROM law_rounds r JOIN classroom_games g ON g.id=r.id
           LEFT JOIN game_submissions s ON s.game_id=r.id AND ($1 OR s.student_id=$2)
           WHERE ($1 AND r.owner_id=$2)
              OR (NOT $1 AND (
                    LOWER(r.cohort) = LOWER($3)
                    OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(COALESCE(r.allowed_classes, '[]'::jsonb)) elem WHERE LOWER(elem) = LOWER($3))
                  ) AND (s.id IS NOT NULL OR r.final))
           GROUP BY r.id,g.title ORDER BY r.term DESC,r.cohort,r.slot`,
          [teacher, u.id, u.className]
        )
      ).rows;

      const totals = teacher
        ? (
            await pool.query(
              `SELECT r.term,r.cohort,s.student_id as uid,s.student_code as code,s.student_name as name,
               sum(s.bonus_points_awarded)::float AS points,count(*)::int AS sessions
               FROM law_rounds r JOIN game_submissions s ON s.game_id=r.id WHERE r.owner_id=$1
               GROUP BY r.term,r.cohort,s.student_id,s.student_code,s.student_name ORDER BY points DESC`,
              [u.id]
            )
          ).rows
        : [];

      const activeCohortRooms = !teacher
        ? (
            await pool.query(
              `SELECT r.slot, g.title, r.synced, r.team_mode AS "teamMode", r.cohort, r.expires
               FROM law_rounds r JOIN classroom_games g ON g.id=r.id
               WHERE (
                 LOWER(r.cohort) = LOWER($1)
                 OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(COALESCE(r.allowed_classes, '[]'::jsonb)) elem WHERE LOWER(elem) = LOWER($1))
               ) AND NOT r.closed AND NOT r.final AND r.expires>now()
               ORDER BY r.slot DESC LIMIT 3`,
              [u.className]
            )
          ).rows
        : [];

      const hostMeta = teacher ? await buildHostCohortMetadata() : null;

      return reply({
        rooms: rooms.map((r) => ({
          ...r,
          allowedClasses: normalizeClasses(r.allowedClasses, r.cohort),
        })),
        totals,
        topics: teacher ? lessons.map(([name, unit]) => `${name} · ${unit}`) : [],
        topicCounts: teacher ? lessons.map((l) => Math.max(1, l.length - 2)) : [],
        ...(hostMeta ? { cohortOptions: hostMeta.cohortOptions, rawClasses: hostMeta.rawClasses } : {}),
        myGroupNumber: !teacher ? (u.groupNumber ?? null) : undefined,
        activeCohortRooms,
      });
    }

    if (teacher && ["screen", "advance", "reveal"].includes(action)) {
      const p = await pool.connect();
      try {
        await p.query("BEGIN");
        const room = (
          await p.query(
            "SELECT * FROM law_rounds WHERE id=$1 AND owner_id=$2 AND synced AND NOT closed AND expires>now() FOR UPDATE",
            [id, u.id]
          )
        ).rows[0];
        if (!room) return fail("Phòng đã đóng.", 409);
        const cards = decryptJson<Card[]>(room.cards, []);
        const roomTimeSec = Number(room.time_sec || (room.topic === 10 ? 75 : 30));
        const roomDoubleLast = room.double_last !== false;
        const roomTeamMode = Boolean(room.team_mode);
        const allowedClasses = normalizeClasses(room.allowed_classes, room.cohort);

        if (action !== "screen") {
          if (index !== room.step) return fail("Màn hình đã đổi câu.", 409);
          if (action === "advance") {
            if (room.step + 1 >= cards.length || Number(room.deadline) > Date.now()) {
              return fail("Hãy kết thúc câu đang mở.");
            }
            await p.query(
              "UPDATE law_rounds SET step=step+1,deadline=clock_timestamp()+($2::int*interval '1 second') WHERE id=$1",
              [id, roomTimeSec]
            );
          } else {
            await p.query("UPDATE law_rounds SET deadline=clock_timestamp() WHERE id=$1 AND step>=0", [id]);
          }
          await p.query("COMMIT");
          return reply({ ok: true });
        }

        const a = cards[room.step];
        const countsRows = (
          await p.query(
            "SELECT choice,count(*)::int AS n FROM law_answers WHERE room=$1 AND ordinal=$2 GROUP BY choice",
            [id, room.step]
          )
        ).rows;
        const rosterRows = (
          await p.query(
            `SELECT t.learner AS uid, u.student_code AS code, u.full_name AS name,
             u.class_name AS "className", u.group_number AS "groupNumber", u.is_group_leader AS "isGroupLeader"
             FROM law_seats t JOIN users u ON u.id = t.learner
             WHERE t.room=$1 ORDER BY u.group_number NULLS LAST, u.student_code ASC LIMIT 120`,
            [id]
          )
        ).rows;
        const seatsCount = (
          await p.query("SELECT count(*)::int AS n FROM law_seats WHERE room=$1", [id])
        ).rows[0].n;
        const left =
          room.step < 0 ? 0 : Math.max(0, Math.ceil((Number(room.deadline) - Date.now()) / 1000));
        const counts = a ? a.options.map((_, i) => countsRows.find((r) => r.choice === i)?.n || 0) : [];
        const totalAnswers = countsRows.reduce((t, r) => t + r.n, 0);
        const isDoubleNow = roomDoubleLast && room.step === cards.length - 1 && cards.length > 1;

        const results =
          a && !left
            ? {
                key: a.key,
                why: a.why,
                counts,
                percents: counts.map((c) => (totalAnswers > 0 ? Math.round((c * 100) / totalAnswers) : 0)),
                correctCount: counts[a.key] || 0,
                totalAnswers,
              }
            : null;

        let leaderboard: LeaderboardEntry[] = [];
        let teamLeaderboard: TeamLeaderboardEntry[] = [];
        if (results || roomTeamMode) {
          const allLbRows = (
            await p.query(
              `SELECT a.learner AS uid, u.student_code AS code, u.full_name AS name,
               u.class_name AS "className", u.group_number AS "groupNumber", u.is_group_leader AS "isGroupLeader",
               coalesce(sum(a.kahoot_pts),0)::int AS "kahootPts",
               count(*) FILTER (WHERE a.earned > 0)::int AS "correctCount",
               count(*)::int AS "totalAnswers",
               coalesce(max(CASE WHEN a.ordinal = $2 THEN a.kahoot_pts ELSE 0 END), 0)::int AS "lastDelta",
               coalesce((SELECT la.streak FROM law_answers la WHERE la.room=$1 AND la.learner=a.learner ORDER BY la.ordinal DESC LIMIT 1), 0)::int AS streak
               FROM law_answers a JOIN users u ON u.id = a.learner
               WHERE a.room=$1
               GROUP BY a.learner, u.student_code, u.full_name, u.class_name, u.group_number, u.is_group_leader
               ORDER BY "kahootPts" DESC, "correctCount" DESC`,
              [id, room.step]
            )
          ).rows;

          const decodedRows = allLbRows.map((r) => ({
            uid: String(r.uid),
            code: String(r.code || ""),
            name: decryptField(String(r.name || "")),
            className: String(r.className || ""),
            groupNumber: r.groupNumber === null || r.groupNumber === undefined ? null : Number(r.groupNumber),
            isGroupLeader: Boolean(r.isGroupLeader),
            kahootPts: Number(r.kahootPts || 0),
            correctCount: Number(r.correctCount || 0),
            totalAnswers: Number(r.totalAnswers || 0),
            streak: Number(r.streak || 0),
            lastDelta: Number(r.lastDelta || 0),
          }));

          if (results) {
            leaderboard = decodedRows.slice(0, 10);
          }

          if (roomTeamMode) {
            // Include seated players who haven't answered yet so teams appear in lobby/board immediately
            const seenUids = new Set(decodedRows.map((x) => x.uid));
            const combinedForTeams = [
              ...decodedRows,
              ...rosterRows
                .filter((r) => !seenUids.has(String(r.uid)))
                .map((r) => ({
                  uid: String(r.uid),
                  groupNumber: r.groupNumber === null || r.groupNumber === undefined ? null : Number(r.groupNumber),
                  isGroupLeader: Boolean(r.isGroupLeader),
                  name: decryptField(String(r.name || "")),
                  kahootPts: 0,
                  correctCount: 0,
                  totalAnswers: 0,
                })),
            ];
            teamLeaderboard = buildTeamLeaderboardFromRows(combinedForTeams);
          }
        }

        await p.query("COMMIT");
        return reply({
          index: room.step,
          total: cards.length,
          seats: seatsCount,
          roster: rosterRows.map((r) => ({
            code: String(r.code || ""),
            name: decryptField(String(r.name || "")),
            className: String(r.className || ""),
            groupNumber: r.groupNumber === null || r.groupNumber === undefined ? null : Number(r.groupNumber),
          })),
          left,
          timeSec: roomTimeSec,
          doubleLast: roomDoubleLast,
          isDoubleNow,
          teamMode: roomTeamMode,
          allowedClasses,
          results,
          leaderboard,
          teamLeaderboard,
          answers: totalAnswers,
          prompt: a?.prompt,
          options: a?.options,
          serverNow: Date.now(),
        });
      } finally {
        await p.query("ROLLBACK").catch(() => {});
        p.release();
      }
    }

    if (teacher) {
      if (
        typeof cohort !== "string" ||
        !cohort.trim() ||
        cohort.length > 160 ||
        typeof term !== "string" ||
        !/^\d{4}-[123]$/.test(term)
      ) {
        return fail("Chọn lớp và học kỳ.");
      }
      if (!["open", "close", "finish"].includes(action)) return fail("Thao tác không hợp lệ.");
      const p = await pool.connect();
      try {
        await p.query("BEGIN");
        await p.query("SELECT pg_advisory_xact_lock(hashtext($1))", [cohort + term]);
        const { rows } = await p.query(
          "SELECT *,expires>now() AND NOT closed as live FROM law_rounds WHERE cohort=$1 AND term=$2 FOR UPDATE",
          [cohort, term]
        );
        if (rows.some((r) => r.owner_id !== u.id || r.final)) {
          return fail("Lớp đã chốt hoặc do giảng viên khác quản lý.", 403);
        }
        if (action === "open") {
          const isCustom = topic === -1;
          const storedTopic = isCustom ? -(slot || 1) : Number(topic);
          if (
            !Number.isInteger(slot) ||
            (slot as number) < 1 ||
            (slot as number) > 99 ||
            !Number.isInteger(cents) ||
            (cents as number) < 1 ||
            (cents as number) > 100
          ) {
            return fail("Kiểm tra buổi, bài và điểm.");
          }
          if (!isCustom && (!Number.isInteger(topic) || !lessons[topic as number])) {
            return fail("Kiểm tra chủ đề bài học.");
          }
          if (
            rows.some(
              (r) =>
                r.live ||
                r.slot === slot ||
                (!isCustom && r.topic === storedTopic)
            )
          ) {
            return fail("Đóng phòng đang mở và chọn buổi cùng trò chơi chưa sử dụng.");
          }

          const explicitClasses = Array.isArray(rawSelectedClasses)
            ? rawSelectedClasses.map((x) => String(x || "").trim()).filter(Boolean)
            : [];
          const resolvedCohort = await db.resolveGroupCohort(cohort);
          const allowedClasses =
            explicitClasses.length > 0
              ? Array.from(new Set(explicitClasses))
              : resolvedCohort.memberClasses.length > 0
                ? resolvedCohort.memberClasses
                : [cohort];

          if (
            !(
              await p.query(
                "SELECT 1 FROM users WHERE role='student' AND LOWER(class_name) = ANY($1::text[]) LIMIT 1",
                [allowedClasses.map((c) => c.toLowerCase())]
              )
            ).rowCount
          ) {
            return fail("Các lớp đã chọn chưa có sinh viên.");
          }

          const cards = isCustom
            ? deckFromCustom(Array.isArray(rawCustomCards) ? rawCustomCards : [])
            : deckFromLesson(topic as number);
          if (cards.length === 0) {
            return fail("Vui lòng tải lên ít nhất 1 câu hỏi hợp lệ.");
          }
          const cleanTitle = isCustom
            ? String(rawCustomTitle || "").trim().slice(0, 120) || `Đấu trường Kahoot Buổi ${slot}`
            : lessons[topic as number][0];
          const defaultSec = !isCustom && topic === 10 ? 75 : 30;
          const timeSec =
            Number.isInteger(rawTimeSec) && (rawTimeSec as number) >= 10 && (rawTimeSec as number) <= 90
              ? (rawTimeSec as number)
              : defaultSec;
          const doubleLast = rawDoubleLast !== false;
          const teamMode = rawTeamMode === true;

          const room = "law-" + randomUUID();
          const code = String(randomInt(10000000, 100000000));
          await p.query(
            `INSERT INTO classroom_games(id,pin_code,title,mode,target_class,status,bonus_points,created_by)
             VALUES($1,$2,$3,'live_quiz',$4,'finished',$5,$6)`,
            [room, randomUUID(), cleanTitle, cohort, ((cents as number) * cards.length) / 100, u.id]
          );
          await p.query(
            `INSERT INTO law_rounds(id,cohort,term,slot,topic,pin,owner_id,cards,cents,synced,time_sec,double_last,custom_title,allowed_classes,team_mode)
             VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15)`,
            [
              room,
              cohort,
              term,
              slot,
              storedTopic,
              code,
              u.id,
              JSON.stringify(encryptJson(cards)),
              cents,
              synced === true,
              timeSec,
              doubleLast,
              isCustom ? cleanTitle : null,
              JSON.stringify(allowedClasses),
              teamMode,
            ]
          );
        } else if (action === "close") {
          await p.query(
            "UPDATE law_rounds SET closed=true WHERE id=$1 AND owner_id=$2 AND cohort=$3 AND term=$4",
            [id, u.id, cohort, term]
          );
        } else {
          if (!rows.length || rows.some((r) => r.live)) {
            return fail("Hãy đóng phòng trước khi chốt điểm.");
          }
          await p.query(
            "UPDATE law_rounds SET final=true,closed=true WHERE cohort=$1 AND term=$2 AND owner_id=$3",
            [cohort, term, u.id]
          );
        }
        await p.query("COMMIT");
        return reply({ ok: true });
      } finally {
        await p.query("ROLLBACK").catch(() => {});
        p.release();
      }
    }

    if (
      typeof pin !== "string" ||
      !["join", "answer", "pulse"].includes(action) ||
      !/^\d{8}$/.test(String(pin))
    ) {
      return fail("Mã phòng gồm 8 chữ số.");
    }

    if (action === "pulse") {
      const room = (
        await pool.query(
          `SELECT r.id,r.cohort,r.allowed_classes,r.team_mode,r.step,r.topic,r.deadline,r.cards,r.time_sec,r.double_last,r.custom_title,
           a.choice,a.kahoot_pts AS "myKahootDelta",coalesce(s.bonus_points_awarded,0)::float AS points
           FROM law_rounds r JOIN law_seats t ON t.room=r.id AND t.learner=$1
           LEFT JOIN law_answers a ON a.room=r.id AND a.learner=$1 AND a.ordinal=r.step
           LEFT JOIN game_submissions s ON s.game_id=r.id AND s.student_id=$1
           WHERE r.id=$2 AND r.pin=$3
             AND (
               LOWER(r.cohort) = LOWER($4)
               OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(COALESCE(r.allowed_classes, '[]'::jsonb)) elem WHERE LOWER(elem) = LOWER($4))
             )
             AND r.synced AND NOT r.closed AND NOT r.final AND r.expires>now()`,
          [u.id, id, pin, u.className]
        )
      ).rows[0];
      if (!room) return fail("Phòng đã kết thúc.", 410);
      const cards = decryptJson<Card[]>(room.cards, []);
      if (!cards.length) throw Error("deck");
      const k = room.step;
      const a = cards[k];
      const left = k < 0 ? 0 : Math.max(0, Math.ceil((Number(room.deadline) - Date.now()) / 1000));
      const selected = room.choice ?? undefined;
      const roomTimeSec = Number(room.time_sec || (room.topic === 10 ? 75 : 30));
      const roomDoubleLast = room.double_last !== false;
      const roomTeamMode = Boolean(room.team_mode);
      const isDoubleNow = roomDoubleLast && k === cards.length - 1 && cards.length > 1;
      const title = room.custom_title || lessons[room.topic]?.[0] || "Đấu trường Kahoot";

      let feedbackObj: Record<string, unknown> | null = null;
      let kahootTotal = 0;
      let streak = 0;
      let rank: number | null = null;
      let totalPlayers = 0;
      let myTeamRank: number | null = null;
      let totalTeams = 0;
      let myTeamAvgPts = 0;

      if (a && !left) {
        const [countsRes, rankRes] = await Promise.all([
          pool.query(
            "SELECT choice,count(*)::int AS n FROM law_answers WHERE room=$1 AND ordinal=$2 GROUP BY choice",
            [room.id, k]
          ),
          pool.query(
            `SELECT a.learner, u.group_number AS "groupNumber", sum(a.kahoot_pts)::int AS pts,
             count(*) FILTER (WHERE a.earned > 0)::int AS "correctCount",
             count(*)::int AS "totalAnswers",
             coalesce((SELECT la.streak FROM law_answers la WHERE la.room=$1 AND la.learner=a.learner ORDER BY la.ordinal DESC LIMIT 1), 0)::int AS streak
             FROM law_answers a JOIN users u ON u.id = a.learner
             WHERE a.room=$1 GROUP BY a.learner, u.group_number ORDER BY pts DESC`,
            [room.id]
          ),
        ]);
        const counts = a.options.map((_, i) => countsRes.rows.find((r) => r.choice === i)?.n || 0);
        const totalAnswers = countsRes.rows.reduce((t, r) => t + r.n, 0);
        totalPlayers = rankRes.rows.length;
        const myIdx = rankRes.rows.findIndex((r) => r.learner === u.id);
        if (myIdx >= 0) {
          rank = myIdx + 1;
          kahootTotal = Number(rankRes.rows[myIdx].pts || 0);
          streak = Number(rankRes.rows[myIdx].streak || 0);
        }
        if (roomTeamMode) {
          const teamLb = buildTeamLeaderboardFromRows(
            rankRes.rows.map((r) => ({
              uid: String(r.learner),
              groupNumber: r.groupNumber === null || r.groupNumber === undefined ? null : Number(r.groupNumber),
              name: "",
              kahootPts: Number(r.pts || 0),
              correctCount: Number(r.correctCount || 0),
              totalAnswers: Number(r.totalAnswers || 0),
            }))
          );
          totalTeams = teamLb.length;
          const tIdx = teamLb.findIndex((t) => t.groupNumber === (u.groupNumber ?? 0));
          if (tIdx >= 0) {
            myTeamRank = tIdx + 1;
            myTeamAvgPts = teamLb[tIdx].avgKahootPts;
          }
        }
        feedbackObj = {
          correct: selected === a.key,
          why: a.why,
          answer: a.options[a.key],
          key: a.key,
          counts,
          totalAnswers,
          kahootDelta: Number(room.myKahootDelta || 0),
          streak,
          rank,
          totalPlayers,
          myTeamRank,
          totalTeams,
        };
      } else {
        const myStats = (
          await pool.query(
            `SELECT coalesce(sum(kahoot_pts),0)::int AS pts,
             coalesce((SELECT la.streak FROM law_answers la WHERE la.room=$1 AND la.learner=$2 ORDER BY la.ordinal DESC LIMIT 1), 0)::int AS streak
             FROM law_answers WHERE room=$1 AND learner=$2`,
            [room.id, u.id]
          )
        ).rows[0];
        kahootTotal = Number(myStats?.pts || 0);
        streak = Number(myStats?.streak || 0);
      }

      return reply({
        synced: true,
        id: room.id,
        cohort: room.cohort,
        teamMode: roomTeamMode,
        myGroupNumber: u.groupNumber ?? null,
        myTeamRank,
        totalTeams,
        myTeamAvgPts,
        title,
        topic: room.topic,
        index: k,
        total: cards.length,
        points: room.points,
        timeSec: roomTimeSec,
        doubleLast: roomDoubleLast,
        isDoubleNow,
        kahootTotal,
        streak,
        rank,
        totalPlayers,
        left,
        selected,
        question: a ? { prompt: a.prompt, options: a.options } : null,
        feedback: feedbackObj,
      });
    }

    {
      const limit = await pool.query(
        `INSERT INTO law_pin_limits VALUES($1,now(),1) ON CONFLICT(learner) DO UPDATE SET
         tries=CASE WHEN law_pin_limits.since<now()-interval '1 minute' THEN 1 ELSE law_pin_limits.tries+1 END,
         since=CASE WHEN law_pin_limits.since<now()-interval '1 minute' THEN now() ELSE law_pin_limits.since END RETURNING tries`,
        [u.id]
      );
      if (limit.rows[0].tries > 20) return fail("Thử lại sau một phút.", 429);
    }

    const p = await pool.connect();
    try {
      await p.query("BEGIN");
      await p.query("SELECT pg_advisory_xact_lock(hashtext($1))", [u.id + pin]);
      const room = (
        await p.query(
          `SELECT * FROM law_rounds
           WHERE pin=$1
             AND (
               LOWER(cohort) = LOWER($2)
               OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(COALESCE(allowed_classes, '[]'::jsonb)) elem WHERE LOWER(elem) = LOWER($2))
             )
             AND NOT closed AND NOT final AND expires>now() FOR SHARE`,
          [pin, u.className]
        )
      ).rows[0];

      if (!room) return fail("Mã không đúng, phòng đã đóng hoặc khác lớp.", 403);
      const cards = decryptJson<Card[]>(room.cards, []);
      if (!cards.length) throw Error("deck");
      const roomTimeSec = Number(room.time_sec || (room.topic === 10 ? 75 : 30));
      const roomDoubleLast = room.double_last !== false;
      const roomTeamMode = Boolean(room.team_mode);
      const title = room.custom_title || lessons[room.topic]?.[0] || "Đấu trường Kahoot";

      const past = (
        await p.query("SELECT * FROM law_answers WHERE room=$1 AND learner=$2 ORDER BY ordinal", [
          room.id,
          u.id,
        ])
      ).rows;
      let n = past.length;
      let earned = past.reduce((s, r) => s + Number(r.earned), 0);

      if (room.synced) {
        if (action === "join") {
          await p.query("INSERT INTO law_seats(room,learner) VALUES ($1,$2) ON CONFLICT DO NOTHING", [
            room.id,
            u.id,
          ]);
        }
        n = room.step;
        if (action === "answer" && (Number(room.deadline) <= Date.now() || past.some((r) => r.ordinal === n))) {
          return fail("Hết giờ hoặc đã ghi câu trả lời.", 409);
        }
      }

      let myKahootDelta = 0;
      let myLatestStreak = past.length > 0 ? Number(past[past.length - 1].streak || 0) : 0;

      if (action === "answer") {
        if (
          index !== n ||
          !cards[n] ||
          !Number.isInteger(choice) ||
          (choice as number) < 0 ||
          (choice as number) >= cards[n].options.length
        ) {
          return fail("Lượt đã thay đổi. Vào lại bằng mã phòng để tiếp tục.", 409);
        }
        const isCorrect = choice === cards[n].key;
        const delta = isCorrect ? room.cents : 0;
        const msLeft = room.synced ? Math.max(0, Number(room.deadline) - Date.now()) : roomTimeSec * 500;
        myLatestStreak = isCorrect ? myLatestStreak + 1 : 0;
        const isDoubleNow = roomDoubleLast && n === cards.length - 1 && cards.length > 1;
        myKahootDelta = computeKahootPoints(isCorrect, msLeft, roomTimeSec, myLatestStreak, isDoubleNow);

        await p.query(
          "INSERT INTO law_answers(room,learner,ordinal,choice,earned,kahoot_pts,streak,ms_left) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
          [room.id, u.id, n, choice, delta, myKahootDelta, myLatestStreak, msLeft]
        );
        earned += delta;
        n++;
        await p.query(
          `INSERT INTO game_submissions(id,game_id,student_id,student_code,student_name,class_name,score,correct_count,total_questions,bonus_points_awarded,source)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'self_play')
           ON CONFLICT(game_id,student_id) DO UPDATE SET score=EXCLUDED.score,correct_count=EXCLUDED.correct_count,bonus_points_awarded=EXCLUDED.bonus_points_awarded,submitted_at=now()`,
          [
            randomUUID(),
            room.id,
            u.id,
            u.studentCode,
            u.fullName,
            u.className,
            Math.round((100 * earned) / room.cents / cards.length),
            earned / room.cents,
            cards.length,
            earned / 100,
          ]
        );
      }

      if (room.synced) {
        const k = room.step;
        const a = cards[k];
        const left = k < 0 ? 0 : Math.max(0, Math.ceil((Number(room.deadline) - Date.now()) / 1000));
        const selected = action === "answer" ? choice : past.find((r) => r.ordinal === k)?.choice;
        const kahootTotal =
          past.reduce((s, r) => s + Number(r.kahoot_pts || 0), 0) + (action === "answer" ? myKahootDelta : 0);
        const isDoubleNow = roomDoubleLast && k === cards.length - 1 && cards.length > 1;

        await p.query("COMMIT");
        return reply({
          synced: true,
          id: room.id,
          cohort: room.cohort,
          teamMode: roomTeamMode,
          myGroupNumber: u.groupNumber ?? null,
          title,
          topic: room.topic,
          index: k,
          total: cards.length,
          points: earned / 100,
          timeSec: roomTimeSec,
          doubleLast: roomDoubleLast,
          isDoubleNow,
          kahootTotal,
          streak: myLatestStreak,
          left,
          selected,
          question: a ? { prompt: a.prompt, options: a.options } : null,
          feedback:
            a && !left
              ? {
                  correct: selected === a.key,
                  why: a.why,
                  answer: a.options[a.key],
                  key: a.key,
                }
              : null,
        });
      }

      const q = cards[n];
      const prev = cards[n - 1];
      await p.query("COMMIT");
      return reply({
        title,
        cohort: room.cohort,
        teamMode: roomTeamMode,
        myGroupNumber: u.groupNumber ?? null,
        topic: room.topic,
        index: n,
        total: cards.length,
        points: earned / 100,
        question: q ? { prompt: q.prompt, options: q.options } : null,
        feedback: prev
          ? {
              correct: prev.key === (action === "answer" ? choice : past[n - 1].choice),
              why: prev.why,
              answer: prev.options[prev.key],
            }
          : null,
      });
    } finally {
      await p.query("ROLLBACK").catch(() => {});
      p.release();
    }
  } catch (err) {
    console.error("[POST /api/law-room]", err);
    return fail("Không thể xác nhận dữ liệu. Vào lại phòng để kiểm tra điểm đã lưu.", 503);
  }
}
