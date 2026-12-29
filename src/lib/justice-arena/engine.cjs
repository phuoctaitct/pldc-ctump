/* Đấu trường Công lý 3D — lõi luật chơi (engine)
 * Chạy được trong trình duyệt (window.JAEngine) và trong Node (require).
 * Mọi thay đổi trạng thái đi qua dispatch() và tick(); máy chủ (hoặc trang ở chế độ
 * chơi thử) là bên duy nhất giữ đáp án đúng và quyết toán điểm.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.JAEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const LEVELS = ['NB', 'TH', 'VD', 'VDC'];
  const LEVEL_NAME = { NB: 'Nhận biết', TH: 'Thông hiểu', VD: 'Vận dụng', VDC: 'Vận dụng cao' };
  const STRUCTURE = { NB: 3, TH: 3, VD: 3, VDC: 1 };
  const QUICK_WAGERS = [[50, 'Thăm dò'], [100, 'Tranh tài'], [150, 'Đối đầu'], [200, 'Quyết đấu'], [250, 'Đại chiến'], [300, 'Thách thức']];
  const MODES = {
    free: 'Thách đấu tự do', battle: 'Đại chiến (tự ghép cặp)', champion: 'Săn nhà vô địch',
    cup: 'Tranh cúp Công lý', alliance: 'Liên minh xanh – đỏ'
  };
  const ANSWER_MODES = { leader: 'Trưởng nhóm trả lời', vote: 'Biểu quyết tập thể', rotate: 'Luân phiên thành viên' };

  const CHARACTERS = [
    { id: 'aureon', name: 'AUREON', title: 'Thẩm phán tối cao', sex: 'Nam', h: 195, role: 'Phán quyết', weapon: 'Đại chùy Phán quyết', skill: 'review', ult: 'Phán quyết cuối cùng', quote: 'Mọi phán quyết đều phải có căn cứ.', colors: ['#151515', '#B78A45', '#721E2D', '#ADB5BD'], tier: 1 },
    { id: 'themira', name: 'THEMIRA', title: 'Nữ thần Công lý', sex: 'Nữ', h: 178, role: 'Cân bằng', weapon: 'Cán cân và trường kiếm', skill: 'eliminate', ult: 'Cán cân định đoạt', quote: 'Hãy để chứng cứ lên tiếng.', colors: ['#F3EFE3', '#D4AF37', '#BDE6FA', '#D5DADF'], tier: 2 },
    { id: 'valtor', name: 'VALTOR', title: 'Hộ vệ Hiến pháp', sex: 'Nam', h: 208, role: 'Phòng thủ', weapon: 'Đại khiên Hiến pháp', skill: 'guard', ult: 'Thành trì Hiến pháp', quote: 'Ta giữ vững những nguyên tắc đã được xác lập.', colors: ['#3D5A73', '#1F3346', '#8FA9BF', '#6B4A2B'], tier: 2 },
    { id: 'nyxara', name: 'NYXARA', title: 'Luật sư Bóng đêm', sex: 'Nữ', h: 170, role: 'Phản công', weapon: 'Song đoản kiếm Phản biện', skill: 'swap', ult: 'Bác bỏ lập luận', quote: 'Lập luận của bạn còn thiếu một căn cứ.', colors: ['#1C1424', '#3A2850', '#9B6BD6', '#6E6A78'], tier: 1 },
    { id: 'ragnor', name: 'RAGNOR', title: 'Chiến binh Pháp quyền', sex: 'Nam', h: 198, role: 'Tấn công', weapon: 'Đại đao Thực thi', skill: 'decisive', ult: 'Hỏa đao quyết định', quote: 'Ta đã sẵn sàng. Hãy bắt đầu.', colors: ['#1A1A1A', '#7A1E16', '#E0662A', '#8B5A3C'], tier: 2 },
    { id: 'elaria', name: 'ELARIA', title: 'Cung thủ Chân lý', sex: 'Nữ', h: 176, role: 'Tầm xa', weapon: 'Cung Chân lý', skill: 'hint', ult: 'Mưa tên Chân lý', quote: 'Mỗi chứng cứ đều cần được kiểm tra.', colors: ['#4B5B32', '#6B4E31', '#7CD67A', '#3A2A1C'], tier: 2 },
    { id: 'orion', name: 'ORION', title: 'Hiền giả Tri thức', sex: 'Nam', h: 185, role: 'Chiến thuật', weapon: 'Pháp trượng và Đại pháp điển', skill: 'lookup', ult: 'Đại pháp điển', quote: 'Hãy đọc kỹ điều kiện trước khi kết luận.', colors: ['#24305E', '#B08D3C', '#5BB6F0', '#D8D2C2'], tier: 2 },
    { id: 'voltara', name: 'VOLTARA', title: 'Kiểm sát viên Sấm sét', sex: 'Nữ', h: 182, role: 'Tốc độ', weapon: 'Trường thương Lôi điện', skill: 'extend', ult: 'Lôi đình truy xét', quote: 'Tôi đề nghị xem xét lại căn cứ này.', colors: ['#B9BCC6', '#5B3B8C', '#C9A8FF', '#2A2A33'], tier: 2 },
    { id: 'kaizen', name: 'KAIZEN', title: 'Chấp pháp giả', sex: 'Nam', h: 188, role: 'Cận chiến', weapon: 'Song quyền Kỷ cương', skill: 'second', ult: 'Chấn quyền Kỷ cương', quote: 'Đã đến lúc đối chiếu hành vi với quy định.', colors: ['#2E2F33', '#1E8C84', '#5FF2E0', '#6E7076'], tier: 2 },
    { id: 'seraphina', name: 'SERAPHINA', title: 'Người bảo vệ Công lý', sex: 'Nữ', h: 180, role: 'Hỗ trợ', weapon: 'Song phiến Phượng hoàng', skill: 'restore', ult: 'Phượng hoàng tái sinh', quote: 'Công lý cần được bảo vệ bằng hiểu biết.', colors: ['#7A1620', '#F1E6D0', '#E8B04A', '#B8893A'], tier: 1 }
  ];
  const SKILLS = {
    review: { name: 'Xem xét lại', desc: 'Đổi lựa chọn một lần sau khi đã chốt, trước khi công bố đáp án.' },
    eliminate: { name: 'Cân bằng', desc: 'Loại bỏ một phương án sai.' },
    guard: { name: 'Bảo hộ', desc: 'Giảm 20% số điểm bị mất nếu thua trận (quỹ hệ thống chi trả).' },
    swap: { name: 'Phản biện', desc: 'Đổi câu hỏi hiện tại bằng câu dự phòng cùng mức độ.' },
    decisive: { name: 'Quyết đoán', desc: 'Thêm 20% mức cược làm điểm thưởng nếu thắng (quỹ hệ thống chi trả).' },
    hint: { name: 'Truy tìm', desc: 'Hiển thị gợi ý đã được giảng viên duyệt.' },
    lookup: { name: 'Tra cứu', desc: 'Hiển thị đoạn kiến thức liên quan trong bài giảng.' },
    extend: { name: 'Gia hạn', desc: 'Cộng thêm 10 giây cho câu hiện tại.' },
    second: { name: 'Cơ hội thứ hai', desc: 'Nếu trả lời sai câu này, được trả lời một câu thay thế cùng mức độ.' },
    restore: { name: 'Phục hồi', desc: 'Hoàn lại 20% điểm cược nếu thua (quỹ hệ thống chi trả).' }
  };

  const DEFAULT_CFG = {
    course: 'Pháp luật đại cương', school: 'Trường Đại học Y Dược Cần Thơ',
    teams: 10, startPoints: 1000, hp: 1000, damage: 100, qPerMatch: 10,
    time: { NB: 20, TH: 25, VD: 40, VDC: 60 }, respondSec: 20, counterSec: 15,
    minWager: 50, maxRatio: 0.3, rounds: 3, concurrent: 5,
    skills: false, sound: true, effects3d: true, mode: 'free', answerMode: 'leader',
    commonWager: 100, maxNegotiations: 2, maxRefusals: 2, tieBreakMax: 3,
    explainEach: true, revealSec: 5, introSec: 6, shortAnim: false,
    chapters: [], strictNoReuse: false, uniqueChars: true,
    championBonus: 100, championWindowSec: 8, cupQualRounds: 3,
    roomHours: 4, voteTieSec: 5, leaderOfflineSec: 15, teamOfflineSec: 5, maxPauseSec: 60
  };

  // ---------- tiện ích ----------
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function rnd(n) { return Math.floor(Math.random() * n); }
  function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function seededShuffle(a, seed) {
    a = a.slice(); let x = seed || 1;
    for (let i = a.length - 1; i > 0; i--) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; const j = x % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function fmt(n) { return Number(n || 0).toLocaleString('vi-VN'); }

  // ---------- khởi tạo ----------
  function createState(cfgIn, now) {
    const cfg = Object.assign(clone(DEFAULT_CFG), cfgIn || {});
    cfg.time = Object.assign(clone(DEFAULT_CFG.time), (cfgIn && cfgIn.time) || {});
    const code = String(100000 + rnd(900000));
    const s = {
      v: 1, seq: 0,
      room: { code, createdAt: now, expiresAt: now + cfg.roomHours * 3600e3, status: 'lobby', locked: false, paused: false, round: 0, roundStatus: 'idle', cupStage: null, ended: false },
      cfg, teams: [], members: {}, challenges: [], matches: [], bank: [],
      usedRound: {}, groupRound: {}, seen: {}, seenGroup: {}, usage: {},
      tx: [], audit: [], fund: 0, adjust: 0, events: [], notes: [], nextId: 1
    };
    buildTeams(s);
    return s;
  }
  // dụng cụ công lý: biểu tượng cho điểm mà nhóm nắm giữ; thắng trận lấy một dụng cụ của đối thủ
  const ITEMS = {
    cancan: { name: 'Cán cân Công lý', icon: '⚖️' }, bua: { name: 'Búa Phán quyết', icon: '🔨' }, boluat: { name: 'Bộ luật', icon: '📕' },
    condau: { name: 'Con dấu', icon: '🔏' }, cuon: { name: 'Cuộn Văn bản', icon: '📜' }, khien: { name: 'Khiên Hiến pháp', icon: '🛡️' },
    kiem: { name: 'Kiếm Công lý', icon: '🗡️' }, chiakhoa: { name: 'Chìa khóa Pháp quyền', icon: '🗝️' }, chungthu: { name: 'Chứng thư điểm', icon: '📃' }
  };
  const ITEM_ORDER = ['cancan', 'bua', 'boluat', 'condau', 'cuon', 'khien', 'kiem', 'chiakhoa'];
  function startItems(id) {
    const out = [];
    for (let k = 0; k < 5; k++) out.push({ id: 'I' + id + '-' + (k + 1), type: ITEM_ORDER[(id + k * 3) % ITEM_ORDER.length], owner0: id });
    return out;
  }
  function buildTeams(s) {
    const n = Math.max(2, Math.min(20, s.cfg.teams | 0));
    const old = s.teams;
    s.teams = [];
    for (let i = 1; i <= n; i++) {
      const o = old.find(t => t.id === i);
      s.teams.push(o || {
        id: i, name: 'Nhóm ' + pad2(i), char: null, skin: 0, leaderId: null, deputyId: null,
        points: s.cfg.startPoints, locked: 0, w: 0, d: 0, l: 0, correct: 0, answered: 0,
        staked: 0, gained: 0, lost: 0, refusals: 0, playedRound: 0, opponents: [], lastOpp: null,
        byes: 0, alliance: i % 2 ? 'xanh' : 'đỏ', rotateQueue: [], items: startItems(i)
      });
      if (!s.teams[s.teams.length - 1].items) s.teams[s.teams.length - 1].items = startItems(i);
    }
    Object.values(s.members).forEach(m => { if (m.teamId > n) m.teamId = n; });
  }
  function uid(s, p) { return p + (s.nextId++); }
  function team(s, id) { return s.teams.find(t => t.id === id); }
  function teamMembers(s, tid) { return Object.values(s.members).filter(m => m.teamId === tid); }
  function onlineMembers(s, tid) { return teamMembers(s, tid).filter(m => m.online); }
  function avail(t) { return t.points - t.locked; }
  function event(s, now, type, data) {
    s.seq++;
    s.events.push(Object.assign({ seq: s.seq, t: now, type }, data || {}));
    if (s.events.length > 300) s.events.splice(0, s.events.length - 300);
  }
  function note(s, now, text, tid) {
    s.notes.push({ t: now, text, team: tid || 0 });
    if (s.notes.length > 80) s.notes.splice(0, s.notes.length - 80);
  }
  function audit(s, now, actor, action, reason, before, after) {
    s.audit.push({ t: now, actor: actor && actor.role === 'teacher' ? 'Giảng viên' : (actor && actor.name) || 'Hệ thống', action, reason: reason || '', before: before === undefined ? '' : before, after: after === undefined ? '' : after });
  }
  function txn(s, now, type, teamId, amount, matchId, noteText) {
    s.tx.push({ id: s.tx.length + 1, t: now, type, team: teamId, amount, match: matchId || '', note: noteText || '' });
  }

  // ---------- cược ----------
  function wagerLimits(s, a, b) {
    const ta = team(s, a), tb = team(s, b);
    const minP = Math.min(avail(ta), avail(tb));
    const max = Math.floor((s.cfg.maxRatio * minP) / 10) * 10;
    if (max >= s.cfg.minWager) return { min: s.cfg.minWager, max, mode: 'normal' };
    if (max >= 10) return { min: 10, max, mode: 'low' };
    return { min: 0, max: 0, mode: 'none' };
  }
  function clampWager(s, a, b, w) {
    const L = wagerLimits(s, a, b);
    if (L.mode === 'none') return 0;
    w = Math.round((w || 0) / 10) * 10;
    return Math.max(L.min, Math.min(L.max, w));
  }
  function validWager(s, a, b, w) {
    const L = wagerLimits(s, a, b);
    if (L.mode === 'none') return w === 0 ? null : 'Một nhóm có số dư quá thấp: trận đấu không cược.';
    if (w % 10) return 'Mức cược phải là bội số của 10.';
    if (w < L.min || w > L.max) return 'Mức cược phải trong khoảng ' + L.min + '–' + L.max + ' điểm.';
    return null;
  }

  // ---------- ngân hàng câu hỏi ----------
  function normQuestion(q, i) {
    const lv = String(q.level || q.muc_do || q.lv || 'NB').toUpperCase().replace(/\s/g, '');
    const map = { 'NHẬNBIẾT': 'NB', 'THÔNGHIỂU': 'TH', 'VẬNDỤNG': 'VD', 'VẬNDỤNGCAO': 'VDC' };
    const level = LEVELS.includes(lv) ? lv : (map[lv] || 'NB');
    let options = q.options;
    if (!options) {
      options = ['A', 'B', 'C', 'D'].map(k => q[k] || q['phuong_an_' + k.toLowerCase()] || q[k.toLowerCase()]).filter(x => x != null && x !== '')
        .map((text, j) => ({ id: 'o' + (j + 1), text: String(text) }));
    } else options = options.map((o, j) => typeof o === 'string' ? { id: 'o' + (j + 1), text: o } : { id: o.id || 'o' + (j + 1), text: String(o.text) });
    let correct = q.correct || q.dap_an;
    if (correct && /^[A-D]$/i.test(String(correct))) correct = 'o' + ('ABCD'.indexOf(String(correct).toUpperCase()) + 1);
    return {
      id: String(q.id || q.ma || ('Q' + pad2(i + 1))), course: q.course || q.hoc_phan || 'Pháp luật đại cương',
      chapter: String(q.chapter || q.chuong || '1'), lesson: q.lesson || q.bai || '', topic: q.topic || q.chu_de || '',
      outcome: q.outcome || q.cdr || '', level, text: String(q.text || q.cau_hoi || ''), options, correct,
      explain: q.explain || q.giai_thich || '', basis: q.basis || q.can_cu || '', law: q.law || q.can_cu_phap_luat || '',
      hint: q.hint || q.goi_y || '', updated: q.updated || q.ngay_cap_nhat || '', status: q.status || q.trang_thai || 'approved',
      time: q.time || q.thoi_gian || null, group: String(q.group || q.nhom_tuong_duong || q.id || ('G' + i)), sample: !!q.sample
    };
  }
  function validateQuestion(q) {
    const e = [];
    if (!q.text) e.push('thiếu nội dung');
    if (q.options.length < 2) e.push('ít hơn 2 phương án');
    if (!q.options.some(o => o.id === q.correct)) e.push('đáp án đúng không khớp phương án');
    if (q.options.some(o => /cả\s+[a-d]\s+(và|,)|tất cả các (phương án|đáp án) (trên|đều)|cả ba|không phương án nào|A và B|B và C/i.test(o.text))) e.push('phương án phụ thuộc thứ tự, cần biên tập trước khi xáo trộn');
    return e;
  }
  function bankReport(s) {
    const cfg = s.cfg, n = s.teams.length;
    const pool = s.bank.filter(q => q.status === 'approved' && inScope(s, q));
    const per = {}; LEVELS.forEach(l => { per[l] = pool.filter(q => q.level === l).length; });
    const groupsPer = {}; LEVELS.forEach(l => { groupsPer[l] = new Set(pool.filter(q => q.level === l).map(q => q.group)).size; });
    const problems = s.bank.map(q => ({ id: q.id, errs: validateQuestion(q) })).filter(x => x.errs.length);
    const pending = s.bank.filter(q => q.status !== 'approved').length;
    const needRound = {}, needStrict = {}, needTeam = {};
    LEVELS.forEach(l => {
      needRound[l] = STRUCTURE[l] * (n - (n % 2));
      needStrict[l] = Math.ceil(needRound[l] * cfg.rounds * 1.2);
      needTeam[l] = STRUCTURE[l] * cfg.rounds;
    });
    const warnings = [];
    const allGroups = new Set(pool.map(q => q.group)).size;
    const sumRound = LEVELS.reduce((a, l) => a + needRound[l], 0), sumTeam = LEVELS.reduce((a, l) => a + needTeam[l], 0);
    if (allGroups < sumRound) warnings.push('Cần ' + sumRound + ' câu khác nhau cho một lượt, hiện có ' + allGroups + ' nhóm câu tương đương.');
    if (allGroups < sumTeam + 2) warnings.push('Mỗi nhóm cần ' + sumTeam + ' câu không lặp trong ' + cfg.rounds + ' lượt, cộng dự phòng.');
    LEVELS.forEach(l => {
      if (groupsPer[l] < needRound[l]) warnings.push(LEVEL_NAME[l] + ': nên có ' + needRound[l] + ' câu cho một lượt, hiện có ' + groupsPer[l] + '; phần thiếu sẽ lấy câu mức độ gần nhất.');
      if (cfg.strictNoReuse && groupsPer[l] < needStrict[l]) warnings.push(LEVEL_NAME[l] + ' (chế độ không dùng lại câu trong buổi): đề xuất ' + needStrict[l] + ' câu, hiện có ' + groupsPer[l] + '.');
    });
    if (problems.length) warnings.push(problems.length + ' câu có lỗi định dạng hoặc cần biên tập.');
    if (pending) warnings.push(pending + ' câu chưa được kiểm duyệt nên không được đưa vào trận.');
    const totalRec = Object.values(needStrict).reduce((a, b) => a + b, 0);
    return { total: s.bank.length, usable: pool.length, per, groupsPer, needRound, needStrict, totalRec, problems, pending, warnings, ok: !warnings.some(w => /^Cần \d+ câu khác nhau|^Mỗi nhóm cần/.test(w)) };
  }
  function inScope(s, q) { return !s.cfg.chapters || !s.cfg.chapters.length || s.cfg.chapters.includes(String(q.chapter)); }
  function drawQuestion(s, tid, level, round, exclude) {
    const usedR = s.usedRound[round] || {}, grpR = s.groupRound[round] || {};
    const seen = s.seen[tid] || {}, seenG = s.seenGroup[tid] || {};
    const base = s.bank.filter(q => q.status === 'approved' && inScope(s, q) && q.level === level && !exclude[q.id]);
    const tiers = [
      q => !usedR[q.id] && !grpR[q.group] && !seen[q.id] && !seenG[q.group] && (!s.cfg.strictNoReuse || !s.usage[q.id]),
      q => !usedR[q.id] && !grpR[q.group] && !seen[q.id] && !seenG[q.group],
      q => !usedR[q.id] && !seen[q.id] && !seenG[q.group]
    ];
    for (let i = 0; i < tiers.length + 1; i++) {
      const f = tiers[i] || (q => !seen[q.id] && !seenG[q.group]);
      const c = base.filter(f);
      if (c.length) {
        const minU = Math.min(...c.map(q => s.usage[q.id] || 0));
        const best = c.filter(q => (s.usage[q.id] || 0) === minU);
        if (i === tiers.length) { s.relaxed = (s.relaxed || 0) + 1; s.notes.push({ t: Date.now(), text: 'Ngân hàng không đủ câu riêng biệt cho lượt ' + round + ' (' + LEVEL_NAME[level] + '): đã dùng lại một câu đã cấp cho nhóm khác trong lượt. Nên bổ sung câu hỏi.', team: 0 }); }
        return best[rnd(best.length)];
      }
    }
    return null;
  }
  function markUsed(s, tid, q, round) {
    (s.usedRound[round] = s.usedRound[round] || {})[q.id] = true;
    (s.groupRound[round] = s.groupRound[round] || {})[q.group] = true;
    (s.seen[tid] = s.seen[tid] || {})[q.id] = true;
    (s.seenGroup[tid] = s.seenGroup[tid] || {})[q.group] = true;
    s.usage[q.id] = (s.usage[q.id] || 0) + 1;
  }
  function makeAssign(s, q, tid) {
    return { qid: q.id, level: q.level, order: shuffle(q.options.map(o => o.id)), status: 'open', pick: null, votes: {}, correct: null, eliminated: [], responder: null, tieWindow: null, extra: 0, lockedAt: null };
  }

  // ---------- trận đấu ----------
  function teamBusy(s, tid) {
    return s.matches.some(m => (m.a === tid || m.b === tid) && !['settled', 'refunded'].includes(m.status));
  }
  function pendingOf(s, tid) {
    return s.challenges.find(c => (c.from === tid || c.to === tid) && (c.status === 'pending' || c.status === 'countered'));
  }
  function canPlayRound(s, tid) { const t = team(s, tid); return t.playedRound < s.room.round; }

  const NEAR_LEVEL = { NB: ['TH', 'VD', 'VDC'], TH: ['NB', 'VD', 'VDC'], VD: ['TH', 'VDC', 'NB'], VDC: ['VD', 'TH', 'NB'] };
  function startMatch(s, now, a, b, wager, kind) {
    const cfg = s.cfg, round = s.room.round;
    const seq = shuffle(LEVELS.flatMap(l => Array(STRUCTURE[l]).fill(l))).slice(0, cfg.qPerMatch);
    while (seq.length < cfg.qPerMatch) seq.push(LEVELS[seq.length % 3]);
    const m = {
      id: uid(s, 'M'), round, a, b, wager, kind: kind || s.cfg.mode, status: 'intro', created: now,
      phaseEnd: now + (cfg.shortAnim ? 3 : cfg.introSec) * 1000, seq, idx: 0, hp: {}, sides: {}, tb: 0, result: null,
      settled: false, pausedLeft: null, pauseReason: '', stage: s.room.cupStage || null, log: []
    };
    const plan = {}; const tmp = [];
    const rollback = () => tmp.forEach(([id, g]) => { delete s.usedRound[round][id]; delete s.groupRound[round][g]; });
    for (const tid of [a, b]) {
      const qs = []; const excl = {};
      for (const lv of seq) {
        let q = drawQuestion(s, tid, lv, round, excl);
        if (!q) for (const alt of NEAR_LEVEL[lv]) { q = drawQuestion(s, tid, alt, round, excl); if (q) { if (!s._lvNote) { s._lvNote = 1; note(s, now, 'Ngân hàng thiếu câu ' + LEVEL_NAME[lv] + ': đã dùng câu mức độ gần nhất thay thế. Nên bổ sung câu theo đủ bốn mức độ.'); } break; } }
        if (!q) rollback();
        if (!q) return { error: 'Ngân hàng thiếu câu ' + LEVEL_NAME[lv] + ' cho ' + team(s, tid).name + '. Hãy bổ sung câu hỏi hoặc điều chỉnh phạm vi.' };
        excl[q.id] = true; qs.push(q);
        if (!(s.usedRound[round] || {})[q.id]) tmp.push([q.id, q.group]);
        // đánh dấu tạm để nhóm kia không trùng trong lượt
        (s.usedRound[round] = s.usedRound[round] || {})[q.id] = true;
        (s.groupRound[round] = s.groupRound[round] || {})[q.group] = true;
      }
      plan[tid] = qs;
    }
    for (const tid of [a, b]) {
      plan[tid].forEach(q => markUsed(s, tid, q, round));
      m.hp[tid] = cfg.hp;
      m.sides[tid] = { qs: plan[tid].map(q => makeAssign(s, q, tid)), correct: 0, combo: 0, maxCombo: 0, skillUsed: null, armed: {}, tb: [] };
    }
    // khóa điểm
    for (const tid of [a, b]) {
      const t = team(s, tid);
      t.locked += wager; t.staked += wager; t.playedRound = round;
      t.opponents.push(tid === a ? b : a); t.lastOpp = tid === a ? b : a;
      if (wager) txn(s, now, 'Khóa điểm', tid, wager, m.id, 'Khóa ' + wager + ' điểm cược');
    }
    s.matches.push(m);
    event(s, now, 'matchStart', { match: m.id, a, b, wager });
    note(s, now, team(s, a).name + ' gặp ' + team(s, b).name + ' — cược ' + wager + ' điểm.');
    return { match: m };
  }
  function cur(m, tid) {
    const sd = m.sides[tid];
    if (m.status === 'tiebreak') return sd.tb[m.tb - 1];
    return sd.qs[m.idx];
  }
  function qtime(s, m, asg) {
    const q = s.bank.find(x => x.id === asg.qid);
    return ((q && q.time) || s.cfg.time[asg.level] || 25) * 1000;
  }
  function openQuestion(s, now, m) {
    m.status = m.tb ? 'tiebreak' : 'playing';
    for (const tid of [m.a, m.b]) {
      const asg = cur(m, tid);
      asg.status = 'open'; asg.openedAt = now; asg.deadline = now + qtime(s, m, asg);
      if (s.cfg.answerMode === 'rotate') asg.responder = nextResponder(s, tid);
    }
    m.phase = 'answer';
    event(s, now, 'question', { match: m.id, idx: m.idx, tb: m.tb });
  }
  function nextResponder(s, tid) {
    const t = team(s, tid);
    const mem = teamMembers(s, tid);
    if (!mem.length) return null;
    const ids = mem.map(x => x.id);
    t.rotateQueue = (t.rotateQueue || []).filter(id => ids.includes(id));
    if (!t.rotateQueue.length) t.rotateQueue = shuffle(ids);
    const online = t.rotateQueue.filter(id => s.members[id] && s.members[id].online);
    const pick = online.length ? online[0] : t.rotateQueue[0];
    t.rotateQueue = t.rotateQueue.filter(id => id !== pick);
    return pick;
  }
  function teamDecision(s, m, tid, asg, now, force) {
    // trả về optId đã chốt hoặc null; trong chế độ biểu quyết có thể mở cửa sổ phân định 5 giây
    if (s.cfg.answerMode !== 'vote') return asg.pick;
    const tally = {}; Object.values(asg.votes).forEach(o => { tally[o] = (tally[o] || 0) + 1; });
    const ranked = Object.entries(tally).sort((x, y) => y[1] - x[1]);
    if (!ranked.length) return null;
    const top = ranked.filter(r => r[1] === ranked[0][1]).map(r => r[0]);
    if (top.length === 1) return top[0];
    if (asg.tiePick && top.includes(asg.tiePick)) return asg.tiePick;
    if (!asg.tieWindow) { asg.tieWindow = { opts: top, end: now + s.cfg.voteTieSec * 1000 }; return undefined; }
    if (now >= asg.tieWindow.end || force) return asg.tieWindow.opts[0];
    return undefined;
  }
  function tryLock(s, now, m, tid, force) {
    const asg = cur(m, tid);
    if (!asg || asg.status !== 'open') return;
    if (s.cfg.answerMode === 'vote') {
      const online = onlineMembers(s, tid);
      const all = online.length && online.every(x => asg.votes[x.id]);
      if (!all && !force && !asg.closeVote) return;
      const d = teamDecision(s, m, tid, asg, now, false);
      if (d === undefined) return; // đang chờ trưởng nhóm phân định
      asg.pick = d;
    } else if (!asg.pick && !force) return;
    asg.status = 'locked'; asg.lockedAt = now;
    event(s, now, 'locked', { match: m.id, team: tid });
  }
  function resolveQuestion(s, now, m) {
    const res = {};
    for (const tid of [m.a, m.b]) {
      const asg = cur(m, tid);
      const q = s.bank.find(x => x.id === asg.qid);
      asg.correct = !!(asg.pick && asg.pick === q.correct);
      asg.status = 'resolved'; asg.resolvedAt = now;
      res[tid] = asg.correct;
      // thống kê thành viên
      Object.entries(asg.votes).forEach(([mid, o]) => {
        const mm = s.members[mid]; if (!mm) return;
        mm.stats.answered++; if (o === q.correct) mm.stats.correct++;
        mm.stats.timeSum += Math.max(0, ((asg.voteAt && asg.voteAt[mid]) || now) - asg.openedAt);
        (mm.stats.wrongTopics = mm.stats.wrongTopics || {});
        if (o !== q.correct) mm.stats.wrongTopics[q.topic || ('Chương ' + q.chapter)] = 1;
      });
      if (s.cfg.answerMode !== 'vote' && asg.pick) {
        const who = asg.responder || team(s, tid).leaderId; const mm = s.members[who];
        if (mm) { mm.stats.answered++; if (asg.correct) mm.stats.correct++; mm.stats.timeSum += Math.max(0, (asg.lockedAt || now) - asg.openedAt); }
      }
      q.stats = q.stats || { used: 0, correct: 0, skip: 0, opts: {}, timeSum: 0 };
      q.stats.used++; if (asg.correct) q.stats.correct++; if (!asg.pick) q.stats.skip++;
      if (asg.pick) q.stats.opts[asg.pick] = (q.stats.opts[asg.pick] || 0) + 1;
      q.stats.timeSum += Math.max(0, (asg.lockedAt || now) - asg.openedAt);
    }
    // Cơ hội thứ hai (Kaizen): nếu sai và đã kích hoạt, cấp câu thay thế cho bên đó
    if (!m.tb) for (const tid of [m.a, m.b]) {
      const sd = m.sides[tid];
      if (sd.armed.second && !res[tid]) {
        sd.armed.second = false;
        const old = cur(m, tid);
        const q = drawQuestion(s, tid, old.level, m.round, Object.fromEntries(sd.qs.map(x => [x.qid, 1])));
        if (q) {
          markUsed(s, tid, q, m.round);
          const asg = makeAssign(s, q, tid); asg.replaces = old.qid; asg.secondChance = true;
          sd.qs[m.idx] = asg; asg.openedAt = now; asg.deadline = now + qtime(s, m, asg);
          if (s.cfg.answerMode === 'rotate') asg.responder = nextResponder(s, tid);
          sd.oldAttempt = old;
          // bên kia giữ nguyên kết quả, chờ câu thay thế
          m.waitSecond = tid;
          event(s, now, 'secondChance', { match: m.id, team: tid });
          return;
        }
      }
    }
    applyExchange(s, now, m);
  }
  function applyExchange(s, now, m) {
    const ra = cur(m, m.a).correct, rb = cur(m, m.b).correct;
    const dmg = s.cfg.damage;
    if (!m.tb) {
      if (ra) m.hp[m.b] = Math.max(0, m.hp[m.b] - dmg);
      if (rb) m.hp[m.a] = Math.max(0, m.hp[m.a] - dmg);
    }
    for (const [tid, ok] of [[m.a, ra], [m.b, rb]]) {
      const sd = m.sides[tid], t = team(s, tid);
      if (!m.tb) {
        t.answered++;
        if (ok) { sd.correct++; t.correct++; sd.combo++; sd.maxCombo = Math.max(sd.maxCombo, sd.combo); } else sd.combo = 0;
      }
    }
    m.waitSecond = null;
    m.phase = 'reveal'; m.phaseEnd = now + (s.cfg.shortAnim ? 2.5 : s.cfg.revealSec) * 1000;
    m.log.push({ idx: m.idx, tb: m.tb, a: ra, b: rb, hpA: m.hp[m.a], hpB: m.hp[m.b] });
    event(s, now, 'exchange', { match: m.id, idx: m.idx, lv: m.tb ? null : m.seq[m.idx], tb: m.tb, a: m.a, b: m.b, ra, rb, comboA: m.sides[m.a].combo, comboB: m.sides[m.b].combo, hpA: m.hp[m.a], hpB: m.hp[m.b] });
  }
  function advance(s, now, m) {
    const cfg = s.cfg;
    if (m.tb) {
      const ra = cur(m, m.a).correct, rb = cur(m, m.b).correct;
      if (ra !== rb) return finishMatch(s, now, m, ra ? m.a : m.b, 'Câu hỏi phụ');
      if (m.tb >= cfg.tieBreakMax) return finishMatch(s, now, m, null, 'Hòa sau ' + cfg.tieBreakMax + ' câu phụ');
      return startTieBreak(s, now, m);
    }
    if (m.idx + 1 < m.seq.length) { m.idx++; openQuestion(s, now, m); return; }
    const ca = m.sides[m.a].correct, cb = m.sides[m.b].correct;
    if (ca !== cb) return finishMatch(s, now, m, ca > cb ? m.a : m.b, 'Nhiều câu đúng hơn');
    startTieBreak(s, now, m);
  }
  function startTieBreak(s, now, m) {
    m.tb++;
    for (const tid of [m.a, m.b]) {
      const sd = m.sides[tid];
      const excl = Object.fromEntries(sd.qs.concat(sd.tb).map(x => [x.qid, 1]));
      let q = drawQuestion(s, tid, 'TH', m.round, excl) || drawQuestion(s, tid, 'VD', m.round, excl) || drawQuestion(s, tid, 'NB', m.round, excl);
      if (!q) return finishMatch(s, now, m, null, 'Hòa (không đủ câu hỏi phụ)');
      markUsed(s, tid, q, m.round);
      sd.tb.push(makeAssign(s, q, tid));
    }
    event(s, now, 'tiebreak', { match: m.id, n: m.tb });
    openQuestion(s, now, m);
  }
  function finishMatch(s, now, m, winner, reason) {
    m.status = 'finished'; m.phase = 'end';
    m.result = { winner, reason, ca: m.sides[m.a].correct, cb: m.sides[m.b].correct, hpA: m.hp[m.a], hpB: m.hp[m.b] };
    settle(s, now, m);
  }
  function settle(s, now, m) {
    if (m.settled) return; // quyết toán đúng một lần
    m.settled = true;
    const C = m.wager, ta = team(s, m.a), tb = team(s, m.b), w = m.result.winner;
    ta.locked -= C; tb.locked -= C;
    const delta = {}; delta[m.a] = 0; delta[m.b] = 0;
    if (w) {
      const win = team(s, w), lose = w === m.a ? tb : ta;
      win.points += C; lose.points -= C; win.w++; lose.l++; win.gained += C; lose.lost += C;
      delta[win.id] += C; delta[lose.id] -= C;
      if (C) { txn(s, now, 'Chuyển điểm', lose.id, -C, m.id, 'Thua trận'); txn(s, now, 'Chuyển điểm', win.id, C, m.id, 'Thắng trận'); }
      if (C) m.item = takeItem(s, win, lose, C, m.id);
      const bonus = (tid, amt, why) => { if (amt > 0) { team(s, tid).points += amt; s.fund += amt; delta[tid] += amt; team(s, tid).gained += amt; txn(s, now, 'Quỹ hệ thống', tid, amt, m.id, why); } };
      const ws = m.sides[win.id], ls = m.sides[lose.id];
      if (s.cfg.skills) {
        if (ws.armed.decisive) bonus(win.id, Math.round(C * 0.2), 'Kỹ năng Quyết đoán');
        if (ls.armed.guard) bonus(lose.id, Math.round(C * 0.2), 'Kỹ năng Bảo hộ');
        if (ls.armed.restore) bonus(lose.id, Math.round(C * 0.2), 'Kỹ năng Phục hồi');
      }
      if (m.kind === 'champion' && m.champion && m.champion === lose.id && s.cfg.championBonus) bonus(win.id, s.cfg.championBonus, 'Thưởng đánh bại nhà vô địch');
      // cảnh báo nghi vấn chuyển điểm
      const L = Math.max(1, Math.floor(s.cfg.maxRatio * Math.min(win.points - C, lose.points + C) / 10) * 10);
      const blanks = ls.qs.filter(x => !x.pick).length;
      if (C >= 0.8 * L && (m.sides[lose.id].correct <= 1 || blanks >= 7)) {
        audit(s, now, null, 'Cảnh báo', 'Nghi vấn chuyển điểm: ' + lose.name + ' thua với ' + m.sides[lose.id].correct + ' câu đúng, ' + blanks + ' câu bỏ trống, mức cược ' + C + '. Đề nghị giảng viên xem xét.', '', m.id);
        m.flag = true;
      }
    } else {
      ta.d++; tb.d++;
      if (C) { txn(s, now, 'Hoàn điểm', m.a, 0, m.id, 'Hòa — mở khóa ' + C); txn(s, now, 'Hoàn điểm', m.b, 0, m.id, 'Hòa — mở khóa ' + C); }
    }
    m.delta = delta;
    m.status = 'settled'; m.settledAt = now;
    event(s, now, 'settle', { match: m.id, winner: w, delta, wager: C, item: m.item || null });
    note(s, now, w ? team(s, w).name + ' thắng ' + (w === m.a ? tb : ta).name + ' (' + m.result.ca + '–' + m.result.cb + '), +' + C + ' điểm' + (m.item ? ', lấy ' + m.item.name : '') + '.' : ta.name + ' hòa ' + tb.name + ', hoàn điểm cược.');
    cupProgress(s, now);
    checkRoundDone(s, now);
  }
  function takeItem(s, win, lose, C, mid) {
    if (!lose.items) lose.items = [];
    if (!win.items) win.items = [];
    let it = lose.items.pop();
    if (!it) it = { id: 'C' + (s.nextId++), type: 'chungthu', owner0: lose.id };
    it.value = C; it.from = lose.id; it.match = mid;
    win.items.push(it);
    return { id: it.id, type: it.type, name: ITEMS[it.type].name, icon: ITEMS[it.type].icon, from: lose.id, to: win.id, value: C };
  }
  function refundMatch(s, now, m, actor, reason) {
    if (m.settled) return { error: 'Trận đã quyết toán, không thể hủy.' };
    m.settled = true; m.status = 'refunded'; m.result = { winner: null, reason: 'Hủy: ' + (reason || '') };
    for (const tid of [m.a, m.b]) { const t = team(s, tid); t.locked -= m.wager; t.staked -= m.wager; txn(s, now, 'Hoàn điểm', tid, 0, m.id, 'Hủy trận — mở khóa ' + m.wager); }
    audit(s, now, actor, 'Hủy trận và hoàn điểm', reason, m.id, 'refunded');
    event(s, now, 'refund', { match: m.id });
    checkRoundDone(s, now);
    return { ok: true };
  }

  // ---------- lượt đấu, ghép cặp ----------
  function checkRoundDone(s, now) {
    if (s.room.roundStatus !== 'open') return;
    const active = s.matches.some(m => m.round === s.room.round && !['settled', 'refunded'].includes(m.status));
    const eligible = s.teams.filter(t => canPlayRound(s, t.id) && !t.byeRound);
    if (!active && eligible.length <= 1) {
      endRound(s, now, null, 'Tất cả các nhóm đã thi đấu');
    }
  }
  function autoNeeded(s) { return true; }
  function endRound(s, now, actor, reason) {
    s.challenges.forEach(c => { if (c.status === 'pending' || c.status === 'countered') { c.status = 'cancelled'; unlockChallenge(s, c); } });
    const eligible = s.teams.filter(t => canPlayRound(s, t.id));
    eligible.forEach(t => { if (!t.byeRound) { t.byes++; t.byeRound = s.room.round; } });
    s.room.roundStatus = 'done';
    event(s, now, 'roundEnd', { round: s.room.round });
    note(s, now, 'Kết thúc lượt ' + s.room.round + (reason ? ' — ' + reason : '') + '.');
    if (actor) audit(s, now, actor, 'Kết thúc lượt', reason, s.room.round, '');
  }
  function unlockChallenge() { /* điểm chỉ khóa khi trận bắt đầu */ }
  function pairTeams(s, ids, opts) {
    // ghép cặp tránh lặp đối thủ lượt trước; xếp theo điểm gần nhau
    opts = opts || {};
    let pool = ids.slice().sort((x, y) => team(s, y).points - team(s, x).points);
    let bye = null;
    if (pool.length % 2) {
      const sorted = pool.slice().sort((x, y) => team(s, x).byes - team(s, y).byes || team(s, x).points - team(s, y).points);
      bye = sorted[0]; pool = pool.filter(x => x !== bye);
    }
    const allowed = (x, y) => {
      if (opts.alliance && team(s, x).alliance === team(s, y).alliance) return false;
      return true;
    };
    let best = null, bestScore = Infinity;
    for (let tries = 0; tries < 300; tries++) {
      const p = tries === 0 ? pool.slice() : shuffle(pool);
      const pairs = []; const used = {}; let score = 0; let ok = true;
      for (const x of p) {
        if (used[x]) continue; used[x] = 1;
        const cand = p.filter(y => !used[y] && allowed(x, y));
        if (!cand.length) { ok = false; break; }
        cand.sort((y1, y2) => rep(x, y1) - rep(x, y2) || Math.abs(team(s, x).points - team(s, y1).points) - Math.abs(team(s, x).points - team(s, y2).points));
        const y = cand[0]; used[y] = 1; pairs.push([x, y]); score += rep(x, y) * 1000 + Math.abs(team(s, x).points - team(s, y).points) / 100;
      }
      if (ok && score < bestScore) { best = pairs; bestScore = score; if (score < 1) break; }
    }
    function rep(x, y) { const t = team(s, x); return (t.lastOpp === y ? 10 : 0) + t.opponents.filter(o => o === y).length; }
    return { pairs: best || [], bye };
  }
  function startRound(s, now, actor) {
    if (s.room.roundStatus === 'open') return { error: 'Lượt hiện tại chưa kết thúc.' };
    if (s.room.cupStage && s.room.cupStage !== 'qual') return { error: 'Đang ở vòng loại trực tiếp của chế độ tranh cúp.' };
    const rep = bankReport(s);
    if (!rep.ok) return { error: 'Ngân hàng câu hỏi chưa đủ: ' + rep.warnings.slice(0, 3).join(' ') };
    const noTeam = s.teams.filter(t => !teamMembers(s, t.id).length);
    s.room.round++; s.room.roundStatus = 'open'; s.room.status = 'running';
    s.teams.forEach(t => { t.refusals = 0; t.byeRound = 0; });
    event(s, now, 'roundStart', { round: s.room.round });
    note(s, now, 'Bắt đầu lượt ' + s.room.round + ' — ' + MODES[s.cfg.mode] + '.');
    if (actor) audit(s, now, actor, 'Bắt đầu lượt', MODES[s.cfg.mode], s.room.round - 1, s.room.round);
    if (s.cfg.mode === 'cup' && !s.room.cupStage) s.room.cupStage = 'qual';
    if (['battle', 'alliance', 'cup'].includes(s.cfg.mode)) autoPair(s, now, null, true);
    return { ok: true, emptyTeams: noTeam.length };
  }
  function autoPair(s, now, actor, proposal) {
    if (s.room.roundStatus !== 'open') return { error: 'Chưa mở lượt đấu.' };
    const ids = s.teams.filter(t => canPlayRound(s, t.id) && !teamBusy(s, t.id) && !pendingOf(s, t.id)).map(t => t.id);
    if (ids.length < 2) return { error: 'Không còn đủ nhóm để ghép cặp.' };
    const { pairs, bye } = pairTeams(s, ids, { alliance: s.cfg.mode === 'alliance' });
    if (bye) { const t = team(s, bye); t.byes++; t.byeRound = s.room.round; t.playedRound = s.room.round; note(s, now, t.name + ' nghỉ lượt này (số nhóm lẻ), không nhận thêm điểm.'); }
    const out = [];
    for (const [x, y] of pairs) {
      const w = clampWager(s, x, y, s.cfg.commonWager);
      if (proposal && s.cfg.mode !== 'free') {
        // lời thách đấu do hệ thống tạo: không được từ chối, được thương lượng, hết giờ thì tự chấp nhận
        const c = { id: uid(s, 'C'), from: x, to: y, wager: w, status: 'pending', negotiations: 0, turn: 'to', deadline: now + s.cfg.respondSec * 1000, created: now, system: true, noRefuse: true };
        s.challenges.push(c); event(s, now, 'challenge', { from: x, to: y, wager: w, system: true });
        out.push(c.id);
      } else {
        const r = startMatch(s, now, x, y, w, s.cfg.mode);
        if (r.error) return r; out.push(r.match.id);
      }
    }
    if (actor) audit(s, now, actor, 'Tự động ghép cặp', pairs.map(p => team(s, p[0]).name + '–' + team(s, p[1]).name).join('; '), '', out.join(','));
    return { ok: true, pairs, bye };
  }
  function cupProgress(s, now) {
    if (s.cfg.mode !== 'cup' || !s.room.cupStage || s.room.cupStage === 'qual' || s.room.cupStage === 'done') return;
    const stageMatches = s.matches.filter(m => m.stage === s.room.cupStage);
    if (stageMatches.some(m => !['settled', 'refunded'].includes(m.status))) return;
    if (s.room.cupStage === 'semi') {
      const res = stageMatches.map(m => ({ w: m.result.winner || higher(s, m.a, m.b), l: m.result.winner ? (m.result.winner === m.a ? m.b : m.a) : lower(s, m.a, m.b) }));
      s.room.cupStage = 'final'; s.room.roundStatus = 'open'; s.room.round++;
      s.teams.forEach(t => { if (![res[0].w, res[0].l, res[1].w, res[1].l].includes(t.id)) t.playedRound = s.room.round; });
      s.room.cup.final = [res[0].w, res[1].w]; s.room.cup.third = [res[0].l, res[1].l];
      startMatch(s, now, res[0].w, res[1].w, clampWager(s, res[0].w, res[1].w, s.cfg.commonWager), 'cup');
      startMatch(s, now, res[0].l, res[1].l, clampWager(s, res[0].l, res[1].l, s.cfg.commonWager), 'cup');
      s.matches.slice(-2).forEach((m, i) => { m.stage = 'final'; m.label = i ? 'Tranh hạng ba' : 'Chung kết'; });
      note(s, now, 'Bắt đầu chung kết và tranh hạng ba.');
    } else if (s.room.cupStage === 'final') {
      const [fin, third] = stageMatches;
      const champ = fin.result.winner || higher(s, fin.a, fin.b);
      const tw = third.result.winner || higher(s, third.a, third.b);
      s.room.cup.champion = champ; s.room.cup.second = champ === fin.a ? fin.b : fin.a; s.room.cup.thirdPlace = tw;
      s.room.cupStage = 'done';
      event(s, now, 'cupDone', { champion: champ });
      note(s, now, 'Nhà vô địch Cúp Công lý: ' + team(s, champ).name + '.');
    }
  }
  function higher(s, a, b) { return ranking(s).findIndex(t => t.id === a) < ranking(s).findIndex(t => t.id === b) ? a : b; }
  function lower(s, a, b) { return higher(s, a, b) === a ? b : a; }
  function startCupKnockout(s, now, actor) {
    if (s.cfg.mode !== 'cup') return { error: 'Chỉ dùng trong chế độ tranh cúp.' };
    if (s.room.roundStatus === 'open') return { error: 'Hãy kết thúc lượt vòng loại hiện tại.' };
    if (s.teams.length < 4) return { error: 'Cần ít nhất 4 nhóm.' };
    const r = ranking(s).slice(0, 4).map(t => t.id);
    s.room.round++; s.room.roundStatus = 'open'; s.room.cupStage = 'semi'; s.room.cup = { top4: r };
    s.teams.forEach(t => { if (!r.includes(t.id)) t.playedRound = s.room.round; });
    const m1 = startMatch(s, now, r[0], r[3], clampWager(s, r[0], r[3], s.cfg.commonWager), 'cup');
    if (m1.error) return m1;
    const m2 = startMatch(s, now, r[1], r[2], clampWager(s, r[1], r[2], s.cfg.commonWager), 'cup');
    if (m2.error) return m2;
    m1.match.stage = m2.match.stage = 'semi'; m1.match.label = 'Bán kết 1'; m2.match.label = 'Bán kết 2';
    audit(s, now, actor, 'Bắt đầu bán kết', r.map(id => team(s, id).name).join(', '));
    return { ok: true };
  }

  // ---------- thách đấu ----------
  function eligibleTarget(s, from, to) {
    if (from === to) return 'Không thể tự thách đấu.';
    if (s.room.roundStatus !== 'open') return 'Lượt đấu chưa mở.';
    if (s.room.paused) return 'Phòng đang tạm dừng.';
    if (!canPlayRound(s, from)) return 'Nhóm đã thi đấu trong lượt này.';
    if (!canPlayRound(s, to)) return 'Đối thủ đã thi đấu trong lượt này.';
    if (teamBusy(s, to)) return 'Đối thủ đang thi đấu.';
    if (teamBusy(s, from)) return 'Nhóm đang thi đấu.';
    if (pendingOf(s, from)) return 'Nhóm đang có một lời thách đấu chưa kết thúc.';
    if (pendingOf(s, to) && !(s.cfg.mode === 'champion' && isChampion(s, to))) return 'Đối thủ đang xử lý một lời thách đấu khác.';
    const tf = team(s, from);
    if (tf.lastOpp === to) {
      const others = s.teams.filter(t => t.id !== from && t.id !== to && canPlayRound(s, t.id) && !teamBusy(s, t.id) && !pendingOf(s, t.id));
      if (others.length) return 'Không đấu cùng một đối thủ trong hai lượt liên tiếp khi còn đối thủ khác phù hợp.';
    }
    return null;
  }
  function isChampion(s, tid) { return s.room.round > 1 || s.matches.length ? ranking(s)[0].id === tid : false; }
  function closeChallenge(s, c, status) { c.status = status; c.closedAt = Date.now(); }
  function acceptChallenge(s, now, c) {
    c.status = 'accepted';
    const r = startMatch(s, now, c.from, c.to, c.wager, s.cfg.mode);
    if (r.error) { c.status = 'cancelled'; note(s, now, r.error); return r; }
    if (s.cfg.mode === 'champion' && isChampionTeam(s, c.to)) r.match.champion = c.to;
    c.match = r.match.id;
    return r;
  }
  function isChampionTeam(s, tid) { return ranking(s)[0].id === tid; }

  // ---------- xếp hạng ----------
  function ranking(s) {
    const h2h = (x, y) => {
      const ms = s.matches.filter(m => m.status === 'settled' && ((m.a === x.id && m.b === y.id) || (m.a === y.id && m.b === x.id)) && m.result.winner);
      let sc = 0; ms.forEach(m => { sc += m.result.winner === x.id ? -1 : 1; }); return sc;
    };
    return s.teams.slice().sort((x, y) => y.points - x.points || y.correct - x.correct || y.w - x.w || h2h(x, y) || x.id - y.id);
  }

  // ---------- hành động ----------
  function dispatch(s, a, actor, now) {
    try { return act(s, a, actor || {}, now); } catch (e) { return { error: 'Lỗi xử lý: ' + e.message }; }
  }
  function needTeacher(actor) { return actor.role === 'teacher' ? null : 'Chỉ giảng viên được thực hiện thao tác này.'; }
  function memberOf(s, actor) { const m = actor.memberId && s.members[actor.memberId]; return m || null; }
  function isLeader(s, m) { return m && team(s, m.teamId).leaderId === m.id; }

  function act(s, a, actor, now) {
    const T = needTeacher(actor);
    switch (a.type) {
      // ----- giảng viên -----
      case 'config': {
        if (T) return { error: T };
        const before = clone(s.cfg);
        if (s.room.round > 0 && a.cfg.teams && a.cfg.teams !== s.cfg.teams) return { error: 'Không đổi số nhóm khi trò chơi đã bắt đầu.' };
        Object.assign(s.cfg, a.cfg);
        if (a.cfg.time) s.cfg.time = Object.assign({}, before.time, a.cfg.time);
        if (a.cfg.teams) buildTeams(s);
        if (a.cfg.startPoints && s.room.round === 0) s.teams.forEach(t => { t.points = s.cfg.startPoints; });
        const changed = Object.keys(a.cfg).filter(k => JSON.stringify(before[k]) !== JSON.stringify(s.cfg[k]));
        if (changed.length) audit(s, now, actor, 'Cấu hình', changed.join(', '), changed.map(k => k + '=' + JSON.stringify(before[k])).join('; '), changed.map(k => k + '=' + JSON.stringify(s.cfg[k])).join('; '));
        return { ok: true };
      }
      case 'lockTeams': if (T) return { error: T }; s.room.locked = !!a.locked; audit(s, now, actor, a.locked ? 'Khóa danh sách nhóm' : 'Mở khóa danh sách nhóm'); return { ok: true };
      case 'renameTeam': { if (T) return { error: T }; const t = team(s, a.team); audit(s, now, actor, 'Đổi tên nhóm', '', t.name, a.name); t.name = String(a.name).slice(0, 40); return { ok: true }; }
      case 'importMembers': {
        if (T) return { error: T };
        let n = 0;
        for (const r of a.rows || []) {
          const tid = Math.min(s.teams.length, Math.max(1, parseInt(r.team, 10) || ((n % s.teams.length) + 1)));
          const id = uid(s, 'S');
          s.members[id] = mkMember(id, r, tid, false, now);
          const t = team(s, tid); if (!t.leaderId) t.leaderId = id; else if (!t.deputyId) t.deputyId = id;
          n++;
        }
        audit(s, now, actor, 'Nhập danh sách sinh viên', n + ' sinh viên');
        return { ok: true, n };
      }
      case 'autoGroup': {
        if (T) return { error: T };
        const list = shuffle(Object.values(s.members));
        s.teams.forEach(t => { t.leaderId = null; t.deputyId = null; });
        list.forEach((m, i) => { m.teamId = (i % s.teams.length) + 1; const t = team(s, m.teamId); if (!t.leaderId) t.leaderId = m.id; else if (!t.deputyId) t.deputyId = m.id; });
        audit(s, now, actor, 'Phân nhóm tự động', list.length + ' sinh viên');
        return { ok: true };
      }
      case 'moveMember': {
        if (T) return { error: T };
        const m = s.members[a.member]; if (!m) return { error: 'Không tìm thấy sinh viên.' };
        const old = m.teamId; fixLeaderOnLeave(s, m); m.teamId = a.team;
        const t = team(s, a.team); if (!t.leaderId) t.leaderId = m.id; else if (!t.deputyId) t.deputyId = m.id;
        audit(s, now, actor, 'Chuyển nhóm', m.name, old, a.team); return { ok: true };
      }
      case 'removeMember': {
        if (T) return { error: T };
        const m = s.members[a.member]; if (!m) return { error: 'Không tìm thấy sinh viên.' };
        fixLeaderOnLeave(s, m); delete s.members[a.member]; audit(s, now, actor, 'Xóa thành viên', m.name); return { ok: true };
      }
      case 'setLeader': {
        if (T) return { error: T };
        const t = team(s, a.team); const before = t.leaderId; t.leaderId = a.member;
        if (t.deputyId === a.member) t.deputyId = before;
        audit(s, now, actor, 'Chỉ định trưởng nhóm', t.name, nameOf(s, before), nameOf(s, a.member)); return { ok: true };
      }
      case 'importQuestions': {
        if (T) return { error: T };
        const list = (a.questions || []).map((q, i) => normQuestion(q, i + s.bank.length));
        if (a.replace) { if (s.room.round > 0) return { error: 'Không thay toàn bộ ngân hàng khi trò chơi đã bắt đầu; hãy dùng chế độ bổ sung.' }; s.bank = []; }
        const ids = new Set(s.bank.map(q => q.id));
        let added = 0, dup = 0;
        list.forEach(q => { if (ids.has(q.id)) { dup++; return; } ids.add(q.id); s.bank.push(q); added++; });
        audit(s, now, actor, 'Nhập ngân hàng câu hỏi', added + ' câu' + (dup ? ', bỏ qua ' + dup + ' mã trùng' : ''));
        return { ok: true, added, dup };
      }
      case 'setQuestionCorrect': {
        if (T) return { error: T };
        const q = s.bank.find(x => x.id === a.qid); if (!q) return { error: 'Không tìm thấy câu.' };
        const i = 'ABCD'.indexOf(String(a.correct || '').toUpperCase());
        if (i < 0 || !q.options[i]) return { error: 'Phương án không hợp lệ.' };
        const before = 'ABCD'[q.options.findIndex(o => o.id === q.correct)] || '';
        q.correct = q.options[i].id;
        audit(s, now, actor, 'Sửa đáp án đúng', q.id, before, 'ABCD'[i]); return { ok: true };
      }
      case 'setQuestionStatus': {
        if (T) return { error: T };
        const q = s.bank.find(x => x.id === a.qid); if (!q) return { error: 'Không tìm thấy câu.' };
        audit(s, now, actor, 'Kiểm duyệt câu hỏi', q.id, q.status, a.status); q.status = a.status; return { ok: true };
      }
      case 'startRound': if (T) return { error: T }; return startRound(s, now, actor);
      case 'endRound': if (T) return { error: T }; if (s.room.roundStatus !== 'open') return { error: 'Không có lượt đang mở.' }; endRound(s, now, actor, a.reason || 'Giảng viên kết thúc lượt'); return { ok: true };
      case 'autoPair': if (T) return { error: T }; return autoPair(s, now, actor, false);
      case 'manualPair': {
        if (T) return { error: T };
        const e = eligibleTarget(s, a.a, a.b);
        if (e && !/hai lượt liên tiếp|lời thách đấu/.test(e)) return { error: e };
        const w = clampWager(s, a.a, a.b, a.wager || s.cfg.commonWager);
        s.challenges.forEach(c => { if ((c.status === 'pending' || c.status === 'countered') && [c.from, c.to].some(x => x === a.a || x === a.b)) c.status = 'cancelled'; });
        const r = startMatch(s, now, a.a, a.b, w, s.cfg.mode); if (r.error) return r;
        audit(s, now, actor, 'Ghép cặp thủ công', team(s, a.a).name + ' – ' + team(s, a.b).name, '', 'cược ' + w);
        return { ok: true };
      }
      case 'pauseAll': {
        if (T) return { error: T };
        s.room.paused = !!a.paused;
        s.matches.forEach(m => { if (!m.settled && m.status !== 'refunded') a.paused ? pauseM(s, now, m, 'Tạm dừng toàn phòng') : resumeM(s, now, m); });
        audit(s, now, actor, a.paused ? 'Tạm dừng toàn bộ phòng' : 'Tiếp tục toàn bộ phòng', a.reason);
        return { ok: true };
      }
      case 'pauseMatch': {
        if (T) return { error: T };
        const m = s.matches.find(x => x.id === a.match); if (!m || m.settled) return { error: 'Trận không hợp lệ.' };
        a.paused ? pauseM(s, now, m, a.reason || 'Giảng viên tạm dừng') : resumeM(s, now, m);
        audit(s, now, actor, a.paused ? 'Tạm dừng trận' : 'Tiếp tục trận', a.reason, m.id); return { ok: true };
      }
      case 'voidQuestion': {
        if (T) return { error: T };
        const m = s.matches.find(x => x.id === a.match); if (!m || m.settled) return { error: 'Trận không hợp lệ.' };
        if (m.phase !== 'answer') return { error: 'Chỉ hủy câu khi đang trong thời gian trả lời.' };
        const out = [];
        for (const tid of (a.team ? [a.team] : [m.a, m.b])) {
          const sd = m.sides[tid], old = cur(m, tid);
          const q = drawQuestion(s, tid, old.level, m.round, Object.fromEntries(sd.qs.concat(sd.tb).map(x => [x.qid, 1])));
          if (!q) return { error: 'Không còn câu dự phòng cùng mức độ.' };
          markUsed(s, tid, q, m.round);
          const asg = makeAssign(s, q, tid); asg.openedAt = now; asg.deadline = now + qtime(s, m, asg); asg.replaces = old.qid;
          if (m.tb) sd.tb[m.tb - 1] = asg; else sd.qs[m.idx] = asg;
          out.push(old.qid + '→' + q.id);
          const bq = s.bank.find(x => x.id === old.qid); if (bq) { bq.flagged = (bq.flagged || 0) + 1; bq.flagReason = a.reason || ''; }
        }
        audit(s, now, actor, 'Hủy câu hỏi có sai sót, cấp câu thay thế', a.reason, m.id, out.join(', '));
        event(s, now, 'question', { match: m.id, idx: m.idx, replaced: true });
        return { ok: true };
      }
      case 'cancelMatch': {
        if (T) return { error: T };
        const m = s.matches.find(x => x.id === a.match); if (!m) return { error: 'Không tìm thấy trận.' };
        return refundMatch(s, now, m, actor, a.reason || 'Giảng viên hủy trận');
      }
      case 'adjustPoints': {
        if (T) return { error: T };
        if (!a.reason) return { error: 'Cần ghi lý do điều chỉnh.' };
        const t = team(s, a.team); const before = t.points; t.points += a.delta | 0; s.adjust += a.delta | 0;
        txn(s, now, 'Điều chỉnh', t.id, a.delta | 0, '', a.reason);
        audit(s, now, actor, 'Điều chỉnh điểm', a.reason, before, t.points); return { ok: true };
      }
      case 'startCup': if (T) return { error: T }; return startCupKnockout(s, now, actor);
      case 'finishGame': {
        if (T) return { error: T };
        if (s.room.roundStatus === 'open') endRound(s, now, actor, 'Kết thúc trò chơi');
        s.room.status = 'ended'; s.room.ended = true;
        event(s, now, 'gameEnd', { top: ranking(s).slice(0, 3).map(t => t.id) });
        audit(s, now, actor, 'Công bố kết quả');
        return { ok: true };
      }

      case 'focus': { if (T) return { error: T }; s.room.focus = a.match || null; return { ok: true }; }
      // ----- sinh viên -----
      case 'join': {
        const tid = parseInt(a.team, 10);
        if (!team(s, tid)) return { error: 'Nhóm không hợp lệ.' };
        if (!a.name || !a.mssv) return { error: 'Vui lòng nhập họ tên và mã số sinh viên.' };
        if (now > s.room.expiresAt) return { error: 'Phòng đã hết hạn.' };
        const exist = Object.values(s.members).find(m => m.mssv && String(m.mssv).trim().toLowerCase() === String(a.mssv).trim().toLowerCase());
        if (exist) {
          if (s.room.locked && exist.teamId !== tid) return { error: 'Danh sách nhóm đã khóa; bạn thuộc ' + team(s, exist.teamId).name + '.' };
          if (!s.room.locked && exist.teamId !== tid && !teamBusy(s, exist.teamId)) { fixLeaderOnLeave(s, exist); exist.teamId = tid; const t = team(s, tid); if (!t.leaderId) t.leaderId = exist.id; }
          exist.name = a.name; exist.cls = a.cls || exist.cls; exist.online = true; exist.lastSeen = now;
          return { ok: true, member: exist.id, rejoin: true };
        }
        if (s.room.locked) return { error: 'Giảng viên đã khóa danh sách nhóm.' };
        const id = uid(s, 'S');
        s.members[id] = mkMember(id, a, tid, !!a.bot, now);
        s.members[id].online = true;
        const t = team(s, tid);
        if (!t.leaderId) t.leaderId = id; else if (!t.deputyId) t.deputyId = id;
        event(s, now, 'join', { team: tid });
        return { ok: true, member: id };
      }
      case 'presence': {
        const m = s.members[a.member]; if (!m) return { ok: true };
        if (actor.role !== 'server' && actor.memberId !== a.member) return { error: 'Không hợp lệ.' };
        m.online = !!a.online; m.lastSeen = now; return { ok: true };
      }
      case 'pickChar': {
        const m = memberOf(s, actor); if (!isLeader(s, m)) return { error: 'Chỉ trưởng nhóm được chọn nhân vật.' };
        const t = team(s, m.teamId);
        if (teamBusy(s, t.id)) return { error: 'Không đổi nhân vật trong trận.' };
        const ch = CHARACTERS.find(c => c.id === a.char); if (!ch) return { error: 'Nhân vật không hợp lệ.' };
        const taken = s.teams.filter(x => x.id !== t.id && x.char === a.char);
        if (taken.length && (s.cfg.uniqueChars && s.teams.length <= 10)) return { error: ch.name + ' đã được ' + taken[0].name + ' chọn.' };
        t.char = a.char; t.skin = taken.length; event(s, now, 'pickChar', { team: t.id, char: a.char });
        return { ok: true };
      }
      case 'challenge': {
        const m = memberOf(s, actor); if (!isLeader(s, m)) return { error: 'Chỉ trưởng nhóm được gửi lời thách đấu.' };
        const from = m.teamId, to = parseInt(a.to, 10);
        if (!team(s, to)) return { error: 'Đối thủ không hợp lệ.' };
        if (s.cfg.mode === 'battle' || s.cfg.mode === 'alliance' || (s.cfg.mode === 'cup' && s.room.cupStage !== 'qual')) return { error: 'Chế độ này do hệ thống ghép cặp.' };
        const e = eligibleTarget(s, from, to); if (e) return { error: e };
        if (!team(s, from).char) return { error: 'Nhóm cần chọn nhân vật trước.' };
        const w = Number(a.wager) | 0; const we = validWager(s, from, to, w); if (we) return { error: we };
        const c = { id: uid(s, 'C'), from, to, wager: w, status: 'pending', negotiations: 0, turn: 'to', deadline: now + s.cfg.respondSec * 1000, created: now };
        if (s.cfg.mode === 'champion' && isChampionTeam(s, to) && s.room.round > 0) {
          c.status = 'queued'; c.deadline = now + s.cfg.championWindowSec * 1000; c.championQueue = true;
          s.challenges.push(c); note(s, now, team(s, from).name + ' gửi lời thách đấu nhà vô địch.', from);
          return { ok: true, id: c.id, queued: true };
        }
        s.challenges.push(c);
        event(s, now, 'challenge', { from, to, wager: w, id: c.id });
        return { ok: true, id: c.id };
      }
      case 'respond': {
        const m = memberOf(s, actor); const c = s.challenges.find(x => x.id === a.id);
        if (!c || !['pending', 'countered'].includes(c.status)) return { error: 'Lời thách đấu không còn hiệu lực.' };
        if (!isLeader(s, m)) return { error: 'Chỉ trưởng nhóm được phản hồi.' };
        const turnTeam = c.turn === 'to' ? c.to : c.from;
        if (m.teamId !== turnTeam) return { error: 'Chưa đến lượt nhóm bạn phản hồi.' };
        if (a.answer === 'accept') {
          if (c.system) c.wager = clampWager(s, c.from, c.to, c.wager);
          const we = validWager(s, c.from, c.to, c.wager); if (we) return { error: we };
          event(s, now, 'accept', { from: c.from, to: c.to });
          return acceptChallenge(s, now, c);
        }
        if (a.answer === 'refuse') {
          if (c.noRefuse) return { error: 'Trận do hệ thống ghép, không được từ chối; có thể đề nghị mức cược khác.' };
          if (c.turn === 'from') { c.status = 'cancelled'; event(s, now, 'refuse', { from: c.from, to: c.to, cancel: true }); return { ok: true }; }
          if (c.noRefuse) return { error: 'Trận do hệ thống ghép, không được từ chối; có thể đề nghị mức cược khác.' };
          const t = team(s, m.teamId);
          if (t.refusals >= s.cfg.maxRefusals) return { error: 'Nhóm đã dùng hết ' + s.cfg.maxRefusals + ' lần từ chối trong lượt này.' };
          t.refusals++; c.status = 'refused'; event(s, now, 'refuse', { from: c.from, to: c.to });
          return { ok: true };
        }
        if (a.answer === 'counter') {
          if (c.negotiations >= s.cfg.maxNegotiations) return { error: 'Đã thương lượng tối đa ' + s.cfg.maxNegotiations + ' lần.' };
          const w = Number(a.wager) | 0; const we = validWager(s, c.from, c.to, w); if (we) return { error: we };
          c.wager = w; c.negotiations++; c.status = 'countered'; c.turn = c.turn === 'to' ? 'from' : 'to';
          c.deadline = now + s.cfg.counterSec * 1000;
          event(s, now, 'counter', { from: c.from, to: c.to, wager: w });
          return { ok: true };
        }
        return { error: 'Phản hồi không hợp lệ.' };
      }
      case 'cancelChallenge': {
        const m = memberOf(s, actor); const c = s.challenges.find(x => x.id === a.id);
        if (!c || !isLeader(s, m) || c.from !== m.teamId || !['pending', 'queued'].includes(c.status)) return { error: 'Không thể hủy.' };
        c.status = 'cancelled'; return { ok: true };
      }
      case 'answer': {
        const mem = memberOf(s, actor); if (!mem) return { error: 'Chưa tham gia phòng.' };
        const m = s.matches.find(x => x.id === a.match); if (!m || m.settled || m.phase !== 'answer') return { error: 'Không trong thời gian trả lời.' };
        if (m.status === 'paused') return { error: 'Trận đang tạm dừng.' };
        const tid = mem.teamId; if (!m.sides[tid]) return { error: 'Bạn không thuộc trận này.' };
        if (m.waitSecond && m.waitSecond !== tid) return { error: 'Đang chờ đối thủ trả lời câu thay thế.' };
        const asg = cur(m, tid);
        if (asg.status !== 'open') return { error: 'Nhóm đã chốt đáp án.' };
        if (now > asg.deadline + asg.extra) return { error: 'Đã hết giờ.' };
        if (!asg.order.includes(a.opt) || asg.eliminated.includes(a.opt)) return { error: 'Phương án không hợp lệ.' };
        const mode = s.cfg.answerMode;
        if (mode === 'leader') {
          if (!isLeader(s, mem)) return { error: 'Trong chế độ này, trưởng nhóm chọn và xác nhận đáp án.' };
          asg.pick = a.opt; if (a.confirm) tryLock(s, now, m, tid);
        } else if (mode === 'rotate') {
          if (asg.responder !== mem.id) return { error: 'Lượt này do ' + nameOf(s, asg.responder) + ' trả lời.' };
          asg.pick = a.opt; if (a.confirm) tryLock(s, now, m, tid);
        } else {
          if (asg.votes[mem.id]) return { error: 'Bạn đã gửi phiếu cho câu này.' };
          asg.votes[mem.id] = a.opt; (asg.voteAt = asg.voteAt || {})[mem.id] = now;
          mem.stats.votes++;
          tryLock(s, now, m, tid);
        }
        checkBothLocked(s, now, m);
        return { ok: true };
      }
      case 'closeVote': {
        const mem = memberOf(s, actor); if (!isLeader(s, mem)) return { error: 'Chỉ trưởng nhóm.' };
        const m = s.matches.find(x => x.id === a.match); if (!m || m.phase !== 'answer') return { error: 'Không hợp lệ.' };
        const asg = cur(m, mem.teamId); if (!Object.keys(asg.votes).length) return { error: 'Chưa có phiếu nào.' };
        asg.closeVote = true; tryLock(s, now, m, mem.teamId); checkBothLocked(s, now, m); return { ok: true };
      }
      case 'tieDecide': {
        const mem = memberOf(s, actor); if (!isLeader(s, mem)) return { error: 'Chỉ trưởng nhóm phân định.' };
        const m = s.matches.find(x => x.id === a.match); if (!m) return { error: 'Không hợp lệ.' };
        const asg = cur(m, mem.teamId); if (!asg.tieWindow || !asg.tieWindow.opts.includes(a.opt)) return { error: 'Không có phương án đồng hạng.' };
        asg.tiePick = a.opt; tryLock(s, now, m, mem.teamId); checkBothLocked(s, now, m); return { ok: true };
      }
      case 'skill': {
        const mem = memberOf(s, actor); if (!isLeader(s, mem)) return { error: 'Chỉ trưởng nhóm kích hoạt kỹ năng.' };
        if (!s.cfg.skills) return { error: 'Giảng viên chưa bật kỹ năng chiến thuật.' };
        const m = s.matches.find(x => x.id === a.match); if (!m || m.settled) return { error: 'Không trong trận.' };
        if (m.tb) return { error: 'Không dùng kỹ năng trong câu hỏi phụ.' };
        const tid = mem.teamId, sd = m.sides[tid], t = team(s, tid);
        if (sd.skillUsed) return { error: 'Mỗi nhóm chỉ dùng kỹ năng một lần trong trận.' };
        const ch = CHARACTERS.find(c => c.id === t.char); const sk = ch && ch.skill;
        const asg = cur(m, tid); const q = s.bank.find(x => x.id === asg.qid);
        if (m.phase !== 'answer') return { error: 'Chỉ kích hoạt trong thời gian trả lời.' };
        switch (sk) {
          case 'review': if (asg.status !== 'locked') return { error: 'Dùng sau khi nhóm đã chốt đáp án.' }; asg.status = 'open'; asg.pick = null; asg.votes = {}; asg.closeVote = false; asg.tieWindow = null; break;
          case 'eliminate': { if (asg.status !== 'open') return { error: 'Nhóm đã chốt.' }; const wrong = asg.order.filter(o => o !== q.correct && !asg.eliminated.includes(o)); asg.eliminated.push(wrong[rnd(wrong.length)]); break; }
          case 'swap': {
            if (asg.status !== 'open') return { error: 'Nhóm đã chốt.' };
            const nq = drawQuestion(s, tid, asg.level, m.round, Object.fromEntries(sd.qs.map(x => [x.qid, 1])));
            if (!nq) return { error: 'Không còn câu dự phòng cùng mức độ.' };
            markUsed(s, tid, nq, m.round); const na = makeAssign(s, nq, tid); na.openedAt = now; na.deadline = asg.deadline; na.replaces = asg.qid; na.responder = asg.responder; sd.qs[m.idx] = na; break;
          }
          case 'hint': if (!q.hint) return { error: 'Câu này chưa có gợi ý được giảng viên duyệt.' }; asg.showHint = true; break;
          case 'lookup': if (!q.basis) return { error: 'Câu này chưa có căn cứ bài giảng.' }; asg.showBasis = true; break;
          case 'extend': asg.extra += 10000; asg.deadline += 10000; break;
          case 'second': sd.armed.second = true; break;
          case 'guard': case 'decisive': case 'restore': sd.armed[sk] = true; break;
          default: return { error: 'Nhân vật không có kỹ năng.' };
        }
        sd.skillUsed = sk;
        event(s, now, 'skill', { match: m.id, team: tid, skill: sk });
        return { ok: true };
      }
      default: return { error: 'Thao tác không xác định: ' + a.type };
    }
  }
  function nameOf(s, id) { return (s.members[id] && s.members[id].name) || '—'; }
  function mkMember(id, r, tid, bot, now) {
    return { id, name: String(r.name || r.ho_ten || '').slice(0, 60), mssv: String(r.mssv || '').slice(0, 20), cls: String(r.cls || r.lop || '').slice(0, 20), teamId: tid, bot, online: !!bot, lastSeen: now, joined: now, stats: { answered: 0, correct: 0, votes: 0, timeSum: 0 } };
  }
  function fixLeaderOnLeave(s, m) {
    const t = team(s, m.teamId);
    if (t.leaderId === m.id) { t.leaderId = t.deputyId && t.deputyId !== m.id ? t.deputyId : (teamMembers(s, t.id).find(x => x.id !== m.id) || {}).id || null; t.deputyId = null; }
    if (t.deputyId === m.id) t.deputyId = null;
  }
  function checkBothLocked(s, now, m) {
    if (m.phase !== 'answer') return;
    const sides = m.waitSecond ? [m.waitSecond] : [m.a, m.b];
    if (sides.every(tid => cur(m, tid).status !== 'open')) {
      if (m.waitSecond) { cur(m, m.waitSecond).correct = null; resolveSecond(s, now, m); }
      else resolveQuestion(s, now, m);
    }
  }
  function resolveSecond(s, now, m) {
    const tid = m.waitSecond; const asg = cur(m, tid); const q = s.bank.find(x => x.id === asg.qid);
    asg.correct = !!(asg.pick && asg.pick === q.correct); asg.status = 'resolved';
    q.stats = q.stats || { used: 0, correct: 0, skip: 0, opts: {}, timeSum: 0 }; q.stats.used++; if (asg.correct) q.stats.correct++;
    applyExchange(s, now, m);
  }
  function pauseM(s, now, m, reason) {
    if (m.status === 'paused') return;
    m.prevStatus = m.status; m.status = 'paused'; m.pauseReason = reason; m.pausedAt = now;
    m.pausedLeft = { phaseEnd: m.phaseEnd ? m.phaseEnd - now : 0, dl: {} };
    for (const tid of [m.a, m.b]) { const asg = m.sides[tid] && cur(m, tid); if (asg && asg.deadline) m.pausedLeft.dl[tid] = asg.deadline - now; }
    event(s, now, 'pause', { match: m.id, reason });
  }
  function resumeM(s, now, m) {
    if (m.status !== 'paused') return;
    m.status = m.prevStatus; m.pauseReason = '';
    if (m.pausedLeft) {
      if (m.phaseEnd) m.phaseEnd = now + m.pausedLeft.phaseEnd;
      for (const tid of [m.a, m.b]) { const asg = cur(m, tid); if (asg && m.pausedLeft.dl[tid] != null) asg.deadline = now + m.pausedLeft.dl[tid]; }
    }
    event(s, now, 'resume', { match: m.id });
  }

  // ---------- đồng hồ (máy chủ) ----------
  function tick(s, now) {
    // lời thách đấu hết hạn
    for (const c of s.challenges) {
      if (c.status === 'queued' && now >= c.deadline) pickChampionChallenger(s, now, c.to);
      if ((c.status === 'pending' || c.status === 'countered') && now >= c.deadline) {
        const responder = c.turn === 'to' ? c.to : c.from;
        if (c.system || (c.turn === 'to' && team(s, c.to).refusals >= s.cfg.maxRefusals)) {
          c.wager = clampWager(s, c.from, c.to, c.system ? c.wager : s.cfg.minWager);
          note(s, now, 'Hết giờ phản hồi: hệ thống tự ghép ' + team(s, c.from).name + ' – ' + team(s, c.to).name + '.');
          acceptChallenge(s, now, c);
        } else { c.status = 'expired'; note(s, now, 'Lời thách đấu của ' + team(s, c.from).name + ' đã hết hạn.', responder); }
      }
    }
    // trưởng nhóm mất kết nối → chuyển quyền
    for (const t of s.teams) {
      const L = s.members[t.leaderId];
      if (L && !L.online && now - L.lastSeen > s.cfg.leaderOfflineSec * 1000) {
        const cand = (t.deputyId && s.members[t.deputyId] && s.members[t.deputyId].online) ? s.members[t.deputyId] : onlineMembers(s, t.id)[0];
        if (cand) { t.deputyId = L.id; t.leaderId = cand.id; audit(s, now, null, 'Chuyển quyền trưởng nhóm', t.name + ': trưởng nhóm mất kết nối', L.name, cand.name); note(s, now, cand.name + ' tạm giữ quyền trưởng nhóm.', t.id); }
      }
    }
    for (const m of s.matches) {
      if (m.settled) continue;
      if (m.status === 'paused') {
        if (m.pauseReason === 'Cả nhóm mất kết nối' && [m.a, m.b].every(tid => onlineMembers(s, tid).length || !teamMembers(s, tid).length)) resumeM(s, now, m);
        continue;
      }
      // cả nhóm mất kết nối
      for (const tid of [m.a, m.b]) {
        const mem = teamMembers(s, tid);
        if (mem.length && mem.every(x => !x.online && now - x.lastSeen > s.cfg.teamOfflineSec * 1000) && m.phase === 'answer') {
          pauseM(s, now, m, 'Cả nhóm mất kết nối'); note(s, now, team(s, tid).name + ' mất kết nối: trận tạm dừng tối đa ' + s.cfg.maxPauseSec + ' giây, giảng viên quyết định.');
        }
      }
      if (m.status === 'paused') continue;
      if (m.status === 'intro' && now >= m.phaseEnd) { openQuestion(s, now, m); continue; }
      if (m.phase === 'answer') {
        for (const tid of (m.waitSecond ? [m.waitSecond] : [m.a, m.b])) {
          const asg = cur(m, tid);
          if (asg.status === 'open') {
            if (asg.tieWindow && now >= asg.tieWindow.end) tryLock(s, now, m, tid, true);
            else if (now >= asg.deadline) tryLock(s, now, m, tid, true);
          }
        }
        checkBothLocked(s, now, m);
      } else if (m.phase === 'reveal' && now >= m.phaseEnd) advance(s, now, m);
    }
    if (s.room.roundStatus === 'open') checkRoundDone(s, now);
  }
  function pickChampionChallenger(s, now, champ) {
    const q = s.challenges.filter(c => c.status === 'queued' && c.to === champ);
    if (!q.length) return;
    const fresh = q.filter(c => !team(s, c.from).opponents.includes(champ));
    const pool = fresh.length ? fresh : q;
    const chosen = pool[rnd(pool.length)];
    q.forEach(c => { if (c !== chosen) { c.status = 'cancelled'; note(s, now, team(s, c.from).name + ' chưa được chọn để thách đấu nhà vô địch.', c.from); } });
    if (teamBusy(s, champ) || pendingOf(s, champ)) { chosen.status = 'cancelled'; return; }
    chosen.status = 'pending'; chosen.deadline = now + s.cfg.respondSec * 1000;
    event(s, now, 'challenge', { from: chosen.from, to: champ, wager: chosen.wager, id: chosen.id, champion: true });
  }

  // ---------- góc nhìn theo người xem (không lộ đáp án) ----------
  function viewFor(s, viewer) {
    const isT = viewer.role === 'teacher';
    const me = viewer.memberId && s.members[viewer.memberId];
    const myTeam = me ? me.teamId : null;
    const v = {
      v: s.v, seq: s.seq, room: s.room, cfg: s.cfg, now: viewer.now,
      teams: s.teams.map(t => Object.assign({}, t, { rotateQueue: undefined, members: isT || t.id === myTeam ? teamMembers(s, t.id).map(m => pubMember(m, isT)) : undefined, memberCount: teamMembers(s, t.id).length, online: onlineMembers(s, t.id).length })),
      ranking: ranking(s).map(t => t.id),
      challenges: s.challenges.filter(c => isT || ['pending', 'countered', 'queued'].includes(c.status) || c.from === myTeam || c.to === myTeam).slice(-40),
      matches: s.matches.map(m => viewMatch(s, m, isT, myTeam, viewer.memberId)),
      events: s.events.slice(-60), notes: s.notes.slice(-30), fund: s.fund,
      me: me ? pubMember(me, true) : null, myTeam, bankInfo: { total: s.bank.length }
    };
    if (isT) {
      v.audit = s.audit.slice(-200); v.tx = s.tx.slice(-300); v.report = bankReport(s);
      v.bank = s.bank.map(q => ({ id: q.id, chapter: q.chapter, level: q.level, topic: q.topic, text: q.text, status: q.status, sample: q.sample, stats: q.stats, used: s.usage[q.id] || 0, flagged: q.flagged, options: q.options.map(o => o.text), key: 'ABCD'[q.options.findIndex(o => o.id === q.correct)] || '' }));
      v.conservation = conservation(s);
    }
    return v;
  }
  function pubMember(m, full) { return { id: m.id, name: m.name, mssv: full ? m.mssv : undefined, cls: full ? m.cls : undefined, teamId: m.teamId, online: m.online, bot: m.bot, stats: full ? m.stats : undefined }; }
  function viewMatch(s, m, isT, myTeam, memberId) {
    const out = { id: m.id, round: m.round, a: m.a, b: m.b, wager: m.wager, kind: m.kind, status: m.status, phase: m.phase, phaseEnd: m.phaseEnd, idx: m.idx, total: m.seq.length, hp: m.hp, tb: m.tb, result: m.result, settled: m.settled, label: m.label, stage: m.stage, pauseReason: m.pauseReason, waitSecond: m.waitSecond, log: m.log, delta: m.delta, flag: isT ? m.flag : undefined, sides: {} };
    for (const tid of [m.a, m.b]) {
      const sd = m.sides[tid];
      const mine = isT || tid === myTeam;
      const asg = m.status === 'intro' ? null : cur(m, tid);
      const side = { correct: sd.correct, combo: sd.combo, maxCombo: sd.maxCombo, skillUsed: sd.skillUsed, status: asg ? asg.status : null, voted: asg ? Object.keys(asg.votes).length : 0 };
      if (mine && asg) {
        const q = s.bank.find(x => x.id === asg.qid);
        const reveal = asg.status === 'resolved';
        const order = memberId && s.cfg.answerMode === 'vote' ? seededShuffle(asg.order, hash(memberId + ':' + asg.qid)) : asg.order;
        side.q = {
          qid: asg.qid, level: asg.level, text: q.text, chapter: q.chapter, topic: q.topic, deadline: asg.deadline, openedAt: asg.openedAt,
          options: order.map(id => ({ id, text: q.options.find(o => o.id === id).text })).filter(o => !asg.eliminated.includes(o.id)),
          pick: asg.pick, myVote: memberId ? asg.votes[memberId] || null : null, responder: asg.responder, responderName: asg.responder ? nameOf(s, asg.responder) : null,
          tie: asg.tieWindow, hint: asg.showHint ? q.hint : null, basisShown: asg.showBasis ? q.basis : null, secondChance: asg.secondChance,
          tally: isT || reveal ? tallyOf(asg) : null
        };
        if (reveal || isT) { side.q.correctId = q.correct; side.q.ok = asg.correct; }
        if (reveal && (s.cfg.explainEach || m.settled)) { side.q.explain = q.explain; side.q.basis = q.basis; side.q.law = q.law; }
        if (reveal && Object.keys(asg.votes).length) side.q.pctCorrect = Math.round(100 * Object.values(asg.votes).filter(o => o === q.correct).length / Object.keys(asg.votes).length);
      }
      if (mine && m.settled) side.review = sd.qs.map(x => { const q = s.bank.find(y => y.id === x.qid); return { qid: x.qid, text: q.text, pick: x.pick ? q.options.find(o => o.id === x.pick).text : null, correct: q.options.find(o => o.id === q.correct).text, ok: x.correct, explain: q.explain, basis: q.basis }; });
      out.sides[tid] = side;
    }
    return out;
  }
  function tallyOf(asg) { const t = {}; Object.values(asg.votes).forEach(o => { t[o] = (t[o] || 0) + 1; }); return t; }
  function conservation(s) {
    const sum = s.teams.reduce((a, t) => a + t.points, 0);
    const expected = s.cfg.startPoints * s.teams.length + s.fund + s.adjust;
    const locked = s.teams.reduce((a, t) => a + t.locked, 0);
    const active = s.matches.filter(m => !m.settled).reduce((a, m) => a + 2 * m.wager, 0);
    return { sum, expected, fund: s.fund, adjust: s.adjust, ok: sum === expected && locked === active && s.teams.every(t => t.locked >= 0), locked, active };
  }

  // ---------- báo cáo ----------
  function report(s) {
    const rk = ranking(s);
    const charName = id => (CHARACTERS.find(c => c.id === id) || {}).name || '';
    const sheets = [];
    sheets.push({ name: 'Tổng hợp', rows: [['Học phần', s.cfg.course], ['Mã phòng', s.room.code], ['Chế độ', MODES[s.cfg.mode]], ['Số nhóm', s.teams.length], ['Số lượt đã đấu', s.room.round], ['Số trận', s.matches.filter(m => m.status === 'settled').length], ['Tổng điểm hiện có', s.teams.reduce((a, t) => a + t.points, 0)], ['Quỹ hệ thống đã chi', s.fund], ['Nhà vô địch', rk[0] ? rk[0].name : '']] });
    sheets.push({ name: 'Kết quả nhóm', rows: [['Hạng', 'Nhóm', 'Nhân vật', 'Số trận', 'Thắng', 'Hòa', 'Thua', 'Câu đúng', 'Tỷ lệ đúng (%)', 'Tổng đã cược', 'Điểm nhận', 'Điểm mất', 'Điểm cuối', 'Dụng cụ đang giữ']].concat(rk.map((t, i) => [i + 1, t.name, charName(t.char), t.w + t.d + t.l, t.w, t.d, t.l, t.correct, t.answered ? Math.round(100 * t.correct / t.answered) : 0, t.staked, t.gained, t.lost, t.points, (t.items || []).length + ' (' + (t.items || []).map(x => ITEMS[x.type].name).join(', ') + ')'])) });
    sheets.push({ name: 'Kết quả sinh viên', rows: [['Họ và tên', 'MSSV', 'Lớp', 'Nhóm', 'Số câu tham gia', 'Số câu đúng', 'Tỷ lệ đúng (%)', 'Thời gian TB (giây)', 'Số phiếu biểu quyết', 'Nội dung cần ôn tập']].concat(Object.values(s.members).filter(m => !m.bot || true).map(m => [m.name, m.mssv, m.cls, team(s, m.teamId).name, m.stats.answered, m.stats.correct, m.stats.answered ? Math.round(100 * m.stats.correct / m.stats.answered) : 0, m.stats.answered ? Math.round(m.stats.timeSum / m.stats.answered / 100) / 10 : 0, m.stats.votes, Object.keys(m.stats.wrongTopics || {}).join('; ')])) });
    sheets.push({ name: 'Lịch sử thi đấu', rows: [['Trận', 'Lượt', 'Nhóm A', 'Nhóm B', 'Mức cược', 'Câu đúng A', 'Câu đúng B', 'HP A', 'HP B', 'Câu phụ', 'Kết quả', 'Lý do', 'Cảnh báo']].concat(s.matches.map(m => [m.label || m.id, m.round, team(s, m.a).name, team(s, m.b).name, m.wager, m.sides[m.a].correct, m.sides[m.b].correct, m.hp[m.a], m.hp[m.b], m.tb, m.result ? (m.result.winner ? team(s, m.result.winner).name + ' thắng' : 'Hòa/Hủy') : m.status, m.result ? m.result.reason : '', m.flag ? 'Nghi vấn chuyển điểm' : ''])) });
    sheets.push({ name: 'Phân tích câu hỏi', rows: [['Mã', 'Chương', 'Mức độ', 'Chủ đề', 'Lượt dùng', 'Tỷ lệ đúng (%)', 'Tỷ lệ bỏ qua (%)', 'Lựa chọn theo phương án', 'Thời gian TB (giây)', 'Bị hủy/khiếu nại', 'Cần xem xét']].concat(s.bank.filter(q => q.stats).map(q => { const st = q.stats; const pc = st.used ? Math.round(100 * st.correct / st.used) : 0; return [q.id, q.chapter, LEVEL_NAME[q.level], q.topic, st.used, pc, st.used ? Math.round(100 * st.skip / st.used) : 0, q.options.map((o, i) => 'ABCD'[i] + (o.id === q.correct ? '*' : '') + ':' + (st.opts[o.id] || 0)).join(' '), st.used ? Math.round(st.timeSum / st.used / 100) / 10 : 0, q.flagged || 0, pc < 20 ? 'Tỷ lệ đúng quá thấp' : pc > 95 && st.used >= 3 ? 'Tỷ lệ đúng quá cao' : '']; })) });
    sheets.push({ name: 'Giao dịch điểm', rows: [['STT', 'Thời gian', 'Loại', 'Nhóm', 'Số điểm', 'Trận', 'Ghi chú']].concat(s.tx.map(x => [x.id, new Date(x.t).toLocaleString('vi-VN'), x.type, team(s, x.team) ? team(s, x.team).name : '', x.amount, x.match, x.note])) });
    sheets.push({ name: 'Nhật ký quản trị', rows: [['Thời gian', 'Người thực hiện', 'Thao tác', 'Lý do / nội dung', 'Trước', 'Sau']].concat(s.audit.map(x => [new Date(x.t).toLocaleString('vi-VN'), x.actor, x.action, x.reason, String(x.before), String(x.after)])) });
    return sheets;
  }
  function toSpreadsheetML(sheets) {
    const esc = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    let x = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Styles><Style ss:ID="h"><Font ss:Bold="1"/><Interior ss:Color="#E8E2D0" ss:Pattern="Solid"/></Style></Styles>';
    for (const sh of sheets) {
      x += '<Worksheet ss:Name="' + esc(sh.name.slice(0, 31)) + '"><Table>';
      sh.rows.forEach((r, i) => { x += '<Row>' + r.map(c => '<Cell' + (i === 0 && sh.rows[0].length > 2 ? ' ss:StyleID="h"' : '') + '><Data ss:Type="' + (typeof c === 'number' ? 'Number' : 'String') + '">' + esc(c) + '</Data></Cell>').join('') + '</Row>'; });
      x += '</Table></Worksheet>';
    }
    return x + '</Workbook>';
  }
  function toCSV(sheet) { return '\ufeff' + sheet.rows.map(r => r.map(c => { c = String(c == null ? '' : c); return /[",\n;]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(',')).join('\n'); }

  // ---------- bot mô phỏng (chỉ dùng để chạy thử và kiểm thử) ----------
  function botStep(s, now, run) {
    // run(action, actor) gọi dispatch phía máy chủ
    const bots = Object.values(s.members).filter(m => m.bot);
    for (const b of bots) {
      b.ai = b.ai || { acc: 0.6, plan: {}, done: {} };
      const t = team(s, b.teamId);
      const leader = t.leaderId === b.id;
      if (leader && !t.char) {
        const free = CHARACTERS.filter(c => !s.teams.some(x => x.char === c.id));
        const pref = ['aureon', 'nyxara', 'seraphina'].find(id => free.some(c => c.id === id));
        run({ type: 'pickChar', char: pref || (free[0] || CHARACTERS[rnd(10)]).id }, { role: 'student', memberId: b.id });
      }
      // phản hồi thách đấu
      if (leader) {
        const c = s.challenges.find(x => ['pending', 'countered'].includes(x.status) && (x.turn === 'to' ? x.to : x.from) === t.id);
        if (c && !b.ai.plan[c.id]) b.ai.plan[c.id] = now + 2000 + rnd(5000);
        if (c && now >= b.ai.plan[c.id]) {
          const r = Math.random();
          let ans = r < 0.72 ? 'accept' : r < 0.86 ? 'counter' : 'refuse';
          if (c.noRefuse && ans === 'refuse') ans = 'accept';
          if (ans === 'counter' && c.negotiations >= s.cfg.maxNegotiations) ans = 'accept';
          const L = wagerLimits(s, c.from, c.to);
          const res = run({ type: 'respond', id: c.id, answer: ans, wager: Math.max(L.min, Math.min(L.max, c.wager + (Math.random() < .5 ? -50 : 50))) }, { role: 'student', memberId: b.id });
          if (res && res.error) run({ type: 'respond', id: c.id, answer: 'accept' }, { role: 'student', memberId: b.id });
          b.ai.plan[c.id] = now + 4000;
        }
        // chủ động thách đấu (chế độ tự do / săn vô địch)
        if (['free', 'champion'].includes(s.cfg.mode) && s.room.roundStatus === 'open' && !s.room.paused && canPlayRound(s, t.id) && !teamBusy(s, t.id) && !pendingOf(s, t.id) && t.char && !b.ai.self) {
          if (!b.ai.nextCh) b.ai.nextCh = now + 3000 + rnd(9000);
          if (now >= b.ai.nextCh) {
            b.ai.nextCh = now + 5000 + rnd(6000);
            const targets = s.teams.filter(x => !eligibleTarget(s, t.id, x.id) && x.char);
            if (targets.length) {
              const tg = targets[rnd(targets.length)]; const L = wagerLimits(s, t.id, tg.id);
              const w = L.mode === 'none' ? 0 : Math.max(L.min, Math.min(L.max, [50, 100, 150, 200][rnd(4)]));
              run({ type: 'challenge', to: tg.id, wager: w }, { role: 'student', memberId: b.id });
            }
          }
        }
      }
      // trả lời câu hỏi
      const m = s.matches.find(x => !x.settled && x.sides[t.id] && x.phase === 'answer' && x.status !== 'paused');
      if (m && (!m.waitSecond || m.waitSecond === t.id)) {
        const asg = cur(m, t.id);
        const key = m.id + ':' + m.idx + ':' + m.tb + ':' + asg.qid;
        if (asg.status === 'open') {
          const mode = s.cfg.answerMode;
          const mayAnswer = mode === 'vote' ? !asg.votes[b.id] : mode === 'rotate' ? asg.responder === b.id : leader;
          if (mayAnswer) {
            if (!b.ai.plan[key]) b.ai.plan[key] = now + 1500 + rnd(Math.max(1000, (asg.deadline - now) * 0.6));
            if (now >= b.ai.plan[key] && !b.ai.done[key]) {
              b.ai.done[key] = 1;
              const q = s.bank.find(x => x.id === asg.qid);
              const acc = b.ai.acc;
              const opts = asg.order.filter(o => !asg.eliminated.includes(o));
              const opt = Math.random() < acc ? q.correct : opts[rnd(opts.length)];
              run({ type: 'answer', match: m.id, opt, confirm: true }, { role: 'student', memberId: b.id });
            }
          }
          if (asg.tieWindow && leader && !b.ai.done[key + 't']) { b.ai.done[key + 't'] = 1; run({ type: 'tieDecide', match: m.id, opt: asg.tieWindow.opts[0] }, { role: 'student', memberId: b.id }); }
        }
      }
    }
  }
  function addBots(s, now, perTeam, skip) {
    const first = ['An', 'Bình', 'Chi', 'Dũng', 'Giang', 'Hà', 'Hải', 'Hân', 'Khoa', 'Lan', 'Linh', 'Minh', 'My', 'Nam', 'Ngọc', 'Nhi', 'Phúc', 'Quân', 'Tâm', 'Thảo', 'Trang', 'Tuấn', 'Uyên', 'Vy'];
    const last = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Huỳnh', 'Võ', 'Đặng', 'Bùi', 'Đỗ', 'Ngô'];
    const mid = ['Văn', 'Thị', 'Minh', 'Ngọc', 'Hoàng', 'Thanh', 'Gia', 'Bảo'];
    let k = Object.keys(s.members).length;
    for (const t of s.teams) {
      if (skip && skip.includes(t.id)) continue;
      const acc = 0.45 + Math.random() * 0.4;
      for (let i = 0; i < perTeam; i++) {
        k++;
        const r = act(s, { type: 'join', team: t.id, name: last[rnd(last.length)] + ' ' + mid[rnd(mid.length)] + ' ' + first[rnd(first.length)], mssv: 'MO' + String(2500000 + k), cls: 'YK51' + 'ABCD'[t.id % 4], bot: true }, {}, now);
        if (r.member) s.members[r.member].ai = { acc, plan: {}, done: {} };
      }
    }
  }

  return {
    LEVELS, LEVEL_NAME, STRUCTURE, QUICK_WAGERS, MODES, ANSWER_MODES, CHARACTERS, SKILLS, ITEMS, DEFAULT_CFG,
    createState, dispatch, tick, viewFor, ranking, wagerLimits, validWager, bankReport, normQuestion, validateQuestion,
    report, toSpreadsheetML, toCSV, botStep, addBots, conservation, eligibleTarget, fmt, pad2, seededShuffle, hash
  };
});
