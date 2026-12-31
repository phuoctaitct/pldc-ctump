import { NextResponse } from "next/server";
import { createRequire } from "module";
import { db, DATABASE_CONNECTION_URL, generateId, getPgPool, pgQuery } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/security";
import { pushAttendanceToGoogleSheet } from "@/lib/google-sheet";

const require = createRequire(import.meta.url);

// Load pure-JS UMD engine, 124 sample questions & 166 official CTUMP 2026 curriculum questions
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const JAEngine: any = require("@/lib/justice-arena/engine.cjs");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const JA_SAMPLE_QUESTIONS: any[] = require("@/lib/justice-arena/questions-mau.cjs");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const JA_CTUMP_PACKS: any = require("@/lib/justice-arena/ctump-packs.cjs");

function getPackCatalog() {
  const ctump = (JA_CTUMP_PACKS.PACKS || []).map(
    (p: { id: string; name: string; shortName: string; description: string; badge: string; questions: unknown[] }) => ({
      id: p.id,
      name: p.name,
      shortName: p.shortName,
      description: p.description,
      badge: p.badge,
      count: Array.isArray(p.questions) ? p.questions.length : 0,
    })
  );
  return [
    ...ctump,
    {
      id: "sample_original",
      name: "Bộ 124 câu mẫu nguyên bản (bản chơi thử gốc)",
      shortName: "Bộ mẫu gốc (124 câu)",
      description: "124 câu hỏi mẫu đi kèm gói Đấu trường Công lý 3D ban đầu.",
      badge: "Mẫu gốc",
      count: JA_SAMPLE_QUESTIONS.length,
    },
  ];
}

const USE_PG = Boolean(DATABASE_CONNECTION_URL);

const STUDENT_ALLOWED_ACTIONS = new Set([
  "join",
  "presence",
  "pickChar",
  "challenge",
  "respond",
  "cancelChallenge",
  "answer",
  "closeVote",
  "tieDecide",
  "skill",
]);

interface StoredRoom {
  roomCode: string;
  ownerId: string;
  cohort: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  state: any;
  status: string;
  updatedAt: string;
  expiresAt: string;
}

// Local dev / no-DATABASE_URL fallback store (persists across HMR via globalThis)
const globalForJA = globalThis as typeof globalThis & {
  __jaMemRooms?: Map<string, StoredRoom>;
  __jaTableReady?: boolean;
};
const memRooms: Map<string, StoredRoom> =
  globalForJA.__jaMemRooms ?? (globalForJA.__jaMemRooms = new Map());

async function ensureRoomsTable() {
  if (!USE_PG || globalForJA.__jaTableReady) return;
  const chk = await pgQuery(`SELECT to_regclass('public.justice_arena_rooms') AS tbl`);
  if (chk.rows[0]?.tbl) {
    globalForJA.__jaTableReady = true;
    return;
  }
  await pgQuery(`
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
  globalForJA.__jaTableReady = true;
}

async function pruneOldRooms() {
  if (!USE_PG) {
    const cutoff = Date.now() - 7 * 24 * 3600 * 1000;
    for (const [k, v] of memRooms.entries()) {
      if (new Date(v.updatedAt).getTime() < cutoff) memRooms.delete(k);
    }
    return;
  }
  await pgQuery(
    `DELETE FROM justice_arena_rooms WHERE updated_at < NOW() - INTERVAL '7 days'`
  ).catch(() => {});
}

async function loadRoom(roomCode: string): Promise<StoredRoom | null> {
  const code = roomCode.trim().toUpperCase();
  if (!code) return null;
  if (!USE_PG) {
    return memRooms.get(code) || null;
  }
  await ensureRoomsTable();
  const { rows } = await pgQuery(
    `SELECT room_code, owner_id, cohort, state_json, status, updated_at, expires_at
     FROM justice_arena_rooms
     WHERE room_code = $1`,
    [code]
  );
  if (!rows[0]) return null;
  const r = rows[0];
  return {
    roomCode: r.room_code,
    ownerId: r.owner_id,
    cohort: r.cohort,
    state: typeof r.state_json === "string" ? JSON.parse(r.state_json) : r.state_json,
    status: r.status,
    updatedAt: new Date(r.updated_at).toISOString(),
    expiresAt: new Date(r.expires_at).toISOString(),
  };
}

async function listActiveRooms(): Promise<StoredRoom[]> {
  if (!USE_PG) {
    return Array.from(memRooms.values())
      .filter((r) => new Date(r.expiresAt).getTime() > Date.now())
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 10);
  }
  await ensureRoomsTable();
  const { rows } = await pgQuery(
    `SELECT room_code, owner_id, cohort, state_json, status, updated_at, expires_at
     FROM justice_arena_rooms
     WHERE expires_at > NOW()
     ORDER BY updated_at DESC
     LIMIT 10`
  );
  return rows.map((r) => ({
    roomCode: r.room_code,
    ownerId: r.owner_id,
    cohort: r.cohort,
    state: typeof r.state_json === "string" ? JSON.parse(r.state_json) : r.state_json,
    status: r.status,
    updatedAt: new Date(r.updated_at).toISOString(),
    expiresAt: new Date(r.expires_at).toISOString(),
  }));
}

async function saveRoom(room: StoredRoom) {
  room.updatedAt = new Date().toISOString();
  room.status = room.state?.room?.ended
    ? "ended"
    : room.state?.room?.roundStatus === "open"
      ? "playing"
      : "lobby";
  if (!USE_PG) {
    memRooms.set(room.roomCode, room);
    return;
  }
  await ensureRoomsTable();
  await pgQuery(
    `INSERT INTO justice_arena_rooms (room_code, owner_id, cohort, state_json, status, updated_at, expires_at)
     VALUES ($1, $2, $3, $4::jsonb, $5, NOW(), $6::timestamptz)
     ON CONFLICT (room_code) DO UPDATE SET
       cohort = EXCLUDED.cohort,
       state_json = EXCLUDED.state_json,
       status = EXCLUDED.status,
       updated_at = NOW(),
       expires_at = EXCLUDED.expires_at`,
    [
      room.roomCode,
      room.ownerId,
      room.cohort,
      JSON.stringify(room.state),
      room.status,
      room.expiresAt,
    ]
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function findMemberIdByMssv(state: any, studentCode: string): string | null {
  if (!state?.members || !studentCode) return null;
  const target = studentCode.trim().toLowerCase();
  for (const m of Object.values(state.members) as Array<{ id: string; mssv?: string }>) {
    if (m?.mssv && String(m.mssv).trim().toLowerCase() === target) {
      return m.id;
    }
  }
  return null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function summarizeRoom(room: StoredRoom, includeLecturerDetail = false) {
  const s = room.state;
  const teams = Array.isArray(s?.teams) ? s.teams : [];
  const members = s?.members ? Object.values(s.members) : [];
  const matches = Array.isArray(s?.matches) ? s.matches : [];
  const challenges = Array.isArray(s?.challenges) ? s.challenges : [];
  const rankingIds: number[] = s ? JAEngine.ranking(s).map((t: { id: number }) => t.id) : [];
  const topTeams = rankingIds.slice(0, 5).map((tid, idx) => {
    const t = teams.find((x: { id: number }) => x.id === tid);
    return {
      rank: idx + 1,
      id: tid,
      name: t?.name || `Nhóm ${tid}`,
      points: t?.points ?? 0,
      wins: t?.w ?? 0,
      losses: t?.l ?? 0,
      memberCount: members.filter((m: unknown) => (m as { teamId?: number }).teamId === tid).length,
    };
  });

  const base = {
    roomCode: room.roomCode,
    cohort: room.cohort,
    status: room.status,
    round: s?.room?.round ?? 0,
    rounds: s?.cfg?.rounds ?? 3,
    roundStatus: s?.room?.roundStatus ?? "idle",
    ended: Boolean(s?.room?.ended),
    paused: Boolean(s?.room?.paused),
    focusMatchId: s?.room?.focus || null,
    mode: s?.cfg?.mode || "free",
    answerMode: s?.cfg?.answerMode || "leader",
    course: s?.cfg?.course || "",
    teamsCount: teams.length,
    memberCount: members.length,
    activeMatches: matches.filter((m: { settled?: boolean }) => !m.settled).length,
    questionCount: Array.isArray(s?.bank) ? s.bank.length : 0,
    topTeams,
    updatedAt: room.updatedAt,
    expiresAt: room.expiresAt,
  };

  if (!includeLecturerDetail) return base;

  const charById = new Map<string, { name: string; title: string }>(
    (JAEngine.CHARACTERS || []).map((c: { id: string; name: string; title: string }) => [
      c.id,
      { name: c.name, title: c.title },
    ])
  );
  const rankMap = new Map<number, number>(rankingIds.map((id, idx) => [id, idx + 1]));
  const now = Date.now();

  const teamsDetail = teams.map(
    (t: {
      id: number;
      name: string;
      char?: string | null;
      points?: number;
      locked?: number;
      w?: number;
      d?: number;
      l?: number;
      correct?: number;
      answered?: number;
      leaderId?: string | null;
    }) => {
      const teamMembers = (
        members as Array<{
          id: string;
          teamId?: number;
          name?: string;
          mssv?: string;
          cls?: string;
          online?: boolean;
          lastSeen?: number;
          bot?: boolean;
        }>
      )
        .filter((m) => m.teamId === t.id)
        .map((m) => ({
          id: m.id,
          name: m.name || "",
          mssv: m.mssv || "",
          cls: m.cls || "",
          isLeader: t.leaderId === m.id,
          online: Boolean(m.online && (!m.lastSeen || now - m.lastSeen < 60000)),
          bot: Boolean(m.bot),
        }));
      const ch = t.char ? charById.get(t.char) : null;
      const inMatch = matches.some(
        (m: { settled?: boolean; a: number; b: number }) =>
          !m.settled && (m.a === t.id || m.b === t.id)
      );
      return {
        id: t.id,
        rank: rankMap.get(t.id) || teams.length,
        name: t.name,
        charId: t.char || null,
        charName: ch ? ch.name : null,
        charTitle: ch ? ch.title : null,
        points: t.points ?? 0,
        locked: t.locked ?? 0,
        wins: t.w ?? 0,
        draws: t.d ?? 0,
        losses: t.l ?? 0,
        correct: t.correct ?? 0,
        answered: t.answered ?? 0,
        inMatch,
        onlineCount: teamMembers.filter((m) => m.online).length,
        members: teamMembers,
      };
    }
  );

  const teamName = (tid: number) =>
    teams.find((x: { id: number; name: string }) => x.id === tid)?.name || `Nhóm ${tid}`;

  const matchesDetail = matches
    .slice(-12)
    .reverse()
    .map(
      (m: {
        id: string;
        a: number;
        b: number;
        wager: number;
        status: string;
        phase?: string;
        settled?: boolean;
        idx?: number;
        total?: number;
        hp?: Record<number, number>;
        sides?: Record<number, { correct?: number; status?: string; q?: { qid?: string; text?: string; level?: string } }>;
        result?: { winner?: number | null; reason?: string } | null;
      }) => ({
        id: m.id,
        a: m.a,
        b: m.b,
        nameA: teamName(m.a),
        nameB: teamName(m.b),
        wager: m.wager ?? 0,
        status: m.status,
        phase: m.phase || "",
        settled: Boolean(m.settled),
        idx: m.idx ?? 0,
        total: m.total ?? s?.cfg?.qPerMatch ?? 6,
        maxHp: s?.cfg?.hp ?? 500,
        hpA: m.hp?.[m.a] ?? 0,
        hpB: m.hp?.[m.b] ?? 0,
        scoreA: m.sides?.[m.a]?.correct ?? 0,
        scoreB: m.sides?.[m.b]?.correct ?? 0,
        focused: s?.room?.focus === m.id,
        winnerName: m.result?.winner ? teamName(m.result.winner) : null,
        resultReason: m.result?.reason || null,
        currentQuestionText: m.sides?.[m.a]?.q?.text || m.sides?.[m.b]?.q?.text || null,
      })
    );

  const pendingChallenges = challenges
    .filter((c: { status: string }) => ["pending", "countered", "queued"].includes(c.status))
    .map((c: { id: string; from: number; to: number; wager: number; status: string }) => ({
      id: c.id,
      fromName: teamName(c.from),
      toName: teamName(c.to),
      wager: c.wager,
      status: c.status,
    }));

  const recentNotes = Array.isArray(s?.notes)
    ? s.notes.slice(-10).reverse().map((n: { t: number; text: string }) => ({
        t: n.t,
        text: n.text,
      }))
    : [];

  return {
    ...base,
    lecturerDetail: {
      teams: teamsDetail,
      matches: matchesDetail,
      pendingChallenges,
      recentNotes,
    },
  };
}

async function getCohortMemberClasses(cohortName: string): Promise<string[]> {
  if (!cohortName || cohortName === "all") return [];
  const configs = await db.listClassGroupConfigs();
  const cfg = configs.find((c) => c.className.toLowerCase() === cohortName.toLowerCase());
  if (cfg?.memberClasses && cfg.memberClasses.length > 0) {
    return cfg.memberClasses;
  }
  return [cohortName];
}

export async function GET(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Vui lòng đăng nhập để vào Đấu trường Công lý 3D." }, { status: 401 });
    }
    const user = await db.findUserById(session.userId);
    if (!user || user.mustChangePassword) {
      return NextResponse.json({ error: "Tài khoản chưa đủ điều kiện truy cập." }, { status: 403 });
    }

    const url = new URL(request.url);
    const roomParam = (url.searchParams.get("room") || "").trim().toUpperCase();
    const seatParam = (url.searchParams.get("seat") || "").trim().toLowerCase();
    const reportParam = (url.searchParams.get("report") || "").trim().toLowerCase();
    const packPreviewParam = (url.searchParams.get("packPreview") || "").trim();

    const myProfile = {
      id: user.id,
      role: user.role,
      fullName: user.fullName,
      studentCode: user.studentCode,
      className: user.className,
      groupNumber: user.groupNumber ?? null,
      isGroupLeader: Boolean(user.isGroupLeader),
    };

    // Lecturer-only: Preview full question bank of a selected pack (with answers & legal basis)
    if (packPreviewParam) {
      if (user.role !== "lecturer") {
        return NextResponse.json(
          { error: "Chỉ giảng viên mới được xem trước ngân hàng câu hỏi và đáp án." },
          { status: 403 }
        );
      }
      const packObj =
        packPreviewParam === "sample_original"
          ? {
              id: "sample_original",
              name: "Bộ 124 câu mẫu nguyên bản",
              shortName: "Bộ mẫu gốc (124 câu)",
              description: "124 câu hỏi mẫu đi kèm gói Đấu trường Công lý 3D ban đầu.",
              questions: JA_SAMPLE_QUESTIONS,
            }
          : JA_CTUMP_PACKS.getPack(packPreviewParam);
      const questions = Array.isArray(packObj?.questions) ? packObj.questions : [];
      return NextResponse.json({
        ok: true,
        pack: {
          id: packObj?.id || packPreviewParam,
          name: packObj?.name || packPreviewParam,
          shortName: packObj?.shortName || packPreviewParam,
          description: packObj?.description || "",
          count: questions.length,
        },
        questions: questions.map(
          (q: {
            id?: string;
            chapter?: string | number;
            topic?: string;
            level?: string;
            text?: string;
            options?: Array<string | { id?: string; text?: string }>;
            correct?: string;
            explain?: string;
            basis?: string;
            law?: string;
          }) => {
            const rawOpts = Array.isArray(q.options) ? q.options : [];
            const normalizedOpts = rawOpts.map((o) =>
              typeof o === "string" ? o : String(o?.text ?? "")
            );
            let correctLetter = "A";
            const rawCorrect = String(q.correct || "").trim();
            if (/^[ABCD]$/i.test(rawCorrect)) {
              correctLetter = rawCorrect.toUpperCase();
            } else {
              const foundIdx = rawOpts.findIndex(
                (o) => typeof o === "object" && o !== null && String(o.id || "") === rawCorrect
              );
              if (foundIdx >= 0 && foundIdx < 4) {
                correctLetter = "ABCD"[foundIdx];
              }
            }
            return {
              id: q.id || "",
              chapter: String(q.chapter ?? ""),
              topic: q.topic || "",
              level: q.level || "NB",
              text: q.text || "",
              options: normalizedOpts,
              correct: correctLetter,
              explain: q.explain || "",
              basis: q.basis || "",
              law: q.law || "",
            };
          }
        ),
      });
    }

    // Export 7-sheet Excel / CSV / TSV (Lecturer only)
    if (reportParam && roomParam) {
      if (user.role !== "lecturer") {
        return NextResponse.json({ error: "Chỉ giảng viên mới được tải báo cáo." }, { status: 403 });
      }
      const room = await loadRoom(roomParam);
      if (!room) {
        return NextResponse.json({ error: "Không tìm thấy phòng đấu trường." }, { status: 404 });
      }
      const sheets = JAEngine.report(room.state);
      if (reportParam === "xls") {
        const xml = JAEngine.toSpreadsheetML(sheets);
        return new NextResponse(xml, {
          status: 200,
          headers: {
            "Content-Type": "application/vnd.ms-excel; charset=utf-8",
            "Content-Disposition": `attachment; filename="bao-cao-dau-truong-cong-ly-${room.roomCode}.xls"`,
          },
        });
      }
      if (reportParam === "csv") {
        const csv = JAEngine.toCSV(sheets[2]);
        return new NextResponse(csv, {
          status: 200,
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="ket-qua-sinh-vien-${room.roomCode}.csv"`,
          },
        });
      }
      const tsv = sheets[1].rows.map((r: unknown[]) => r.join("\t")).join("\n");
      return new NextResponse(tsv, {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }

    // Specific room polling view
    if (roomParam) {
      const room = await loadRoom(roomParam);
      if (!room) {
        return NextResponse.json({ error: "Phòng không tồn tại hoặc đã đóng." }, { status: 404 });
      }

      const now = Date.now();
      const seqBefore = room.state.seq;
      const roundStatusBefore = room.state.room?.roundStatus;
      JAEngine.tick(room.state, now);

      // Update student's online lastSeen gently (only save when state changed or >= 25s stale)
      let memberId: string | null = null;
      let touchedPresence = false;
      if (user.role === "student") {
        memberId = findMemberIdByMssv(room.state, user.studentCode);
        if (memberId && room.state.members[memberId]) {
          const m = room.state.members[memberId];
          if (!m.online || now - (m.lastSeen || 0) > 25000) {
            m.online = true;
            m.lastSeen = now;
            touchedPresence = true;
          }
        }
      }

      if (
        room.state.seq !== seqBefore ||
        room.state.room?.roundStatus !== roundStatusBefore ||
        touchedPresence
      ) {
        await saveRoom(room);
      }

      const viewerRole =
        user.role === "lecturer" && seatParam !== "screen" ? "teacher" : "viewer";
      const view = JAEngine.viewFor(room.state, {
        role: viewerRole,
        memberId: user.role === "student" ? memberId : null,
        now,
      });

      return NextResponse.json({
        ok: true,
        roomCode: room.roomCode,
        cohort: room.cohort,
        view,
        summary: summarizeRoom(room),
        myProfile,
      });
    }

    // Discovery: list active live rooms
    const rooms = await listActiveRooms();
    let filteredRooms = rooms;
    if (user.role === "student") {
      const allowed: StoredRoom[] = [];
      for (const r of rooms) {
        if (!r.cohort || r.cohort === "all") {
          allowed.push(r);
          continue;
        }
        const members = await getCohortMemberClasses(r.cohort);
        if (
          members.some((c) => c.toLowerCase() === user.className.toLowerCase()) ||
          r.cohort.toLowerCase() === user.className.toLowerCase()
        ) {
          allowed.push(r);
        }
      }
      filteredRooms = allowed;
    }

    const summaries = filteredRooms.map((r) => summarizeRoom(r, user.role === "lecturer"));
    const activeRoom = summaries.find((r) => !r.ended) || summaries[0] || null;

    return NextResponse.json({
      ok: true,
      activeRoom,
      rooms: summaries,
      myProfile,
      packs: getPackCatalog(),
      presets: JA_CTUMP_PACKS.SESSION_PRESETS || [],
    });
  } catch (err) {
    console.error("[GET /api/justice-arena]", err);
    return NextResponse.json(
      { error: "Không thể tải trạng thái Đấu trường Công lý 3D." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
    }
    const user = await db.findUserById(session.userId);
    if (!user || user.mustChangePassword) {
      return NextResponse.json({ error: "Tài khoản chưa đủ điều kiện." }, { status: 403 });
    }

    const body = await request.json();
    const action = String(body.action || "");

    const myProfile = {
      id: user.id,
      role: user.role,
      fullName: user.fullName,
      studentCode: user.studentCode,
      className: user.className,
      groupNumber: user.groupNumber ?? null,
      isGroupLeader: Boolean(user.isGroupLeader),
    };

    // 1. CREATE ROOM (Lecturer only)
    if (action === "create_room") {
      if (user.role !== "lecturer") {
        return NextResponse.json({ error: "Chỉ giảng viên mới được tạo phòng." }, { status: 403 });
      }
      const cohort = String(body.cohort || "245311A").trim() || "245311A";
      const teamsCount = Math.max(2, Math.min(20, Number(body.teams) || 10));
      const presetId = String(body.presetId || "classic_duel");
      const preset = JA_CTUMP_PACKS.getPreset ? JA_CTUMP_PACKS.getPreset(presetId) : null;
      const pCfg = preset?.cfg || {};

      const rounds = Math.max(1, Math.min(10, Number(body.rounds) || Number(pCfg.rounds) || 3));
      const qPerMatch = Math.max(2, Math.min(12, Number(body.qPerMatch) || Number(pCfg.qPerMatch) || 6));
      const mode = ["free", "battle", "champion", "cup", "alliance"].includes(body.mode)
        ? body.mode
        : pCfg.mode || "free";
      const answerMode = ["leader", "vote", "rotate"].includes(body.answerMode)
        ? body.answerMode
        : pCfg.answerMode || "leader";
      const skills = typeof body.skills === "boolean" ? body.skills : Boolean(pCfg.skills ?? true);
      const explainEach =
        typeof body.explainEach === "boolean" ? body.explainEach : Boolean(pCfg.explainEach ?? true);
      const shortAnim =
        typeof body.shortAnim === "boolean" ? body.shortAnim : Boolean(pCfg.shortAnim ?? false);

      const packId = String(body.packId || "ctump_all");
      const selectedPack =
        packId === "sample_original"
          ? { id: "sample_original", name: "Bộ mẫu gốc", questions: JA_SAMPLE_QUESTIONS }
          : JA_CTUMP_PACKS.getPack(packId);
      const packQuestions = Array.isArray(selectedPack?.questions) && selectedPack.questions.length > 0
        ? selectedPack.questions
        : JA_SAMPLE_QUESTIONS;

      const now = Date.now();
      const state = JAEngine.createState(
        {
          course: `Pháp luật đại cương — ${cohort} · ${selectedPack?.shortName || selectedPack?.name || "CTUMP 2026"}`,
          teams: teamsCount,
          rounds,
          qPerMatch,
          mode,
          answerMode,
          skills,
          explainEach,
          shortAnim,
        },
        now
      );
      JAEngine.dispatch(
        state,
        { type: "importQuestions", questions: packQuestions, replace: true },
        { role: "teacher", name: user.fullName },
        now
      );

      const roomCode = String(state.room.code).toUpperCase();
      const stored: StoredRoom = {
        roomCode,
        ownerId: user.id,
        cohort,
        state,
        status: "lobby",
        updatedAt: new Date(now).toISOString(),
        expiresAt: new Date(state.room.expiresAt).toISOString(),
      };
      await saveRoom(stored);
      void pruneOldRooms();

      const view = JAEngine.viewFor(state, { role: "teacher", memberId: null, now });
      return NextResponse.json({
        ok: true,
        roomCode,
        cohort,
        view,
        summary: summarizeRoom(stored),
        myProfile,
      });
    }

    // 2. CLOSE / DELETE ROOM (Lecturer only)
    if (action === "close_room") {
      if (user.role !== "lecturer") {
        return NextResponse.json({ error: "Chỉ giảng viên mới được đóng phòng." }, { status: 403 });
      }
      const roomCode = String(body.roomCode || "").trim().toUpperCase();
      if (!roomCode) {
        return NextResponse.json({ error: "Thiếu mã phòng." }, { status: 400 });
      }
      if (!USE_PG) {
        memRooms.delete(roomCode);
      } else {
        await ensureRoomsTable();
        await pgQuery(`DELETE FROM justice_arena_rooms WHERE room_code = $1`, [roomCode]);
      }
      return NextResponse.json({ ok: true, closed: roomCode });
    }

    // 3. DISPATCH ENGINE ACTION (Transactional row lock on Postgres!)
    if (action === "dispatch") {
      const roomCode = String(body.roomCode || "").trim().toUpperCase();
      const seatParam = String(body.seat || "").trim().toLowerCase();
      const clientPayload = body.payload && typeof body.payload === "object" ? { ...body.payload } : null;

      if (!roomCode || !clientPayload || !clientPayload.type) {
        return NextResponse.json({ error: "Thiếu mã phòng hoặc thao tác." }, { status: 400 });
      }

      if (user.role === "student" && !STUDENT_ALLOWED_ACTIONS.has(String(clientPayload.type))) {
        return NextResponse.json(
          { error: "Sinh viên không có quyền thực hiện thao tác quản trị này." },
          { status: 403 }
        );
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const runMutation = (room: StoredRoom): { result: any; view: any; summary: any } => {
        const now = Date.now();
        JAEngine.tick(room.state, now);

        let memberId =
          user.role === "student" ? findMemberIdByMssv(room.state, user.studentCode) : null;

        // Enforce real authenticated CTUMP identity for student join
        if (user.role === "student" && clientPayload.type === "join") {
          clientPayload.name = user.fullName;
          clientPayload.mssv = user.studentCode;
          clientPayload.cls = user.className;
          if (!clientPayload.team && user.groupNumber) {
            clientPayload.team = user.groupNumber;
          }
        }

        const actor =
          user.role === "lecturer"
            ? { role: "teacher", name: user.fullName }
            : { role: "student", memberId, name: user.fullName };

        const result = JAEngine.dispatch(room.state, clientPayload, actor, now);
        if (user.role === "student" && result?.member) {
          const joinedId = String(result.member);
          memberId = joinedId;
          if (user.isGroupLeader && room.state.members[joinedId]) {
            const t = room.state.teams.find(
              (x: { id: number }) => x.id === room.state.members[joinedId].teamId
            );
            if (t && t.leaderId !== joinedId) {
              const curLeader = t.leaderId ? room.state.members[t.leaderId] : null;
              if (!curLeader || curLeader.bot) {
                t.leaderId = joinedId;
              }
            }
          }
        }

        JAEngine.tick(room.state, now);
        const viewerRole =
          user.role === "lecturer" && seatParam !== "screen" ? "teacher" : "viewer";
        const view = JAEngine.viewFor(room.state, {
          role: viewerRole,
          memberId: user.role === "student" ? memberId : null,
          now,
        });
        return { result, view, summary: summarizeRoom(room) };
      };

      if (!USE_PG) {
        const room = memRooms.get(roomCode);
        if (!room) {
          return NextResponse.json({ error: "Phòng không tồn tại hoặc đã đóng." }, { status: 404 });
        }
        const { result, view, summary } = runMutation(room);
        await saveRoom(room);
        return NextResponse.json({
          ok: !result?.error,
          error: result?.error,
          result,
          view,
          summary,
          myProfile,
        });
      }

      await ensureRoomsTable();
      const client = await getPgPool().connect();
      try {
        await client.query("BEGIN");
        const { rows } = await client.query(
          `SELECT room_code, owner_id, cohort, state_json, status, updated_at, expires_at
           FROM justice_arena_rooms
           WHERE room_code = $1
           FOR UPDATE`,
          [roomCode]
        );
        if (!rows[0]) {
          await client.query("ROLLBACK");
          return NextResponse.json({ error: "Phòng không tồn tại hoặc đã đóng." }, { status: 404 });
        }
        const r = rows[0];
        const room: StoredRoom = {
          roomCode: r.room_code,
          ownerId: r.owner_id,
          cohort: r.cohort,
          state: typeof r.state_json === "string" ? JSON.parse(r.state_json) : r.state_json,
          status: r.status,
          updatedAt: new Date(r.updated_at).toISOString(),
          expiresAt: new Date(r.expires_at).toISOString(),
        };

        const { result, view, summary } = runMutation(room);
        const nextStatus = room.state?.room?.ended
          ? "ended"
          : room.state?.room?.roundStatus === "open"
            ? "playing"
            : "lobby";

        await client.query(
          `UPDATE justice_arena_rooms
           SET state_json = $2::jsonb, status = $3, updated_at = NOW()
           WHERE room_code = $1`,
          [roomCode, JSON.stringify(room.state), nextStatus]
        );
        await client.query("COMMIT");

        return NextResponse.json({
          ok: !result?.error,
          error: result?.error,
          result,
          view,
          summary,
          myProfile,
        });
      } catch (txErr) {
        await client.query("ROLLBACK").catch(() => {});
        throw txErr;
      } finally {
        client.release();
      }
    }

    // 4. AWARD ATTENDANCE BONUS POINTS TO WINNING TEAM(S) → DB + GOOGLE SHEET
    if (action === "award_winners") {
      if (user.role !== "lecturer") {
        return NextResponse.json({ error: "Chỉ giảng viên mới được cộng điểm thưởng." }, { status: 403 });
      }
      const roomCode = String(body.roomCode || "").trim().toUpperCase();
      const teamIds: number[] = Array.isArray(body.teamIds)
        ? body.teamIds.map((x: unknown) => Number(x)).filter((n: number) => Number.isFinite(n) && n > 0)
        : [];
      const bonusPoints = Math.max(0.25, Math.min(3, Number(body.bonusPoints) || 1));
      const includeCohortMembers = body.includeCohortMembers !== false;

      if (!roomCode || teamIds.length === 0) {
        return NextResponse.json(
          { error: "Vui lòng chọn ít nhất 1 nhóm để cộng điểm thưởng chuyên cần." },
          { status: 400 }
        );
      }

      const room = await loadRoom(roomCode);
      if (!room) {
        return NextResponse.json({ error: "Không tìm thấy phòng đấu trường." }, { status: 404 });
      }

      const allStudents = await db.listStudents();
      const targetStudentIds = new Set<string>();
      const teamIdSet = new Set(teamIds);

      // (A) Any student who joined the winning team(s) in this room by MSSV
      const roomMembers = room.state?.members ? Object.values(room.state.members) : [];
      const winningMssvs = new Set<string>();
      for (const m of roomMembers as Array<{ teamId?: number; mssv?: string; bot?: boolean }>) {
        if (!m.bot && m.teamId && teamIdSet.has(Number(m.teamId)) && m.mssv) {
          winningMssvs.add(String(m.mssv).trim().toLowerCase());
        }
      }
      for (const st of allStudents) {
        if (st.studentCode && winningMssvs.has(st.studentCode.trim().toLowerCase())) {
          targetStudentIds.add(st.id);
        }
      }

      // (B) Also credit all real students in the room's cohort whose LMS groupNumber matches teamId
      if (includeCohortMembers) {
        const cohortClasses = await getCohortMemberClasses(room.cohort);
        const classSet = new Set(cohortClasses.map((c) => c.toLowerCase()));
        for (const st of allStudents) {
          const inCohort =
            room.cohort === "all" ||
            classSet.has(st.className.toLowerCase()) ||
            st.className.toLowerCase() === room.cohort.toLowerCase();
          if (inCohort && st.groupNumber && teamIdSet.has(st.groupNumber)) {
            targetStudentIds.add(st.id);
          }
        }
      }

      if (targetStudentIds.size === 0) {
        return NextResponse.json(
          {
            error:
              "Không tìm thấy sinh viên thật nào trong các nhóm đã chọn (hãy kiểm tra sinh viên đã vào phòng hoặc đã đăng ký Nhóm trong lớp).",
          },
          { status: 400 }
        );
      }

      const gameId = "game_builtin_justice_arena_3d";
      let builtinGame = await db.getGameById(gameId);
      if (!builtinGame) {
        const nowIso = new Date().toISOString();
        builtinGame = await db.createGame({
          id: gameId,
          pinCode: "DTCL3D",
          title: "Đấu Trường Công Lý 3D — Đối Kháng Pháp Luật CTUMP",
          description:
            "Trò chơi đối kháng 3D theo nhóm: đặt cược điểm, tranh đoạt vật phẩm và trả lời câu hỏi Pháp luật đại cương.",
          mode: "live_quiz",
          targetClass: "all",
          status: "active",
          bonusPoints: 1.0,
          timePerQuestionSeconds: 30,
          questions: [],
          pickedStudentIds: [],
          createdBy: user.id,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }

      let awardedCount = 0;
      for (const sid of targetStudentIds) {
        const st = allStudents.find((s) => s.id === sid);
        if (!st) continue;
        const teamObj = Array.isArray(room.state?.teams)
          ? room.state.teams.find((t: { id: number }) => t.id === (st.groupNumber || teamIds[0]))
          : null;
        await db.upsertGameSubmission({
          id: generateId("gsub"),
          gameId,
          studentId: st.id,
          studentCode: st.studentCode,
          studentName: st.fullName,
          className: st.className,
          score: teamObj?.points ?? 1000,
          correctCount: teamObj?.correct ?? 1,
          totalQuestions: Math.max(1, teamObj?.answered ?? 1),
          bonusPointsAwarded: bonusPoints,
          source: "lecturer_award",
          submittedAt: new Date().toISOString(),
        });
        awardedCount++;
      }

      const settings = await db.getSettings();
      let sheetSynced = false;
      if (settings.googleSheetAutoSync && settings.googleSheetWebhookUrl) {
        try {
          await pushAttendanceToGoogleSheet();
          sheetSynced = true;
        } catch (sheetErr) {
          console.warn("[POST /api/justice-arena award_winners] Sheet sync warning:", sheetErr);
        }
      }

      const teamNames = teamIds
        .map((id) => {
          const found = Array.isArray(room.state?.teams)
            ? room.state.teams.find((t: { id: number }) => t.id === id)
            : null;
          return found?.name || `Nhóm ${id}`;
        })
        .join(", ");

      return NextResponse.json({
        ok: true,
        awardedCount,
        bonusPointsAwarded: bonusPoints,
        sheetSynced,
        message: `Đã cộng +${bonusPoints} điểm thưởng chuyên cần Đấu trường Công lý 3D cho ${awardedCount} sinh viên (${teamNames})!${sheetSynced ? " Đã tự động đồng bộ Google Sheet." : ""}`,
      });
    }

    return NextResponse.json({ error: "Thao tác không hợp lệ." }, { status: 400 });
  } catch (err) {
    console.error("[POST /api/justice-arena]", err);
    return NextResponse.json(
      { error: "Không thể xử lý yêu cầu Đấu trường Công lý 3D." },
      { status: 500 }
    );
  }
}
