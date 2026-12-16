/* AI Brain — private admin dashboard. Token stays in sessionStorage (cleared when the tab closes). */
(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const KEY = 'aibrain_admin_token';
  const COLS = {
    waitlist: [['createdAt', 'Signed up'], ['email', 'Email'], ['role', 'Role'], ['country', 'Country'], ['signups', 'Signups'], ['source', 'Source']],
    contact: [['createdAt', 'Received'], ['name', 'Name'], ['email', 'Email'], ['topic', 'Topic'], ['message', 'Message'], ['country', 'Country']],
    invest: [
      ['createdAt', 'Timestamp'],
      ['name', 'Name'],
      ['email', 'Email'],
      ['phone', 'Phone'],
      ['id', 'Reference'],
      ['taxResidence', 'Declared tax residence'],
      ['networkCountry', 'Network country'],
      ['country', 'Legacy country (unverified)'],
      ['message', 'Enquiry'],
      ['entity', 'Entity'],
      ['tier', 'Tier'],
      ['amount', 'Amount'],
      ['currency', 'Currency'],
      ['utr', 'UTR'],
      ['status', 'Status'],
    ],
  };
  const TIER_NAMES = {
    '15k': 'Founding Angel ($15K)',
    '25k': 'Syndicate Partner ($25K)',
    '50k': 'Strategic Anchor ($50K)',
    '100k': 'Sovereign Partner ($100K)',
  };
  let type = 'waitlist';
  let items = [];
  let slotsData = null;

  const store = {
    get: () => { try { return sessionStorage.getItem(KEY) || ''; } catch { return ''; } },
    set: (v) => { try { v ? sessionStorage.setItem(KEY, v) : sessionStorage.removeItem(KEY); } catch { /* blocked */ } },
  };
  let token = store.get();

  const show = (dash) => {
    $('#loginView').hidden = dash;
    $('#dashView').hidden = !dash;
    $('#logoutBtn').hidden = !dash;
  };
  const loginMsg = (cls, text) => { const m = $('#loginMsg'); m.className = `form-msg show ${cls}`; m.textContent = text; };
  const fmtDate = (s) => { const d = new Date(s); return isNaN(d) ? '' : d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }); };

  const slotMsg = (cls, text) => { const m = $('#slotMsg'); if (!m) return; m.className = text ? `form-msg show ${cls}` : 'form-msg'; m.textContent = text; };

  let loadId = 0;
  async function load() {
    const id = ++loadId;
    slotsData = null;
    items = [];
    $('#slotEditor').hidden = true;
    $('#tableWrap').hidden = true;
    $('#csvBtn').hidden = true;
    $('#filter').hidden = true;
    $('#countLine').textContent = 'Loading…';
    slotMsg('', '');
    let res;
    try {
      res = await fetch(`/api/admin?type=${type}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
    } catch {
      if (id === loadId) {
        $('#countLine').textContent = 'Data unavailable. Reload to retry.';
        loginMsg('err', 'Network error. Please retry.');
      }
      return;
    }
    const body = await res.json().catch(() => ({}));
    if (id !== loadId) return;
    if (res.status === 401) { logout('Wrong token.'); return; }
    if (type === 'slots' && body.error === 'ledger_uninitialized') {
      slotsData = { uninitialized: true };
      show(true);
      renderSlots();
      return;
    }
    if (type === 'slots' && !body.ok && res.status !== 401 && res.status !== 429 && body.error !== 'admin_not_configured') {
      slotsData = null;
      $('#slotEditor').hidden = true;
      $('#tableWrap').hidden = true;
      $('#countLine').textContent = 'Availability unknown. Reload to retry.';
      return;
    }
    if (res.status === 503) { logout('Admin is not configured: set ADMIN_TOKEN (16+ characters) in Vercel and redeploy.'); return; }
    if (res.status === 429) { logout('Too many attempts. Try again in a minute.'); return; }
    if (!res.ok || !body.ok) { $('#countLine').textContent = 'Could not load data.'; return; }
    if (type === 'slots') {
      slotsData = body;
      items = [];
    } else {
      items = body.items || [];
    }
    show(true);
    render();
  }

  function renderSlots() {
    if (!slotsData) return;
    const slots = slotsData.slots || {};
    const total = slotsData?.totalSlots ?? 22;
    const booked = slotsData?.totalBooked ?? 0;
    $('#countLine').textContent = slotsData.uninitialized ? 'No ledger yet. Verify all counts before saving.' : `${total - booked} of ${total} slots remaining (${booked} booked)`;
    $('#filter').hidden = true;
    $('#csvBtn').hidden = true;
    $('#tableWrap').hidden = true;
    $('#slotEditor').hidden = false;

    const grid = $('#slotGrid');
    grid.replaceChildren();
    Object.keys(TIER_NAMES).forEach((tier) => {
      const s = slots[tier] || { total: { '15k': 10, '25k': 6, '50k': 4, '100k': 2 }[tier], taken: '', remaining: '' };
      const card = document.createElement('div');
      card.className = 'slot-card';
      const lbl = document.createElement('label');
      lbl.htmlFor = `slot-${tier}`;
      lbl.textContent = TIER_NAMES[tier];
      const meta = document.createElement('div');
      meta.className = 'slot-meta mono';
      meta.textContent = slotsData.uninitialized ? 'Awaiting verified counts' : `Booked: ${s.taken} / ${s.total} · Remaining: ${s.remaining}`;
      const inp = document.createElement('input');
      inp.id = `slot-${tier}`;
      inp.type = 'number';
      inp.min = '0';
      inp.max = String(s.total);
      inp.value = String(s.taken);
      inp.dataset.tier = tier;
      card.append(lbl, meta, inp);
      grid.appendChild(card);
    });
  }

  async function saveSlots(resetZero = false) {
    if (!slotsData) return;
    const fields = [...document.querySelectorAll('#slotGrid input[data-tier]')];
    if (!resetZero && (fields.length !== 4 || fields.some(f => !f.value || !f.validity.valid))) {
      slotMsg('err', 'Enter a valid count for each tier.');
      return;
    }
    const taken = {};
    document.querySelectorAll('#slotGrid input[data-tier]').forEach((inp) => {
      const val = resetZero ? 0 : Number.parseInt(inp.value, 10);
      taken[inp.dataset.tier] = Number.isFinite(val) ? Math.max(0, val) : 0;
      if (resetZero) inp.value = '0';
    });
    slotMsg('', 'Saving verified slot counts…');
    const id = loadId;
    const res = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ type: 'slots', taken }),
      cache: 'no-store',
    });
    const body = await res.json().catch(() => ({}));
    if (res.status === 401) { logout('Wrong token.'); return; }
    if (id !== loadId) return;
    if (!res.ok || !body.ok) { slotMsg('err', body.error || 'Could not update slot ledger.'); return; }
    slotsData = body;
    renderSlots();
    slotMsg('ok', resetZero ? 'Reset all tiers to 0 verified bookings.' : 'Slot ledger updated.');
  }

  function render() {
    if (type === 'slots') {
      renderSlots();
      return;
    }
    $('#filter').hidden = false;
    $('#csvBtn').hidden = false;
    $('#tableWrap').hidden = false;
    $('#slotEditor').hidden = true;
    const cols = COLS[type];
    const q = $('#filter').value.trim().toLowerCase();
    const rows = q ? items.filter((it) => JSON.stringify(it).toLowerCase().includes(q)) : items;
    const typeLabel = type === 'waitlist' ? 'signups' : (type === 'contact' ? 'messages' : 'investor records');
    $('#countLine').textContent = `${rows.length} of ${items.length} ${typeLabel}`;
    const thead = $('#table thead'), tbody = $('#table tbody');
    thead.replaceChildren(); tbody.replaceChildren();
    const hr = document.createElement('tr');
    cols.forEach(([, label]) => { const th = document.createElement('th'); th.scope = 'col'; th.textContent = label; hr.appendChild(th); });
    thead.appendChild(hr);
    if (!rows.length) {
      const tr = document.createElement('tr'); const td = document.createElement('td');
      td.colSpan = cols.length; td.className = 'empty'; td.textContent = items.length ? 'No matches.' : 'Nothing yet.';
      tr.appendChild(td); tbody.appendChild(tr); return;
    }
    for (const it of rows) {
      const tr = document.createElement('tr');
      cols.forEach(([k]) => {
        const td = document.createElement('td');
        if (k === 'message') td.className = 'msg';
        if (k === 'email') { const a = document.createElement('a'); a.href = `mailto:${it.email}`; a.textContent = it.email; td.appendChild(a); }
        else if (k === 'phone' && it.phone) { const a = document.createElement('a'); a.href = `tel:${it.phone}`; a.textContent = it.phone; td.appendChild(a); }
        else td.textContent = k === 'createdAt' ? fmtDate(it[k]) : (it[k] ?? '');
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    }
  }

  function csv() {
    const cols = COLS[type];
    const cell = (v) => {
      let s = String(v ?? '');
      if (/^[=+\-@]/.test(s)) s = `'${s}`; // prevent spreadsheet formula injection
      return `"${s.replace(/"/g, '""')}"`;
    };
    const lines = [cols.map(([, l]) => cell(l)).join(','), ...items.map((it) => cols.map(([k]) => cell(it[k])).join(','))];
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `aibrain-${type}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function logout(message) {
    loadId++;
    slotsData = null;
    token = ''; store.set(''); items = [];
    show(false);
    if (message) loginMsg('err', message);
    $('#token').focus();
  }

  $('#loginForm').addEventListener('submit', (e) => {
    e.preventDefault();
    token = $('#token').value.trim();
    store.set(token);
    $('#token').value = '';
    load().catch(() => loginMsg('err', 'Network error.'));
  });
  $('#logoutBtn').addEventListener('click', () => logout());
  $('#refreshBtn').addEventListener('click', () => load());
  $('#csvBtn').addEventListener('click', csv);
  $('#filter').addEventListener('input', render);
  $('#saveSlotsBtn').addEventListener('click', () => saveSlots(false).catch(() => slotMsg('err', 'Network error.')));
  $('#resetSlotsBtn').addEventListener('click', () => saveSlots(true).catch(() => slotMsg('err', 'Network error.')));
  document.querySelectorAll('.admin-tabs button').forEach((b) => b.addEventListener('click', () => {
    type = b.dataset.type;
    document.querySelectorAll('.admin-tabs button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    $('#filter').value = '';
    load();
  }));

  const themeBtn = $('#themeBtn');
  if (themeBtn) {
    const syncTheme = () => {
      const isDay = document.documentElement.dataset.theme === 'day';
      themeBtn.textContent = isDay ? '🌙' : '☀️';
      themeBtn.setAttribute('aria-pressed', String(isDay));
      themeBtn.setAttribute('aria-label', isDay ? 'Switch to Night Mode' : 'Switch to Day Mode');
    };
    syncTheme();
    themeBtn.addEventListener('click', () => {
      const isDay = document.documentElement.dataset.theme === 'day';
      if (isDay) delete document.documentElement.dataset.theme;
      else document.documentElement.dataset.theme = 'day';
      try { localStorage.setItem('ai_theme', isDay ? 'night' : 'day'); } catch { /* ignore */ }
      syncTheme();
    });
  }

  if (token) load().catch(() => show(false)); else show(false);
})();
