/* Đấu trường Công lý 3D — giao diện giảng viên, máy chiếu và sinh viên.
 * Hai cách chạy:
 *  - Cục bộ (bản chơi thử): bộ máy luật chạy ngay trong trang, các nhóm khác là nhóm mô phỏng.
 *  - Máy chủ lớp học (server.js): window.JA_SERVER = true; mọi thiết bị kết nối qua Wi‑Fi, máy chủ giữ trạng thái.
 */
(function () {
  'use strict';
  const E = window.JAEngine;
  const CTUMP_PACKS = window.JA_CTUMP_PACKS || null;
  const URL_Q = new URLSearchParams(location.search);
  const DEMO_PACK_ID = URL_Q.get('pack') || 'ctump_all';
  const DEMO_PRESET_ID = URL_Q.get('preset') || 'classic_duel';
  const SAMPLE = (DEMO_PACK_ID !== 'sample_original' && CTUMP_PACKS && CTUMP_PACKS.getPack)
    ? CTUMP_PACKS.getPack(DEMO_PACK_ID).questions
    : (window.JA_SAMPLE_QUESTIONS || []);
  const LMS_LIVE = URL_Q.get('lms') === 'live' && !!URL_Q.get('room');
  const NET = !!window.JA_SERVER || LMS_LIVE;
  let lmsProfile = null;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => Number(n || 0).toLocaleString('vi-VN');
  const LS = {
    get(k, d) { try { const v = localStorage.getItem('ja:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('ja:' + k, JSON.stringify(v)); } catch (e) { /* bỏ qua */ } }
  };
  const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '') || (window.innerWidth || 1200) < 700;
  const TEAM_COLORS = ['#C0392B', '#2E86C1', '#D4AC0D', '#229954', '#8E44AD', '#E67E22', '#17A589', '#C2185B', '#5D6D7E', '#A04000',
    '#1F618D', '#B7950B', '#196F3D', '#6C3483', '#BA4A00', '#117A65', '#943126', '#2874A6', '#7D6608', '#4A235A'];
  const tColor = id => TEAM_COLORS[(id - 1) % TEAM_COLORS.length];
  const CH = id => E.CHARACTERS.find(c => c.id === id);
  const LETTERS = 'ABCDEF';
  const PHASE_VI = { intro: 'Chuẩn bị', playing: 'Đang thi đấu', tiebreak: 'Câu hỏi phụ', paused: 'Tạm dừng', finished: 'Đang quyết toán', settled: 'Đã kết thúc', refunded: 'Đã hủy, hoàn điểm' };

  // ------------------------------------------------------------------ biểu tượng
  const IC = {
    sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>',
    mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="m22 9-6 6M16 9l6 6"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>'
  };

  // ------------------------------------------------------------------ âm thanh tổng hợp
  const Sound = {
    ctx: null, on: LS.get('sound', true),
    init() { if (this.ctx) return; try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; } },
    tone(f, d, type, vol, at, f2) {
      const c = this.ctx; if (!c || !this.on) return;
      const t = c.currentTime + (at || 0), o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.15, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d + 0.05);
    },
    noise(d, vol, at) {
      const c = this.ctx; if (!c || !this.on) return;
      const b = c.createBuffer(1, c.sampleRate * d, c.sampleRate), a = b.getChannelData(0);
      for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / a.length, 2);
      const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      s.buffer = b; g.gain.value = vol || 0.3; s.connect(f); f.connect(g); g.connect(c.destination); s.start(c.currentTime + (at || 0));
    },
    play(n) {
      if (!this.on || !this.ctx) return;
      switch (n) {
        case 'click': this.tone(660, 0.06, 'triangle', 0.06); break;
        case 'challenge': this.tone(220, 0.35, 'sawtooth', 0.08, 0, 330); this.tone(330, 0.45, 'sawtooth', 0.07, 0.25, 440); break;
        case 'start': [392, 523, 659].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.12, i * 0.12)); this.noise(0.4, 0.2, 0.36); break;
        case 'correct': this.tone(784, 0.12, 'sine', 0.12); this.tone(1175, 0.25, 'sine', 0.12, 0.09); break;
        case 'wrong': this.tone(196, 0.3, 'square', 0.06, 0, 140); break;
        case 'hit': this.noise(0.35, 0.45); this.tone(90, 0.3, 'sine', 0.3, 0, 45); break;
        case 'win': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.13, i * 0.13)); break;
        case 'lose': [392, 330, 262].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.1, i * 0.16)); break;
        case 'tick': this.tone(1000, 0.04, 'square', 0.04); break;
      }
    }
  };
  document.addEventListener('pointerdown', () => { Sound.init(); if (Sound.ctx && Sound.ctx.state === 'suspended') Sound.ctx.resume(); }, { capture: true });

  // ------------------------------------------------------------------ kho trạng thái
  let clockOff = 0;
  const now = () => Date.now() + clockOff;
  let view = null; // trạng thái đã lọc theo người xem
  const ui = { tab: LS.get('tab', 'control'), lastSeq: 0, selChar: null, modal: null, qFilter: '', qLevel: '', studentAs: null, pin: null };

  const Local = {
    s: null, seat: LS.get('seat', 'teacher'), me: null, holdBots: false, timer: null,
    actor() {
      if (this.seat === 'teacher') return { role: 'teacher' };
      if (this.seat === 'student') return { role: 'student', memberId: ui.studentAs || this.me };
      return { role: 'screen' };
    },
    act(a) { if (!this.s) return { error: 'Chưa tạo phòng.' }; const r = E.dispatch(this.s, a, this.actor(), Date.now()); this.refresh(); return Promise.resolve(r); },
    refresh() {
      if (!this.s) { view = null; return; }
      const actor = this.actor();
      view = E.viewFor(this.s, { role: actor.role === 'teacher' ? 'teacher' : 'viewer', memberId: actor.memberId, now: Date.now() });
    },
    newRoom(cfg) {
      const presetCfg = (CTUMP_PACKS && CTUMP_PACKS.getPreset && DEMO_PRESET_ID)
        ? (CTUMP_PACKS.getPreset(DEMO_PRESET_ID).cfg || {})
        : {};
      this.s = E.createState(Object.assign({}, presetCfg, cfg || {}), Date.now());
      const mine = LS.get('myBank', null), onlyMine = mine && mine.length && LS.get('myBankMode', '') === 'replace';
      E.dispatch(this.s, { type: 'importQuestions', questions: onlyMine ? mine : SAMPLE, replace: true }, { role: 'teacher' }, Date.now());
      if (mine && mine.length && !onlyMine) E.dispatch(this.s, { type: 'importQuestions', questions: mine }, { role: 'teacher' }, Date.now());
      ui.lastSeq = this.s.seq; this.me = null; ui.studentAs = null;
      this.start();
    },
    start() {
      clearInterval(this.timer);
      this.timer = setInterval(() => {
        if (!this.s) return;
        const t = Date.now();
        E.tick(this.s, t);
        if (!this.holdBots) E.botStep(this.s, t, (a, actor) => E.dispatch(this.s, a, actor, t));
        this.refresh(); onView();
      }, 250);
    }
  };

  const Net = {
    auth: {}, es: null, role: 'viewer', roomCode: '', pollTimer: null, inFlight: false,
    init() {
      const q = new URLSearchParams(location.search);
      if (LMS_LIVE) {
        this.roomCode = (q.get('room') || '').trim().toUpperCase();
        const s = (q.get('seat') || 'student').trim().toLowerCase();
        this.role = s === 'teacher' || s === 'screen' ? s : 'student';
        this.connect();
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) this.pollOnce();
        });
        return;
      }
      if (q.get('k')) { LS.set('tkey', q.get('k')); history.replaceState(null, '', location.pathname + (q.get('screen') ? '?screen=1' : '')); }
      const tkey = q.get('k') || LS.get('tkey', null), token = LS.get('token', null);
      if (q.get('screen')) { this.role = 'screen'; this.auth = { screen: 1 }; }
      else if (q.get('room') || q.get('join')) { this.role = 'student'; this.auth = token ? { token } : {}; }
      else if (tkey) { this.role = 'teacher'; this.auth = { k: tkey }; }
      else if (token) { this.role = 'student'; this.auth = { token }; }
      else { this.role = 'student'; this.auth = {}; }
      this.connect();
    },
    async pollOnce() {
      if (!LMS_LIVE || this.inFlight || !this.roomCode) return;
      this.inFlight = true;
      try {
        const r = await fetch('/api/justice-arena?room=' + encodeURIComponent(this.roomCode) + '&seat=' + encodeURIComponent(this.role), { cache: 'no-store' });
        const j = await r.json();
        if (!r.ok || j.error) {
          setStatusLine(j.error || 'Không kết nối được phòng đấu trường.');
          return;
        }
        if (j.myProfile) lmsProfile = j.myProfile;
        if (j.view) {
          clockOff = j.view.now - Date.now();
          view = j.view;
          setStatusLine('');
          onView();
        }
      } catch (e) {
        setStatusLine('Mất kết nối tạm thời, đang thử lại…');
      } finally {
        this.inFlight = false;
      }
    },
    connect() {
      if (LMS_LIVE) {
        clearInterval(this.pollTimer);
        this.pollOnce();
        this.pollTimer = setInterval(() => {
          if (!document.hidden) this.pollOnce();
        }, 1200);
        return;
      }
      if (this.es) this.es.close();
      const qs = new URLSearchParams(Object.assign({}, this.auth)).toString();
      this.es = new EventSource('/api/stream?' + qs);
      this.es.onmessage = ev => {
        try { const v = JSON.parse(ev.data); if (v.error) { if (v.error === 'auth') { LS.set('token', null); this.auth = {}; this.connect(); } return; } clockOff = v.now - Date.now(); view = v; onView(); } catch (e) { /* bỏ qua */ }
      };
      this.es.onerror = () => { setStatusLine('Mất kết nối, đang thử lại…'); };
      this.es.onopen = () => setStatusLine('');
    },
    async act(a) {
      if (LMS_LIVE) {
        try {
          const r = await fetch('/api/justice-arena', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'dispatch', roomCode: this.roomCode, seat: this.role, payload: a })
          });
          const j = await r.json();
          if (j.myProfile) lmsProfile = j.myProfile;
          if (j.view) {
            clockOff = j.view.now - Date.now();
            view = j.view;
            onView();
          }
          if (j.error) return { error: j.error };
          return j.result || { ok: true };
        } catch (e) { return { error: 'Không gửi được tới máy chủ lớp học.' }; }
      }
      try {
        const r = await fetch('/api/act', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ auth: this.auth, action: a }) });
        const j = await r.json();
        if (j.token) { LS.set('token', j.token); this.auth = { token: j.token }; this.connect(); }
        return j;
      } catch (e) { return { error: 'Không gửi được tới máy chủ lớp học.' }; }
    }
  };
  const store = NET ? Net : Local;
  const seat = () => NET ? Net.role : Local.seat;
  const act = async (a, okMsg) => { const r = await store.act(a); if (r && r.error) toast(r.error, true); else if (okMsg) toast(okMsg); return r || {}; };

  // ------------------------------------------------------------------ tiện ích giao diện
  function setHTML(el, html) { if (el && el._h !== html) { el._h = html; el.innerHTML = html; } }
  function toast(msg, bad) {
    const w = $('#toasts'); const d = document.createElement('div'); d.className = 'toast' + (bad ? ' bad' : ''); d.textContent = msg; w.appendChild(d);
    setTimeout(() => d.remove(), bad ? 4200 : 2600);
  }
  let statusLine = '';
  function setStatusLine(t) { statusLine = t; const el = $('#netStatus'); if (el) el.textContent = t; }
  const team = id => view && view.teams.find(t => t.id === id);
  const tname = id => (team(id) || {}).name || ('Nhóm ' + id);
  const avail = t => t.points - t.locked;
  const ITEM_ICON = { cancan: '⚖️', bua: '🔨', boluat: '📕', condau: '🔏', cuon: '📜', khien: '🛡️', kiem: '🗡️', chiakhoa: '🗝️', chungthu: '📃' };
  const itemIcons = t => (t.items || []).length ? `<span class="items" title="Dụng cụ đang giữ: ${(t.items || []).length}">${(t.items || []).slice(0, 10).map(x => ITEM_ICON[x.type] || '📃').join('')}${(t.items || []).length > 10 ? '+' + ((t.items || []).length - 10) : ''}</span>` : '';
  const secLeft = dl => Math.max(0, Math.ceil((dl - now()) / 1000));
  function timerBar(start, end) { return `<div class="timer" data-start="${start}" data-end="${end}"><i></i></div>`; }
  function countdown(dl) { return `<b data-cd="${dl}">${secLeft(dl)}</b>`; }
  function modal(html, onMount) {
    const root = $('#modalRoot');
    root.innerHTML = `<div class="modal-bg" data-close-bg="1"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
    ui.modal = root.firstChild;
    if (onMount) onMount(root.querySelector('.modal'));
  }
  function closeModal() { $('#modalRoot').innerHTML = ''; ui.modal = null; ui.modalKind = null; }
  function askReason(title, body, label, cb, opts) {
    modal(`<h2>${esc(title)}</h2><p class="muted small">${body}</p>
      ${opts && opts.delta ? '<label class="f">Số điểm cộng (dương) hoặc trừ (âm)<input type="number" id="mDelta" step="10" value="0"></label>' : ''}
      <label class="f">${esc(label)}<input type="text" id="mReason" placeholder="Ghi rõ lý do để lưu vào nhật ký"></label>
      <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-x="close">Hủy</button><button class="btn ${opts && opts.danger ? 'danger' : 'primary'}" id="mOk">${esc((opts && opts.ok) || 'Xác nhận')}</button></div>`,
    m => {
      $('#mOk', m).onclick = () => { const r = $('#mReason', m).value.trim(); if (!r && !(opts && opts.optional)) { toast('Cần ghi lý do.', true); return; } const d = opts && opts.delta ? parseInt($('#mDelta', m).value, 10) || 0 : 0; closeModal(); cb(r, d); };
      setTimeout(() => $('#mReason', m).focus(), 30);
    });
  }
  function copyText(txt, okMsg) {
    const done = () => toast(okMsg || 'Đã sao chép.');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, () => fallbackCopy(txt, done)); else fallbackCopy(txt, done);
  }
  function fallbackCopy(txt, done) { const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Trình duyệt chặn sao chép; hãy chọn và sao chép thủ công.', true); } ta.remove(); }
  function download(name, text, mime) {
    try {
      const b = new Blob(['\ufeff' + text], { type: mime || 'text/plain;charset=utf-8' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      return true;
    } catch (e) { return false; }
  }
  function qrSvg(text, cell) {
    if (typeof window.qrcode !== 'function') return '';
    try { const q = window.qrcode(0, 'M'); q.addData(unescape(encodeURIComponent(text))); q.make(); return q.createSvgTag({ cellSize: cell || 6, margin: 2, scalable: true }); } catch (e) { return ''; }
  }
  function joinURL() {
    if (!view) return '';
    if (LMS_LIVE) return location.origin + '/?ja_room=' + encodeURIComponent(view.room.code) + '#dau-truong-3d';
    if (NET) return (window.JA_SERVER.base || location.origin) + '/?room=' + view.room.code;
    return 'http://<địa-chỉ-máy-giảng-viên>:8080/?room=' + view.room.code;
  }
  // CSV có ngoặc kép, tự nhận dấu phẩy, chấm phẩy hoặc tab
  function parseCSV(text) {
    text = String(text || '').replace(/^\ufeff/, '');
    const first = text.split(/\r?\n/)[0] || '';
    const sep = (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? '\t' : (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true;
      else if (c === sep) { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
      else f += c;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    return rows.filter(r => r.some(x => String(x).trim() !== ''));
  }
  const strip = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  function parseMembers(text) {
    const rows = parseCSV(text); if (!rows.length) return [];
    const h = rows[0].map(strip);
    const hasHead = h.some(x => /ho_ten|ten|mssv|lop|nhom/.test(x));
    const idx = k => h.findIndex(x => x === k || x.includes(k));
    const map = hasHead ? { name: idx('ho_ten') >= 0 ? idx('ho_ten') : idx('ten'), mssv: idx('mssv'), cls: idx('lop'), team: idx('nhom') } : { name: 0, mssv: 1, cls: 2, team: 3 };
    return rows.slice(hasHead ? 1 : 0).map(r => ({ name: r[map.name] || '', mssv: map.mssv >= 0 ? r[map.mssv] || '' : '', cls: map.cls >= 0 ? r[map.cls] || '' : '', team: map.team >= 0 ? r[map.team] || '' : '' })).filter(r => r.name);
  }
  const TEMPLATE_CSV = 'ma,chuong,chu_de,muc_do,cau_hoi,A,B,C,D,dap_an,giai_thich,can_cu,can_cu_phap_luat,goi_y,nhom_tuong_duong,trang_thai\n' +
    'PL001,1,Bản chất nhà nước,Nhận biết,"Nội dung câu hỏi…","Phương án A","Phương án B","Phương án C","Phương án D",A,"Giải thích vì sao A đúng","Chương 1, mục 1.2","Hiến pháp 2013, Điều 2","Gợi ý ngắn (tùy chọn)",G-PL001,Đã duyệt\n';

  // ------------------------------------------------------------------ nhập câu hỏi (xem trước, sửa đáp án đúng)
  const JI = window.JAImport;
  const LVN = { NB: 'Nhận biết', TH: 'Thông hiểu', VD: 'Vận dụng', VDC: 'Vận dụng cao' };
  function readQuestionFile(file) {
    const name = file.name || '', ext = (name.split('.').pop() || '').toLowerCase();
    const nameEl = $('#qFileName'); if (nameEl) nameEl.textContent = name;
    const fr = new FileReader();
    if (ext === 'xlsx' || ext === 'xls' || ext === 'xlsm') {
      if (!window.XLSX) { toast('Trình duyệt chưa tải được bộ đọc Excel; hãy lưu tệp thành CSV rồi chọn lại.', true); return; }
      fr.onload = () => {
        try {
          const wb = window.XLSX.read(new Uint8Array(fr.result), { type: 'array' });
          const r = JI.fromWorkbook(wb, window.XLSX);
          if (!r.list.length) { toast(r.warnings[0], true); return; }
          ui.qRaw = r; $('#qText').value = ''; importPreview(r, name + (r.sheet ? ' · trang ' + r.sheet : ''));
        } catch (e) { toast('Không đọc được tệp Excel: ' + e.message, true); }
      };
      fr.readAsArrayBuffer(file);
    } else {
      fr.onload = () => {
        const r = JI.fromText(String(fr.result || ''));
        if (!r.list.length) { toast((r.warnings || [])[0] || 'Không đọc được câu nào.', true); return; }
        ui.qRaw = r; $('#qText').value = ''; importPreview(r, name);
      };
      fr.readAsText(file, 'utf-8');
    }
    const inp = $('#qFile'); if (inp) inp.value = '';
  }
  function importPreview(r, src) {
    const list = JI.finalize(r.list, { existingIds: view ? view.bank.map(q => q.id) : [] });
    ui.qPrev = list;
    const canReplace = view && view.room.round === 0;
    const onlySample = view && view.bank.length && view.bank.every(q => q.sample);
    const row = (o, i) => {
      const opts = JI.LETTERS.filter(L => o[L]);
      return `<tr data-pi="${i}" class="${o._errs.length ? 'bad-row' : ''}"><td class="tiny">${i + 1}<br><span class="muted">${esc(o.id)}</span></td>
        <td class="small"><div>${esc(o.text)}</div><div class="tiny muted" style="margin-top:4px">${JI.LETTERS.map(L => o[L] ? `<span class="${o.correct === L ? 'ans-ok' : ''}">${L}. ${esc(o[L])}</span>` : '').filter(Boolean).join(' · ')}</div></td>
        <td><select data-pk="${i}" style="min-height:34px;padding:2px 6px;width:auto"><option value="">?</option>${opts.map(L => `<option ${o.correct === L ? 'selected' : ''}>${L}</option>`).join('')}</select></td>
        <td><select data-pl="${i}" style="min-height:34px;padding:2px 6px;width:auto">${JI.LEVELS.map(l => `<option value="${l}" ${o.level === l ? 'selected' : ''}>${l}</option>`).join('')}</select>${o._autoLevel ? '<div class="tiny muted">tự chia</div>' : ''}</td>
        <td class="tiny" data-pe="${i}" style="color:var(--bad,#c0392b)">${esc(o._errs.join('; '))}</td></tr>`;
    };
    modal(`<h2>Xem trước câu hỏi</h2>
      <p class="small muted">${esc(src || 'Nội dung dán')} · Chọn lại <b>đáp án đúng</b> hoặc mức độ ngay trong bảng nếu cần. Câu còn lỗi sẽ không được nhập.</p>
      <div id="pSum" class="small" style="margin:6px 0"></div>
      <div class="scroll" style="max-height:52vh"><table><thead><tr><th>#</th><th>Câu hỏi và phương án</th><th>Đáp án đúng</th><th>Mức độ</th><th>Cần sửa</th></tr></thead><tbody>${list.map(row).join('')}</tbody></table></div>
      <div class="row" style="margin-top:10px;gap:16px">
        <label class="check"><input type="radio" name="pMode" value="append" ${canReplace && onlySample ? '' : 'checked'}> Bổ sung vào ngân hàng hiện có</label>
        <label class="check"><input type="radio" name="pMode" value="replace" ${canReplace ? '' : 'disabled'} ${canReplace && onlySample ? 'checked' : ''}> Thay toàn bộ ngân hàng${canReplace ? (onlySample ? ' (bỏ câu mẫu)' : '') : ' (chỉ khi chưa bắt đầu lượt nào)'}</label>
      </div>
      <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-x="close">Hủy</button><button class="btn primary" id="pOk">Nhập</button></div>`,
    m => {
      m.style.maxWidth = 'min(1100px, 96vw)'; m.style.width = '96vw';
      const refresh = () => {
        const sm = JI.summary(ui.qPrev);
        $('#pSum', m).innerHTML = `<span class="pill ${sm.bad ? 'bad' : 'ok'}">${sm.ok}/${sm.total} câu hợp lệ</span> Nhận biết ${sm.per.NB} · Thông hiểu ${sm.per.TH} · Vận dụng ${sm.per.VD} · Vận dụng cao ${sm.per.VDC}${sm.bad ? ` · <b>${sm.bad} câu cần sửa</b>` : ''}`;
        const b = $('#pOk', m); b.textContent = 'Nhập ' + sm.ok + ' câu'; b.disabled = !sm.ok;
      };
      m.addEventListener('change', e => {
        const t = e.target; let i;
        if (t.dataset.pk != null) { i = +t.dataset.pk; ui.qPrev[i].correct = t.value || null; }
        else if (t.dataset.pl != null) { i = +t.dataset.pl; ui.qPrev[i].level = t.value; ui.qPrev[i]._autoLevel = false; }
        else return;
        const o = ui.qPrev[i]; o._errs = JI.check(o);
        const tr = m.querySelector(`tr[data-pi="${i}"]`); tr.className = o._errs.length ? 'bad-row' : '';
        tr.querySelector(`[data-pe="${i}"]`).textContent = o._errs.join('; ');
        tr.querySelectorAll('span').forEach(sp => { const L = sp.textContent.charAt(0); sp.className = o.correct === L ? 'ans-ok' : ''; });
        refresh();
      });
      $('#pOk', m).onclick = async () => {
        const good = ui.qPrev.filter(o => !o._errs.length).map(JI.toEngine);
        const replace = (m.querySelector('input[name="pMode"]:checked') || {}).value === 'replace';
        const r = await act({ type: 'importQuestions', questions: good, replace });
        if (r.error) return;
        closeModal(); ui.qRaw = null; const ta = $('#qText'); if (ta) ta.value = '';
        if (!NET) { saveMyBank(replace ? 'replace' : null); }
        toast('Đã nhập ' + r.added + ' câu' + (r.dup ? ', bỏ qua ' + r.dup + ' câu trùng mã' : '') + (NET ? '.' : '. Ngân hàng được lưu trên trình duyệt này cho lần chơi sau.'));
        render(true);
      };
      refresh();
    });
  }
  // bản chơi thử: lưu câu Thầy đã nhập để lần sau mở lại vẫn dùng được
  function saveMyBank(mode) {
    if (NET || !Local.s) return;
    const mine = Local.s.bank.filter(q => !q.sample).map(q => ({ id: q.id, text: q.text, options: q.options, correct: q.correct, level: q.level, chapter: q.chapter, lesson: q.lesson, topic: q.topic, outcome: q.outcome, explain: q.explain, basis: q.basis, law: q.law, hint: q.hint, group: q.group, status: q.status, course: q.course, time: q.time }));
    LS.set('myBank', mine);
    if (mode) LS.set('myBankMode', mode);
    else if (!Local.s.bank.some(q => q.sample)) LS.set('myBankMode', 'replace');
  }
  function downloadXlsxTemplate() {
    const rows = [['ngay_buoi', 'ma_lop', 'stt', 'cau_hoi', 'a', 'b', 'c', 'd', 'dap_an_dung', 'muc_do', 'giai_thich'],
      ['Buổi 1', 'YK51A', 1, 'Hiến pháp hiện hành của nước Cộng hòa xã hội chủ nghĩa Việt Nam được Quốc hội thông qua năm nào?', '1992', '2001', '2013', '2015', 'C', 'Nhận biết', 'Hiến pháp năm 2013 được Quốc hội khóa XIII thông qua ngày 28/11/2013.'],
      ['Buổi 1', 'YK51A', 2, 'Nội dung câu hỏi…', 'Phương án A', 'Phương án B', 'Phương án C', 'Phương án D', 'A', '', '']];
    if (!window.XLSX) { download('mau-nhap-cau-hoi.csv', rows.map(r => r.map(x => '"' + String(x).replace(/"/g, '""') + '"').join(',')).join('\n'), 'text/csv;charset=utf-8'); return; }
    try {
      const ws = window.XLSX.utils.aoa_to_sheet(rows); ws['!cols'] = [10, 8, 5, 60, 18, 18, 18, 18, 10, 12, 40].map(w => ({ wch: w }));
      const wb = window.XLSX.utils.book_new(); window.XLSX.utils.book_append_sheet(wb, ws, 'Mau_cau_hoi');
      window.XLSX.writeFile(wb, 'mau-nhap-cau-hoi.xlsx');
    } catch (e) { toast('Không tạo được tệp Excel: ' + e.message, true); }
  }

  // ------------------------------------------------------------------ đồ họa 3D
  let arena = null, preview = null, arenaFailed = false;
  const lowGfx = () => LS.get('low', isMobile);
  function arenaReady() { return !!(window.JAArena && window.JAArena.supported()); }
  function mountArena(el) {
    if (!el || !arenaReady()) return null;
    try {
      if (!arena) arena = window.JAArena.create(el, { low: lowGfx(), onFloat: floater });
      else arena.mount(el);
      arena.setActive(true);
      return arena;
    } catch (e) { console.warn(e); arenaFailed = true; return null; }
  }
  function floater(text, x, y, kind) {
    const host = arena && arena.container; if (!host) return;
    const d = document.createElement('div'); d.className = 'floater ' + (kind || ''); d.textContent = text; d.style.left = x + 'px'; d.style.top = y + 'px';
    host.appendChild(d); setTimeout(() => d.remove(), 1500);
  }
  function feedArena(focusMatch) {
    if (!arena || !view) return;
    arena.setTeams(view.teams.map(t => ({ id: t.id, name: t.name, char: t.char, color: tColor(t.id), ch: t.char ? CH(t.char) : null, points: t.points, start: (view.cfg && view.cfg.startPoints) || 1000, items: t.items || [] })));
    arena.setFocus(focusMatch ? { id: focusMatch.id, a: focusMatch.a, b: focusMatch.b } : null);
  }
  window.addEventListener('ja-arena-ready', () => render(true));
  window.addEventListener('ja-arena-failed', () => { arenaFailed = true; render(true); });

  // trận được chiếu trên đấu trường
  function focusMatchFor() {
    if (!view) return null;
    const ms = view.matches;
    const sv = seat();
    if (sv === 'student' && view.myTeam) {
      const mine = ms.filter(m => m.a === view.myTeam || m.b === view.myTeam);
      const live = mine.find(m => !m.settled) || mine.filter(m => m.settled && now() - (m.settledAtView || 0) < 1).pop();
      if (live) return live;
      const last = mine[mine.length - 1];
      return last && lastSettledRecent(last) ? last : null;
    }
    if (view.room.focus) { const f = ms.find(m => m.id === view.room.focus); if (f && (!f.settled || lastSettledRecent(f))) return f; }
    const live = ms.filter(m => !m.settled);
    if (live.length) return live.sort((x, y) => idNum(y.id) - idNum(x.id))[live.length > 1 && ui.stickyFocus && live.find(m => m.id === ui.stickyFocus) ? 0 : 0] && (live.find(m => m.id === ui.stickyFocus) || live[live.length - 1]);
    const last = ms[ms.length - 1];
    return last && lastSettledRecent(last) ? last : null;
  }
  const idNum = id => parseInt(String(id).replace(/\D/g, ''), 10) || 0;
  const settledSeen = {};
  function lastSettledRecent(m) {
    if (!m.settled) return true;
    if (!settledSeen[m.id]) settledSeen[m.id] = now();
    return now() - settledSeen[m.id] < 9000;
  }

  // ------------------------------------------------------------------ xử lý sự kiện mới
  function processEvents(focus) {
    if (!view) return;
    const evs = view.events.filter(e => e.seq > ui.lastSeq);
    if (!evs.length) return;
    ui.lastSeq = view.seq;
    const myT = view.myTeam;
    for (const e of evs) {
      if (arena) arena.event(e);
      const mine = myT && (e.a === myT || e.b === myT || e.from === myT || e.to === myT);
      const onFocus = focus && e.match === focus.id;
      switch (e.type) {
        case 'challenge': if (mine || seat() === 'screen') Sound.play('challenge'); break;
        case 'matchStart': if (mine || (seat() === 'screen' && onFocus)) Sound.play('start'); break;
        case 'exchange':
          if (mine) { const ok = e.a === myT ? e.ra : e.rb; Sound.play(ok ? 'correct' : 'wrong'); setTimeout(() => Sound.play('hit'), 500); }
          else if (onFocus && seat() === 'screen') setTimeout(() => Sound.play('hit'), 500);
          break;
        case 'settle':
          if (mine) Sound.play(e.winner === myT ? 'win' : e.winner ? 'lose' : 'click');
          if (mine && e.winner && e.item) toast(e.winner === myT ? `Nhóm thắng, nhận ${e.wager || ''} điểm và giành ${ITEM_ICON[e.item.type] || ''} ${e.item.name}.` : `Nhóm thua, mất ${e.wager || ''} điểm và ${ITEM_ICON[e.item.type] || ''} ${e.item.name}.`, e.winner !== myT);
          else if (onFocus && seat() === 'screen') Sound.play('win');
          break;
        case 'roundStart': if (seat() !== 'teacher') toast('Bắt đầu lượt ' + e.round); break;
        case 'gameEnd': Sound.play('win'); break;
      }
    }
  }

  // ------------------------------------------------------------------ vòng hiển thị
  let lastRender = 0;
  function onView() { render(false); }
  function render(force) {
    renderTop();
    const app = $('#app');
    const sv = seat();
    if (!view && !NET) { showOnly('welcome'); renderWelcome(); return; }
    if (!view) { showOnly('wait'); setHTML($('#v-wait'), `<div class="welcome card"><h2>Đang kết nối máy chủ lớp học…</h2><p class="muted" id="netStatus">${esc(statusLine)}</p></div>`); return; }
    const focus = focusMatchFor();
    if (sv === 'teacher') { showOnly('teacher'); renderTeacher(); if (arena) arena.setActive(false); }
    else if (sv === 'screen') { showOnly('screen'); renderScreen(focus); }
    else { showOnly('student'); renderStudent(focus); }
    if (arena && (sv === 'screen' || (sv === 'student' && $('#mini3d')))) feedArena(focus);
    processEvents(focus);
    if (sv !== 'student' && preview) { preview.dispose(); preview = null; }
  }
  function showOnly(name) {
    const app = $('#app');
    ['welcome', 'wait', 'teacher', 'screen', 'student'].forEach(n => {
      let el = $('#v-' + n);
      if (!el) { el = document.createElement(n === 'screen' ? 'div' : 'main'); el.id = 'v-' + n; app.appendChild(el); }
      el.classList.toggle('hidden', n !== name);
    });
  }
  // cập nhật đồng hồ đếm ngược mỗi khung hình
  let lastTickSec = {};
  function frame() {
    const t = now();
    $$('[data-cd]').forEach(el => { const v = secLeft(+el.dataset.cd); if (el.textContent !== String(v)) el.textContent = v; });
    $$('.timer[data-end]').forEach(el => {
      const s = +el.dataset.start, e = +el.dataset.end; const k = Math.max(0, Math.min(1, (e - t) / Math.max(1, e - s)));
      const i = el.firstChild; if (i) i.style.transform = 'scaleX(' + k.toFixed(4) + ')';
      el.classList.toggle('low', (e - t) < 5000);
    });
    const myQ = $('#myQuestion');
    if (myQ && myQ.dataset.end) { const left = Math.ceil((+myQ.dataset.end - t) / 1000); if (left <= 5 && left > 0 && lastTickSec.q !== left) { lastTickSec.q = left; Sound.play('tick'); } }
    requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------------ thanh trên
  function renderTop() {
    const r = view && view.room;
    let info = '';
    if (r) {
      info += `<span class="pill gold">Phòng ${esc(r.code)}</span>`;
      info += `<span class="pill">${r.round ? 'Lượt ' + r.round + '/' + view.cfg.rounds : 'Chưa bắt đầu'}${r.roundStatus === 'open' ? ' · đang mở' : ''}</span>`;
      if (r.paused) info += '<span class="pill warn">Tạm dừng</span>';
      if (r.ended) info += '<span class="pill ok">Đã công bố kết quả</span>';
    }
    setHTML($('#roomInfo'), info);
    let nav = '';
    if (!NET && Local.s) {
      nav = [['teacher', 'Giảng viên'], ['screen', 'Máy chiếu'], ['student', 'Sinh viên']].map(([k, l]) => `<button data-seat="${k}" aria-pressed="${Local.seat === k}">${l}</button>`).join('');
    } else if (NET) nav = `<button aria-pressed="true">${{ teacher: 'Giảng viên', screen: 'Máy chiếu', student: 'Sinh viên' }[Net.role] || ''}</button>`;
    setHTML($('#seatNav'), nav);
    $('#seatNav').classList.toggle('hidden', !nav);
    setHTML($('#btnSound'), Sound.on ? IC.sound : IC.mute);
    const dark = document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
    setHTML($('#btnTheme'), dark ? IC.sun : IC.moon);
  }

  // ------------------------------------------------------------------ màn hình chào (bản chơi thử)
  function renderWelcome() {
    setHTML($('#v-welcome'), `<div class="welcome">
      <section class="hero">
        <svg class="emb" width="260" height="260" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="none" stroke="#E4C27A" stroke-width="2"/><path d="M32 12v38M16 22h32M22 50h20" stroke="#E4C27A" stroke-width="2.5" stroke-linecap="round"/><path d="M16 22l-6 14h12zM48 22l-6 14h12z" fill="none" stroke="#E4C27A" stroke-width="2"/></svg>
        <h1>ĐẤU TRƯỜNG CÔNG LÝ 3D</h1>
        <p class="serif" style="letter-spacing:.12em;color:#d9bf82;margin:4px 0 14px">CÔNG LÝ · PHÁP QUYỀN · TRI THỨC</p>
        <p>Trò chơi đối kháng theo nhóm cho học phần Pháp luật đại cương: các nhóm thách đấu, đặt cược điểm, trả lời câu hỏi pháp luật và giao tranh trong đấu trường 3D.</p>
        <div class="row" style="margin-top:18px">
          <button class="btn primary big" data-x="demoStudent">Chơi thử với vai sinh viên</button>
          <button class="btn big" style="background:#ffffff14;color:#f4ead5;border-color:#ffffff33" data-x="demoTeacher">Mở bảng điều khiển giảng viên</button>
        </div>
      </section>
      <div class="steps">
        <div class="card"><h3>Bản chơi thử này</h3><p class="small muted">Chạy hoàn toàn trong trình duyệt. Chín nhóm còn lại là nhóm mô phỏng để Thầy thấy trọn vòng chơi: thách đấu, cược, trả lời, giao tranh, quyết toán điểm. Dùng nút Giảng viên, Máy chiếu, Sinh viên ở góc trên để đổi vị trí xem.</p></div>
        <div class="card"><h3>Dùng thật trên lớp</h3><p class="small muted">Chạy máy chủ lớp học trên máy tính giảng viên (<code>node server.js</code>). Sinh viên quét mã QR bằng điện thoại trong cùng mạng Wi‑Fi, máy chiếu mở trang Máy chiếu. Hướng dẫn nằm trong tệp README đi kèm.</p></div>
        <div class="card"><h3>Ngân hàng câu hỏi</h3>${(() => { const mine = LS.get('myBank', []) || []; return mine.length
          ? `<p class="small muted">Đang dùng <b>${mine.length} câu Thầy đã nhập</b>${LS.get('myBankMode', '') === 'replace' ? '' : ' cùng 124 câu <span class="sample-flag">MẪU</span>'}. Mỗi lần mở bản chơi thử, ngân hàng này được nạp lại.</p><div class="row"><button class="btn primary" data-x="welcomeImport">Nhập thêm câu hỏi</button><button class="btn" data-x="clearMyBank">Xóa, dùng lại câu mẫu</button></div>`
          : `<p class="small muted">Có sẵn 124 câu <span class="sample-flag">MẪU</span> theo năm chương để chạy thử. Thầy có thể nhập ngân hàng của mình từ Excel, CSV hoặc văn bản chép từ Word, kèm đáp án đúng, rồi chơi ngay.</p><div class="row"><button class="btn primary" data-x="welcomeImport">Nhập câu hỏi của Thầy</button></div>`; })()}</div>
      </div>
    </div>`);
  }
  function demoStudent() {
    Local.newRoom({});
    const s = Local.s, t = Date.now();
    const r = E.dispatch(s, { type: 'join', team: 1, name: 'Bạn (sinh viên thử)', mssv: 'THU0001', cls: 'YK51' }, {}, t);
    Local.me = r.member;
    E.addBots(s, t, 3, []);
    Local.holdBots = true; Local.seat = 'student'; LS.set('seat', 'student');
    Local.refresh(); render(true);
    toast('Hãy chọn nhân vật cho Nhóm 01, sau đó giảng viên (mô phỏng) sẽ mở lượt đấu.');
  }
  function demoTeacher() {
    Local.newRoom({}); Local.seat = 'teacher'; LS.set('seat', 'teacher'); ui.tab = 'room'; Local.refresh(); render(true);
  }

  // ------------------------------------------------------------------ GIẢNG VIÊN
  function renderTeacher() {
    const el = $('#v-teacher');
    if (!el._built) {
      el._built = true;
      el.innerHTML = `<div class="tabs" role="tablist" id="tTabs"></div><div id="tBody"></div>`;
    }
    const tabs = [['control', 'Điều hành'], ['room', 'Phòng và nhóm'], ['questions', 'Câu hỏi'], ['settings', 'Cài đặt'], ['reports', 'Nhật ký và báo cáo']];
    setHTML($('#tTabs'), tabs.map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${ui.tab === k}">${l}</button>`).join(''));
    const body = $('#tBody');
    if (body.dataset.tab !== ui.tab) { body.dataset.tab = ui.tab; body._h = null; body.innerHTML = ''; }
    ({ control: tControl, room: tRoom, questions: tQuestions, settings: tSettings, reports: tReports })[ui.tab](body);
  }
  function region(parent, id, cls) {
    let el = parent.querySelector('#' + id);
    if (!el) { el = document.createElement('div'); el.id = id; if (cls) el.className = cls; parent.appendChild(el); }
    return el;
  }
  function tControl(body) {
    if (!body.querySelector('.t-grid')) body.innerHTML = `<div class="t-grid"><div class="col" style="gap:14px"><div id="cRound" class="card"></div><div id="cMatches" class="card"></div><div id="cChal" class="card"></div></div><div class="col" style="gap:14px"><div id="cRank" class="card"></div><div id="cCons" class="card"></div><div id="cNotes" class="card"></div></div></div>`;
    const r = view.room, cfg = view.cfg, rep = view.report;
    const live = view.matches.filter(m => !m.settled);
    let h = `<div class="card-head"><h2>Điều hành lượt đấu</h2><span class="pill">${esc(E.MODES[cfg.mode])}</span><span class="pill">${esc(E.ANSWER_MODES[cfg.answerMode])}</span></div>`;
    if (!rep.ok) h += `<div class="note bad" style="margin-bottom:10px">Ngân hàng câu hỏi chưa đủ để mở lượt: ${esc(rep.warnings[0] || '')}</div>`;
    else if (rep.warnings.length) h += `<div class="note warn small" style="margin-bottom:10px">${esc(rep.warnings[0])}${rep.warnings.length > 1 ? ' (và ' + (rep.warnings.length - 1) + ' lưu ý khác ở mục Câu hỏi)' : ''}</div>`;
    const noChar = view.teams.filter(t => !t.char).length, empty = view.teams.filter(t => !t.memberCount).length;
    h += `<dl class="kv"><dt>Lượt</dt><dd>${r.round}/${cfg.rounds} ${r.roundStatus === 'open' ? '<span class="pill ok">đang mở</span>' : r.roundStatus === 'done' ? '<span class="pill">đã kết thúc</span>' : ''}</dd>
      <dt>Nhóm</dt><dd>${view.teams.length} nhóm · ${view.teams.reduce((a, t) => a + t.memberCount, 0)} sinh viên${empty ? ' · <span class="muted">' + empty + ' nhóm chưa có người</span>' : ''}${noChar ? ' · <span class="muted">' + noChar + ' nhóm chưa chọn nhân vật</span>' : ''}</dd>
      <dt>Trận đang đấu</dt><dd>${live.length}</dd>${r.cupStage ? `<dt>Tranh cúp</dt><dd>${esc({ qual: 'Vòng loại', semi: 'Bán kết', final: 'Chung kết', done: 'Đã có nhà vô địch' }[r.cupStage] || r.cupStage)}</dd>` : ''}</dl>
      <div class="row" style="margin-top:12px">
        ${r.roundStatus !== 'open' ? `<button class="btn primary" data-x="startRound" ${r.ended ? 'disabled' : ''}>Bắt đầu lượt ${r.round + 1}</button>` : `<button class="btn" data-x="endRound">Kết thúc lượt</button>`}
        <button class="btn" data-x="autoPair" ${r.roundStatus !== 'open' ? 'disabled' : ''}>Tự động ghép cặp</button>
        <button class="btn" data-x="manualPair" ${r.roundStatus !== 'open' ? 'disabled' : ''}>Ghép cặp thủ công</button>
        <button class="btn" data-x="pauseAll">${r.paused ? 'Tiếp tục toàn phòng' : 'Tạm dừng toàn phòng'}</button>
        ${cfg.mode === 'cup' && r.cupStage === 'qual' && r.roundStatus !== 'open' && r.round > 0 ? '<button class="btn" data-x="startCup">Vào vòng loại trực tiếp</button>' : ''}
        <button class="btn" data-x="finishGame" ${r.ended ? 'disabled' : ''}>Công bố kết quả</button>
        ${!NET ? '<button class="btn" data-x="addBotsAll">Thêm sinh viên mô phỏng</button>' : ''}
      </div>
      <p class="tiny muted" style="margin-top:8px">${cfg.mode === 'free' || cfg.mode === 'champion' ? 'Trong chế độ này các nhóm tự gửi lời thách đấu; ghép cặp tự động dành cho các nhóm còn lại cuối lượt.' : 'Chế độ này hệ thống tự ghép cặp khi mở lượt; nhóm được thương lượng mức cược nhưng không được từ chối.'}</p>`;
    setHTML($('#cRound'), h);

    // trận
    const recent = view.matches.slice().reverse().filter(m => !m.settled || lastSettledRecent(m)).slice(0, 14);
    let mh = `<div class="card-head"><h2>Trận đấu</h2><span class="muted small">${view.matches.filter(m => m.settled).length} trận đã kết thúc</span></div>`;
    if (!recent.length) mh += '<p class="muted">Chưa có trận nào trong lượt này.</p>';
    for (const m of recent) {
      const sa = m.sides[m.a], sb = m.sides[m.b];
      const qa = sa.q, focused = view.room.focus === m.id;
      mh += `<div class="match-row"><div>
        <div class="vs"><span class="swatch" style="background:${tColor(m.a)}"></span>${esc(tname(m.a))} <span class="x">${sa.correct} – ${sb.correct}</span> ${esc(tname(m.b))}<span class="swatch" style="background:${tColor(m.b)}"></span></div>
        <div class="row small muted" style="margin-top:4px"><span class="pill ${m.status === 'paused' ? 'warn' : m.settled ? '' : 'info'}">${esc(PHASE_VI[m.status] || m.status)}</span> Cược ${m.wager} · ${m.tb ? 'Câu phụ ' + m.tb : 'Câu ' + Math.min(m.idx + 1, m.total) + '/' + m.total} · HP ${m.hp[m.a]}–${m.hp[m.b]}${m.result && m.result.winner ? ' · Thắng: ' + esc(tname(m.result.winner)) : m.result ? ' · ' + esc(m.result.reason || 'Hòa') : ''}${m.pauseReason ? ' · ' + esc(m.pauseReason) : ''}</div>
        ${qa && !m.settled && m.phase === 'answer' ? `<details class="small" style="margin-top:4px"><summary class="muted">Xem câu hỏi và đáp án đang dùng</summary>${[m.a, m.b].map(tid => { const q = m.sides[tid].q; if (!q) return ''; const ci = q.options.findIndex(o => o.id === q.correctId); return `<div style="margin:6px 0"><b>${esc(tname(tid))}</b> · ${esc(q.qid)} (${esc(E.LEVEL_NAME[q.level])}): ${esc(q.text)}<br><span class="muted">Đáp án: ${ci >= 0 ? LETTERS[ci] + '. ' + esc(q.options[ci].text) : '—'}${q.pick ? ' · nhóm đang chọn ' + LETTERS[q.options.findIndex(o => o.id === q.pick)] : ''}</span></div>`; }).join('')}</details>` : ''}
      </div><div class="row" style="align-items:flex-start;justify-content:flex-end">
        ${!m.settled ? `<button class="btn sm" data-x="focus" data-m="${m.id}" aria-pressed="${focused}">${focused ? 'Đang chiếu' : 'Chiếu'}</button>
        <button class="btn sm" data-x="pauseMatch" data-m="${m.id}" data-p="${m.status === 'paused' ? 0 : 1}">${m.status === 'paused' ? 'Tiếp tục' : 'Tạm dừng'}</button>
        <button class="btn sm" data-x="voidQ" data-m="${m.id}" ${m.phase !== 'answer' ? 'disabled' : ''}>Hủy câu lỗi</button>
        <button class="btn sm danger" data-x="cancelMatch" data-m="${m.id}">Hủy trận</button>` : ''}
      </div></div>`;
    }
    setHTML($('#cMatches'), mh);

    // thách đấu
    const ch = view.challenges.filter(c => ['pending', 'countered', 'queued'].includes(c.status));
    let chh = `<div class="card-head"><h2>Lời thách đấu đang chờ</h2></div>`;
    chh += ch.length ? ch.map(c => `<div class="row small" style="padding:6px 0;border-bottom:1px solid var(--line)"><b>${esc(tname(c.from))}</b> → <b>${esc(tname(c.to))}</b> · cược ${c.wager}${c.negotiations ? ' · thương lượng ' + c.negotiations + ' lần' : ''}${c.system ? ' · <span class="pill">hệ thống ghép</span>' : ''} · chờ ${esc(tname(c.turn === 'to' ? c.to : c.from))} ${countdown(c.deadline)} giây</div>`).join('') : '<p class="muted small">Không có.</p>';
    setHTML($('#cChal'), chh);

    // xếp hạng
    let rk = `<div class="card-head"><h2>Bảng xếp hạng</h2><div class="grow"></div><button class="btn sm" data-x="adjust">Điều chỉnh điểm</button></div><div class="scroll"><table><thead><tr><th>#</th><th>Nhóm</th><th class="num">Điểm</th><th class="num">Khóa</th><th class="num">T-H-B</th><th class="num">Đúng</th></tr></thead><tbody>`;
    view.ranking.forEach((id, i) => { const t = team(id); rk += `<tr><td>${i + 1}</td><td><span class="row" style="gap:6px;flex-wrap:nowrap"><span class="swatch" style="background:${tColor(id)}"></span>${esc(t.name)}<span class="muted tiny">${t.char ? esc(CH(t.char).name) : ''}</span>${itemIcons(t)}</span></td><td class="num"><b>${fmt(t.points)}</b></td><td class="num">${t.locked || ''}</td><td class="num">${t.w}-${t.d}-${t.l}</td><td class="num">${t.correct}/${t.answered}</td></tr>`; });
    rk += '</tbody></table></div>';
    setHTML($('#cRank'), rk);

    const c = view.conservation;
    setHTML($('#cCons'), `<div class="card-head"><h2>Kiểm tra bảo toàn điểm</h2><span class="pill ${c.ok ? 'ok' : 'bad'}">${c.ok ? 'Khớp' : 'Lệch'}</span></div>
      <dl class="kv small"><dt>Tổng điểm các nhóm</dt><dd>${fmt(c.sum)}</dd><dt>Kỳ vọng</dt><dd>${fmt(view.cfg.startPoints)} × ${view.teams.length} + quỹ ${fmt(c.fund)} + điều chỉnh ${fmt(c.adjust)} = ${fmt(c.expected)}</dd><dt>Điểm đang khóa</dt><dd>${fmt(c.locked)} (trận đang đấu: ${fmt(c.active)})</dd></dl>`);
    setHTML($('#cNotes'), `<div class="card-head"><h2>Diễn biến</h2></div><div class="small" style="max-height:260px;overflow:auto">${view.notes.slice().reverse().map(n => `<div style="padding:3px 0;border-bottom:1px dashed var(--line)"><span class="muted tiny">${new Date(n.t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span> ${esc(n.text)}</div>`).join('') || '<span class="muted">Chưa có.</span>'}</div>`);
  }

  function tRoom(body) {
    if (!body.querySelector('#rTop')) body.innerHTML = `<div class="t-grid"><div class="col" style="gap:14px"><div id="rTeams" class="card"></div></div><div class="col" style="gap:14px"><div id="rTop" class="card"></div><div id="rImport" class="card"></div></div></div>`;
    const url = joinURL();
    setHTML($('#rTop'), `<div class="card-head"><h2>Mã phòng ${esc(view.room.code)}</h2><span class="pill">hết hạn ${new Date(view.room.expiresAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</span></div>
      <div class="row" style="align-items:flex-start;gap:16px"><div class="qr">${qrSvg(url, 6)}</div>
      <div class="col grow small"><div>Sinh viên quét mã để vào phòng, nhập họ tên, MSSV và chọn nhóm.</div><code style="word-break:break-all">${esc(url)}</code>
      ${LMS_LIVE ? `<div class="muted">Máy chiếu 3D: <code>${esc(location.origin + '/games/dau-truong-cong-ly-3d/index.html?lms=live&seat=screen&room=' + view.room.code)}</code></div>` : NET ? `<div class="muted">Máy chiếu mở: <code>${esc((window.JA_SERVER.base || location.origin) + '/?screen=1')}</code></div>` : '<div class="note warn">Bản chơi thử chạy trong trình duyệt nên mã QR chưa dẫn tới máy chủ thật. Chuyển sang chế độ <b>Phòng lớp học Trực tuyến</b> ở thanh trên để sinh viên quét QR bằng điện thoại thật.</div>'}
      <div class="row"><button class="btn sm" data-x="copyJoin">Sao chép đường dẫn</button><button class="btn sm" data-x="lockTeams">${view.room.locked ? 'Mở khóa danh sách nhóm' : 'Khóa danh sách nhóm'}</button><button class="btn sm" data-x="autoGroup">Phân nhóm ngẫu nhiên</button></div></div></div>`);
    const imp = $('#rImport');
    if (!imp._built) {
      imp._built = true;
      imp.innerHTML = `<div class="card-head"><h2>Nhập danh sách sinh viên</h2></div>
        <p class="small muted">Dán từ Excel hoặc CSV, mỗi dòng: Họ tên, MSSV, Lớp, Nhóm (cột Nhóm có thể để trống để chia đều).</p>
        <textarea id="memText" placeholder="Họ tên,MSSV,Lớp,Nhóm&#10;Nguyễn Văn An,2153010001,YK51A,1"></textarea>
        <div class="row" style="margin-top:8px"><button class="btn" data-x="importMembers">Nhập danh sách</button>${!NET ? '<button class="btn" data-x="addBotsAll">Thêm sinh viên mô phỏng (3 người mỗi nhóm)</button>' : ''}</div>`;
    }
    let th = `<div class="card-head"><h2>Các nhóm</h2><span class="muted small">${view.room.locked ? 'Danh sách đã khóa' : 'Sinh viên còn có thể đổi nhóm'}</span></div><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(240px,1fr))">`;
    for (const t of view.teams) {
      th += `<div class="team-box"><div class="row" style="margin-bottom:6px"><span class="swatch" style="background:${tColor(t.id)}"></span><b>${esc(t.name)}</b><span class="muted tiny">${t.char ? esc(CH(t.char).name) : 'chưa chọn nhân vật'}</span><div class="grow"></div><button class="btn sm" data-x="rename" data-t="${t.id}">Đổi tên</button></div>`;
      th += (t.members || []).map(m => `<div class="member"><span class="dot ${m.online ? 'on' : ''}"></span><span class="grow">${esc(m.name)} <span class="muted tiny">${esc(m.mssv || '')}${m.bot ? ' · mô phỏng' : ''}</span></span>${t.leaderId === m.id ? '<span class="pill gold tiny">Trưởng nhóm</span>' : `<button class="btn sm" data-x="setLeader" data-t="${t.id}" data-mem="${m.id}">Giao trưởng nhóm</button>`}<button class="btn sm" data-x="memberMenu" data-mem="${m.id}" aria-label="Chuyển hoặc xóa">…</button></div>`).join('') || '<div class="muted small">Chưa có thành viên.</div>';
      th += '</div>';
    }
    th += '</div>';
    setHTML($('#rTeams'), th);
  }

  function tQuestions(body) {
    if (!body.querySelector('#qSum')) body.innerHTML = `<div class="t-grid"><div class="col" style="gap:14px"><div id="qList" class="card"></div></div><div class="col" style="gap:14px"><div id="qSum" class="card"></div><div id="qImport" class="card"></div></div></div>`;
    const rep = view.report;
    let sh = `<div class="card-head"><h2>Tình trạng ngân hàng</h2><span class="pill ${rep.ok ? 'ok' : 'bad'}">${rep.ok ? 'Đủ để chơi' : 'Chưa đủ'}</span></div>
      <table><thead><tr><th>Mức độ</th><th class="num">Dùng được</th><th class="num">Nhóm tương đương</th><th class="num">Cần cho 1 lượt</th></tr></thead><tbody>
      ${E.LEVELS.map(l => `<tr><td>${esc(E.LEVEL_NAME[l])}</td><td class="num">${rep.per[l]}</td><td class="num">${rep.groupsPer[l]}</td><td class="num">${rep.needRound[l]}</td></tr>`).join('')}</tbody></table>
      <p class="small muted" style="margin-top:8px">Tổng ${rep.total} câu, ${rep.usable} câu đang dùng được. Để ${view.teams.length} nhóm đấu ${view.cfg.rounds} lượt mà hạn chế dùng lại câu, nên có khoảng ${rep.totalRec} câu.</p>`;
    if (rep.warnings.length) sh += `<div class="note warn small">${rep.warnings.map(esc).join('<br>')}</div>`;
    if (view.bank.some(q => q.sample)) sh += `<div class="note small" style="margin-top:8px">Ngân hàng hiện có câu <span class="sample-flag">MẪU</span> do trợ lý soạn để chạy thử, chưa qua kiểm duyệt của Bộ môn. Thầy nên thay bằng ngân hàng chính thức.</div>`;
    setHTML($('#qSum'), sh);
    const qi = $('#qImport');
    if (!qi._built) {
      qi._built = true;
      qi.innerHTML = `<div class="card-head"><h2>Nhập câu hỏi</h2></div>
        <p class="small muted">Chọn tệp Excel (.xlsx), CSV hoặc JSON, hoặc dán thẳng nội dung chép từ Word/Excel. Mỗi câu cần nội dung, các phương án A, B, C, D và <b>đáp án đúng</b>. Mức độ để trống sẽ được chia tự động theo tỉ lệ 3:3:3:1.</p>
        <div class="row"><label class="btn" style="cursor:pointer">Chọn tệp…<input type="file" id="qFile" accept=".xlsx,.xls,.csv,.tsv,.txt,.json" hidden></label><span id="qFileName" class="small muted"></span></div>
        <textarea id="qText" placeholder="Dán tại đây. Ví dụ:&#10;Câu 1: Hiến pháp hiện hành được thông qua năm nào?&#10;A. 1992&#10;B. 2001&#10;C. 2013&#10;D. 2015&#10;Đáp án: C"></textarea>
        <div class="row"><button class="btn primary" data-x="previewQ">Xem trước và kiểm tra</button><button class="btn" data-x="downloadXlsx">Tải mẫu Excel</button><button class="btn" data-x="downloadTemplate">Tải mẫu CSV</button></div>
        <details class="small muted" style="margin-top:6px"><summary>Các cách ghi được chấp nhận</summary>
        <p>Excel/CSV: dòng tiêu đề có <code>cau_hoi, a, b, c, d, dap_an_dung</code> (thêm tùy ý <code>muc_do, chuong, chu_de, giai_thich, can_cu, ngay_buoi, ma_lop, stt, ghi_chu</code>). Có thể có dòng tiêu đề phụ phía trên.</p>
        <p>Đáp án đúng ghi dạng A, b, (C), 3, hoặc chép nguyên văn phương án đúng.</p>
        <p>Văn bản kiểu Word: “Câu 1:” hoặc “1.” mở đầu câu; phương án “A.”, “B)”…; đáp án bằng dòng “Đáp án: B”, hoặc dấu * trước phương án đúng, hoặc “(đúng)” sau phương án.</p></details>`;
    }
    const lv = ui.qLevel, f = strip(ui.qFilter || '');
    const list = view.bank.filter(q => (!lv || q.level === lv) && (!f || strip(q.id + ' ' + q.text + ' ' + q.topic).includes(f)));
    let lh = `<div class="card-head"><h2>Danh sách câu hỏi</h2><span class="muted small">${list.length}/${view.bank.length}</span></div>
      <div class="row" style="margin-bottom:8px"><input type="text" id="qFilter" placeholder="Tìm theo mã, nội dung, chủ đề" value="${esc(ui.qFilter)}" style="flex:1;min-width:180px"><select id="qLevel" style="width:auto"><option value="">Mọi mức độ</option>${E.LEVELS.map(l => `<option value="${l}" ${lv === l ? 'selected' : ''}>${esc(E.LEVEL_NAME[l])}</option>`).join('')}</select></div>
      <div class="scroll" style="max-height:70vh"><table><thead><tr><th>Mã</th><th>Câu hỏi</th><th>Mức</th><th class="num">Đã dùng</th><th class="num">Đúng</th><th>Đáp án</th><th>Trạng thái</th></tr></thead><tbody>`;
    for (const q of list.slice(0, 300)) {
      const st = q.stats || {}; const pct = st.used ? Math.round(100 * st.correct / st.used) + '%' : '';
      lh += `<tr><td class="tiny">${esc(q.id)}${q.sample ? '<br><span class="sample-flag">MẪU</span>' : ''}${q.flagged ? '<br><span class="pill bad tiny">bị báo lỗi</span>' : ''}</td><td class="small">${esc(q.text)}<div class="muted tiny">Chương ${esc(q.chapter)} · ${esc(q.topic)}</div></td><td class="tiny">${esc(q.level)}</td><td class="num">${q.used || 0}</td><td class="num">${pct}</td>
        <td><select data-qk="${esc(q.id)}" title="${esc(q.key ? q.key + '. ' + (q.options || [])['ABCD'.indexOf(q.key)] : '')}" style="min-height:36px;padding:4px 8px;width:auto">${(q.options || []).map((o, i) => `<option value="${'ABCD'[i]}" ${q.key === 'ABCD'[i] ? 'selected' : ''}>${'ABCD'[i]}</option>`).join('')}</select></td>
        <td><select data-qs="${esc(q.id)}" style="min-height:36px;padding:4px 8px;width:auto"><option value="approved" ${q.status === 'approved' ? 'selected' : ''}>Đã duyệt</option><option value="pending" ${q.status === 'pending' ? 'selected' : ''}>Chờ duyệt</option><option value="rejected" ${q.status === 'rejected' ? 'selected' : ''}>Loại</option></select></td></tr>`;
    }
    lh += '</tbody></table></div>';
    const listEl = $('#qList');
    if (!listEl.contains(document.activeElement) || document.activeElement.tagName !== 'INPUT') setHTML(listEl, lh);
  }

  function tSettings(body) {
    const cfg = view.cfg;
    const key = JSON.stringify(cfg) + view.room.round;
    if (body._cfgKey === key && body.firstChild) return;
    if (body.contains(document.activeElement) && body.firstChild) return;
    body._cfgKey = key;
    const started = view.room.round > 0;
    const num = (k, label, min, max, step, note) => `<label class="f">${label}<input type="number" data-cfg="${k}" value="${esc(k.includes('.') ? cfg.time[k.split('.')[1]] : cfg[k])}" min="${min}" max="${max}" step="${step || 1}">${note ? '<span class="tiny muted" style="font-weight:400">' + note + '</span>' : ''}</label>`;
    const chk = (k, label) => `<label class="check"><input type="checkbox" data-cfg="${k}" ${cfg[k] ? 'checked' : ''}> ${label}</label>`;
    body.innerHTML = `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
      <div class="card col"><h2>Thể thức</h2>
        <label class="f">Chế độ chơi<select data-cfg="mode">${Object.entries(E.MODES).map(([k, v]) => `<option value="${k}" ${cfg.mode === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
        <label class="f">Cách trả lời trong nhóm<select data-cfg="answerMode">${Object.entries(E.ANSWER_MODES).map(([k, v]) => `<option value="${k}" ${cfg.answerMode === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
        ${num('teams', 'Số nhóm (2–20)', 2, 20, 1, started ? 'Không đổi được khi đã bắt đầu.' : '')}
        ${num('rounds', 'Số lượt đấu', 1, 10)}
        ${chk('skills', 'Bật kỹ năng chiến thuật của nhân vật')}
        ${chk('explainEach', 'Hiện giải thích sau mỗi câu')}
        ${chk('shortAnim', 'Rút ngắn hoạt ảnh (khi lớp đông, ít thời gian)')}
        ${chk('uniqueChars', 'Mỗi nhân vật chỉ một nhóm chọn (khi không quá 10 nhóm)')}
      </div>
      <div class="card col"><h2>Điểm và cược</h2>
        ${num('startPoints', 'Điểm khởi đầu', 100, 100000, 50, started ? 'Chỉ áp dụng trước lượt đầu tiên.' : '')}
        ${num('hp', 'Máu (HP) mỗi trận', 100, 5000, 50)}
        ${num('damage', 'Sát thương mỗi câu đúng', 10, 1000, 10)}
        ${num('minWager', 'Mức cược tối thiểu', 10, 1000, 10)}
        <label class="f">Tỷ lệ cược tối đa so với điểm khả dụng thấp hơn<input type="number" data-cfg="maxRatio" value="${cfg.maxRatio}" min="0.05" max="1" step="0.05"></label>
        ${num('commonWager', 'Mức cược chung khi hệ thống ghép cặp', 10, 1000, 10)}
        ${num('maxNegotiations', 'Số lần thương lượng tối đa', 0, 5)}
        ${num('maxRefusals', 'Số lần từ chối tối đa mỗi lượt', 0, 10)}
      </div>
      <div class="card col"><h2>Thời gian (giây)</h2>
        ${num('time.NB', 'Câu Nhận biết', 5, 300)}${num('time.TH', 'Câu Thông hiểu', 5, 300)}${num('time.VD', 'Câu Vận dụng', 5, 300)}${num('time.VDC', 'Câu Vận dụng cao', 5, 600)}
        ${num('respondSec', 'Phản hồi lời thách đấu', 5, 120)}${num('counterSec', 'Phản hồi đề nghị cược mới', 5, 120)}${num('revealSec', 'Hiển thị đáp án sau mỗi câu', 2, 30)}
      </div>
      <div class="card col"><h2>Hiển thị</h2>
        <label class="check"><input type="checkbox" id="lowGfx" ${lowGfx() ? 'checked' : ''}> Đồ họa nhẹ trên thiết bị này (tắt bóng đổ, giảm hạt hiệu ứng)</label>
        <p class="small muted">Cài đặt đồ họa chỉ áp dụng cho trình duyệt đang mở; mỗi máy chiếu hoặc điện thoại tự chọn.</p>
        <div class="row" style="margin-top:auto"><button class="btn primary big" data-x="saveCfg">Lưu cài đặt</button></div>
        <p class="tiny muted">Mọi thay đổi được ghi vào nhật ký quản trị.</p>
      </div></div>`;
  }

  function tReports(body) {
    if (!body.querySelector('#repExp')) body.innerHTML = `<div class="col" style="gap:14px"><div id="repExp" class="card"></div><div class="t-grid"><div id="repAudit" class="card"></div><div id="repTx" class="card"></div></div></div>`;
    setHTML($('#repExp'), `<div class="card-head"><h2>Báo cáo kết quả</h2></div>
      <p class="small muted">Bảy trang tính: Tổng hợp, Kết quả nhóm, Kết quả sinh viên, Lịch sử thi đấu, Phân tích câu hỏi, Giao dịch điểm, Nhật ký quản trị. Tệp Excel (.xls dạng XML) mở được bằng Microsoft Excel và LibreOffice.</p>
      <div class="row"><button class="btn primary" data-x="exportXls">Tải báo cáo Excel</button><button class="btn" data-x="exportCsv">Tải kết quả sinh viên (CSV)</button><button class="btn" data-x="copyCsv">Sao chép bảng kết quả nhóm</button></div>
      ${!NET ? '<p class="tiny muted" style="margin-top:6px">Nếu khung xem chặn tải tệp, dùng nút sao chép rồi dán vào Excel.</p>' : ''}`);
    setHTML($('#repAudit'), `<div class="card-head"><h2>Nhật ký quản trị</h2></div><div class="scroll" style="max-height:60vh"><table><thead><tr><th>Giờ</th><th>Người</th><th>Thao tác</th><th>Lý do</th></tr></thead><tbody>${view.audit.slice().reverse().map(a => `<tr><td class="tiny">${new Date(a.t).toLocaleTimeString('vi-VN')}</td><td class="small">${esc(a.actor)}</td><td class="small">${esc(a.action)}${a.before !== '' || a.after !== '' ? `<div class="tiny muted">${esc(a.before)} → ${esc(a.after)}</div>` : ''}</td><td class="small">${esc(a.reason)}</td></tr>`).join('')}</tbody></table></div>`);
    setHTML($('#repTx'), `<div class="card-head"><h2>Giao dịch điểm</h2></div><div class="scroll" style="max-height:60vh"><table><thead><tr><th>#</th><th>Loại</th><th>Nhóm</th><th class="num">Điểm</th><th>Trận</th></tr></thead><tbody>${view.tx.slice().reverse().map(x => `<tr><td class="tiny">${x.id}</td><td class="small">${esc(x.type)}</td><td class="small">${esc(x.team ? tname(x.team) : 'Quỹ')}</td><td class="num">${x.amount > 0 && x.type !== 'Khóa điểm' ? '+' : ''}${x.amount}</td><td class="tiny">${esc(x.match)}</td></tr>`).join('')}</tbody></table></div>`);
  }

  // ------------------------------------------------------------------ MÁY CHIẾU
  function renderScreen(focus) {
    const el = $('#v-screen');
    if (!el._built) {
      el._built = true; el.id = 'v-screen';
      el.innerHTML = `<div id="screenView"><div class="stage" id="stage"><div class="fallback hidden" id="stageFallback"></div><div class="hud" id="hud"></div><div class="banner-center" id="banner"></div><div class="room-badge" id="roomBadge"></div></div>
        <aside class="side-panel"><h3>BẢNG XẾP HẠNG</h3><ol class="lb" id="lb"></ol><h3>CÁC TRẬN</h3><div class="mini-matches" id="minis"></div><div class="ticker" id="ticker"></div></aside></div>`;
    }
    const stage = $('#stage');
    const a = mountArena(stage);
    const fb = $('#stageFallback');
    fb.classList.toggle('hidden', !!a);
    if (!a) setHTML(fb, `<div><div class="serif" style="font-size:40px;color:#f1d89a;letter-spacing:.1em">ĐẤU TRƯỜNG CÔNG LÝ</div><p style="color:#d9c9a6">${arenaFailed || window.JA_NO3D ? 'Thiết bị này không hiển thị được đồ họa 3D; trận đấu vẫn diễn ra bình thường.' : 'Đang tải đấu trường 3D…'}</p></div>`);
    // HUD
    let hud = '';
    if (focus) {
      const ta = team(focus.a), tb = team(focus.b), sa = focus.sides[focus.a], sb = focus.sides[focus.b];
      const hp = tid => Math.max(0, Math.round(100 * focus.hp[tid] / view.cfg.hp));
      const lvl = sa.q ? sa.q.level : null;
      const dl = sa.q && focus.phase === 'answer' ? sa.q.deadline : null;
      hud = `<div class="side a"><div class="tname">${esc(ta.name)}</div><div class="cname">${ta.char ? esc(CH(ta.char).name + ' · ' + CH(ta.char).title) : ''}</div><div class="hp"><i style="width:${hp(focus.a)}%"></i></div><div class="small">${focus.hp[focus.a]} HP${sa.combo >= 2 ? ' · chuỗi đúng ' + sa.combo : ''}${statusTag(sa.status)}</div></div>
        <div class="mid"><div class="score">${sa.correct} – ${sb.correct}</div><div class="qn">${focus.status === 'intro' ? 'Chuẩn bị' : focus.tb ? 'Câu hỏi phụ ' + focus.tb : 'Câu ' + Math.min(focus.idx + 1, focus.total) + '/' + focus.total} · Cược ${focus.wager}</div>${lvl && focus.phase === 'answer' ? `<span class="lvl">${esc(E.LEVEL_NAME[lvl])}</span>` : ''}${dl ? timerBar(sa.q.openedAt, dl) : ''}</div>
        <div class="side b"><div class="tname">${esc(tb.name)}</div><div class="cname">${tb.char ? esc(CH(tb.char).name + ' · ' + CH(tb.char).title) : ''}</div><div class="hp b"><i style="width:${hp(focus.b)}%"></i></div><div class="small">${statusTag(sb.status)}${sb.combo >= 2 ? 'chuỗi đúng ' + sb.combo + ' · ' : ''}${focus.hp[focus.b]} HP</div></div>`;
    }
    setHTML($('#hud'), hud);
    let ban = '';
    const r = view.room;
    if (r.ended) { const top = view.ranking.slice(0, 3).map(team); ban = `<div class="big">${esc(top[0].name)}</div><div class="sub">Nhà vô địch Đấu trường Công lý · ${fmt(top[0].points)} điểm</div><div class="sub" style="font-size:16px;margin-top:6px">Á quân: ${esc(top[1] ? top[1].name : '')} · Hạng ba: ${esc(top[2] ? top[2].name : '')}</div>`; }
    else if (focus && focus.status === 'intro') ban = `<div class="big">${esc(tname(focus.a))} <span style="font-size:.5em;color:#d9c9a6">đối đầu</span> ${esc(tname(focus.b))}</div><div class="sub">Mức cược ${focus.wager} điểm</div>`;
    else if (focus && focus.settled) ban = focus.result && focus.result.winner ? `<div class="big">${esc(tname(focus.result.winner))} chiến thắng</div><div class="sub">+${focus.wager} điểm</div>` : `<div class="big">Hòa</div><div class="sub">${focus.status === 'refunded' ? 'Trận bị hủy, hoàn điểm cược' : 'Hoàn điểm cược cho hai nhóm'}</div>`;
    else if (focus && focus.status === 'paused') ban = `<div class="big">Tạm dừng</div><div class="sub">${esc(focus.pauseReason || '')}</div>`;
    else if (!focus) ban = r.roundStatus === 'open' ? `<div class="big" style="font-size:min(5vw,44px)">Lượt ${r.round}</div><div class="sub">Các nhóm đang gửi lời thách đấu</div>` : r.round === 0 && NET && !ui.hideQrBanner ? `<div class="big" style="font-size:min(4vw,38px)">Quét mã để vào phòng ${esc(r.code)}</div><div class="qr" style="width:min(30vh,260px);margin:12px auto 0;background:#fff;padding:10px;border-radius:12px">${qrSvg(joinURL(), 6)}</div><div class="sub" style="font-size:14px;margin-top:8px">${esc(joinURL())}</div><div style="margin-top:10px;pointer-events:auto"><button class="btn sm" style="background:#000a;color:#f6e3b0;border-color:#C9A24E88" data-x="toggleQrBanner">Ẩn QR để ngắm sân đấu 3D</button></div>` : `<div class="big" style="font-size:min(5vw,44px)">Sẵn sàng</div><div class="sub">${r.round ? 'Chờ giảng viên mở lượt tiếp theo' : 'Đấu trường Công lý 3D · CTUMP'}</div>${r.round === 0 && NET ? '<div style="margin-top:10px;pointer-events:auto"><button class="btn sm" style="background:#000a;color:#f6e3b0;border-color:#C9A24E88" data-x="toggleQrBanner">Hiện mã QR vào phòng</button></div>' : ''}`;
    setHTML($('#banner'), ban);
    setHTML($('#roomBadge'), !focus && !r.ended ? `<div class="qr">${qrSvg(joinURL(), 3)}</div><div><div class="tiny" style="color:#cbbd9f">MÃ PHÒNG</div><b>${esc(r.code)}</b></div>` : '');
    // xếp hạng
    setHTML($('#lb'), view.ranking.map((id, i) => { const t = team(id); const st = view.matches.some(m => !m.settled && (m.a === id || m.b === id)) ? 'đang đấu' : t.char ? esc(CH(t.char).name) : 'chưa chọn nhân vật'; return `<li class="${i === 0 ? 'top1' : ''}"><span class="rk">${i + 1}</span><span class="swatch" style="background:${tColor(id)}"></span><span>${esc(t.name)}<span class="st">${st} ${itemIcons(t)}</span></span><span class="pts">${fmt(t.points)}</span></li>`; }).join(''));
    const lives = view.matches.filter(m => !m.settled || lastSettledRecent(m)).slice(-8).reverse();
    setHTML($('#minis'), lives.map(m => `<div class="mini ${focus && focus.id === m.id ? 'focus' : ''}"><div class="vs" style="justify-content:space-between"><span>${esc(tname(m.a))}</span><span style="color:#e4c27a">${m.sides[m.a].correct}–${m.sides[m.b].correct}</span><span>${esc(tname(m.b))}</span></div><div class="row" style="gap:6px;flex-wrap:nowrap;margin-top:4px"><div class="hp grow"><i style="width:${Math.round(100 * m.hp[m.a] / view.cfg.hp)}%"></i></div><div class="hp b grow"><i style="width:${Math.round(100 * m.hp[m.b] / view.cfg.hp)}%"></i></div></div><div class="tiny" style="color:#9a8f7c;margin-top:3px">${esc(PHASE_VI[m.status] || '')} · cược ${m.wager}${m.result && m.result.winner ? ' · ' + esc(tname(m.result.winner)) + ' thắng' : ''}</div></div>`).join('') || '<div class="tiny" style="color:#9a8f7c;padding:4px">Chưa có trận.</div>');
    setHTML($('#ticker'), view.notes.slice(-6).reverse().map(n => `<div>${esc(n.text)}</div>`).join(''));
  }
  function statusTag(st) { return st === 'locked' ? ' · <span style="color:#9fe0b0">đã chốt</span> ' : ''; }

  // ------------------------------------------------------------------ SINH VIÊN
  function renderStudent(focus) {
    const el = $('#v-student');
    if (!el._built) { el._built = true; el.innerHTML = `<div class="s-wrap"><div id="sAs"></div><div id="sHead"></div><div id="sBody"></div></div>`; }
    // bản chơi thử: chọn sinh viên để xem
    if (!NET) {
      const mems = []; view.teams.forEach(t => {}); // danh sách lấy từ trạng thái cục bộ
      const all = Object.values(Local.s.members);
      const cur = ui.studentAs || Local.me;
      setHTML($('#sAs'), all.length ? `<div class="row small" style="margin-bottom:10px"><span class="muted">Đang xem với tư cách</span><select id="studentAs" style="width:auto;min-height:38px">${all.map(m => `<option value="${m.id}" ${m.id === cur ? 'selected' : ''}>${esc(m.name)} · ${esc(Local.s.teams.find(t => t.id === m.teamId).name)}${Local.s.teams.find(t => t.id === m.teamId).leaderId === m.id ? ' (trưởng nhóm)' : ''}${m.bot ? '' : ' · bạn'}</option>`).join('')}</select></div>` : '');
    }
    const me = view.me;
    if (!me) { setHTML($('#sHead'), ''); sJoin($('#sBody')); return; }
    const t = team(me.teamId);
    const leader = t.leaderId === me.id;
    setHTML($('#sHead'), `<div class="s-head"><span class="swatch" style="width:16px;height:40px;border-radius:5px;background:${tColor(t.id)}"></span><div class="grow"><b>${esc(t.name)}</b><div class="small muted">${esc(me.name)} · ${leader ? 'Trưởng nhóm' : 'Thành viên'}${t.char ? ' · ' + esc(CH(t.char).name) : ''}</div></div><div style="text-align:right"><div class="big">${fmt(t.points)}</div><div class="tiny muted">điểm${t.locked ? ' · khóa ' + t.locked : ''} · hạng ${view.ranking.indexOf(t.id) + 1}</div><div class="tiny">${itemIcons(t)}</div></div></div>`);
    const body = $('#sBody');
    const myMatch = view.matches.filter(m => m.a === t.id || m.b === t.id).filter(m => !m.settled || lastSettledRecent(m)).pop();
    let mode;
    if (!t.char) mode = 'char';
    else if (myMatch) mode = 'match';
    else if (view.room.ended) mode = 'end';
    else mode = 'lobby';
    if (body.dataset.mode !== mode) { body.dataset.mode = mode; body.innerHTML = ''; body._h = null; }
    if (mode !== 'char' && preview) { preview.dispose(); preview = null; }
    if (mode === 'char') sChar(body, t, leader);
    else if (mode === 'match') sMatch(body, myMatch, t, leader);
    else if (mode === 'end') sEnd(body, t);
    else sLobby(body, t, leader);
    // lời thách đấu tới lượt nhóm mình
    const inc = view.challenges.find(c => ['pending', 'countered'].includes(c.status) && (c.turn === 'to' ? c.to : c.from) === t.id);
    if (inc && !myMatch) showIncoming(inc, t, leader); else if (ui.modalKind === 'incoming') closeModal();
  }
  function sJoin(body) {
    if (body.querySelector('#joinForm')) return;
    const prof = LMS_LIVE && lmsProfile ? lmsProfile : null;
    const defTeam = prof && prof.groupNumber && view.teams.some(t => t.id === prof.groupNumber) ? prof.groupNumber : view.teams[0].id;
    const ro = prof ? 'readonly style="background:var(--panel-2);opacity:.9"' : '';
    body.innerHTML = `<div class="card" id="joinForm"><h2>Vào phòng ${esc(view.room.code)}</h2><p class="muted small">${prof ? 'Hệ thống đã tự động điền thông tin tài khoản CTUMP và nhóm học tập của bạn.' : 'Nhập đúng họ tên và MSSV để giảng viên ghi nhận kết quả. Nếu bị mất kết nối, nhập lại MSSV để quay về nhóm cũ.'}</p>
      <div class="col"><label class="f">Họ và tên<input type="text" id="jName" autocomplete="name" value="${esc(prof ? prof.fullName : '')}" ${ro}></label><label class="f">Mã số sinh viên<input type="text" id="jMssv" inputmode="text" value="${esc(prof ? prof.studentCode : '')}" ${ro}></label><label class="f">Lớp<input type="text" id="jCls" value="${esc(prof ? prof.className : '')}" ${ro}></label>
      <label class="f">Nhóm<select id="jTeam">${view.teams.map(t => `<option value="${t.id}" ${t.id === defTeam ? 'selected' : ''}>${esc(t.name)} · ${t.memberCount} người${prof && prof.groupNumber === t.id ? ' (Nhóm của bạn)' : ''}</option>`).join('')}</select></label>
      <button class="btn primary big" data-x="join">Vào phòng thi đấu</button></div></div>`;
  }
  function sChar(body, t, leader) {
    if (!body.querySelector('#charGrid')) {
      body.innerHTML = `<div class="card"><div class="card-head"><h2>${leader ? 'Chọn nhân vật đại diện cho nhóm' : 'Trưởng nhóm đang chọn nhân vật'}</h2></div>
        <div class="preview" id="charPrev"></div>
        <div id="charInfo" style="margin:10px 0"></div>
        <div class="chars" id="charGrid"></div>
        ${leader ? '<div class="row" style="margin-top:12px"><button class="btn primary big grow" data-x="pickChar">Chọn nhân vật này</button></div>' : ''}</div>`;
      if (arenaReady()) { try { preview = window.JAArena.preview($('#charPrev')); } catch (e) { preview = null; } }
      if (!preview) setHTML($('#charPrev'), `<div style="display:grid;place-items:center;height:100%;color:#d9c9a6;padding:20px;text-align:center">${arenaFailed || window.JA_NO3D ? 'Thiết bị không hiển thị được 3D.' : 'Đang tải mô hình 3D…'}</div>`);
    }
    if (!preview && arenaReady() && $('#charPrev')) { $('#charPrev').innerHTML = ''; try { preview = window.JAArena.preview($('#charPrev')); ui._prevChar = null; } catch (e) { /* bỏ qua */ } }
    const taken = {}; view.teams.forEach(x => { if (x.char && x.id !== t.id) taken[x.char] = x.name; });
    if (!ui.selChar || (taken[ui.selChar] && view.cfg.uniqueChars)) ui.selChar = (E.CHARACTERS.find(c => !taken[c.id] && c.tier === 1) || E.CHARACTERS.find(c => !taken[c.id]) || E.CHARACTERS[0]).id;
    const c = CH(ui.selChar);
    if (preview && ui._prevChar !== c.id) { preview.set(c); ui._prevChar = c.id; }
    const sk = E.SKILLS[c.skill];
    setHTML($('#charInfo'), `<div class="row"><b class="serif" style="font-size:22px">${esc(c.name)}</b><span class="muted">${esc(c.title)}</span>${c.tier === 1 ? '<span class="pill gold">Mô hình hoàn thiện</span>' : '<span class="pill">Bản phác</span>'}</div>
      <div class="small" style="margin-top:4px">${esc(c.weapon)} · ${esc(c.role)} · cao ${c.h} cm</div>
      <div class="small muted" style="margin-top:2px">Kỹ năng (khi giảng viên bật): <b>${esc(sk.name)}</b> – ${esc(sk.desc)}</div>
      <div class="small serif" style="margin-top:4px;font-style:italic">“${esc(c.quote)}”</div>
      ${preview ? '<div class="row" style="margin-top:8px"><button class="btn sm" data-x="prevDemo" data-a="attack">Tấn công</button><button class="btn sm" data-x="prevDemo" data-a="ult">Tuyệt kỹ</button><button class="btn sm" data-x="prevDemo" data-a="victory">Chiến thắng</button><button class="btn sm" data-x="prevDemo" data-a="hit">Trúng đòn</button></div>' : ''}`);
    setHTML($('#charGrid'), E.CHARACTERS.map(ch => `<button class="char" data-char="${ch.id}" aria-pressed="${ch.id === ui.selChar}" ${taken[ch.id] && view.cfg.uniqueChars && view.teams.length <= 10 ? 'disabled' : ''}><span class="nm">${esc(ch.name)}</span><span class="tiny muted">${esc(ch.title)}</span><span class="bar">${ch.colors.map(x => `<i style="background:${x}"></i>`).join('')}</span><span class="tiny">${esc(ch.weapon)}</span>${taken[ch.id] ? `<span class="tiny muted">Đã thuộc ${esc(taken[ch.id])}</span>` : ''}${ch.tier === 1 ? '<span class="tag pill gold tiny">3D</span>' : ''}</button>`).join(''));
  }
  function sLobby(body, t, leader) {
    if (!body.querySelector('#lobbyTop')) body.innerHTML = `<div class="card" id="lobbyTop"></div><div class="card teamlist" id="lobbyTeams" style="margin-top:12px"></div>`;
    const r = view.room, cfg = view.cfg;
    const out = view.challenges.find(c => ['pending', 'countered', 'queued'].includes(c.status) && c.from === t.id && c.turn === 'to');
    const played = t.playedRound >= r.round && r.round > 0;
    let top = '';
    if (r.roundStatus !== 'open') top = `<h2>${r.round ? 'Lượt ' + r.round + ' đã kết thúc' : 'Chờ giảng viên mở lượt đấu'}</h2><p class="muted small">Màn hình sẽ tự cập nhật khi lượt mới bắt đầu.</p>${!NET && r.round === 0 ? '<button class="btn primary" data-x="demoStartRound">Mở lượt 1 (thay giảng viên)</button>' : ''}${!NET && r.round > 0 && r.round < cfg.rounds && !r.ended ? `<button class="btn primary" data-x="demoStartRound">Mở lượt ${r.round + 1} (thay giảng viên)</button>` : ''}`;
    else if (played) top = `<h2>Nhóm đã thi đấu trong lượt ${r.round}</h2><p class="muted small">Theo dõi các trận khác trên máy chiếu.</p>`;
    else if (out) top = `<h2>Đã gửi lời thách đấu tới ${esc(tname(out.to))}</h2><p>Mức cược ${out.wager} điểm · chờ phản hồi ${countdown(out.deadline)} giây</p>${leader && out.status !== 'countered' ? '<button class="btn" data-x="cancelChallenge" data-c="' + out.id + '">Rút lời thách đấu</button>' : ''}`;
    else if (cfg.mode === 'free' || cfg.mode === 'champion' || (cfg.mode === 'cup' && r.cupStage === 'qual')) top = `<h2>Lượt ${r.round}: ${leader ? 'chọn đối thủ để thách đấu' : 'trưởng nhóm đang chọn đối thủ'}</h2><p class="muted small">Mức cược từ ${cfg.minWager} điểm, tối đa ${Math.round(cfg.maxRatio * 100)}% số điểm khả dụng của nhóm ít điểm hơn. Mỗi lượt được từ chối tối đa ${cfg.maxRefusals} lần (đã dùng ${t.refusals}).</p>`;
    else top = `<h2>Lượt ${r.round}: chờ hệ thống ghép cặp</h2><p class="muted small">${esc(E.MODES[cfg.mode])}. Khi có cặp đấu, nhóm được thương lượng mức cược.</p>`;
    setHTML($('#lobbyTop'), top);
    const canCh = leader && r.roundStatus === 'open' && !played && !out && ['free', 'champion'].includes(cfg.mode) || (leader && cfg.mode === 'cup' && r.cupStage === 'qual' && r.roundStatus === 'open' && !played && !out);
    let tl = '<h2 style="margin-bottom:6px">Các nhóm</h2>';
    for (const id of view.ranking) {
      const x = team(id); if (x.id === t.id) continue;
      const busy = view.matches.some(m => !m.settled && (m.a === id || m.b === id));
      const done = x.playedRound >= r.round && r.round > 0;
      const err = canCh ? E.eligibleTarget(view, t.id, id) : 'x';
      tl += `<div class="trow"><span class="swatch" style="background:${tColor(id)}"></span><div><b>${esc(x.name)}</b><div class="tiny muted">${x.char ? esc(CH(x.char).name) : 'chưa chọn nhân vật'} · ${busy ? 'đang đấu' : done ? 'đã đấu lượt này' : 'sẵn sàng'}</div></div><div class="num"><b>${fmt(avail(x))}</b><div class="tiny muted">khả dụng</div></div>
        <div>${canCh ? `<button class="btn sm ${err ? '' : 'primary'}" data-x="challenge" data-t="${id}" ${err || !x.char ? 'disabled title="' + esc(err || 'Đối thủ chưa chọn nhân vật') + '"' : ''}>Thách đấu</button>` : ''}</div></div>`;
    }
    setHTML($('#lobbyTeams'), tl);
  }
  function wagerPicker(L, cur) {
    const opts = E.QUICK_WAGERS.filter(([w]) => w >= L.min && w <= L.max);
    if (L.mode === 'low') opts.unshift([L.min, 'Cược thấp']);
    return `<div class="wagers">${opts.map(([w, n]) => `<button data-w="${w}" aria-pressed="${w === cur}">${w}<small>${esc(n)}</small></button>`).join('')}</div>
      <label class="f" style="margin-top:8px">Hoặc nhập mức cược (bội số của 10, từ ${L.min} đến ${L.max})<input type="number" id="wCustom" min="${L.min}" max="${L.max}" step="10" value="${cur}"></label>`;
  }
  function bindWagers(m, get, set) {
    $$('.wagers button', m).forEach(b => b.onclick = () => { set(+b.dataset.w); $$('.wagers button', m).forEach(x => x.setAttribute('aria-pressed', String(x === b))); $('#wCustom', m).value = b.dataset.w; });
    $('#wCustom', m).oninput = e => { set(parseInt(e.target.value, 10) || 0); $$('.wagers button', m).forEach(x => x.setAttribute('aria-pressed', String(+x.dataset.w === get()))); };
  }
  function openChallenge(to) {
    const t = team(view.myTeam), x = team(to);
    const L = E.wagerLimits(view, t.id, to);
    let w = L.mode === 'none' ? 0 : Math.min(L.max, Math.max(L.min, 100));
    modal(`<h2>Thách đấu ${esc(x.name)}</h2><p class="small muted">Điểm khả dụng: nhóm bạn ${fmt(avail(t))}, đối thủ ${fmt(avail(x))}. Người thắng nhận đúng mức cược từ người thua; hòa thì hoàn điểm.</p>
      ${L.mode === 'none' ? '<div class="note warn">Một trong hai nhóm còn dưới mức tối thiểu, trận này đấu không cược để giữ quyền thi đấu.</div>' : (L.mode === 'low' ? '<div class="note warn small">Nhóm có ít điểm nên áp dụng mức cược thấp.</div>' : '') + wagerPicker(L, w)}
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn" data-x="close">Hủy</button><button class="btn primary" id="mSend">Gửi lời thách đấu</button></div>`, m => {
      if (L.mode !== 'none') bindWagers(m, () => w, v => { w = v; });
      $('#mSend', m).onclick = async () => { const r = await act({ type: 'challenge', to, wager: w }); if (!r.error) { closeModal(); toast(r.queued ? 'Đã vào hàng chờ thách đấu nhà vô địch.' : 'Đã gửi lời thách đấu.'); Sound.play('click'); } };
    });
    ui.modalKind = 'challenge';
  }
  function showIncoming(c, t, leader) {
    const key = c.id + ':' + c.negotiations + ':' + c.status + ':' + leader;
    if (ui.modalKind === 'incoming' && ui.incomingKey === key) return;
    if (ui.modalKind && ui.modalKind !== 'incoming') return;
    ui.incomingKey = key;
    const other = c.turn === 'to' ? c.from : c.to;
    const L = E.wagerLimits(view, c.from, c.to);
    let w = c.wager;
    const canCounter = c.negotiations < view.cfg.maxNegotiations && L.mode !== 'none';
    const canRefuse = !c.noRefuse && (c.turn === 'from' || t.refusals < view.cfg.maxRefusals);
    modal(`<h2>${c.turn === 'to' ? (c.system ? 'Hệ thống ghép cặp với ' : 'Lời thách đấu từ ') + esc(tname(other)) : esc(tname(other)) + ' đề nghị mức cược mới'}</h2>
      <p style="font-size:18px">Mức cược: <b>${c.wager} điểm</b> · còn ${countdown(c.deadline)} giây</p>
      ${c.negotiations ? `<p class="small muted">Đã thương lượng ${c.negotiations}/${view.cfg.maxNegotiations} lần.</p>` : ''}
      ${leader ? `<div id="counterBox" class="hidden" style="margin:10px 0">${L.mode !== 'none' ? wagerPicker(L, w) : ''}<div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn primary" id="mCounterSend">Gửi đề nghị</button></div></div>
        <div class="row" style="margin-top:12px"><button class="btn primary big grow" id="mAccept">Chấp nhận</button>${canCounter ? '<button class="btn big" id="mCounter">Đề nghị mức khác</button>' : ''}${canRefuse ? `<button class="btn danger big" id="mRefuse">${c.turn === 'from' ? 'Hủy thách đấu' : 'Từ chối'}</button>` : ''}</div>
        ${c.system && c.turn === 'to' ? '<p class="tiny muted" style="margin-top:6px">Trận do hệ thống ghép không được từ chối; hết giờ sẽ tự chấp nhận.</p>' : !canRefuse && c.turn === 'to' ? '<p class="tiny muted">Nhóm đã dùng hết lượt từ chối.</p>' : ''}` : '<p class="muted">Trưởng nhóm đang quyết định.</p>'}`, m => {
      if (!leader) return;
      $('#mAccept', m).onclick = async () => { const r = await act({ type: 'respond', id: c.id, answer: 'accept' }); if (!r.error) closeModal(); };
      const rf = $('#mRefuse', m); if (rf) rf.onclick = async () => { const r = await act({ type: 'respond', id: c.id, answer: 'refuse' }); if (!r.error) closeModal(); };
      const ct = $('#mCounter', m);
      if (ct) { ct.onclick = () => { $('#counterBox', m).classList.remove('hidden'); ct.classList.add('hidden'); }; bindWagers(m, () => w, v => { w = v; }); $('#mCounterSend', m).onclick = async () => { const r = await act({ type: 'respond', id: c.id, answer: 'counter', wager: w }); if (!r.error) closeModal(); }; }
    });
    ui.modalKind = 'incoming';
    if (seat() === 'student') Sound.play('challenge');
  }

  function sMatch(body, m, t, leader) {
    if (!body.querySelector('#mVersus')) {
      body.innerHTML = `<div class="card" id="mVersus"></div>${!lowGfx() && arenaReady() ? '<div class="mini3d" id="mini3d" style="margin-top:12px"></div>' : ''}<div class="card" id="myQuestion" style="margin-top:12px"></div><div id="mReview" style="margin-top:12px"></div>`;
    }
    const m3 = $('#mini3d'); if (m3) mountArena(m3);
    const me = t.id, op = m.a === me ? m.b : m.a, sm = m.sides[me], so = m.sides[op];
    const hp = tid => Math.max(0, Math.round(100 * m.hp[tid] / view.cfg.hp));
    setHTML($('#mVersus'), `<div class="versus"><div><b>${esc(t.name)}</b><div class="hp"><i style="width:${hp(me)}%"></i></div><div class="tiny muted">${m.hp[me]} HP · đúng ${sm.correct}${sm.combo >= 2 ? ' · chuỗi ' + sm.combo : ''}</div></div>
      <div style="text-align:center"><div class="serif" style="font-size:26px;font-weight:700">${sm.correct}–${so.correct}</div><div class="tiny muted">${m.status === 'intro' ? 'Chuẩn bị' : m.tb ? 'Câu phụ ' + m.tb : 'Câu ' + Math.min(m.idx + 1, m.total) + '/' + m.total} · cược ${m.wager}</div></div>
      <div class="b"><b>${esc(tname(op))}</b><div class="hp b"><i style="width:${hp(op)}%"></i></div><div class="tiny muted">${so.status === 'locked' ? 'đã chốt · ' : ''}${m.hp[op]} HP</div></div></div>`);
    const qEl = $('#myQuestion');
    const q = sm.q;
    let h = '';
    if (m.status === 'intro') { h = `<div style="text-align:center;padding:20px 0"><div class="result-big">${esc(t.name)} đối đầu ${esc(tname(op))}</div><p>Trận bắt đầu sau ${countdown(m.phaseEnd)} giây · mức cược ${m.wager} điểm · ${m.total} câu hỏi</p><p class="small muted">${esc(E.ANSWER_MODES[view.cfg.answerMode])}${view.cfg.answerMode === 'leader' ? (leader ? ': bạn chọn và xác nhận đáp án cho nhóm.' : ': hãy thảo luận, trưởng nhóm xác nhận.') : view.cfg.answerMode === 'vote' ? ': mỗi thành viên gửi một phiếu.' : ': mỗi câu một thành viên trả lời.'}</p></div>`; qEl.dataset.end = ''; }
    else if (m.settled) {
      const w = m.result && m.result.winner;
      h = `<div style="text-align:center;padding:14px 0"><div class="result-big" style="color:${w === me ? 'var(--ok)' : w ? 'var(--bad)' : 'var(--ink)'}">${w === me ? 'CHIẾN THẮNG' : w ? 'THẤT BẠI' : m.status === 'refunded' ? 'TRẬN BỊ HỦY' : 'HÒA'}</div><p>${w === me ? '+' + m.wager + ' điểm' : w ? '−' + m.wager + ' điểm' : 'Hoàn lại điểm cược'} · ${sm.correct}/${m.total} câu đúng</p>${m.result && m.result.reason && !w ? `<p class="small muted">${esc(m.result.reason)}</p>` : ''}</div>`;
      qEl.dataset.end = '';
    } else if (m.status === 'paused') { h = `<div class="note warn">Trận đang tạm dừng${m.pauseReason ? ': ' + esc(m.pauseReason) : ''}.</div>`; }
    else if (m.status === 'finished') { h = '<p class="muted">Đang quyết toán điểm…</p>'; }
    else if (q) {
      const mode = view.cfg.answerMode;
      const reveal = m.phase === 'reveal' || q.correctId && sm.status === 'resolved';
      const mine = view.me.id;
      const mayAnswer = !reveal && sm.status === 'open' && (mode === 'vote' ? !q.myVote : mode === 'rotate' ? q.responder === mine : leader);
      const sel = ui.pick && ui.pick.k === m.id + ':' + q.qid ? ui.pick.o : (mode === 'vote' ? q.myVote : q.pick);
      qEl.dataset.end = !reveal && sm.status === 'open' ? q.deadline : '';
      h = `<div class="row" style="margin-bottom:8px"><span class="pill gold">${esc(E.LEVEL_NAME[q.level])}</span><span class="pill">Chương ${esc(q.chapter)}</span>${m.tb ? '<span class="pill warn">Câu hỏi phụ</span>' : ''}${q.secondChance ? '<span class="pill info">Cơ hội thứ hai</span>' : ''}<div class="grow"></div>${!reveal && sm.status === 'open' ? `<span class="small">Còn ${countdown(q.deadline)} giây</span>` : ''}</div>
        ${!reveal && sm.status === 'open' ? timerBar(q.openedAt, q.deadline) : ''}
        <div class="qtext" style="margin:12px 0">${esc(q.text)}</div>
        ${q.hint ? `<div class="note small" style="margin-bottom:8px">Gợi ý: ${esc(q.hint)}</div>` : ''}${q.basisShown ? `<div class="note small" style="margin-bottom:8px">Kiến thức liên quan: ${esc(q.basisShown)}</div>` : ''}
        <div class="col">${q.options.map((o, i) => {
          let cls = ''; if (reveal && q.correctId) { if (o.id === q.correctId) cls = 'right'; else if (o.id === (mode === 'vote' ? q.myVote || q.pick : q.pick)) cls = 'wrong'; }
          const votes = q.tally && q.tally[o.id] ? q.tally[o.id] + ' phiếu' : '';
          return `<button class="opt ${cls}" data-opt="${o.id}" aria-pressed="${!reveal && sel === o.id}" ${mayAnswer ? '' : 'disabled'}><span class="k">${LETTERS[i]}</span><span>${esc(o.text)}</span>${votes ? `<span class="votes">${votes}</span>` : ''}</button>`;
        }).join('')}</div>`;
      if (!reveal) {
        if (sm.status === 'locked') h += `<div class="note ok" style="margin-top:10px">Nhóm đã chốt đáp án. Chờ ${esc(tname(op))}…</div>`;
        else if (mayAnswer) h += `<div class="row" style="margin-top:12px"><button class="btn primary big grow" data-x="confirmAns" data-m="${m.id}" ${sel ? '' : 'disabled'}>${mode === 'vote' ? 'Gửi phiếu' : 'Xác nhận đáp án'}</button>${view.cfg.skills && !sm.skillUsed && leader && !m.tb ? `<button class="btn big" data-x="useSkill" data-m="${m.id}">${esc(E.SKILLS[CH(t.char).skill].name)}</button>` : ''}</div>`;
        else if (mode === 'leader') h += `<p class="small muted" style="margin-top:10px">${q.pick ? 'Trưởng nhóm đang chọn ' + LETTERS[q.options.findIndex(o => o.id === q.pick)] + '.' : 'Thảo luận với nhóm; trưởng nhóm sẽ xác nhận.'}</p>`;
        else if (mode === 'rotate') h += `<p class="small muted" style="margin-top:10px">Câu này do ${esc(q.responderName || '')} trả lời.</p>`;
        else if (mode === 'vote') h += `<p class="small muted" style="margin-top:10px">Bạn đã gửi phiếu. ${sm.voted} phiếu đã gửi.${leader ? '' : ''}</p>${leader ? `<button class="btn sm" data-x="closeVote" data-m="${m.id}">Chốt biểu quyết ngay</button>` : ''}`;
        if (q.tie && leader) h += `<div class="note warn" style="margin-top:10px">Phiếu bằng nhau. Trưởng nhóm phân định: ${q.tie.opts.map(o => `<button class="btn sm" data-x="tieDecide" data-m="${m.id}" data-o="${o}">${LETTERS[q.options.findIndex(x => x.id === o)]}</button>`).join(' ')}</div>`;
      } else if (q.correctId) {
        h += `<div class="note ${q.ok ? 'ok' : 'bad'}" style="margin-top:10px"><b>${q.ok ? 'Chính xác. Nhân vật của nhóm ra đòn!' : 'Chưa chính xác.'}</b>${q.pctCorrect != null ? ' ' + q.pctCorrect + '% phiếu chọn đúng.' : ''}</div>`;
        if (q.explain) h += `<div class="card" style="margin-top:8px;background:var(--panel-2)"><div class="small"><b>Giải thích:</b> ${esc(q.explain)}</div>${q.basis ? `<div class="small muted" style="margin-top:4px">Căn cứ bài giảng: ${esc(q.basis)}</div>` : ''}${q.law ? `<div class="small muted">Căn cứ pháp luật: ${esc(q.law)}</div>` : ''}</div>`;
      } else h += '<p class="muted small">Đang công bố đáp án…</p>';
    }
    setHTML(qEl, h);
    // ôn tập sau trận
    if (m.settled && sm.review) setHTML($('#mReview'), `<details class="card"><summary><b>Xem lại ${sm.review.length} câu hỏi của nhóm</b></summary>${sm.review.map((r, i) => `<div style="padding:8px 0;border-bottom:1px solid var(--line)" class="small"><b>${i + 1}.</b> ${esc(r.text)}<br><span style="color:${r.ok ? 'var(--ok)' : 'var(--bad)'}">${r.ok ? 'Đúng' : 'Chưa đúng'}</span> · Nhóm chọn: ${esc(r.pick || 'không trả lời')} · Đáp án: ${esc(r.correct)}${r.explain ? `<div class="muted">${esc(r.explain)}</div>` : ''}</div>`).join('')}</details>`);
    else setHTML($('#mReview'), '');
  }
  function sEnd(body, t) {
    const rank = view.ranking.indexOf(t.id) + 1;
    setHTML(body, `<div class="card" style="text-align:center"><div class="muted">Kết quả chung cuộc</div><div class="result-big" style="margin:8px 0">Hạng ${rank}/${view.teams.length}</div><p>${esc(t.name)} · ${fmt(t.points)} điểm · thắng ${t.w}, hòa ${t.d}, thua ${t.l} · đúng ${t.correct}/${t.answered} câu</p><p class="small muted">Nhà vô địch: ${esc(team(view.ranking[0]).name)}</p></div>`);
  }

  // ------------------------------------------------------------------ thao tác
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-x],[data-seat],[data-tab],[data-char],[data-opt]');
    if (e.target.matches('[data-close-bg]')) { if (ui.modalKind !== 'incoming') closeModal(); return; }
    if (!b) return;
    if (b.dataset.seat) { Local.seat = b.dataset.seat; LS.set('seat', Local.seat); if (Local.seat !== 'student') Local.holdBots = false; closeModal(); Local.refresh(); render(true); return; }
    if (b.dataset.tab) { ui.tab = b.dataset.tab; LS.set('tab', ui.tab); render(true); return; }
    if (b.dataset.char) { ui.selChar = b.dataset.char; Sound.play('click'); render(true); return; }
    if (b.dataset.opt) {
      const m = view.matches.find(x => x.id === (b.closest('#myQuestion') && focusMatchFor() && focusMatchFor().id)) || focusMatchFor();
      const q = m && m.sides[view.myTeam] && m.sides[view.myTeam].q; if (!q) return;
      ui.pick = { k: m.id + ':' + q.qid, o: b.dataset.opt }; Sound.play('click');
      if (view.cfg.answerMode === 'leader') act({ type: 'answer', match: m.id, opt: b.dataset.opt, confirm: false });
      render(true); return;
    }
    const x = b.dataset.x, mid = b.dataset.m;
    switch (x) {
      case 'close': closeModal(); break;
      case 'toggleQrBanner': ui.hideQrBanner = !ui.hideQrBanner; render(true); break;
      case 'demoStudent': demoStudent(); break;
      case 'demoTeacher': demoTeacher(); break;
      case 'welcomeImport': demoTeacher(); ui.tab = 'questions'; LS.set('tab', 'questions'); render(true); setTimeout(() => { const f = $('#qFile'); if (f) f.closest('.card').scrollIntoView({ block: 'center' }); }, 60); break;
      case 'clearMyBank': LS.set('myBank', null); LS.set('myBankMode', null); toast('Đã xóa ngân hàng đã nhập; bản chơi thử dùng lại câu mẫu.'); render(true); break;
      case 'startRound': act({ type: 'startRound' }, 'Đã mở lượt mới.'); break;
      case 'demoStartRound': { const r = E.dispatch(Local.s, { type: 'startRound' }, { role: 'teacher' }, Date.now()); if (r.error) toast(r.error, true); Local.holdBots = false; Local.refresh(); render(true); break; }
      case 'endRound': askReason('Kết thúc lượt', 'Các lời thách đấu đang chờ sẽ bị hủy; trận đang diễn ra vẫn đấu tiếp đến hết.', 'Lý do', r => act({ type: 'endRound', reason: r }), { optional: true }); break;
      case 'autoPair': act({ type: 'autoPair' }, 'Đã ghép cặp các nhóm còn lại.'); break;
      case 'manualPair': manualPairModal(); break;
      case 'pauseAll': if (view.room.paused) act({ type: 'pauseAll', paused: false }); else askReason('Tạm dừng toàn phòng', 'Mọi trận dừng đồng hồ cho tới khi tiếp tục.', 'Lý do', r => act({ type: 'pauseAll', paused: true, reason: r }), { optional: true }); break;
      case 'startCup': act({ type: 'startCup' }, 'Bắt đầu vòng loại trực tiếp.'); break;
      case 'finishGame': askReason('Công bố kết quả chung cuộc', 'Trò chơi kết thúc, bảng xếp hạng cuối cùng hiện trên máy chiếu.', 'Ghi chú', r => act({ type: 'finishGame', reason: r }), { optional: true, ok: 'Công bố' }); break;
      case 'addBotsAll': if (!NET) { E.addBots(Local.s, Date.now(), 3, []); Local.refresh(); render(true); toast('Đã thêm sinh viên mô phỏng.'); } break;
      case 'focus': act({ type: 'focus', match: view.room.focus === mid ? null : mid }); break;
      case 'pauseMatch': if (b.dataset.p === '1') askReason('Tạm dừng trận', 'Đồng hồ của trận dừng lại.', 'Lý do', r => act({ type: 'pauseMatch', match: mid, paused: true, reason: r }), { optional: true }); else act({ type: 'pauseMatch', match: mid, paused: false }); break;
      case 'voidQ': askReason('Hủy câu hỏi có sai sót', 'Câu hiện tại của cả hai nhóm được thay bằng câu dự phòng cùng mức độ; câu bị hủy được đánh dấu để rà soát.', 'Lý do (bắt buộc)', r => act({ type: 'voidQuestion', match: mid, reason: r }, 'Đã thay câu hỏi.'), { danger: true }); break;
      case 'cancelMatch': askReason('Hủy trận và hoàn điểm', 'Điểm cược được hoàn đầy đủ cho hai nhóm; thao tác ghi vào nhật ký.', 'Lý do (bắt buộc)', r => act({ type: 'cancelMatch', match: mid, reason: r }, 'Đã hủy trận, hoàn điểm.'), { danger: true, ok: 'Hủy trận' }); break;
      case 'adjust': adjustModal(); break;
      case 'copyJoin': copyText(joinURL()); break;
      case 'lockTeams': act({ type: 'lockTeams', locked: !view.room.locked }); break;
      case 'autoGroup': askReason('Phân nhóm ngẫu nhiên', 'Toàn bộ sinh viên được chia lại ngẫu nhiên vào các nhóm.', 'Ghi chú', () => act({ type: 'autoGroup' }, 'Đã phân nhóm.'), { optional: true }); break;
      case 'importMembers': { const rows = parseMembers($('#memText').value); if (!rows.length) { toast('Chưa đọc được dòng nào.', true); break; } const r = await act({ type: 'importMembers', rows }); if (!r.error) { toast('Đã nhập ' + r.n + ' sinh viên.'); $('#memText').value = ''; } break; }
      case 'rename': { const t = team(+b.dataset.t); modal(`<h2>Đổi tên ${esc(t.name)}</h2><label class="f">Tên mới<input type="text" id="mName" value="${esc(t.name)}" maxlength="40"></label><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-x="close">Hủy</button><button class="btn primary" id="mOk">Lưu</button></div>`, m => { $('#mOk', m).onclick = () => { const v = $('#mName', m).value.trim(); if (v) act({ type: 'renameTeam', team: t.id, name: v }); closeModal(); }; }); break; }
      case 'setLeader': act({ type: 'setLeader', team: +b.dataset.t, member: b.dataset.mem }); break;
      case 'memberMenu': memberModal(b.dataset.mem); break;
      case 'previewQ': {
        const txt = $('#qText').value;
        if (!txt.trim() && !ui.qRaw) { toast('Hãy chọn tệp hoặc dán nội dung câu hỏi.', true); break; }
        const r = txt.trim() ? JI.fromText(txt) : ui.qRaw;
        if (!r.list.length) { toast((r.warnings || [])[0] || 'Không đọc được câu nào.', true); break; }
        importPreview(r);
        break;
      }
      case 'downloadXlsx': downloadXlsxTemplate(); break;
      case 'copyTemplate': copyText(TEMPLATE_CSV, 'Đã sao chép mẫu CSV; dán vào Excel để soạn.'); break;
      case 'downloadTemplate': if (!download('mau-nhap-cau-hoi.csv', TEMPLATE_CSV, 'text/csv;charset=utf-8')) copyText(TEMPLATE_CSV); break;
      case 'saveCfg': saveCfg(); break;
      case 'exportXls': exportReport('xls'); break;
      case 'exportCsv': exportReport('csv'); break;
      case 'copyCsv': exportReport('copy'); break;
      case 'join': {
        const name = $('#jName').value.trim(), mssv = $('#jMssv').value.trim(), cls = $('#jCls').value.trim(), tm = +$('#jTeam').value;
        if (!name || !mssv) { toast('Vui lòng nhập họ tên và MSSV.', true); break; }
        if (NET) { const r = await act({ type: 'join', team: tm, name, mssv, cls }); if (!r.error) toast('Đã vào phòng.'); }
        else { const r = E.dispatch(Local.s, { type: 'join', team: tm, name, mssv, cls }, {}, Date.now()); if (r.error) toast(r.error, true); else { Local.me = r.member; ui.studentAs = r.member; Local.refresh(); render(true); } }
        break;
      }
      case 'pickChar': { const r = await act({ type: 'pickChar', char: ui.selChar }); if (!r.error) { Sound.play('start'); if (!NET && Local.holdBots) { Local.holdBots = false; } } break; }
      case 'prevDemo': if (preview) preview.demo(b.dataset.a); break;
      case 'challenge': openChallenge(+b.dataset.t); break;
      case 'cancelChallenge': act({ type: 'cancelChallenge', id: b.dataset.c }); break;
      case 'confirmAns': {
        const m = view.matches.find(y => y.id === mid); const q = m && m.sides[view.myTeam].q; if (!q) break;
        const o = ui.pick && ui.pick.k === m.id + ':' + q.qid ? ui.pick.o : q.pick; if (!o) break;
        const r = await act({ type: 'answer', match: mid, opt: o, confirm: true }); if (!r.error) Sound.play('click');
        break;
      }
      case 'closeVote': act({ type: 'closeVote', match: mid }); break;
      case 'tieDecide': act({ type: 'tieDecide', match: mid, opt: b.dataset.o }); break;
      case 'useSkill': act({ type: 'skill', match: mid }, 'Đã dùng kỹ năng.'); break;
    }
  });
  document.addEventListener('change', e => {
    const el = e.target;
    if (el.id === 'studentAs') { ui.studentAs = el.value; closeModal(); Local.refresh(); render(true); }
    if (el.dataset.qs) act({ type: 'setQuestionStatus', qid: el.dataset.qs, status: el.value });
    if (el.dataset.qk) act({ type: 'setQuestionCorrect', qid: el.dataset.qk, correct: el.value }, 'Đã sửa đáp án đúng của câu ' + el.dataset.qk + '.').then(() => { if (!NET) saveMyBank(); });
    if (el.id === 'qFile' && el.files && el.files[0]) readQuestionFile(el.files[0]);
    if (el.id === 'qLevel') { ui.qLevel = el.value; render(true); }
    if (el.id === 'lowGfx') { LS.set('low', el.checked); if (arena) arena.setLow(el.checked); }
  });
  document.addEventListener('input', e => { if (e.target.id === 'qFilter') { ui.qFilter = e.target.value; const el = $('#qList'); el._h = null; const pos = e.target.selectionStart; const active = document.activeElement; active.blur(); render(true); const f = $('#qFilter'); if (f) { f.focus(); try { f.setSelectionRange(pos, pos); } catch (er) { /* bỏ qua */ } } } });
  $('#btnSound').onclick = () => { Sound.init(); Sound.on = !Sound.on; LS.set('sound', Sound.on); Sound.play('click'); renderTop(); };
  $('#btnTheme').onclick = () => {
    const d = document.documentElement; const dark = d.dataset.theme === 'dark' || (!d.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
    d.dataset.theme = dark ? 'light' : 'dark'; LS.set('theme', d.dataset.theme); renderTop();
  };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && ui.modal && ui.modalKind !== 'incoming') closeModal(); });

  function manualPairModal() {
    const free = view.teams.filter(t => !view.matches.some(m => !m.settled && (m.a === t.id || m.b === t.id)));
    const opts = free.map(t => `<option value="${t.id}">${esc(t.name)} (${fmt(avail(t))})</option>`).join('');
    modal(`<h2>Ghép cặp thủ công</h2><div class="col"><label class="f">Nhóm A<select id="pA">${opts}</select></label><label class="f">Nhóm B<select id="pB">${opts}</select></label><label class="f">Mức cược<input type="number" id="pW" value="${view.cfg.commonWager}" step="10"></label><p class="tiny muted">Mức cược được điều chỉnh tự động nếu vượt giới hạn của hai nhóm.</p></div>
      <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-x="close">Hủy</button><button class="btn primary" id="mOk">Bắt đầu trận</button></div>`, m => {
      if (free[1]) $('#pB', m).value = free[1].id;
      $('#mOk', m).onclick = async () => { const a = +$('#pA', m).value, b2 = +$('#pB', m).value; if (a === b2) { toast('Chọn hai nhóm khác nhau.', true); return; } const r = await act({ type: 'manualPair', a, b: b2, wager: parseInt($('#pW', m).value, 10) || 0 }); if (!r.error) closeModal(); };
    });
  }
  function adjustModal() {
    modal(`<h2>Điều chỉnh điểm</h2><p class="small muted">Chỉ dùng khi cần khắc phục sai sót; mọi điều chỉnh được ghi vào nhật ký và báo cáo giao dịch.</p><div class="col"><label class="f">Nhóm<select id="aT">${view.teams.map(t => `<option value="${t.id}">${esc(t.name)} (${fmt(t.points)})</option>`).join('')}</select></label><label class="f">Số điểm cộng (dương) hoặc trừ (âm)<input type="number" id="aD" step="10" value="0"></label><label class="f">Lý do (bắt buộc)<input type="text" id="aR"></label></div>
      <div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-x="close">Hủy</button><button class="btn primary" id="mOk">Điều chỉnh</button></div>`, m => {
      $('#mOk', m).onclick = async () => { const d = parseInt($('#aD', m).value, 10) || 0, r = $('#aR', m).value.trim(); if (!d) { toast('Nhập số điểm khác 0.', true); return; } if (!r) { toast('Cần ghi lý do.', true); return; } const res = await act({ type: 'adjustPoints', team: +$('#aT', m).value, delta: d, reason: r }, 'Đã điều chỉnh điểm.'); if (!res.error) closeModal(); };
    });
  }
  function memberModal(id) {
    let mem = null; view.teams.forEach(t => (t.members || []).forEach(m => { if (m.id === id) mem = m; }));
    if (!mem) return;
    modal(`<h2>${esc(mem.name)}</h2><p class="small muted">${esc(mem.mssv || '')} · ${esc(mem.cls || '')}</p><label class="f">Chuyển sang nhóm<select id="mvT">${view.teams.map(t => `<option value="${t.id}" ${t.id === mem.teamId ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
      <div class="row" style="justify-content:space-between;margin-top:12px"><button class="btn danger" id="mDel">Xóa khỏi phòng</button><div class="row"><button class="btn" data-x="close">Đóng</button><button class="btn primary" id="mMove">Chuyển nhóm</button></div></div>`, m => {
      $('#mMove', m).onclick = () => { act({ type: 'moveMember', member: id, team: +$('#mvT', m).value }); closeModal(); };
      $('#mDel', m).onclick = () => { act({ type: 'removeMember', member: id }); closeModal(); };
    });
  }
  function saveCfg() {
    const cfg = {}, time = {};
    $$('[data-cfg]').forEach(el => {
      const k = el.dataset.cfg; let v = el.type === 'checkbox' ? el.checked : el.tagName === 'SELECT' ? el.value : Number(el.value);
      if (k.startsWith('time.')) time[k.split('.')[1]] = v; else cfg[k] = v;
    });
    cfg.time = time;
    if (view.room.round > 0 && cfg.teams === view.cfg.teams) delete cfg.teams;
    if (view.room.round > 0) delete cfg.startPoints;
    act({ type: 'config', cfg }, 'Đã lưu cài đặt.');
  }
  function exportReport(kind) {
    if (!NET) {
      const rep = E.report(Local.s);
      if (kind === 'xls') { if (!download('bao-cao-dau-truong-cong-ly-' + Local.s.room.code + '.xls', E.toSpreadsheetML(rep), 'application/vnd.ms-excel')) toast('Không tải được tệp; hãy dùng nút sao chép.', true); return; }
      const sheetIdx = kind === 'csv' ? 2 : 1;
      const csv = E.toCSV(rep[sheetIdx]);
      if (kind === 'csv') { if (!download('ket-qua-sinh-vien-' + Local.s.room.code + '.csv', csv, 'text/csv;charset=utf-8')) copyText(csv); return; }
      copyText(rep[1].rows.map(r => r.join('\t')).join('\n'), 'Đã sao chép bảng kết quả nhóm; dán vào Excel.');
      return;
    }
    if (LMS_LIVE) {
      const base = '/api/justice-arena?room=' + encodeURIComponent(Net.roomCode) + '&report=';
      if (kind === 'copy') { fetch(base + 'tsv').then(r => r.text()).then(t => copyText(t, 'Đã sao chép bảng kết quả nhóm.')); return; }
      location.href = base + encodeURIComponent(kind);
      return;
    }
    const k = LS.get('tkey', '');
    if (kind === 'copy') { fetch('/api/report?format=tsv&k=' + encodeURIComponent(k)).then(r => r.text()).then(t => copyText(t, 'Đã sao chép bảng kết quả nhóm.')); return; }
    location.href = '/api/report?format=' + kind + '&k=' + encodeURIComponent(k);
  }

  // ------------------------------------------------------------------ khởi động
  const th = LS.get('theme', null); if (th) document.documentElement.dataset.theme = th;
  if (NET) Net.init(); else render(true);
  requestAnimationFrame(frame);
  window.JAApp = { get view() { return view; }, Local, ui, render, parseMembers, parseCSV, importPreview };
})();
