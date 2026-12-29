/* Đấu trường Công lý 3D – đọc ngân hàng câu hỏi từ Excel, CSV, JSON hoặc văn bản kiểu Word.
   Chạy được trong trình duyệt (window.JAImport) và trong Node (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.JAImport = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const LETTERS = ['A', 'B', 'C', 'D'];
  const LEVELS = ['NB', 'TH', 'VD', 'VDC'];
  const LEVEL_PATTERN = ['NB', 'TH', 'VD', 'NB', 'TH', 'VD', 'NB', 'TH', 'VD', 'VDC']; // tỉ lệ 3:3:3:1
  const strip = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const clean = s => String(s == null ? '' : s).replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').trim();

  // tên cột (đã bỏ dấu) -> trường chuẩn
  const ALIASES = {
    ma: 'id', ma_cau: 'id', ma_cau_hoi: 'id', id: 'id', stt: 'stt', so_thu_tu: 'stt', tt: 'stt',
    hoc_phan: 'course', mon: 'course', chuong: 'chapter', bai: 'lesson', ngay_buoi: 'lesson', buoi: 'lesson', chu_de: 'topic', ma_lop: 'cls', lop: 'cls',
    chuan_dau_ra: 'outcome', cdr: 'outcome', muc_do: 'level', level: 'level', do_kho: 'level',
    cau_hoi: 'text', noi_dung: 'text', noi_dung_cau_hoi: 'text', question: 'text', de_bai: 'text',
    a: 'A', b: 'B', c: 'C', d: 'D', phuong_an_a: 'A', phuong_an_b: 'B', phuong_an_c: 'C', phuong_an_d: 'D', dap_an_a: 'A', dap_an_b: 'B', dap_an_c: 'C', dap_an_d: 'D', option_a: 'A', option_b: 'B', option_c: 'C', option_d: 'D', lua_chon_a: 'A', lua_chon_b: 'B', lua_chon_c: 'C', lua_chon_d: 'D',
    dap_an: 'correct', dap_an_dung: 'correct', cau_dung: 'correct', phuong_an_dung: 'correct', answer: 'correct', correct: 'correct', key: 'correct', da: 'correct',
    giai_thich: 'explain', ghi_chu: 'note', can_cu: 'basis', can_cu_bai_giang: 'basis', can_cu_phap_luat: 'law', dieu_luat: 'law', goi_y: 'hint',
    thoi_gian: 'time', nhom_tuong_duong: 'group', trang_thai: 'status', diem: 'score', ngay_cap_nhat: 'updated'
  };
  const LEVEL_WORDS = { nb: 'NB', nhan_biet: 'NB', biet: 'NB', de: 'NB', '1': 'NB', th: 'TH', thong_hieu: 'TH', hieu: 'TH', trung_binh: 'TH', '2': 'TH', vd: 'VD', van_dung: 'VD', kho: 'VD', '3': 'VD', vdc: 'VDC', van_dung_cao: 'VDC', rat_kho: 'VDC', '4': 'VDC' };
  const STATUS_WORDS = { da_duyet: 'approved', duyet: 'approved', approved: 'approved', cho_duyet: 'pending', pending: 'pending', nhap: 'pending', loai: 'rejected', tu_choi: 'rejected', rejected: 'rejected' };

  function parseLevel(v) { const k = strip(v); return k ? (LEVEL_WORDS[k] || null) : null; }

  // Đáp án đúng có thể ghi: A, a, "B.", "(C)", 3, o2, "Đáp án: D", hoặc chép nguyên văn phương án.
  function parseCorrect(v, opts) {
    const raw = clean(v); if (!raw) return null;
    let s = raw.replace(/^(dap an|đáp án|da|đa|answer|key)\s*(dung|đúng)?\s*[:：.\-]?\s*/i, '');
    let m = s.match(/^[(\[]?\s*([A-Da-d])\s*[)\].:]?(\s|$)/);
    if (m) return m[1].toUpperCase();
    m = s.match(/^o?([1-4])$/i); if (m) return LETTERS[+m[1] - 1];
    const t = strip(s);
    if (opts) for (let i = 0; i < opts.length; i++) if (opts[i] && strip(opts[i]) === t) return LETTERS[i];
    return null;
  }

  // tách CSV/TSV có ngoặc kép
  function parseCSV(text) {
    text = String(text || '').replace(/^\ufeff/, '');
    const first = text.split(/\r?\n/)[0] || '';
    const cnt = ch => (first.match(new RegExp(ch, 'g')) || []).length;
    const sep = cnt('\t') > cnt(',') ? '\t' : cnt(';') > cnt(',') ? ';' : ',';
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"' && f === '') q = true;
      else if (c === sep) { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
      else f += c;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    return rows.filter(r => r.some(x => clean(x) !== ''));
  }

  function headerIndex(rows) {
    for (let i = 0; i < Math.min(rows.length, 8); i++) {
      const h = rows[i].map(x => ALIASES[strip(x)] || null);
      if (h.includes('text') && (h.includes('A') || h.includes('correct'))) return i;
    }
    return -1;
  }

  // bảng (mảng các dòng) có dòng tiêu đề -> câu hỏi thô
  function fromRows(rows) {
    rows = (rows || []).map(r => (r || []).map(x => x == null ? '' : String(x)));
    const hi = headerIndex(rows);
    if (hi < 0) return { list: [], warnings: ['Không thấy dòng tiêu đề có cột câu hỏi (cau_hoi) và các phương án A, B, C, D.'] };
    const head = rows[hi].map(x => ALIASES[strip(x)] || strip(x));
    const list = [];
    rows.slice(hi + 1).forEach((r, k) => {
      const o = {};
      head.forEach((h, i) => { const v = clean(r[i]); if (v !== '' && o[h] == null) o[h] = v; });
      if (!o.text && !o.A) return;
      o._row = hi + k + 2;
      list.push(o);
    });
    return { list, warnings: [] };
  }

  // Văn bản kiểu Word:  "Câu 1: ...  A. ...  B. ...  *C. ...  D. ...  Đáp án: C"
  function fromWordText(text) {
    const lines = String(text || '').replace(/^\ufeff/, '').replace(/\r/g, '').split('\n');
    const QSTART = /^\s*(?:(?:câu|cau|question|q)\s*(\d+)\s*[.:)\-–]?|(\d+)\s*[.)]|(\d+)\s*[:\-–])\s*(.*)$/i;
    const OPT = /^\s*(\*?)\s*[(\[]?([A-Da-d])\s*[.)\]:]\s*(.*)$/;
    const KEY = /^\s*(?:đáp\s*án(?:\s*đúng)?|dap\s*an(?:\s*dung)?|đa|answer|key)\s*[:：.\-]\s*(.+)$/i;
    const LV = /^\s*(?:mức\s*độ|muc\s*do|level)\s*[:：.\-]\s*(.+)$/i;
    const EX = /^\s*(?:giải\s*thích|giai\s*thich|explain|lời\s*giải)\s*[:：.\-]\s*(.+)$/i;
    const BASIS = /^\s*(?:căn\s*cứ|can\s*cu)\s*[:：.\-]\s*(.+)$/i;
    const list = []; let cur = null, last = null;
    const push = () => { if (cur && (cur.text || cur.A)) list.push(cur); cur = null; last = null; };
    const addOpt = (L, t, star) => {
      if (!cur) cur = { text: '' };
      let s = clean(t);
      if (/\s*(\(đúng\)|\(dung\)|\[đúng\]|✓|✔)\s*$/i.test(s)) { star = true; s = s.replace(/\s*(\(đúng\)|\(dung\)|\[đúng\]|✓|✔)\s*$/i, ''); }
      if (/\*\s*$/.test(s)) { star = true; s = s.replace(/\s*\*\s*$/, ''); }
      cur[L] = s; last = L;
      if (star) cur.correct = L;
    };
    lines.forEach((raw, idx) => {
      const ln = raw.replace(/\u00a0/g, ' ');
      if (!ln.trim()) return;
      let m;
      if ((m = ln.match(KEY))) { if (cur) { cur.correct = m[1].trim(); last = null; } return; }
      if ((m = ln.match(LV))) { if (cur) cur.level = m[1].trim(); return; }
      if ((m = ln.match(EX))) { if (cur) { cur.explain = m[1].trim(); last = 'explain'; } return; }
      if ((m = ln.match(BASIS))) { if (cur) cur.basis = m[1].trim(); return; }
      if ((m = ln.match(OPT)) && cur && (cur.text || cur.A)) {
        // nhiều phương án trên cùng một dòng: "A. ... B. ... C. ..."
        const star = !!m[1], L0 = m[2].toUpperCase();
        const parts = (L0 + '. ' + m[3]).split(/\s+(?=\*?\s*[A-D][.)]\s)/);
        if (parts.length > 1) parts.forEach(p => { const mm = p.match(OPT); if (mm) addOpt(mm[2].toUpperCase(), mm[3], !!mm[1] || (mm[2].toUpperCase() === L0 && star)); });
        else addOpt(L0, m[3], star);
        return;
      }
      if ((m = ln.match(QSTART))) {
        push();
        cur = { text: clean(m[4]), stt: m[1] || m[2] || m[3], _row: idx + 1 };
        last = 'text'; return;
      }
      if (cur && last) { cur[last] = clean((cur[last] || '') + ' ' + ln); return; }
      if (!cur) { cur = { text: clean(ln), _row: idx + 1 }; last = 'text'; }
    });
    push();
    return { list, warnings: list.length ? [] : ['Không nhận ra câu hỏi nào. Mỗi câu nên bắt đầu bằng “Câu 1:”, phương án bắt đầu bằng “A.”, “B.”… và có dòng “Đáp án: B” (hoặc đánh dấu * trước phương án đúng).'] };
  }

  function fromText(text) {
    const t = String(text || '').trim();
    if (!t) return { list: [], warnings: ['Chưa có nội dung.'] };
    if (t[0] === '[' || t[0] === '{') {
      try { const j = JSON.parse(t); return { list: (Array.isArray(j) ? j : (j.questions || [])).map(x => Object.assign({}, x)), warnings: [] }; }
      catch (e) { return { list: [], warnings: ['JSON không hợp lệ: ' + e.message] }; }
    }
    const rows = parseCSV(t);
    if (headerIndex(rows) >= 0) return fromRows(rows);
    return fromWordText(t);
  }

  // workbook của SheetJS -> câu hỏi thô; ưu tiên trang có cột câu hỏi
  function fromWorkbook(wb, XLSX) {
    const names = wb.SheetNames || [];
    const order = names.slice().sort((a, b) => (strip(b).includes('cau_hoi') ? 1 : 0) - (strip(a).includes('cau_hoi') ? 1 : 0));
    for (const n of order) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: '' });
      if (headerIndex(rows) >= 0) { const r = fromRows(rows); r.sheet = n; return r; }
    }
    return { list: [], warnings: ['Không thấy trang tính nào có dòng tiêu đề câu hỏi (cau_hoi, a, b, c, d, dap_an_dung).'] };
  }

  // chuẩn hóa: đáp án đúng thành chữ cái, mức độ, mã, trạng thái; kiểm lỗi từng câu
  function finalize(raw, opt) {
    opt = opt || {};
    const prefix = opt.prefix || 'NK';
    const used = new Set(opt.existingIds || []);
    let auto = 0;
    const out = raw.map((q, i) => {
      const o = {};
      o.text = clean(q.text || q.cau_hoi || '');
      LETTERS.forEach(L => { const v = q[L] != null ? q[L] : (q[L.toLowerCase()] != null ? q[L.toLowerCase()] : null); if (v != null && clean(v) !== '') o[L] = clean(v); });
      if (!LETTERS.some(L => o[L]) && Array.isArray(q.options)) q.options.slice(0, 4).forEach((x, j) => { o[LETTERS[j]] = clean(typeof x === 'string' ? x : x.text); if (x && x.id && q.correct === x.id) o.correct = LETTERS[j]; });
      const opts = LETTERS.map(L => o[L] || '');
      o.correct = o.correct || parseCorrect(q.correct != null ? q.correct : q.dap_an, opts);
      const lv = parseLevel(q.level || q.muc_do);
      o.level = lv; o._autoLevel = !lv;
      ['chapter', 'lesson', 'topic', 'outcome', 'explain', 'basis', 'law', 'hint', 'group', 'updated', 'course'].forEach(k => { if (q[k] != null && clean(q[k]) !== '') o[k] = clean(q[k]); });
      if (!o.explain && q.note) o.explain = clean(q.note);
      if (!o.topic && q.cls) o.topic = 'Lớp ' + clean(q.cls);
      const t = parseInt(q.time, 10); if (t > 0) o.time = t;
      o.status = q.status ? (STATUS_WORDS[strip(q.status)] || 'approved') : 'approved';
      let id = clean(q.id || '');
      if (!id && q.stt) id = prefix + '-' + String(q.stt).replace(/\D/g, '').padStart(3, '0');
      if (!id || used.has(id)) { do { auto++; id = prefix + '-' + String(auto).padStart(3, '0'); } while (used.has(id)); }
      used.add(id); o.id = id;
      o._row = q._row || i + 1;
      return o;
    });
    // mức độ còn thiếu: chia theo tỉ lệ 3:3:3:1 của một lượt đấu
    let k = 0; out.forEach(o => { if (!o.level) o.level = LEVEL_PATTERN[k++ % LEVEL_PATTERN.length]; });
    out.forEach(o => { o._errs = check(o); });
    return out;
  }

  function check(o) {
    const e = [];
    if (!o.text) e.push('thiếu nội dung câu hỏi');
    const n = LETTERS.filter(L => o[L]).length;
    if (n < 2) e.push('cần ít nhất 2 phương án');
    if (!o.correct) e.push('chưa có đáp án đúng');
    else if (!o[o.correct]) e.push('đáp án ' + o.correct + ' không có nội dung');
    if (LETTERS.some(L => o[L] && /cả\s+[a-d]\s+(và|,)|tất cả các (phương án|đáp án) (trên|đều)|cả ba|không phương án nào|\bA và B\b|\bB và C\b/i.test(o[L]))) e.push('phương án phụ thuộc thứ tự (hệ thống xáo trộn đáp án)');
    return e;
  }

  // câu sạch để gửi vào lõi luật chơi
  function toEngine(o) {
    const q = { id: o.id, text: o.text, correct: o.correct, level: o.level, status: o.status };
    LETTERS.forEach(L => { if (o[L]) q[L] = o[L]; });
    ['chapter', 'lesson', 'topic', 'outcome', 'explain', 'basis', 'law', 'hint', 'group', 'updated', 'course', 'time'].forEach(k => { if (o[k] != null) q[k] = o[k]; });
    return q;
  }

  function summary(list) {
    const per = { NB: 0, TH: 0, VD: 0, VDC: 0 };
    let ok = 0; list.forEach(o => { if (!o._errs.length) { ok++; per[o.level]++; } });
    return { total: list.length, ok, bad: list.length - ok, per };
  }

  return { parseCSV, parseCorrect, parseLevel, fromRows, fromText, fromWordText, fromWorkbook, finalize, check, toEngine, summary, LEVELS, LETTERS };
});
