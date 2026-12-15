/* หน้าสำหรับนักเรียน: เลือกชั้น → ค้นหาชื่อ → ยืนยันเลขประจำตัว → ยินยอม → ตอบแบบสำรวจ → ดูผล */
(function () {
  const K = window.KKW;
  const { h, append, clear, toast, modal, confirmDialog, loading, fmtDate } = K.ui;
  const S = K.schema;
  const view = document.getElementById('view');
  const SESSION = 'kkw_student';
  let openState = { 3: false, 6: false };

  function setView(...nodes) { clear(view); append(view, nodes); window.scrollTo(0, 0); const t = view.querySelector('h1, h2'); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } }
  function errBox(e) { return h('div.alert.error', { role: 'alert' }, e.message || String(e)); }
  const session = {
    get() { try { return JSON.parse(sessionStorage.getItem(SESSION)); } catch (e) { return null; } },
    set(v) { try { sessionStorage.setItem(SESSION, JSON.stringify(v)); } catch (e) { /* ไม่มีที่เก็บ */ } },
    clear() { try { sessionStorage.removeItem(SESSION); } catch (e) { /* ไม่มีที่เก็บ */ } },
  };
  const draftKey = (s, kind, formKey) => kind === 'exec' ? 'kkw_draft_exec_' + formKey : kind === 'teacher' ? 'kkw_draft_teacher_' + s.level + '_' + s.room : 'kkw_draft_' + (kind === 'survey' ? '' : kind + '_') + s.level + '_' + s.room + '_' + s.no;
  const isParent = (st) => st && st.role === 'parent';
  const whoLine = (st) => isParent(st)
    ? h('div.who', h('span.muted', 'ผู้ปกครองของ  ม.' + st.level + '/' + st.room + ' เลขที่ ' + st.no), h('b', st.name))
    : st && st.role === 'exec' ? h('div.who', h('span.muted', 'ผู้ตอบ'), h('b', 'ผู้บริหารสถานศึกษา (ไม่ระบุชื่อ)'))
    : st && st.role === 'teacher' ? h('div.who', h('span.muted', 'ครูผู้สอน (ไม่ระบุชื่อ) ห้อง'), h('b', teacherRoomLabel(st)))
      : h('div.who', h('span.muted', 'ม.' + st.level + '/' + st.room + ' เลขที่ ' + st.no), h('b', st.name));
  const EXEC_SESSION = 'kkw_exec', EXEC_SENT = 'kkw_exec_sent';
  // ห้อง Gold Classroom ตอบรวมกัน แสดงเป็นช่วงห้องตามชื่อฉบับ เช่น ม.3/6-ม.3/17 (gold classroom)
  const teacherRoomLabel = (st) => K.cipp.isGroupRoom(st.room) ? ((K.cipp.form(st.form, 'teacher') || {}).plan || 'Gold Classroom') : 'ม.' + st.level + '/' + st.room;
  const teacherSent = { get() { try { return JSON.parse(localStorage.getItem('kkw_teacher_sent')) || {}; } catch (e) { return {}; } }, add(k, ts) { const m = this.get(); m[k] = ts; try { localStorage.setItem('kkw_teacher_sent', JSON.stringify(m)); } catch (e) { /* ไม่มีที่เก็บ */ } } };
  const execSent = { get() { try { return JSON.parse(localStorage.getItem(EXEC_SENT)) || {}; } catch (e) { return {}; } }, add(k, ts) { const m = this.get(); m[k] = ts; try { localStorage.setItem(EXEC_SENT, JSON.stringify(m)); } catch (e) { /* ไม่มีที่เก็บ */ } } };

  // ---------- หน้าแรก ----------
  async function home() {
    const cards = h('div.levels');
    const roleCards = h('div.levels.role-cards',
      roleCard('ครู', 'แบบประเมินหลักสูตรสำหรับครูผู้สอน ม.3 และ ม.6 ตอบตามห้องที่สอน', 'เลือกห้อง', teacherLevel),
      roleCard('ผู้ปกครอง', 'แบบประเมินหลักสูตรสำหรับผู้ปกครองนักเรียน ม.3 และ ม.6', 'ค้นหาชื่อบุตรหลาน', parentLevel),
      roleCard('ผู้บริหาร', 'แบบประเมินหลักสูตรสำหรับผู้บริหารสถานศึกษา ตอบได้ทุกแผนการเรียน', 'เข้าสู่แบบประเมิน', execStart));
    setView(
      h('div.home-head',
        h('h1', 'แบบสอบถามสำหรับนักเรียน ปีการศึกษา 2569'),
        h('p.muted', 'แบบสำรวจความต้องการศึกษาต่อ และแบบประเมินหลักสูตร (CIPP) สำหรับนักเรียนชั้น ม.3 และ ม.6 โรงเรียนขอนแก่นวิทยายน เลือกระดับชั้นเพื่อค้นหาชื่อและเริ่มตอบ')),
      cards,
      h('h2.home-sub', 'สำหรับครู ผู้ปกครอง และผู้บริหาร'),
      roleCards,
      h('div.panel.steps-how',
        h('h2', 'ขั้นตอนการตอบ'),
        h('ol',
          h('li', 'เลือกระดับชั้น แล้วค้นหาชื่อ ห้อง หรือเลขที่ของตนเอง'),
          h('li', 'คลิกชื่อของตนเอง แล้วกรอกเลขประจำตัวนักเรียน 5 หลักเพื่อยืนยันตัวตน'),
          h('li', 'เลือกแบบที่จะตอบ ได้แก่ แบบสำรวจความต้องการศึกษาต่อ หรือแบบประเมินหลักสูตรของแผนการเรียนตนเอง'),
          h('li', 'อ่านและยินยอมการใช้ข้อมูลส่วนบุคคล แล้วตอบทีละตอนจนครบ'),
          h('li', 'แต่ละแบบส่งได้ครั้งเดียว หลังส่งแล้วกลับมาดูคำตอบของตนเองได้ทุกเมื่อ')),
        K.demo ? h('p.small.muted', { style: { marginTop: '10px' } }, 'โหมดทดลอง: เลขประจำตัวสมมติ = ระดับชั้น + ห้อง 2 หลัก + เลขที่ 2 หลัก เช่น ม.3/2 เลขที่ 7 คือ 30207') : null));
    append(cards, [3, 6].map((lv) => levelCard(lv, null)));
    try {
      const c = await K.api.req('config');
      openState = c.open;
      clear(cards); append(cards, [3, 6].map((lv) => levelCard(lv, c.open[lv] || (c.cippOpen || {})[lv])));
    } catch (e) { cards.after(errBox(e)); }
  }
  function roleCard(title, sub, cta, onclick) {
    return h('button.level-card.role-card', { type: 'button', onclick },
      h('div.lc-top', h('div.lc-grade.role', title)),
      h('div.lc-body', h('div.lc-title', sub)),
      h('div.lc-foot', h('span', cta), h('span', { 'aria-hidden': 'true' }, '›')));
  }
  function levelCard(level, open) {
    const sv = S.byLevel[level];
    return h('button.level-card', { type: 'button', 'data-level': level, onclick: () => search(level) },
      h('div.lc-top', h('div.lc-grade', 'ม.' + level), open == null ? h('span.badge.wait', 'กำลังตรวจสอบ') : open ? h('span.badge.open', 'เปิดรับคำตอบ') : h('span.badge.closed', 'ปิดรับคำตอบ')),
      h('div.lc-body', h('div.lc-title', 'แบบสำรวจ' + sv.short), h('div.lc-title', 'แบบประเมินหลักสูตร ' + (level === 3 ? 'ม.ต้น' : 'ม.ปลาย'))),
      h('div.lc-foot', h('span', 'ค้นหาชื่อของฉัน'), h('span', { 'aria-hidden': 'true' }, '›')));
  }

  // ---------- ค้นหาชื่อ ----------
  async function search(level, mode) {
    const parent = mode === 'parent';
    const holder = h('div', loading('กำลังโหลดรายชื่อ'));
    setView(
      h('div.row', { style: { marginBottom: '14px' } }, h('button.btn.secondary.small', { type: 'button', onclick: parent ? parentLevel : home }, '‹ เปลี่ยนระดับชั้น')),
      h('div.panel', h('div.panel-title', h('h1', { style: { fontSize: '1.4rem' } }, parent ? 'ผู้ปกครอง: ค้นหาชื่อบุตรหลาน ม.' + level : 'ค้นหาชื่อนักเรียน ม.' + level), h('span.muted', parent ? 'แบบประเมินหลักสูตรสำหรับผู้ปกครอง' : S.byLevel[level].short)), holder));
    let roster;
    try { roster = (await K.api.req('roster', { level })).students; } catch (e) { clear(holder).appendChild(errBox(e)); return; }
    const rooms = [...new Set(roster.map((s) => s.room))].sort((a, b) => a - b);
    const q = h('input.input#q', { type: 'search', placeholder: 'พิมพ์ชื่อ หรือนามสกุล', autocomplete: 'off' });
    const room = h('select.input#room', h('option', { value: '' }, 'ทุกห้อง'), rooms.map((r) => h('option', { value: r }, 'ม.' + level + '/' + r)));
    const out = h('div', { 'aria-live': 'polite' });
    const norm = (s) => String(s).replace(/\s+/g, '').replace(/^(เด็กชาย|เด็กหญิง|นางสาว|นาย|นาง)/, '');
    function paint() {
      const term = q.value.trim();
      const t = norm(term);
      const digits = /^\d+$/.test(term);
      let list = roster;
      if (room.value) list = list.filter((s) => s.room === Number(room.value));
      if (t) list = list.filter((s) => digits ? String(s.no) === term : norm(s.name).includes(t) || s.name.replace(/\s+/g, '').includes(term.replace(/\s+/g, '')));
      clear(out);
      if (!room.value && !t) { out.appendChild(h('p.muted', { style: { marginTop: '14px' } }, 'พิมพ์ชื่อหรือเลือกห้องเพื่อแสดงรายชื่อ')); return; }
      if (!list.length) { out.appendChild(h('p', { style: { marginTop: '14px' } }, 'ไม่พบรายชื่อที่ตรงกัน ลองพิมพ์เฉพาะชื่อจริง หรือเลือกห้องแล้วหาจากรายการ ถ้ายังไม่พบให้แจ้งครูที่ปรึกษา')); return; }
      const shown = list.slice(0, 60);
      out.appendChild(h('table.result-table',
        h('thead', h('tr', h('th.num', 'ห้อง'), h('th.num', 'เลขที่'), h('th', 'ชื่อ–สกุล'))),
        h('tbody', shown.map((s) => {
          const go = () => verifyDialog(level, s, mode);
          return h('tr.pick', { onclick: go },
            h('td.num', h('button', { type: 'button', 'aria-label': 'เลือก ' + s.name + ' ม.' + level + '/' + s.room + ' เลขที่ ' + s.no, onclick: (e) => { e.stopPropagation(); go(); } }, 'ม.' + level + '/' + s.room)),
            h('td.num', { style: { padding: '11px 10px' } }, s.no), h('td', { style: { padding: '11px 10px' } }, s.name));
        }))));
      if (list.length > shown.length) out.appendChild(h('p.small.muted', { style: { marginTop: '8px' } }, 'แสดง 60 จาก ' + list.length + ' รายชื่อ พิมพ์ชื่อหรือเลือกห้องเพื่อให้แคบลง'));
    }
    const charts = parent ? h('div') : h('div.stats-charts', loading('กำลังโหลดภาพรวมคำตอบ'));
    const togglePaint = () => { paint(); charts.hidden = !!(q.value.trim() || room.value); };
    q.addEventListener('input', togglePaint); room.addEventListener('change', togglePaint);
    clear(holder);
    append(holder,
      h('div.search-bar', h('div', h('label.field', { for: 'q' }, 'ชื่อ–สกุล หรือเลขที่'), q), h('div', h('label.field', { for: 'room' }, 'ห้อง'), room)),
      out, charts);
    paint(); q.focus();
    if (!parent) loadStats(level, charts);
  }

  // ---------- กราฟภาพรวมใต้ช่องค้นหา (จำนวนรวม ไม่มีข้อมูลรายบุคคล) ----------
  const SHORT = {
    plan: ['SMTE', 'Gifted Sci', 'Gifted Math', 'EP', 'Prem Sci', 'Prem Math', 'Gold', 'Gold ภาษา', 'พลังสิบ', 'Health Sci', 'Engineer', 'Pol & Law', 'Linguistics', 'Programmer'],
    arts: ['ศิลป์–ภาษา', 'ศิลป์–คำนวณ', 'ศิลป์–สังคม', 'ศิลป์–ศิลปกรรม', 'อื่น ๆ'],
    faculty: ['แพทย์', 'ทันตะ', 'เภสัช', 'สัตวแพทย์', 'พยาบาล', 'สหเวช', 'สาธารณสุข', 'แพทย์แผนไทย', 'วิทย์กีฬา', 'วิศวะ', 'สถาปัตย์', 'วิทยาศาสตร์', 'คอม/IT', 'เกษตร', 'อุตฯ เกษตร', 'ทรัพยากรฯ', 'บริหาร', 'บัญชี/การเงิน', 'เศรษฐศาสตร์', 'นิติ', 'รัฐศาสตร์', 'สังคม/จิตวิทยา', 'ครุ/ศึกษา', 'อักษร/ภาษา', 'นิเทศ', 'ท่องเที่ยว/โรงแรม', 'ศิลปกรรม', 'ทหาร/ตำรวจ', 'อื่น ๆ'],
  };
  async function loadStats(level, box) {
    let r;
    try { r = await K.api.req('public_stats', { level }); } catch (e) { clear(box); return; }
    clear(box);
    const sv = S.byLevel[level];
    const find = (id) => S.allQuestions(sv).find((q) => q.id === id);
    const defs = level === 3
      ? [['plan', 'q2_3', 'แผนการเรียน ม.4 ที่นักเรียน ม.3 สนใจมากที่สุด', 'นับจากอันดับ 1 ของข้อ 2.3 ผู้ตอบ']]
      : [['faculty', 'q2_2', 'คณะ / กลุ่มสาขาที่นักเรียน ม.6 สนใจมากที่สุด', 'นับจากอันดับ 1 ของข้อ 2.2 ผู้ตอบ']];
    defs.forEach(([key, qid, title, note]) => {
      const st = r.charts[key] || { counts: {}, n: 0 };
      const opts = S.realOptions(find(qid).options);
      const items = opts.map((o, i) => ({ label: (SHORT[key] || [])[i] || o.label, full: o.label, value: Number(st.counts[o.value] || 0) }));
      const area = h('div');
      box.appendChild(h('div.chart-card.stats-card', h('h2', { style: { fontSize: '1.05rem', margin: '0 0 2px' } }, title),
        h('div.meta', note + ' ' + st.n.toLocaleString('th-TH') + ' คน  ชี้หรือแตะแท่งเพื่อดูชื่อเต็ม'), area));
      if (!st.n) area.appendChild(h('p.muted.small', 'ยังไม่มีผู้ตอบข้อนี้'));
      else K.pareto.render(area, { items, label: title, valueLabel: key === 'arts' ? 'ครั้งที่เลือก' : 'คน' });
    });
  }

  // ---------- ยืนยันตัวตน ----------
  function verifyDialog(level, s, mode) {
    const parent = mode === 'parent';
    const m = modal(parent ? 'ยืนยันข้อมูลบุตรหลาน' : 'ยืนยันตัวตน');
    const input = h('input.input.code#sid', { inputmode: 'numeric', autocomplete: 'off', maxlength: 5, pattern: '[0-9]*', placeholder: '•••••' });
    const msg = h('div', { 'aria-live': 'assertive' });
    const ok = h('button.btn', { type: 'submit', form: 'vf' }, 'ยืนยัน');
    const form = h('form#vf', {
      onsubmit: async (e) => {
        e.preventDefault();
        const sid = input.value.replace(/\D/g, '');
        if (sid.length !== 5) { clear(msg).appendChild(h('div.alert.error', 'กรุณากรอกเลขประจำตัวนักเรียนให้ครบ 5 หลัก')); input.focus(); return; }
        ok.disabled = true; ok.textContent = 'กำลังตรวจสอบ';
        try {
          const r = await K.api.req(parent ? 'parent_verify' : 'verify', { level, room: s.room, no: s.no, sid });
          const st = Object.assign({}, r.student, { sid }, parent ? { role: 'parent' } : {});
          session.set(st);
          m.close();
          if (parent) parentHub(st, r); else hub(st, r);
        } catch (err) {
          clear(msg).appendChild(h('div.alert.error', err.message)); ok.disabled = false; ok.textContent = 'ยืนยัน'; input.select();
        }
      },
    },
    h('div.who', h('span.muted', 'ม.' + level + '/' + s.room + ' เลขที่ ' + s.no), h('b', s.name)),
    h('label.field', { for: 'sid' }, parent ? 'เลขประจำตัวนักเรียน 5 หลักของบุตรหลาน' : 'เลขประจำตัวนักเรียน 5 หลัก'), input,
    h('p.small.muted', { style: { marginTop: '8px' } }, parent ? 'ดูเลขประจำตัวได้จากบัตรนักเรียนหรือสอบถามบุตรหลาน ถ้าไม่ใช่ชื่อบุตรหลาน กดยกเลิกแล้วเลือกใหม่ ระบบจะล็อกชั่วคราวเมื่อกรอกผิดเกิน 5 ครั้ง' : 'ถ้าไม่ใช่ชื่อของนักเรียน กดยกเลิกแล้วเลือกใหม่ ระบบจะล็อกชั่วคราวเมื่อกรอกผิดเกิน 5 ครั้ง'),
    msg);
    input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, '').slice(0, 5); });
    append(m.body, form);
    append(m.foot, h('button.btn.secondary', { type: 'button', onclick: () => m.close() }, 'ยกเลิก'), ok);
  }

  // ---------- หน้ารวมแบบสอบถามของนักเรียน ----------
  function hub(st, r) {
    const c = r.cipp || {};
    const sv = S.byLevel[st.level];
    const cf = c.form ? K.cipp.form(c.form) : null;
    const badge = (sent, open) => sent ? h('span.badge.ok', 'ส่งแล้ว') : open ? h('span.badge.open', 'เปิดรับคำตอบ') : h('span.badge.closed', 'ปิดรับคำตอบ');
    function card(title, sub, sent, open, onView, onStart, missing) {
      let action;
      if (missing) action = h('span.small.muted', missing);
      else if (sent) action = h('button.btn.secondary', { type: 'button', onclick: onView }, 'ดูคำตอบของฉัน');
      else if (open) action = h('button.btn', { type: 'button', onclick: onStart }, 'เริ่มตอบ');
      else action = h('span.small.muted', 'ยังไม่เปิดรับคำตอบ รอครูแจ้งแล้วกลับมาตอบอีกครั้ง');
      return h('div.panel.hub-card', h('div.row', h('h2.grow', { style: { margin: 0, fontSize: '1.15rem' } }, title), missing ? null : badge(sent, open)), h('p.muted', { style: { margin: '6px 0 14px' } }, sub), action);
    }
    setView(
      h('div.who', h('span.muted', 'ม.' + st.level + '/' + st.room + ' เลขที่ ' + st.no), h('b', st.name)),
      h('h1', { style: { fontSize: '1.4rem', margin: '18px 0 6px' } }, 'แบบสอบถามของฉัน'),
      h('p.muted', 'ตอบแต่ละแบบได้ครั้งเดียว จะตอบแบบไหนก่อนก็ได้'),
      h('div.hub-grid',
        card('แบบสำรวจความต้องการศึกษาต่อ', sv.short, r.submitted, r.open, () => done(st, r.response), () => consent(st, 'survey')),
        card('แบบประเมินหลักสูตร', cf ? cf.plan + ' (ฉบับที่ ' + cf.code + ')' : 'แบบประเมินหลักสูตรตาม CIPP Model', c.submitted, c.open,
          () => cippDone(st, c.response), () => consent(st, 'cipp', c.form), cf ? null : 'ยังไม่ได้กำหนดแผนการเรียนของห้องนี้ กรุณาแจ้งครู')),
      h('div.nav-row', h('button.btn.secondary', { type: 'button', onclick: () => { session.clear(); home(); } }, 'ออกจากระบบ')));
  }
  async function backToHub(st) {
    if (st && st.role === 'exec') return execHub();
    if (st && st.role === 'teacher') return teacherRooms(st.level);
    setView(loading());
    try {
      const r = await K.api.req(isParent(st) ? 'parent_verify' : 'verify', { level: st.level, room: st.room, no: st.no, sid: st.sid });
      if (isParent(st)) parentHub(st, r); else hub(st, r);
    } catch (e) { session.clear(); home(); }
  }

  // ---------- ผู้ปกครอง ----------
  function parentLevel() {
    setView(
      h('div.row', { style: { marginBottom: '14px' } }, h('button.btn.secondary.small', { type: 'button', onclick: home }, '‹ หน้าแรก')),
      h('h1', { style: { fontSize: '1.4rem' } }, 'ผู้ปกครอง: บุตรหลานเรียนชั้นใด'),
      h('p.muted', 'เลือกระดับชั้นของบุตรหลาน แล้วค้นหาชื่อบุตรหลานเพื่อตอบแบบประเมินหลักสูตรของแผนการเรียนที่บุตรหลานเรียน'),
      h('div.levels', [3, 6].map((lv) => h('button.level-card', { type: 'button', onclick: () => search(lv, 'parent') },
        h('div.lc-top', h('div.lc-grade', 'ม.' + lv)),
        h('div.lc-body', h('div.lc-title', 'ผู้ปกครองนักเรียนชั้น ม.' + lv), h('div.lc-title.muted', 'แบบประเมินหลักสูตร ' + (lv === 3 ? 'ม.ต้น' : 'ม.ปลาย'))),
        h('div.lc-foot', h('span', 'ค้นหาชื่อบุตรหลาน'), h('span', { 'aria-hidden': 'true' }, '›'))))),
      h('div.panel.steps-how', h('h2', 'ขั้นตอนสำหรับผู้ปกครอง'), h('ol',
        h('li', 'เลือกระดับชั้น แล้วค้นหาชื่อบุตรหลาน'),
        h('li', 'กรอกเลขประจำตัวนักเรียน 5 หลักของบุตรหลานเพื่อยืนยัน ระบบจะเลือกฉบับตามแผนการเรียนของห้องให้อัตโนมัติ'),
        h('li', 'อ่านและยินยอมการใช้ข้อมูลส่วนบุคคล แล้วตอบทีละตอนจนครบ'),
        h('li', 'นักเรียน 1 คน ผู้ปกครองตอบได้ 1 ครั้ง หลังส่งแล้วกลับมาดูคำตอบได้')),
        K.demo ? h('p.small.muted', { style: { marginTop: '10px' } }, 'โหมดทดลอง: เลขประจำตัวสมมติ = ระดับชั้น + ห้อง 2 หลัก + เลขที่ 2 หลัก เช่น ม.3/2 เลขที่ 7 คือ 30207') : null));
  }
  function parentHub(st, r) {
    const f = r.form ? K.cipp.form(r.form, 'parent') : null;
    let action;
    if (!f) action = h('div.alert.warn', 'ยังไม่ได้กำหนดแผนการเรียนของห้องนี้ กรุณาติดต่อครู');
    else if (r.submitted) action = h('button.btn.secondary', { type: 'button', onclick: () => roleDone(st, 'parent', r.response) }, 'ดูคำตอบที่ส่งแล้ว');
    else if (r.open) action = h('button.btn', { type: 'button', onclick: () => consent(st, 'parent', r.form) }, 'เริ่มตอบ');
    else action = h('span.small.muted', 'ยังไม่เปิดรับคำตอบของผู้ปกครองนักเรียนชั้น ม.' + st.level + ' กรุณากลับมาอีกครั้งเมื่อโรงเรียนแจ้ง');
    setView(
      whoLine(st),
      h('h1', { style: { fontSize: '1.4rem', margin: '18px 0 6px' } }, 'แบบประเมินหลักสูตรสำหรับผู้ปกครอง'),
      h('div.panel.hub-card',
        h('div.row', h('h2.grow', { style: { margin: 0, fontSize: '1.15rem' } }, f ? f.plan : 'แบบประเมินหลักสูตร'), f ? (r.submitted ? h('span.badge.ok', 'ส่งแล้ว') : r.open ? h('span.badge.open', 'เปิดรับคำตอบ') : h('span.badge.closed', 'ปิดรับคำตอบ')) : null),
        h('p.muted', { style: { margin: '6px 0 14px' } }, f ? 'ฉบับที่ ' + f.code + ' ระดับ' + (f.tier === 'upper' ? 'มัธยมศึกษาตอนปลาย' : 'มัธยมศึกษาตอนต้น') + ' ตามแผนการเรียนของห้อง ม.' + st.level + '/' + st.room : ''),
        action),
      h('div.nav-row', h('button.btn.secondary', { type: 'button', onclick: () => { session.clear(); home(); } }, 'ออกจากระบบ')));
  }

  // ---------- ครูผู้สอน ----------
  function teacherLevel() {
    setView(
      h('div.row', { style: { marginBottom: '14px' } }, h('button.btn.secondary.small', { type: 'button', onclick: home }, '‹ หน้าแรก')),
      h('h1', { style: { fontSize: '1.4rem' } }, 'ครู: เลือกระดับชั้นของห้องที่จะตอบ'),
      h('p.muted', 'ตอบแบบไม่ระบุชื่อ ครูทุกท่านที่สอนห้องนั้นตอบได้ ระบบเลือกฉบับตามแผนการเรียนของห้องให้อัตโนมัติ'),
      h('div.levels', [3, 6].map((lv) => h('button.level-card', { type: 'button', onclick: () => teacherRooms(lv) },
        h('div.lc-top', h('div.lc-grade', 'ม.' + lv)),
        h('div.lc-body', h('div.lc-title', 'ห้องเรียนชั้น ม.' + lv), h('div.lc-title.muted', 'แบบประเมินหลักสูตร ' + (lv === 3 ? 'ม.ต้น' : 'ม.ปลาย') + ' ฉบับครูผู้สอน')),
        h('div.lc-foot', h('span', 'เลือกห้อง'), h('span', { 'aria-hidden': 'true' }, '›'))))));
  }
  async function teacherRooms(level) {
    setView(loading('กำลังโหลดรายชื่อห้อง'));
    let r;
    try { r = await K.api.req('teacher_rooms', { level }); } catch (e) { setView(h('div.alert.error', e.message), h('div.nav-row', h('button.btn.secondary', { type: 'button', onclick: teacherLevel }, '‹ ย้อนกลับ'))); return; }
    const sentHere = teacherSent.get();
    const total = r.rooms.reduce((a, x) => a + (x.count || 0), 0);
    const pick = async (x) => {
      const f = K.cipp.form(x.form, 'teacher');
      const grp = K.cipp.isGroupRoom(x.room);
      const ok = await confirmDialog('ยืนยันห้องที่จะตอบ', h('div', h('p', 'ตอบแบบประเมินหลักสูตรของห้อง ', h('b', grp ? f.plan : 'ม.' + level + '/' + x.room)), h('p.muted', (grp ? 'Gold Classroom' : f.plan) + ' (ฉบับที่ ' + f.code + ')')), 'ตอบห้องนี้');
      if (ok) consent({ role: 'teacher', level, room: x.room, form: x.form }, 'teacher', x.form);
    };
    setView(
      h('div.row', { style: { marginBottom: '14px' } }, h('button.btn.secondary.small', { type: 'button', onclick: teacherLevel }, '‹ เปลี่ยนระดับชั้น')),
      h('h1', { style: { fontSize: '1.4rem' } }, 'ครู: เลือกห้อง ม.' + level),
      r.open ? h('p.muted', 'แตะห้องที่ท่านสอน ห้องละ 1 ครั้งต่อท่าน ถ้าสอนหลายห้อง ตอบทีละห้อง  ครูตอบแล้วรวม ' + total + ' คำตอบ') : h('div.alert.warn', 'ขณะนี้ยังไม่เปิดรับแบบประเมินของครูชั้น ม.' + level),
      h('div.room-grid', r.rooms.map((x) => {
        const f = x.form ? K.cipp.form(x.form, 'teacher') : null;
        const dis = !r.open || !f;
        const mine = sentHere[level + '/' + x.room];
        const grp = K.cipp.isGroupRoom(x.room);
        const title = grp && f ? f.plan.replace(/\s*\(.*$/, '') : 'ม.' + level + '/' + x.room;
        const sub = grp && f ? f.plan.replace(/^[^(]*\(|\)$/g, '') : f ? f.plan : 'ยังไม่กำหนดแผน';
        return h('button.room-btn' + (grp ? '.room-group' : ''), { type: 'button', disabled: dis, onclick: () => pick(x), 'aria-label': (grp && f ? f.plan : 'ม.' + level + '/' + x.room + ' ' + (f ? f.plan : '')) + ' ครูตอบแล้ว ' + (x.count || 0) + ' คน' + (mine ? ' ท่านส่งห้องนี้แล้ว' : '') },
          h('b', title), h('span', sub),
          h('span.room-count', 'ครูตอบแล้ว ' + (x.count || 0) + ' คน'), mine ? h('span.badge.ok', 'ท่านส่งแล้ว') : null);
      })));
  }

  // ---------- ผู้บริหาร ----------
  const execSession = {
    get() { try { return JSON.parse(sessionStorage.getItem(EXEC_SESSION)); } catch (e) { return null; } },
    set(v) { try { sessionStorage.setItem(EXEC_SESSION, JSON.stringify(v)); } catch (e) { /* ไม่มีที่เก็บ */ } },
    clear() { try { sessionStorage.removeItem(EXEC_SESSION); } catch (e) { /* ไม่มีที่เก็บ */ } },
  };
  const EXEC_ST = { role: 'exec' };
  function execStart() {
    if (execSession.get()) return execHub();
    const input = h('input.input#ecode', { type: 'password', autocomplete: 'off', maxlength: 64 });
    const msg = h('div', { 'aria-live': 'assertive' });
    const btn = h('button.btn', { type: 'submit' }, 'เข้าสู่แบบประเมิน');
    setView(
      h('div.row', { style: { marginBottom: '14px' } }, h('button.btn.secondary.small', { type: 'button', onclick: home }, '‹ หน้าแรก')),
      h('div.panel', { style: { maxWidth: '520px' } },
        h('h1', { style: { fontSize: '1.4rem' } }, 'แบบประเมินหลักสูตรสำหรับผู้บริหารสถานศึกษา'),
        h('p.muted', 'ตอบแบบไม่ระบุชื่อ เลือกแผนการเรียนที่ต้องการประเมินได้หลายแผน กรอกรหัสผ่านสำหรับผู้บริหารที่ได้รับจากงานพัฒนาหลักสูตร'),
        h('form', {
          onsubmit: async (e) => {
            e.preventDefault();
            const code = input.value.trim();
            if (!code) { clear(msg).appendChild(h('div.alert.error', 'กรุณากรอกรหัสผ่าน')); input.focus(); return; }
            btn.disabled = true; btn.textContent = 'กำลังตรวจสอบ';
            try { const r = await K.api.req('exec_check', { code }); execSession.set({ etoken: r.etoken }); execHub(r.open); }
            catch (err) { clear(msg).appendChild(h('div.alert.error', err.message)); btn.disabled = false; btn.textContent = 'เข้าสู่แบบประเมิน'; input.select(); }
          },
        }, h('label.field', { for: 'ecode' }, 'รหัสผ่านสำหรับผู้บริหาร'), input, msg, h('div', { style: { marginTop: '14px' } }, btn)),
        K.demo ? h('p.small.muted', { style: { marginTop: '10px' } }, 'โหมดทดลอง: รหัสผ่านผู้บริหารคือ demo') : null));
    input.focus();
  }
  async function execHub(openHint) {
    let open = openHint;
    if (open == null) { setView(loading()); try { open = !!(await K.api.req('config')).execOpen; } catch (e) { open = false; } }
    const sent = execSent.get();
    const group = (tier, title) => {
      const keys = Object.keys(K.cipp.RD.exec).filter((k) => K.cipp.RD.exec[k].tier === tier);
      return h('div.panel', { style: { marginTop: '16px' } }, h('h2', { style: { fontSize: '1.15rem' } }, title),
        h('div.plan-list', keys.map((k) => {
          const f = K.cipp.form(k, 'exec');
          return h('div.plan-row',
            h('div.grow', h('b', f.plan), h('div.small.muted', 'ฉบับที่ ' + f.code + (sent[k] ? '  ส่งจากเครื่องนี้แล้วเมื่อ ' + fmtDate(sent[k]) : ''))),
            sent[k] ? h('span.badge.ok', 'ส่งแล้ว') : null,
            open ? h('button.btn.small' + (sent[k] ? '.secondary' : ''), { type: 'button', onclick: () => consent(EXEC_ST, 'exec', k) }, sent[k] ? 'ตอบอีกครั้ง' : 'ตอบแบบประเมิน') : null);
        })));
    };
    setView(
      whoLine(EXEC_ST),
      h('h1', { style: { fontSize: '1.4rem', margin: '18px 0 6px' } }, 'เลือกแผนการเรียนที่ต้องการประเมิน'),
      open ? h('p.muted', 'ตอบได้หลายแผน แต่ละแผนควรตอบครั้งเดียว ระบบจดไว้ในเครื่องนี้ว่าส่งแผนใดไปแล้ว') : h('div.alert.warn', 'ขณะนี้ยังไม่เปิดรับแบบประเมินของผู้บริหาร'),
      group('lower', 'ระดับมัธยมศึกษาตอนต้น'), group('upper', 'ระดับมัธยมศึกษาตอนปลาย'),
      h('div.nav-row', h('button.btn.secondary', { type: 'button', onclick: () => { execSession.clear(); home(); } }, 'ออกจากระบบ')));
  }

  function closedView(st) {
    setView(h('div.panel',
      h('h1', { style: { fontSize: '1.4rem' } }, 'ขณะนี้ปิดรับคำตอบของชั้น ม.' + st.level),
      h('div.who', h('span.muted', 'ม.' + st.level + '/' + st.room + ' เลขที่ ' + st.no), h('b', st.name)),
      h('p', 'นักเรียนยังไม่ได้ส่งแบบสำรวจ เมื่อครูเปิดรับคำตอบแล้ว ให้กลับมาค้นหาชื่อและตอบอีกครั้ง'),
      h('button.btn.secondary', { type: 'button', onclick: () => { session.clear(); home(); } }, 'กลับหน้าแรก')));
  }

  // ---------- ความยินยอม PDPA ----------
  function consent(st, kind, formKey) {
    if (kind === 'parent' || kind === 'exec' || kind === 'teacher') return roleConsent(st, kind, formKey);
    const cipp = kind === 'cipp';
    const sv = cipp ? K.cipp.survey(formKey) : S.byLevel[st.level];
    const chk = h('input#agree', { type: 'checkbox', style: { width: '20px', height: '20px', accentColor: 'var(--navy)' } });
    const go = h('button.btn', { type: 'button', disabled: true, onclick: () => survey(st, kind, formKey) }, 'ยินยอมและเริ่มตอบ');
    chk.addEventListener('change', () => (go.disabled = !chk.checked));
    setView(h('div.panel',
      h('div.who', h('span.muted', 'ม.' + st.level + '/' + st.room + ' เลขที่ ' + st.no), h('b', st.name)),
      h('h1', { style: { fontSize: '1.35rem' } }, 'การขอความยินยอมเก็บและใช้ข้อมูลส่วนบุคคล'),
      h('div.consent', { tabindex: 0 },
        h('p', 'โรงเรียนขอนแก่นวิทยายนขอเก็บข้อมูลจาก' + sv.title + ' ตามพระราชบัญญัติคุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 ดังนี้'),
        h('h3', 'ข้อมูลที่เก็บ'),
        h('ul', h('li', 'ชื่อ–สกุล ระดับชั้น ห้อง เลขที่ และเลขประจำตัวนักเรียน'), cipp ? h('li', 'คำตอบในแบบประเมิน ได้แก่ เพศ ความคิดเห็นต่อหลักสูตรที่เรียน และข้อเสนอแนะ') : h('li', 'คำตอบในแบบสำรวจ เช่น เพศ ช่วงเกรดเฉลี่ย แผนการเรียนหรือคณะที่สนใจ ความสนใจด้านอาชีพ และข้อเสนอแนะ')),
        h('h3', 'วัตถุประสงค์'),
        cipp ? h('ul', h('li', 'ประเมินหลักสูตรของแผนการเรียน (บริบท ปัจจัยนำเข้า กระบวนการ ผลผลิต) เพื่อปรับปรุงหลักสูตร'), h('li', 'วิเคราะห์ผลในภาพรวมระดับห้อง แผนการเรียน และระดับชั้น'), h('li', 'คำตอบใช้ประเมินหลักสูตร ไม่ใช่ประเมินตัวนักเรียน และไม่มีผลต่อคะแนน')) : h('ul', h('li', 'วางแผนเปิดห้องเรียนและแผนการเรียนของโรงเรียน'), h('li', 'ให้คำปรึกษาและแนะแนวการศึกษาต่อแก่นักเรียนเป็นรายบุคคล'), h('li', 'วิเคราะห์ผลในภาพรวมระดับห้องและระดับชั้น')),
        h('h3', 'ผู้เข้าถึงข้อมูลและการเก็บรักษา'),
        h('ul', h('li', 'ข้อมูลเก็บในระบบของโรงเรียน เข้าถึงได้เฉพาะครูผู้รับผิดชอบและผู้บริหารโรงเรียน'), h('li', 'จะไม่เปิดเผยข้อมูลรายบุคคลต่อบุคคลภายนอก และจะเก็บไว้เท่าที่จำเป็นต่อวัตถุประสงค์ข้างต้น')),
        h('h3', 'สิทธิของนักเรียน'),
        h('p', 'นักเรียนและผู้ปกครองมีสิทธิขอดู ขอแก้ไข หรือขอลบข้อมูลของตนเองได้ โดยติดต่อครูที่ปรึกษาหรือครูแนะแนว การไม่ยินยอมไม่มีผลต่อผลการเรียนของนักเรียน')),
      h('label.choice', { style: { marginTop: '16px' }, for: 'agree' }, chk, h('span', 'ข้าพเจ้าได้อ่านและเข้าใจข้อความข้างต้น และยินยอมให้โรงเรียนเก็บและใช้ข้อมูลตามวัตถุประสงค์ที่ระบุ')),
      h('div.nav-row', h('button.btn.secondary', { type: 'button', onclick: () => backToHub(st) }, 'ไม่ยินยอม กลับหน้ารวม'), go)));
  }

  function roleConsent(st, kind, formKey) {
    const parent = kind === 'parent';
    const sv = K.cipp.survey(formKey, kind);
    const chk = h('input#agree', { type: 'checkbox', style: { width: '20px', height: '20px', accentColor: 'var(--navy)' } });
    const go = h('button.btn', { type: 'button', disabled: true, onclick: () => survey(st, kind, formKey) }, 'ยินยอมและเริ่มตอบ');
    chk.addEventListener('change', () => (go.disabled = !chk.checked));
    setView(h('div.panel',
      whoLine(st),
      h('h1', { style: { fontSize: '1.35rem' } }, 'การขอความยินยอมเก็บและใช้ข้อมูลส่วนบุคคล'),
      h('div.consent', { tabindex: 0 },
        h('p', 'โรงเรียนขอนแก่นวิทยายนขอเก็บข้อมูลจาก' + sv.title + ' ' + sv.subtitle + ' ตามพระราชบัญญัติคุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 ดังนี้'),
        h('h3', 'ข้อมูลที่เก็บ'),
        kind === 'teacher' ? h('ul', h('li', 'ไม่เก็บชื่อของผู้ตอบ เก็บเฉพาะห้องที่ตอบ เพื่อสรุปผลตามแผนการเรียน'), h('li', 'ข้อมูลทั่วไปตามแบบประเมิน เช่น เพศ วุฒิการศึกษา กลุ่มสาระ ชั้นที่สอน ประสบการณ์สอน'), h('li', 'ความคิดเห็นต่อหลักสูตรและข้อเสนอแนะ'))
        : parent ? h('ul', h('li', 'ชื่อ–สกุล ห้อง เลขที่ และเลขประจำตัวของบุตรหลาน ใช้เพื่อยืนยันและป้องกันการตอบซ้ำ'), h('li', 'ข้อมูลทั่วไปของผู้ปกครองตามแบบประเมิน เช่น ความเกี่ยวข้องกับนักเรียน อาชีพ วุฒิการศึกษา'), h('li', 'ความคิดเห็นต่อหลักสูตรและข้อเสนอแนะ'))
          : h('ul', h('li', 'ไม่เก็บชื่อของผู้ตอบ'), h('li', 'ข้อมูลทั่วไปตามแบบประเมิน ได้แก่ ตำแหน่ง วุฒิการศึกษา และประสบการณ์ด้านการบริหาร'), h('li', 'ความคิดเห็นต่อหลักสูตรและข้อเสนอแนะ')),
        h('h3', 'วัตถุประสงค์'),
        h('ul', h('li', 'ประเมินหลักสูตรของแผนการเรียน (บริบท ปัจจัยนำเข้า กระบวนการ ผลผลิต) เพื่อปรับปรุงหลักสูตร'), h('li', 'นำเสนอผลเป็นภาพรวมเท่านั้น' + (parent ? ' คำตอบไม่มีผลต่อบุตรหลาน' : ''))),
        h('h3', 'ผู้เข้าถึงข้อมูลและการเก็บรักษา'),
        h('ul', h('li', 'ข้อมูลเก็บในระบบของโรงเรียน เข้าถึงได้เฉพาะครูผู้รับผิดชอบและผู้บริหารโรงเรียน'), h('li', 'จะไม่เปิดเผยข้อมูลรายบุคคลต่อบุคคลภายนอก และจะเก็บไว้เท่าที่จำเป็นต่อวัตถุประสงค์ข้างต้น')),
        h('h3', 'สิทธิของผู้ตอบ'),
        h('p', 'ท่านมีสิทธิขอดู ขอแก้ไข หรือขอลบข้อมูลได้ โดยติดต่องานพัฒนาหลักสูตรและกระบวนการเรียนรู้ ตามช่องทางท้ายหน้าเว็บ')),
      h('label.choice', { style: { marginTop: '16px' }, for: 'agree' }, chk, h('span', 'ข้าพเจ้าได้อ่านและเข้าใจข้อความข้างต้น และยินยอมให้โรงเรียนเก็บและใช้ข้อมูลตามวัตถุประสงค์ที่ระบุ')),
      h('div.nav-row', h('button.btn.secondary', { type: 'button', onclick: () => backToHub(st) }, 'ไม่ยินยอม ย้อนกลับ'), go)));
  }

  // ---------- ตอบแบบสำรวจ ----------
  function survey(st, kind, formKey) {
    const role = kind === 'parent' || kind === 'exec' || kind === 'teacher';
    const cipp = kind !== 'survey';
    const sv = role ? K.cipp.survey(formKey, kind) : cipp ? K.cipp.survey(formKey) : S.byLevel[st.level];
    const noun = cipp ? 'แบบประเมิน' : 'แบบสำรวจ';
    const dk = draftKey(st, kind, formKey);
    let answers = {};
    try { answers = JSON.parse(sessionStorage.getItem(dk)) || {}; } catch (e) { answers = {}; }
    const saveDraft = () => { try { sessionStorage.setItem(dk, JSON.stringify(answers)); } catch (e) { /* ไม่มีที่เก็บ */ } };
    let idx = 0;
    const secVisible = (i) => !sv.sections[i].showIf || sv.sections[i].showIf(answers);
    const stepper = h('ol.stepper', { 'aria-label': 'ความคืบหน้า' });
    const holder = h('div');
    const prevBtn = h('button.btn.secondary', { type: 'button' }, '‹ ตอนก่อนหน้า');
    const nextBtn = h('button.btn', { type: 'button' });
    let current = null;
    const ctx = { survey: sv, answers, student: st, onChange: () => { saveDraft(); if (current) current._refresh(); paintStepper(); } };

    function paintStepper() {
      clear(stepper);
      sv.sections.forEach((s, i) => {
        const cls = i === idx ? '.current' : !secVisible(i) ? '.skip' : i < idx ? '.done' : '';
        stepper.appendChild(h('li' + cls, { 'aria-current': i === idx ? 'step' : null }, h('div.bar'), h('div.lbl', 'ตอนที่ ' + (i + 1))));
      });
    }
    function show(i) {
      idx = i;
      const sec = sv.sections[i];
      current = K.render.renderSection(sec, ctx);
      clear(holder);
      append(holder, h('div.section-title', h('span.part', 'ตอนที่ ' + (i + 1)), h('h2', { tabindex: -1 }, sec.title)), current);
      prevBtn.hidden = i === 0;
      const last = nextIndex(i) === -1;
      nextBtn.textContent = last ? 'ตรวจทานและส่ง' + noun : 'ตอนถัดไป ›';
      paintStepper();
      window.scrollTo(0, 0);
      holder.querySelector('h2').focus({ preventScroll: true });
    }
    function nextIndex(i) { for (let j = i + 1; j < sv.sections.length; j++) if (secVisible(j)) return j; return -1; }
    function prevIndex(i) { for (let j = i - 1; j >= 0; j--) if (secVisible(j)) return j; return -1; }

    prevBtn.addEventListener('click', () => { const p = prevIndex(idx); if (p >= 0) show(p); });
    nextBtn.addEventListener('click', async () => {
      if (!K.render.validateSection(sv.sections[idx], current, answers)) { toast('ยังตอบไม่ครบ กรุณาดูข้อที่มีข้อความสีแดง'); return; }
      const n = nextIndex(idx);
      if (n >= 0) { show(n); return; }
      // ตรวจทุกตอนอีกครั้งก่อนส่ง
      for (let i = 0; i < sv.sections.length; i++) {
        if (!secVisible(i)) continue;
        const bad = sv.sections[i].questions.find((q) => S.isVisible({ ...q, sectionShowIf: sv.sections[i].showIf }, answers) && K.render.validateQuestion(q, answers));
        if (bad) { show(i); setTimeout(() => K.render.validateSection(sv.sections[i], current, answers), 50); toast('ตอนที่ ' + (i + 1) + ' ยังตอบไม่ครบ'); return; }
      }
      const yes = await confirmDialog('ยืนยันการส่ง' + noun, h('div', h('p', kind === 'exec' ? 'เมื่อส่งแล้วจะแก้ไขคำตอบไม่ได้' : 'เมื่อส่งแล้วจะแก้ไขคำตอบเองไม่ได้ หากต้องการแก้ไขภายหลังต้องติดต่อครูให้ลบคำตอบเดิมก่อน'),
        kind === 'teacher' ? h('p.muted', K.cipp.isGroupRoom(st.room) ? 'ห้อง ' + sv.plan : 'ห้อง ม.' + st.level + '/' + st.room + '  ' + sv.plan) : kind === 'exec' ? h('p.muted', sv.plan + ' (ฉบับที่ ' + K.cipp.form(formKey, 'exec').code + ')') : h('p.muted', (isParent(st) ? 'ผู้ปกครองของ ' : '') + st.name + '  ม.' + st.level + '/' + st.room + ' เลขที่ ' + st.no)), 'ส่ง' + noun);
      if (!yes) return;
      nextBtn.disabled = true; nextBtn.textContent = 'กำลังส่ง';
      const clean = K.render.cleanAnswers(sv, answers);
      try {
        let r;
        if (kind === 'exec') {
          const es = execSession.get() || {};
          if (!answers.__rid) { answers.__rid = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)); saveDraft(); }
          try { r = await K.api.req('exec_submit', { etoken: es.etoken, form: formKey, rid: answers.__rid, answers: clean }); }
          catch (e) { if (e.code === 'EXEC_EXPIRED') { execSession.clear(); toast('รหัสผ่านหมดอายุหรือถูกเปลี่ยน กรุณาเข้าสู่ระบบใหม่ คำตอบที่ทำไว้ยังอยู่'); execStart(); return; } throw e; }
          execSent.add(formKey, r.ts);
        } else if (kind === 'teacher') {
          if (!answers.__rid) { answers.__rid = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)); saveDraft(); }
          r = await K.api.req('teacher_submit', { level: st.level, room: st.room, rid: answers.__rid, answers: clean });
          teacherSent.add(st.level + '/' + st.room, r.ts);
        } else {
          r = await K.api.req(kind === 'parent' ? 'parent_submit' : cipp ? 'cipp_submit' : 'submit', { level: st.level, room: st.room, no: st.no, sid: st.sid, answers: clean });
        }
        try { sessionStorage.removeItem(dk); } catch (e) { /* ไม่มีที่เก็บ */ }
        if (role) roleDone(st, kind, { ts: r.ts, form: r.form || formKey, answers: clean }, true);
        else if (cipp) cippDone(st, { ts: r.ts, form: r.form || formKey, answers: clean }, true);
        else done(st, { ts: r.ts, answers: clean }, true);
      } catch (e) {
        nextBtn.disabled = false; nextBtn.textContent = 'ตรวจทานและส่ง' + noun;
        toast(e.message);
        holder.prepend(errBox(e));
      }
    });

    setView(
      h('div.survey-head', h('p.doc-title', sv.title), h('div.doc-sub', sv.subtitle)),
      whoLine(st),
      idxIntro(sv, kind),
      h('div.row', { style: { marginBottom: '10px' } }, h('button.btn.secondary.small', { type: 'button', onclick: () => backToHub(st) }, '‹ ย้อนกลับ')),
      stepper,
      h('div.panel', holder, h('div.nav-row', prevBtn, nextBtn)));
    show(0);
  }
  function idxIntro(sv, kind) {
    const keep = kind === 'exec' || kind === 'teacher' ? 'คำตอบจะถูกบันทึกไว้ในเครื่องชั่วคราวระหว่างตอบ ถ้าเผลอปิดหน้า ให้เข้าสู่แบบประเมินใหม่ในแท็บเดิม คำตอบที่ทำไว้จะยังอยู่'
      : 'คำตอบจะถูกบันทึกไว้ในเครื่องชั่วคราวระหว่างตอบ ถ้าเผลอปิดหน้า ให้ค้นหาชื่อแล้วยืนยันตัวตนใหม่ คำตอบที่ทำไว้จะยังอยู่ (ถ้าใช้เบราว์เซอร์เดิมและยังไม่ปิดแท็บ)';
    return h('details.panel', { style: { marginBottom: '16px', padding: '12px 18px' } },
      h('summary', { style: { cursor: 'pointer', fontWeight: 600 } }, 'คำชี้แจง'),
      h('ol', { style: { margin: '10px 0 0' } }, sv.intro.map((t) => h('li', t)), h('li', keep)));
  }

  // ---------- หลังส่ง / ดูย้อนหลัง ----------
  function done(st, response, justSent) {
    const sv = S.byLevel[st.level];
    const A = response.answers || {};
    const panel = h('div.panel');
    const tabs = [['riasec', 'ผลบุคลิกภาพอาชีพ (RIASEC)'], ['answers', 'คำตอบของฉัน']];
    const tabBar = h('div.tabs', { role: 'tablist' });
    function open(key) {
      tabBar.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', b.dataset.key === key ? 'true' : 'false'));
      clear(panel);
      if (key === 'riasec') append(panel, h('h2', 'ผลบุคลิกภาพอาชีพของฉัน'), K.render.renderRiasec(sv, A));
      else append(panel, h('h2', 'คำตอบที่ส่งแล้ว'), h('p.muted.small', 'ส่งเมื่อ ' + fmtDate(response.ts) + ' (อ่านอย่างเดียว)'), K.render.renderAnswers(sv, A, st));
    }
    tabs.forEach(([k, label]) => tabBar.appendChild(h('button', { type: 'button', role: 'tab', 'data-key': k, onclick: () => open(k) }, label)));
    setView(
      justSent ? h('div.alert.success', { role: 'status', style: { marginBottom: '16px' } }, 'ส่งแบบสำรวจเรียบร้อยแล้ว ขอบคุณที่ให้ความร่วมมือ') : null,
      h('div.row', { style: { marginBottom: '16px' } },
        h('div.grow', h('div.who', { style: { margin: 0 } }, h('span.muted', 'ม.' + st.level + '/' + st.room + ' เลขที่ ' + st.no + '  ส่งเมื่อ ' + fmtDate(response.ts)), h('b', st.name))),
        h('button.btn.secondary.no-print', { type: 'button', onclick: () => window.print() }, 'พิมพ์ / บันทึก PDF'),
        h('button.btn.secondary.no-print', { type: 'button', onclick: () => backToHub(st) }, 'กลับหน้ารวม')),
      tabBar, panel);
    open('riasec');
  }

  function cippDone(st, response, justSent) {
    const sv = K.cipp.survey(response.form);
    setView(
      justSent ? h('div.alert.success', { role: 'status', style: { marginBottom: '16px' } }, 'ส่งแบบประเมินหลักสูตรเรียบร้อยแล้ว ขอบคุณที่ให้ความร่วมมือ') : null,
      h('div.row', { style: { marginBottom: '16px' } },
        h('div.grow', h('div.who', { style: { margin: 0 } }, h('span.muted', 'ม.' + st.level + '/' + st.room + ' เลขที่ ' + st.no + '  ส่งเมื่อ ' + fmtDate(response.ts)), h('b', st.name))),
        h('button.btn.secondary.no-print', { type: 'button', onclick: () => window.print() }, 'พิมพ์ / บันทึก PDF'),
        h('button.btn.secondary.no-print', { type: 'button', onclick: () => backToHub(st) }, 'กลับหน้ารวม')),
      h('div.panel', h('h2', 'คำตอบแบบประเมินหลักสูตรที่ส่งแล้ว'), h('p.muted.small', sv ? sv.title + ' ฉบับที่ ' + K.cipp.form(response.form).code + ' (อ่านอย่างเดียว)' : ''),
        sv ? K.render.renderAnswers(sv, response.answers || {}, st) : h('p', 'ไม่พบฉบับแบบประเมิน')));
  }

  function roleDone(st, kind, response, justSent) {
    const sv = K.cipp.survey(response.form, kind);
    const f = K.cipp.form(response.form, kind);
    setView(
      justSent ? h('div.alert.success', { role: 'status', style: { marginBottom: '16px' } }, 'ส่งแบบประเมินหลักสูตรเรียบร้อยแล้ว ขอบคุณที่ให้ความร่วมมือ') : null,
      h('div.row', { style: { marginBottom: '16px' } },
        h('div.grow', whoLine(st)),
        h('button.btn.secondary.no-print', { type: 'button', onclick: () => window.print() }, 'พิมพ์ / บันทึก PDF'),
        h('button.btn.secondary.no-print', { type: 'button', onclick: () => backToHub(st) }, kind === 'exec' ? 'เลือกแผนอื่น' : kind === 'teacher' ? 'กลับไปเลือกห้อง' : 'กลับหน้ารวม')),
      h('div.panel', h('h2', 'คำตอบที่ส่งแล้ว'), h('p.muted.small', (sv ? sv.title + ' ฉบับที่ ' + f.code : '') + '  ส่งเมื่อ ' + fmtDate(response.ts) + ' (อ่านอย่างเดียว)'),
        sv ? K.render.renderAnswers(sv, response.answers || {}, null) : h('p', 'ไม่พบฉบับแบบประเมิน')));
  }

  K.ui.chrome({});
  // ถ้ายังอยู่ในแท็บเดิมหลังยืนยันตัวตน ให้กลับไปที่เดิมโดยตรวจสอบกับระบบอีกครั้ง
  (async function start() {
    const role = new URLSearchParams(location.search).get('role');
    if (role === 'parent' && !isParent(session.get())) { session.clear(); return parentLevel(); }
    if (role === 'exec') return execStart();
    if (role === 'teacher') return teacherLevel();
    const st = session.get();
    if (!st) return home();
    backToHub(st);
  })();
})();
