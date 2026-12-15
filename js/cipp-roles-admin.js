/* หน้าแอดมิน: แบบประเมินหลักสูตร (CIPP) ฉบับผู้ปกครองและผู้บริหาร */
(function () {
  const K = window.KKW;
  const { h, append, clear, toast, modal, confirmDialog, fmtDate } = K.ui;
  const C = K.cipp;
  const CH = K.charts;
  const f2 = (v) => (v == null ? '–' : v.toFixed(2));
  const passCell = (m) => (m == null ? h('td', '–') : h('td', h('span.' + (C.pass(m) ? 'pass-y' : 'pass-n'), C.pass(m) ? 'ผ่าน' : 'ไม่ผ่าน')));
  const meanCell = (m) => h('td.n', m == null ? '–' : h('span.' + (C.pass(m) ? 'x' : 'pass-n'), m.toFixed(2)));
  const tierLabel = (t) => (t === 'upper' ? 'ม.ปลาย' : 'ม.ต้น');
  const GROUPS = [['teacher', 'ครู'], ['parent', 'ผู้ปกครอง'], ['exec', 'ผู้บริหาร']];
  const ALL = [['student', 'นักเรียน'], ['teacher', 'ครู'], ['parent', 'ผู้ปกครอง'], ['exec', 'ผู้บริหาร']];

  // api: { st, call, later, scopeStudents, scopeLabel, rerender }
  function render(body, api) {
    const { st } = api;
    st.roleTab = st.roleTab || 'settings';
    const tabs = [['settings', 'ภาพรวมและการตั้งค่า'], ['analysis', 'วิเคราะห์รายแผน'], ['compare', 'เทียบทุกกลุ่มและผลรวม'], ['teachers', 'คำตอบครู'], ['parents', 'รายชื่อผู้ปกครอง'], ['execs', 'คำตอบผู้บริหาร']];
    append(body, h('div.tabs', { role: 'tablist' }, tabs.map(([k, l]) => h('button', { type: 'button', role: 'tab', 'aria-selected': st.roleTab === k ? 'true' : 'false', onclick: () => { st.roleTab = k; api.rerender(); } }, l))));
    const inner = h('div');
    body.appendChild(inner);
    ({ settings, analysis, compare, teachers, parents, execs })[st.roleTab](inner, api);
  }

  const parById = (api) => new Map((api.st.data.parentResponses || []).map((r) => [String(r.id), r]));
  const formOf = (api, s) => C.formForRoom(s.level, s.room, api.st.data.roomMap);
  const scopeTiers = (api) => (api.st.level === 'all' ? ['lower', 'upper'] : [api.st.level === 3 ? 'lower' : 'upper']);
  const scopeExec = (api) => (api.st.data.execResponses || []).filter((r) => { const f = C.form(r.form, 'exec'); return f && scopeTiers(api).includes(f.tier); });
  // ห้องทั้งหมดในขอบเขต + คำตอบครูของแต่ละห้อง (id = 'ระดับ/ห้อง')
  // ห้อง Gold Classroom ทั้งระดับรวมเป็นแถวเดียว (room = 'GOLD') รวมคำตอบเก่าที่เคยแยกห้องไว้ด้วย
  function scopeRooms(api) {
    const { st } = api; const rm = st.data.roomMap || {}; const by = new Map();
    (st.data.teacherResponses || []).forEach((r) => { const k = String(r.room || r.id); if (!by.has(k)) by.set(k, []); by.get(k).push(r); });
    const byTs = (a, b) => String(a.ts).localeCompare(String(b.ts));
    const out = [];
    [3, 6].forEach((lv) => {
      if (st.level !== 'all' && st.level !== lv) return;
      let group = null;
      Object.keys(rm[lv] || {}).map(Number).sort((a, b) => a - b).forEach((room) => {
        const form = rm[lv][room]; const rs = by.get(lv + '/' + room) || [];
        if (C.isGroupForm(form)) {
          if (!group) { group = { level: lv, room: C.GROUP, rooms: [], form, rs: [...(by.get(lv + '/' + C.GROUP) || [])] }; group.label = C.form(form, 'teacher').plan; out.push(group); }
          group.rooms.push(room); group.rs.push(...rs); return;
        }
        out.push({ level: lv, room, form, label: 'ม.' + lv + '/' + room, rs });
      });
    });
    out.forEach((x) => x.rs.sort(byTs));
    if (st.room) return out.filter((x) => x.level === st.level && (x.room === Number(st.room) || (x.rooms && x.rooms.includes(Number(st.room)))));
    return out;
  }
  const scopeTeacher = (api) => scopeRooms(api).flatMap((x) => x.rs);
  const roomOf = (r) => C.isGroupRoom(r.room) ? ((C.form(r.form, 'teacher') || {}).plan || 'Gold Classroom') : 'ม.' + String(r.room || r.id);
  function scopeParents(api) {
    const m = parById(api);
    return api.scopeStudents().filter((s) => m.has(s.id)).map((s) => ({ s, r: m.get(s.id) }));
  }
  // คำตอบแยกตามฉบับ ของแต่ละกลุ่ม
  function byForm(api) {
    const out = { student: {}, teacher: {}, parent: {}, exec: {} };
    scopeTeacher(api).forEach((r) => (out.teacher[r.form] = out.teacher[r.form] || []).push(r.answers || {}));
    api.scopeStudents().forEach((s) => { const r = api.st.cippById.get(s.id); if (r) (out.student[r.form] = out.student[r.form] || []).push(r.answers || {}); });
    scopeParents(api).forEach(({ r }) => (out.parent[r.form] = out.parent[r.form] || []).push(r.answers || {}));
    scopeExec(api).forEach((r) => (out.exec[r.form] = out.exec[r.form] || []).push(r.answers || {}));
    return out;
  }
  function tile(label, value, sub) { return h('div.tile', h('div.t-label', label), h('div.t-value', Number(value).toLocaleString('th-TH')), h('div.t-sub', sub)); }

  // ---------- ภาพรวมและการตั้งค่า ----------
  function settings(body, api) {
    const { st } = api;
    const d = st.data;
    const list = api.scopeStudents();
    const m = parById(api);
    const sent = list.filter((s) => m.has(s.id)).length;
    append(body, h('div.tiles',
      tile('ผู้ปกครองส่งแล้ว', sent, 'จากนักเรียน ' + list.length + ' คน (' + CH.pct(sent, list.length) + '%) ' + api.scopeLabel()),
      tile('ผู้ปกครองยังไม่ส่ง', list.length - sent, 'ดูรายชื่อได้ที่แท็บ รายชื่อผู้ปกครอง'),
      tile('คำตอบครู', scopeTeacher(api).length, 'ห้องที่มีครูตอบ ' + scopeRooms(api).filter((x) => x.rs.length).length + ' จาก ' + scopeRooms(api).length + ' ห้อง'),
      tile('คำตอบผู้บริหาร', scopeExec(api).length, 'ฉบับ' + scopeTiers(api).map(tierLabel).join(' และ '))));

    const sw = (label, on, sub, act) => h('div.switch-row',
      h('div', h('b', label), h('div', on ? h('span.badge.open', 'กำลังเปิดรับคำตอบ') : h('span.badge.closed', 'ปิดรับคำตอบ'), sub ? h('span.small.muted', '  ' + sub) : null)),
      h('button.btn' + (on ? '.danger' : ''), { type: 'button', onclick: act }, on ? 'ปิดรับคำตอบ' : 'เปิดรับคำตอบ'));
    const toggle = (title, on, action, data, apply) => async (e) => {
      const ok = await confirmDialog((on ? 'ปิด' : 'เปิด') + 'รับ' + title, on ? 'ผู้ที่ยังไม่ส่งจะส่งไม่ได้จนกว่าจะเปิดอีกครั้ง' : 'เริ่มรับคำตอบได้ทันที แบบสอบถามอื่นไม่ได้รับผลกระทบ', on ? 'ปิดรับคำตอบ' : 'เปิดรับคำตอบ', on);
      if (!ok) return;
      e.target.disabled = true;
      try { apply(await api.call(action, data)); toast((on ? 'ปิด' : 'เปิด') + 'รับ' + title + 'แล้ว'); api.rerender(); } catch (err) { toast(err.message); e.target.disabled = false; }
    };
    const par = d.parOpen || { 3: false, 6: false };
    const tea = d.teaOpen || { 3: false, 6: false };
    body.appendChild(h('div.panel', h('div.panel-title', h('h2', 'เปิด–ปิดรับคำตอบ')),
      [3, 6].map((lv) => sw('ครูผู้สอน ม.' + lv, !!tea[lv], 'ตอบตามห้อง ครูหลายคนต่อห้องได้ ไม่ระบุชื่อ',
        toggle('แบบประเมินของครู ม.' + lv, !!tea[lv], 'tea_set_open', { level: lv, open: !tea[lv] }, (r) => { d.teaOpen = r.teaOpen; }))),
      [3, 6].map((lv) => sw('ผู้ปกครองนักเรียน ม.' + lv, !!par[lv], lv === 3 ? 'ฉบับ ม.ต้น ตามแผนของห้อง' : 'ฉบับ ม.ปลาย ตามแผนของห้อง',
        toggle('แบบประเมินของผู้ปกครอง ม.' + lv, !!par[lv], 'par_set_open', { level: lv, open: !par[lv] }, (r) => { d.parOpen = r.parOpen; }))),
      sw('ผู้บริหารสถานศึกษา', !!d.execOpen, 'ทุกแผน ทั้ง ม.ต้น และ ม.ปลาย',
        toggle('แบบประเมินของผู้บริหาร', !!d.execOpen, 'exec_set_open', { open: !d.execOpen }, (r) => { d.execOpen = r.execOpen; }))));

    // รหัสผ่านผู้บริหาร
    const code = h('input.input#execCode', { type: 'text', autocomplete: 'off', maxlength: 64, placeholder: 'อย่างน้อย 4 ตัวอักษร', style: { maxWidth: '280px' } });
    const btn = h('button.btn', { type: 'submit' }, d.execCodeSet ? 'เปลี่ยนรหัสผ่าน' : 'ตั้งรหัสผ่าน');
    const link = location.origin + location.pathname.replace(/admin\.html$/, '') + 'index.html?role=';
    body.appendChild(h('div.panel', { style: { marginTop: '18px' } },
      h('div.panel-title', h('h2', 'รหัสผ่านสำหรับผู้บริหาร')),
      h('p', d.execCodeSet ? h('span.badge.ok', 'ตั้งรหัสผ่านแล้ว') : h('span.badge.wait', 'ยังไม่ได้ตั้ง ผู้บริหารยังเข้าตอบไม่ได้'),
        h('span.small.muted', '  ระบบเก็บรหัสแบบเข้ารหัส จึงแสดงรหัสเดิมไม่ได้ ถ้าลืมให้ตั้งใหม่ เมื่อเปลี่ยนรหัส ผู้บริหารที่เข้าระบบค้างไว้ต้องกรอกรหัสใหม่')),
      h('form.code-row', {
        onsubmit: async (e) => {
          e.preventDefault();
          const v = code.value.trim();
          if (v.length < 4) { toast('รหัสผ่านต้องยาวอย่างน้อย 4 ตัวอักษร'); code.focus(); return; }
          btn.disabled = true;
          try { await api.call('exec_set_code', { code: v }); d.execCodeSet = true; toast('บันทึกรหัสผ่านผู้บริหารแล้ว แจ้งรหัสนี้ให้ผู้บริหาร: ' + v); api.rerender(); } catch (err) { toast(err.message); btn.disabled = false; }
        },
      }, h('div', h('label.field', { for: 'execCode' }, 'รหัสผ่านใหม่'), code), btn),
      h('div', { style: { marginTop: '14px' } }, h('div.small', h('b', 'ลิงก์ตรงสำหรับส่งทาง LINE')),
        h('div.small', 'ครู: ', h('a', { href: link + 'teacher', target: '_blank', rel: 'noopener' }, link + 'teacher')),
        h('div.small', 'ผู้ปกครอง: ', h('a', { href: link + 'parent', target: '_blank', rel: 'noopener' }, link + 'parent')),
        h('div.small', 'ผู้บริหาร: ', h('a', { href: link + 'exec', target: '_blank', rel: 'noopener' }, link + 'exec')))));

    // ผู้ปกครองรายห้อง
    const map = new Map();
    list.forEach((s) => {
      const key = 'ม.' + s.level + '/' + s.room;
      if (!map.has(key)) map.set(key, { label: key, level: s.level, room: s.room, form: formOf(api, s), total: 0, sent: 0 });
      const g = map.get(key); g.total++; if (m.has(s.id)) g.sent++;
    });
    body.appendChild(h('h2.chart-section-title', 'การส่งของผู้ปกครองรายห้อง'));
    body.appendChild(h('div.panel', { style: { padding: 0, overflow: 'auto' } }, h('table.data-table',
      h('thead', h('tr', h('th', 'ห้อง'), h('th', 'แผนการเรียน (ฉบับ)'), h('th.n', 'นักเรียน'), h('th.n', 'ผู้ปกครองส่งแล้ว'), h('th.n', 'ยังไม่ส่ง'), h('th', 'ความคืบหน้า'))),
      h('tbody', [...map.values()].map((g) => {
        const f = g.form && C.form(g.form, 'parent');
        return h('tr.clickable', { onclick: () => { st.level = g.level; st.room = g.room; st.roleTab = 'parents'; st.parStatus = 'wait'; api.rerender(); } },
          h('td', h('b', g.label)), h('td', f ? f.plan + ' (' + f.code + ')' : h('span.pass-n', 'ยังไม่กำหนด')),
          h('td.n', g.total), h('td.n', g.sent), h('td.n', g.total - g.sent),
          h('td', h('div.row', h('div.progress', { style: { flex: 1 } }, h('span', { style: { width: CH.pct(g.sent, g.total) + '%' } })), h('span.small', CH.pct(g.sent, g.total) + '%'))));
      })))));
    body.appendChild(h('p.small.muted', { style: { marginTop: '8px' } }, 'คลิกห้องเพื่อดูรายชื่อนักเรียนที่ผู้ปกครองยังไม่ส่ง'));
  }

  // ---------- วิเคราะห์รายแผน ----------
  function analysis(body, api) {
    const { st } = api;
    st.roleGroup = st.roleGroup || 'parent';
    const role = st.roleGroup;
    const groups = byForm(api)[role];
    const keys = Object.keys(C.RD[role]).filter((k) => scopeTiers(api).includes(C.form(k, role).tier));
    if (!keys.includes(st.roleForm)) st.roleForm = keys.find((k) => groups[k]) || keys[0];
    const seg = h('div.seg.role-seg', { role: 'group', 'aria-label': 'กลุ่มผู้ตอบ' }, GROUPS.map(([v, l]) =>
      h('button', { type: 'button', 'aria-pressed': role === v ? 'true' : 'false', onclick: () => { st.roleGroup = v; api.rerender(); } }, l)));
    const sel = h('select.input#roleFormSel', { style: { maxWidth: '520px' }, onchange: (e) => { st.roleForm = e.target.value; api.rerender(); } },
      keys.map((k) => { const f = C.form(k, role); return h('option', { value: k, selected: k === st.roleForm }, f.code + ' ' + f.plan + ' (' + tierLabel(f.tier) + ') — ผู้ตอบ ' + (groups[k] || []).length + ' คน'); }));
    append(body, seg, h('div', { style: { marginBottom: '14px' } }, h('label.field', { for: 'roleFormSel' }, 'แผนการเรียน / ฉบับแบบประเมิน'), sel));
    const f = C.form(st.roleForm, role);
    const rs = groups[st.roleForm] || [];
    body.appendChild(h('p.muted', f.title + ' ฉบับที่ ' + f.code + ' สำหรับ' + (role === 'parent' ? 'ผู้ปกครอง' : 'ผู้บริหารสถานศึกษา') + '  ผู้ตอบ ', h('b', rs.length + ' คน'), role === 'parent' ? ' (' + api.scopeLabel() + ')' : ''));
    if (!rs.length) { body.appendChild(h('div.alert', 'ยังไม่มีผู้ตอบฉบับนี้')); return; }
    const A = C.analyze(st.roleForm, rs, role);
    const canvas = h('canvas', { role: 'img', 'aria-label': 'ค่าเฉลี่ยรายด้าน' });
    body.appendChild(h('div.chart-card', h('h3', 'ผลการประเมินรายด้าน'), h('div.meta', 'เกณฑ์ผ่านรายด้าน: ค่าเฉลี่ย ≥ 3.51 (ระดับมากขึ้นไป)'),
      h('div.chart-box', canvas),
      h('div', { style: { overflowX: 'auto', marginTop: '12px' } }, h('table.data-table',
        h('thead', h('tr', h('th', 'ด้าน'), h('th.n', 'จำนวนข้อ'), h('th.n', 'x̄'), h('th.n', 'S.D.'), h('th', 'ระดับ'), h('th', 'ผลการประเมิน'))),
        h('tbody', A.dims.map((d) => h('tr', h('td', d.label), h('td.n', d.items), h('td.n', f2(d.mean)), h('td.n', f2(d.sd)), h('td', C.interpret(d.mean)), passCell(d.mean))),
          h('tr', h('td', h('b', 'ภาพรวม')), h('td.n', A.items.length), h('td.n', h('b', f2(A.total.mean))), h('td.n', f2(A.total.sd)), h('td', h('b', C.interpret(A.total.mean))), passCell(A.total.mean)))))));
    api.later(() => CH.hbar(canvas, A.dims.map((d) => d.label), A.dims.map((d) => +(d.mean || 0).toFixed(2)), A.n, { max: 5, fmt: (v) => v.toFixed(2) + ' ' + C.interpret(v), wrap: 30 }));

    const tbody = h('tbody');
    C.DIMS.forEach((dm) => {
      const its = A.items.filter((it) => it.d === dm.d);
      if (!its.length) return;
      const ds = A.dims.find((x) => x.d === dm.d);
      const bg = { background: 'var(--page)', fontWeight: 700 };
      tbody.appendChild(h('tr', h('td', { colspan: 2, style: bg }, dm.label), h('td.n', { style: bg }, f2(ds.mean)), h('td', { style: bg }, f2(ds.sd)), h('td', { style: bg }, C.interpret(ds.mean))));
      its.forEach((it) => tbody.appendChild(h('tr', h('td.n', it.i + 1), h('td', it.s ? h('span.diamond', '◆ ') : null, it.t), h('td.n', f2(it.mean)), h('td.n', f2(it.sd)), h('td.interp', C.interpret(it.mean)))));
    });
    body.appendChild(h('div.chart-card', h('h3', 'ผลการประเมินรายข้อ'), h('div.meta', '◆ = ข้อคำถามเฉพาะแผนการเรียน'),
      h('div', { style: { overflowX: 'auto' } }, h('table.data-table.mean-table', h('thead', h('tr', h('th.n', 'ข้อ'), h('th', 'รายการประเมิน'), h('th.n', 'x̄'), h('th.n', 'S.D.'), h('th', 'ระดับ'))), tbody)),
      h('p.small.muted', { style: { marginTop: '6px' } }, 'เกณฑ์แปลผล (บุญชม ศรีสะอาด, 2556): 4.51–5.00 มากที่สุด, 3.51–4.50 มาก, 2.51–3.50 ปานกลาง, 1.51–2.50 น้อย, 1.00–1.50 น้อยที่สุด')));

    // ตอนที่ 1
    body.appendChild(h('div.chart-card', h('h3', 'ข้อมูลทั่วไปของผู้ตอบ'),
      f.fields.map((fd, i) => {
        const key = 'c_f' + (i + 1);
        if (/ระดับชั้นของบุตรหลาน/.test(fd.label)) return null;
        const vals = rs.map((a) => a[key]).filter((v) => v !== undefined && v !== '');
        let txt;
        if (fd.choices) txt = fd.choices.map((c, j) => c + ' ' + vals.filter((v) => Number(v) === j + 1).length).join(', ');
        else if (fd.num) { const n = vals.map(Number).filter((x) => !isNaN(x)); txt = n.length ? 'เฉลี่ย ' + (n.reduce((a, b) => a + b, 0) / n.length).toFixed(1) + ' ปี (ต่ำสุด ' + Math.min(...n) + ' สูงสุด ' + Math.max(...n) + ')' : '–'; }
        else { const c = {}; vals.forEach((v) => { const t = String(v).trim(); c[t] = (c[t] || 0) + 1; }); txt = Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([t, n]) => t + ' ' + n).join(', ') || '–'; }
        return h('p', h('b', fd.label + ': '), txt);
      })));

    body.appendChild(h('div.chart-card', h('h3', 'คำถามปลายเปิด'),
      f.open.map((q, i) => {
        const items = rs.map((a) => a['c_open' + (i + 1)]).filter(Boolean);
        return h('div', { style: { marginTop: '12px' } }, h('div', { style: { fontWeight: 600 } }, (i + 1) + '. ' + q + ' (' + items.length + ' คำตอบ)'),
          items.length ? h('details', { style: { marginTop: '6px' } }, h('summary', { style: { cursor: 'pointer', color: 'var(--navy)', fontWeight: 600 } }, 'ดูคำตอบทั้งหมด'),
            h('div.text-answers', { style: { marginTop: '8px' } }, items.map((t) => h('div', t)))) : h('p.small.muted', 'ยังไม่มีคำตอบ'));
      })));
  }

  // ---------- เทียบ 3 กลุ่มและผลรวม ----------
  function groupsFor(all, k) {
    return ALL.map(([role, label]) => ({ role, label, answers: all[role][k] || [] }));
  }
  function compare(body, api) {
    const { st } = api;
    const all = byForm(api);
    body.appendChild(h('div.alert', { style: { marginBottom: '14px' } }, 'แต่ละกลุ่มมีข้อคำถามไม่เหมือนกัน จึงเทียบกันที่ระดับด้าน C I P O  ช่อง "รวมทุกกลุ่ม" นับคะแนนทุกข้อของทุกคนเท่ากัน กลุ่มที่มีผู้ตอบมากจะมีน้ำหนักมากกว่า  ตัวเลขใต้ชื่อกลุ่มคือจำนวนผู้ตอบ'));
    scopeTiers(api).forEach((tier) => {
      const keys = C.keysOfTier(tier);
      body.appendChild(h('h2.chart-section-title', tierLabel(tier)));
      const rows = [];
      keys.forEach((k) => {
        const gs = groupsFor(all, k);
        if (!gs.some((g) => g.answers.length)) return;
        rows.push({ k, gs, pooled: C.pooledDims(k, gs.filter((g) => g.answers.length)), total: C.pooledTotal(k, gs.filter((g) => g.answers.length)) });
      });
      if (!rows.length) { body.appendChild(h('p.muted', 'ยังไม่มีผู้ตอบ')); return; }
      // ตารางรวมทุกแผน
      body.appendChild(h('div.chart-card', h('h3', 'ผลรวมทุกกลุ่มผู้ตอบ รายแผน'), h('div.meta', 'ค่าในช่องสีแดงต่ำกว่าเกณฑ์ผ่าน 3.51'),
        h('div.table-scroll', h('table.data-table',
          h('thead', h('tr', h('th', 'แผนการเรียน'), ALL.map(([, l]) => h('th.n', l)), C.DIMS.map((d) => h('th.n', d.label)), h('th.n', 'ภาพรวม'))),
          h('tbody', rows.map((x) => h('tr', h('td', C.form(x.k).plan),
            x.gs.map((g) => h('td.n', g.answers.length)), x.pooled.map((d) => meanCell(d.mean)), meanCell(x.total.mean))))))));
      // รายแผน: 3 กลุ่ม + รวม
      rows.forEach((x) => {
        const an = x.gs.map((g) => (g.answers.length ? C.analyze(x.k, g.answers, g.role) : null));
        body.appendChild(h('div.chart-card', h('h3', C.form(x.k).plan + ' (' + tierLabel(tier) + ')'),
          h('div', { style: { overflowX: 'auto' } }, h('table.data-table',
            h('thead', h('tr', h('th', 'ด้าน'), x.gs.map((g) => h('th.n', g.label + ' (' + g.answers.length + ')')), h('th.n', 'รวมทุกกลุ่ม'), h('th', 'ผล'))),
            h('tbody',
              C.DIMS.map((d, i) => h('tr', h('td', d.label), an.map((a) => meanCell(a ? (a.dims.find((y) => y.d === d.d) || {}).mean : null)), meanCell(x.pooled[i].mean), passCell(x.pooled[i].mean))),
              h('tr', h('td', h('b', 'ภาพรวม')), an.map((a) => meanCell(a ? a.total.mean : null)), meanCell(x.total.mean), passCell(x.total.mean)))))));
      });
    });
  }

  // ---------- คำตอบครู (รายห้อง) ----------
  function teachers(body, api) {
    const rooms = scopeRooms(api);
    const n = rooms.reduce((a, x) => a + x.rs.length, 0);
    const withAny = rooms.filter((x) => x.rs.length).length;
    body.appendChild(h('p.small.muted', 'ครูตอบแบบไม่ระบุชื่อ ครูหลายคนตอบห้องเดียวกันได้  รวม ' + n + ' คำตอบ ห้องที่มีครูตอบ ' + withAny + ' จาก ' + rooms.length + ' ห้อง (' + api.scopeLabel() + ')'));
    const tbody = h('tbody');
    rooms.forEach((x) => {
      const f = x.form ? C.form(x.form, 'teacher') : null;
      const roomMean = x.rs.length ? C.analyze(x.form || x.rs[0].form, x.rs.map((r) => r.answers || {}), 'teacher').total.mean : null;
      tbody.appendChild(h('tr.group-row', h('td', h('b', x.label)), h('td', f ? (x.rooms ? 'Gold Classroom' : f.plan) + ' (' + f.code + ')' : h('span.pass-n', 'ยังไม่กำหนด')),
        h('td', x.rs.length ? h('span.badge.ok', x.rs.length + ' คน') : h('span.badge.wait', 'ยังไม่มีครูตอบ')), h('td.small', ''), h('td.n', roomMean == null ? '' : h('b', f2(roomMean))), h('td', '')));
      x.rs.forEach((r, i) => {
        const tot = C.analyze(r.form, [r.answers || {}], 'teacher').total.mean;
        tbody.appendChild(h('tr', h('td.small.muted', '  ครูคนที่ ' + (i + 1)), h('td', ''), h('td', ''), h('td.small', fmtDate(r.ts)), h('td.n', f2(tot)),
          h('td', h('div.actions', h('button.btn.small.secondary', { type: 'button', onclick: () => viewOne(api, 'teacher', r) }, 'ดูคำตอบ'),
            h('button.btn.small.danger', { type: 'button', onclick: () => remove(api, 'teacher', r) }, 'ลบคำตอบ')))));
      });
    });
    body.appendChild(h('div.table-scroll', h('table.data-table',
      h('thead', h('tr', h('th', 'ห้อง'), h('th', 'แผนการเรียน (ฉบับ)'), h('th', 'จำนวนครู'), h('th', 'เวลาที่ส่ง'), h('th.n', 'ภาพรวม x̄'), h('th', 'จัดการ'))), tbody)));
  }

  // ---------- รายชื่อผู้ปกครอง ----------
  function parents(body, api) {
    const { st } = api;
    const m = parById(api);
    const q = h('input.input#plq', { type: 'search', placeholder: 'ค้นหาชื่อนักเรียน หรือเลขประจำตัว', value: st.parQuery || '', style: { maxWidth: '320px' } });
    const status = h('select.input#pls', { style: { maxWidth: '220px' } }, [['', 'ทุกสถานะ'], ['sent', 'ผู้ปกครองส่งแล้ว'], ['wait', 'ผู้ปกครองยังไม่ส่ง']].map(([v, l]) => h('option', { value: v, selected: (st.parStatus || '') === v }, l)));
    const holder = h('div');
    const rowsNow = () => {
      const term = q.value.replace(/\s+/g, '');
      return api.scopeStudents().filter((s) => {
        const sent = m.has(s.id);
        if (status.value === 'sent' && !sent) return false;
        if (status.value === 'wait' && sent) return false;
        return !term || s.name.replace(/\s+/g, '').includes(term) || s.id.includes(term);
      }).sort((a, b) => a.level - b.level || a.room - b.room || a.no - b.no);
    };
    function paint() {
      st.parQuery = q.value; st.parStatus = status.value;
      const rows = rowsNow();
      clear(holder);
      holder.appendChild(h('p.small.muted', 'แสดง ' + rows.length + ' คน'));
      holder.appendChild(h('div.table-scroll', h('table.data-table',
        h('thead', h('tr', h('th', 'ห้อง'), h('th.n', 'เลขที่'), h('th', 'เลขประจำตัว'), h('th', 'ชื่อนักเรียน'), h('th', 'ฉบับ'), h('th', 'ผู้ปกครอง'), h('th', 'เวลาที่ส่ง'), h('th', 'จัดการ'))),
        h('tbody', rows.map((s) => {
          const r = m.get(s.id);
          const fk = r ? r.form : formOf(api, s);
          return h('tr', h('td', 'ม.' + s.level + '/' + s.room), h('td.n', s.no), h('td', s.id), h('td', s.name), h('td.small', fk ? C.form(fk, 'parent').code : '–'),
            h('td', r ? h('span.badge.ok', 'ส่งแล้ว') : h('span.badge.wait', 'ยังไม่ส่ง')), h('td.small', r ? fmtDate(r.ts) : ''),
            h('td', r ? h('div.actions',
              h('button.btn.small.secondary', { type: 'button', onclick: () => viewOne(api, 'parent', r, s) }, 'ดูคำตอบ'),
              h('button.btn.small.danger', { type: 'button', onclick: () => remove(api, 'parent', r, s) }, 'ลบคำตอบ')) : ''));
        })))));
    }
    q.addEventListener('input', paint); status.addEventListener('change', paint);
    append(body, h('div.row', { style: { marginBottom: '12px' } }, h('label.sr-only', { for: 'plq' }, 'ค้นหา'), q, h('label.sr-only', { for: 'pls' }, 'สถานะ'), status,
      h('div', { style: { flex: 1 } }),
      h('button.btn.secondary', { type: 'button', onclick: () => exportWaiting(api) }, 'Excel รายชื่อผู้ปกครองที่ยังไม่ส่ง')), holder);
    paint();
  }

  // ---------- คำตอบผู้บริหาร ----------
  function execs(body, api) {
    const rs = scopeExec(api).slice().sort((a, b) => String(b.ts).localeCompare(String(a.ts)));
    body.appendChild(h('p.small.muted', 'ผู้บริหารตอบแบบไม่ระบุชื่อ แสดง ' + rs.length + ' คำตอบ (' + scopeTiers(api).map(tierLabel).join(' และ ') + ')'));
    if (!rs.length) { body.appendChild(h('div.alert', 'ยังไม่มีคำตอบ')); return; }
    body.appendChild(h('div.table-scroll', h('table.data-table',
      h('thead', h('tr', h('th', 'เวลาที่ส่ง'), h('th', 'ระดับ'), h('th', 'ฉบับ'), h('th', 'แผนการเรียน'), h('th', 'ตำแหน่ง'), h('th.n', 'ภาพรวม x̄'), h('th', 'จัดการ'))),
      h('tbody', rs.map((r) => {
        const f = C.form(r.form, 'exec');
        const a = r.answers || {};
        const pos = f.fields[0] && f.fields[0].choices ? f.fields[0].choices[a.c_f1 - 1] || '' : a.c_f1 || '';
        const tot = C.analyze(r.form, [a], 'exec').total.mean;
        return h('tr', h('td.small', fmtDate(r.ts)), h('td', tierLabel(f.tier)), h('td', f.code), h('td', f.plan), h('td', pos), h('td.n', f2(tot)),
          h('td', h('div.actions', h('button.btn.small.secondary', { type: 'button', onclick: () => viewOne(api, 'exec', r) }, 'ดูคำตอบ'),
            h('button.btn.small.danger', { type: 'button', onclick: () => remove(api, 'exec', r) }, 'ลบคำตอบ'))));
      })))));
  }

  function viewOne(api, role, r, s) {
    const sv = C.survey(r.form, role);
    const f = C.form(r.form, role);
    const m = modal(role === 'parent' ? 'ผู้ปกครองของ ' + s.name + '  ม.' + s.level + '/' + s.room + ' เลขที่ ' + s.no : role === 'teacher' ? 'ครูผู้สอน ห้อง ' + roomOf(r) + ' (ไม่ระบุชื่อ)' : 'ผู้บริหาร (ไม่ระบุชื่อ) ' + f.plan, { wide: true });
    const pd = C.personDims(r.form, r.answers || {}, role);
    append(m.body, h('p.small.muted', 'ฉบับที่ ' + f.code + ' ' + f.plan + ' (' + tierLabel(f.tier) + ')  ส่งเมื่อ ' + fmtDate(r.ts)),
      h('p.small', 'ค่าเฉลี่ยรายด้าน: ' + C.DIMS.map((d, i) => d.d + ' ' + f2(pd[i])).join('  ')),
      K.render.renderAnswers(sv, r.answers || {}, null));
    append(m.foot,
      h('button.btn.danger', { type: 'button', onclick: () => { m.close(); remove(api, role, r, s); } }, 'ลบคำตอบ'),
      h('button.btn', { type: 'button', onclick: () => m.close() }, 'ปิด'));
  }

  async function remove(api, role, r, s) {
    const who = role === 'parent' ? h('span', 'ผู้ปกครองของ ', h('b', s.name), ' (ม.' + s.level + '/' + s.room + ' เลขที่ ' + s.no + ')') : role === 'teacher' ? h('span', 'ครูผู้สอน ห้อง ', h('b', roomOf(r)), ' ส่งเมื่อ ' + fmtDate(r.ts)) : h('span', 'ผู้บริหาร ฉบับ ', h('b', C.form(r.form, 'exec').plan), ' ส่งเมื่อ ' + fmtDate(r.ts));
    const ok = await confirmDialog('ลบคำตอบแบบประเมินหลักสูตร', h('div', h('p', 'ลบคำตอบของ ', who),
      h('p', 'คำตอบจะถูกลบออกจาก Google Sheet ถาวร' + (role === 'parent' ? ' และผู้ปกครองจะตอบใหม่ได้' : '') + ' แนะนำให้ดาวน์โหลด Excel เก็บไว้ก่อน')), 'ลบคำตอบ', true);
    if (!ok) return;
    try {
      await api.call(role === 'parent' ? 'parent_delete' : role === 'teacher' ? 'teacher_delete' : 'exec_delete', { id: r.id });
      const key = role === 'parent' ? 'parentResponses' : role === 'teacher' ? 'teacherResponses' : 'execResponses';
      api.st.data[key] = api.st.data[key].filter((x) => String(x.id) !== String(r.id));
      toast('ลบคำตอบแล้ว');
      api.rerender();
    } catch (e) { toast(e.message); }
  }

  // ---------- Excel ----------
  const stamp = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + 543 + '' + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()); };
  const ready = () => { if (window.XLSX) return true; toast('หน้านี้ดาวน์โหลดไฟล์ไม่ได้ กรุณาเปิดจากเว็บไซต์ของโรงเรียน'); return false; };
  const r2 = (v) => (v == null ? '' : Math.round(v * 100) / 100);
  const safeName = (t) => t.replace(/[\\/?*[\]:]/g, '').slice(0, 31);
  function sheet(rows, widths) {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = rows[0].map((x, i) => ({ wch: widths && widths[i] ? widths[i] : Math.min(40, Math.max(8, String(x).length * 0.9)) }));
    return ws;
  }
  function fieldValue(fd, v, tier) {
    if (/ระดับชั้นของบุตรหลาน/.test(fd.label)) return tier === 'upper' ? 'ม.6' : 'ม.3';
    if (fd.choices) return fd.choices[Number(v) - 1] || '';
    return v == null ? '' : v;
  }
  function exportAll(api) {
    if (!ready()) return;
    const wb = XLSX.utils.book_new();
    const all = byForm(api);
    const summary = [['ระดับ', 'แผนการเรียน', 'กลุ่มผู้ตอบ', 'ผู้ตอบ', ...C.DIMS.flatMap((d) => [d.label + ' x̄', 'S.D.', 'ผล']), 'ภาพรวม x̄', 'S.D.', 'ระดับ', 'ผล']];
    scopeTiers(api).forEach((tier) => C.keysOfTier(tier).forEach((k) => {
      const gs = groupsFor(all, k);
      if (!gs.some((g) => g.answers.length)) return;
      gs.forEach((g) => {
        if (!g.answers.length) return;
        const A = C.analyze(k, g.answers, g.role);
        summary.push([tierLabel(tier), C.form(k).plan, g.label, A.n, ...C.DIMS.flatMap((d) => { const x = A.dims.find((y) => y.d === d.d); return x ? [r2(x.mean), r2(x.sd), C.pass(x.mean) ? 'ผ่าน' : 'ไม่ผ่าน'] : ['', '', '']; }), r2(A.total.mean), r2(A.total.sd), C.interpret(A.total.mean), C.pass(A.total.mean) ? 'ผ่าน' : 'ไม่ผ่าน']);
      });
      const live = gs.filter((g) => g.answers.length);
      const P = C.pooledDims(k, live), T = C.pooledTotal(k, live);
      summary.push([tierLabel(tier), C.form(k).plan, 'รวมทุกกลุ่ม', live.reduce((a, g) => a + g.answers.length, 0), ...P.flatMap((d) => [r2(d.mean), r2(d.sd), d.mean == null ? '' : C.pass(d.mean) ? 'ผ่าน' : 'ไม่ผ่าน']), r2(T.mean), r2(T.sd), C.interpret(T.mean), C.pass(T.mean) ? 'ผ่าน' : 'ไม่ผ่าน']);
    }));
    XLSX.utils.book_append_sheet(wb, sheet(summary, [8, 34, 12, 8]), 'สรุปรายด้านทุกกลุ่ม');
    // คำตอบรายคน
    const detail = (role, list, prefix) => {
      const byF = {};
      list.forEach((x) => (byF[x.r.form] = byF[x.r.form] || []).push(x));
      Object.keys(C.RD[role]).filter((k) => byF[k]).forEach((k) => {
        const f = C.form(k, role), items = C.orderedItems(k, role);
        const head = role === 'parent' ? ['ระดับชั้น', 'ห้อง', 'เลขที่', 'เลขประจำตัวนักเรียน', 'ชื่อนักเรียน', 'เวลาที่ส่ง'] : role === 'teacher' ? ['เวลาที่ส่ง', 'ห้อง'] : ['เวลาที่ส่ง', 'รหัสคำตอบ'];
        f.fields.forEach((fd) => head.push(fd.label));
        items.forEach((it) => head.push(it.d + (it.i + 1) + (it.s ? ' ◆ ' : ' ') + it.t));
        C.DIMS.forEach((d) => head.push('x̄ ' + d.label));
        f.open.forEach((q, i) => head.push('ปลายเปิด ' + (i + 1) + ' ' + q));
        const rows = byF[k].map(({ s, r }) => {
          const a = r.answers || {};
          const row = role === 'parent' ? ['ม.' + s.level, s.room, s.no, s.id, s.name, fmtDate(r.ts)] : [fmtDate(r.ts), role === 'teacher' ? roomOf(r) : r.id];
          f.fields.forEach((fd, i) => row.push(fieldValue(fd, a['c_f' + (i + 1)], f.tier)));
          items.forEach((it) => row.push((a.c_items || [])[it.i] || ''));
          C.personDims(k, a, role).forEach((v) => row.push(r2(v)));
          f.open.forEach((q, i) => row.push(a['c_open' + (i + 1)] || ''));
          return row;
        });
        XLSX.utils.book_append_sheet(wb, sheet([head, ...rows]), safeName(prefix + ' ' + tierLabel(f.tier).replace('ม.', '') + ' ' + f.code + ' ' + f.plan));
      });
    };
    detail('parent', scopeParents(api).sort((a, b) => a.s.level - b.s.level || a.s.room - b.s.room || a.s.no - b.s.no), 'ผปค');
    detail('teacher', scopeTeacher(api).map((r) => ({ r })), 'ครู');
    detail('exec', scopeExec(api).map((r) => ({ r })), 'ผบห');
    XLSX.utils.book_append_sheet(wb, sheet([['ระดับชั้น', 'ห้อง', 'แผนการเรียน', 'จำนวนครูที่ตอบ', 'ส่งล่าสุด'], ...scopeRooms(api).map((x) => ['ม.' + x.level, x.rooms ? x.label : x.room, x.form ? (x.rooms ? 'Gold Classroom' : C.form(x.form, 'teacher').plan) : '', x.rs.length, x.rs.length ? fmtDate(x.rs[x.rs.length - 1].ts) : ''])], [9, 6, 30, 14, 20]), 'สถานะครูรายห้อง');
    XLSX.utils.book_append_sheet(wb, sheet(waitingRows(api), [9, 6, 6, 11, 30, 30, 12]), 'สถานะผู้ปกครอง');
    XLSX.utils.book_append_sheet(wb, sheet([['คำอธิบาย'], ['ไฟล์ส่งออกแบบประเมินหลักสูตร (CIPP Model) ฉบับครู ผู้ปกครอง และผู้บริหาร โรงเรียนขอนแก่นวิทยายน'], ['ขอบเขต: ' + api.scopeLabel() + '  ส่งออกเมื่อ ' + fmtDate(new Date().toISOString())],
      ['คะแนน 5 = มากที่สุด 4 = มาก 3 = ปานกลาง 2 = น้อย 1 = น้อยที่สุด  ◆ = ข้อคำถามเฉพาะแผนการเรียน  เกณฑ์ผ่านรายด้าน x̄ ≥ 3.51'],
      ['"รวมทุกกลุ่ม" คำนวณจากคะแนนทุกข้อของนักเรียน ครู ผู้ปกครอง และผู้บริหารในด้านนั้น โดยนับทุกคำตอบเท่ากัน'],
      ['ชีต ครู = ครูผู้สอน (ไม่ระบุชื่อ ครูหลายคนต่อห้องได้), ผปค = ผู้ปกครอง, ผบห = ผู้บริหาร (ไม่ระบุชื่อ)'],
      ['เกณฑ์แปลผล (บุญชม ศรีสะอาด, 2556): 4.51–5.00 มากที่สุด, 3.51–4.50 มาก, 2.51–3.50 ปานกลาง, 1.51–2.50 น้อย, 1.00–1.50 น้อยที่สุด']], [110]), 'คำอธิบาย');
    XLSX.writeFile(wb, 'ประเมินหลักสูตร_ครู-ผู้ปกครอง-ผู้บริหาร_' + api.scopeLabel().replace(/[\\/:*?"<>|\s]+/g, '_') + '_' + stamp() + '.xlsx');
    toast('กำลังดาวน์โหลดไฟล์ Excel');
  }
  function waitingRows(api, onlyWaiting) {
    const m = parById(api);
    const rows = api.scopeStudents().filter((s) => !onlyWaiting || !m.has(s.id)).sort((a, b) => a.level - b.level || a.room - b.room || a.no - b.no).map((s) => {
      const r = m.get(s.id); const fk = r ? r.form : formOf(api, s);
      return ['ม.' + s.level, s.room, s.no, s.id, s.name, fk ? C.form(fk, 'parent').plan : '', r ? 'ส่งแล้ว' : 'ยังไม่ส่ง'];
    });
    return [['ระดับชั้น', 'ห้อง', 'เลขที่', 'เลขประจำตัว', 'ชื่อนักเรียน', 'แผนการเรียน', 'ผู้ปกครอง'], ...rows];
  }
  function exportWaiting(api) {
    if (!ready()) return;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet(waitingRows(api, true), [9, 6, 6, 11, 30, 30, 12]), 'ผู้ปกครองยังไม่ส่ง');
    XLSX.writeFile(wb, 'ผู้ปกครองยังไม่ส่ง_' + api.scopeLabel().replace(/[\\/:*?"<>|\s]+/g, '_') + '_' + stamp() + '.xlsx');
    toast('กำลังดาวน์โหลดไฟล์ Excel');
  }

  K.cippRolesAdmin = { render, exportAll };
})();
