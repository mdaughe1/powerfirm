'use strict';
// One page for every Power Firm client app: it reads the app's lists and fields from /<app>/api/meta and draws
// an overview plus a table and form for each list. The server checks everything again.
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KIND = location.pathname.split('/')[1];
const BASE = `/${KIND}/api`;
let META = null; let tab = 'overview';
const cache = {}; // entity -> rows

async function api(p, method = 'GET', body, raw) {
  const opt = { method, headers: { 'x-pf': '1' } };
  if (raw) { opt.body = raw; opt.headers['Content-Type'] = raw.type || 'application/octet-stream'; } else if (body !== undefined) { opt.body = JSON.stringify(body); opt.headers['Content-Type'] = 'application/json'; }
  const r = await fetch(BASE + p, opt);
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && j.signin) { location.href = j.signin; throw new Error('Signing in again…'); }
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
  return j;
}
function flash(msg, kind = 'ok') {
  const f = $('#flash'); f.textContent = msg; f.className = `notice ${kind === 'ok' ? '' : kind}`;
  clearTimeout(flash.t); flash.t = setTimeout(() => f.classList.add('hide'), 6000);
}
const money = (n) => (n == null || n === '' ? '' : `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const personName = (email) => { if (!email) return ''; const p = META.people.find((x) => x.email === email); return p && p.name ? p.name : email; };
const entity = (key) => META.entities.find((e) => e.key === key);
const labelOf = (ent, r) => { const f = ent.fields.find((x) => x.type === 'text' && x.required) || ent.fields[0]; return `${ent.key === 'accounts' && r.data.number ? `${r.data.number} ` : ''}${r.data[f.key] || ''}`; };
async function rows(key, fresh) { if (fresh || !cache[key]) cache[key] = (await api(`/records/${key}`)).rows; return cache[key]; }
const statusPill = (s) => `<span class="pill ${s === 'Signed' ? 'ok' : s === 'Sent' ? 'warn' : s === 'Declined' ? 'bad' : ''}">${esc(s || 'Draft')}</span>`;

function show(f, r, refs) {
  const v = r.data[f.key];
  switch (f.type) {
    case 'money': return money(v);
    case 'bool': return v ? 'Yes' : '';
    case 'person': return esc(personName(v));
    case 'ref': return esc(refs[f.key] ? refs[f.key].get(v) || '' : '');
    case 'longtext': return esc(String(v || '').slice(0, 90)) + (String(v || '').length > 90 ? '…' : '');
    default: return esc(v == null ? '' : v);
  }
}
async function refMaps(ent) {
  const out = {};
  for (const f of ent.fields.filter((x) => x.type === 'ref')) out[f.key] = new Map((await rows(f.ref)).map((x) => [x.id, labelOf(entity(f.ref), x)]));
  return out;
}

// ---------------------------------------------------------------- overview
async function overview(view) {
  const s = await api('/summary');
  const intro = `<div class="panel" style="margin-bottom:18px"><h3>Getting started</h3>
    <p class="small muted" style="margin:0">${esc(s.empty || 'Everyone your administrator added to this app sees the same records for your organization.')}
    ${META.me.role === 'admin' ? ` To choose who can use ${esc(META.name)}, open <a href="${esc(META.portal)}/app.html#people" target="_top">People in Power Firm</a>.` : ''}</p></div>`;
  view.innerHTML = `${s.empty || META.me.role === 'admin' ? intro : ''}
    <div class="stats">${s.cards.map((c) => `<div class="stat"><b>${esc(c.value)}</b><span>${esc(c.label)}</span></div>`).join('')}</div>
    ${s.tables.map((t) => `<div class="panel" style="margin-bottom:16px"><h3>${esc(t.title)}</h3>${t.rows.length ? `<div class="table-scroll"><table><thead><tr>${t.cols.map((c, i) => `<th class="${(t.num || []).includes(i) ? 'num' : ''}">${esc(c)}</th>`).join('')}</tr></thead>
      <tbody>${t.rows.map((r) => `<tr>${r.map((c, i) => `<td class="${(t.num || []).includes(i) ? 'num' : ''}">${esc((t.person || []).includes(i) ? personName(c) : c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="small muted" style="margin:0">Nothing here yet.</p>'}</div>`).join('')}`;
}

// ---------------------------------------------------------------- a list
function input(f, val) {
  const id = `f-${f.key}`; const name = esc(f.label) + (f.required ? '' : ' <span class="muted">(optional)</span>');
  const v = val == null ? '' : val;
  if (f.type === 'bool') return `<label class="check" style="margin-top:28px"><input type="checkbox" id="${id}" ${v ? 'checked' : ''}> <span>${esc(f.label)}</span></label>`;
  let el;
  if (f.type === 'longtext') el = `<textarea id="${id}" rows="3">${esc(v)}</textarea>`;
  else if (f.type === 'select') el = `<select id="${id}">${f.required ? '' : '<option value=""></option>'}${f.options.map((o) => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  else if (f.type === 'person') el = `<select id="${id}"><option value=""></option>${META.people.map((p) => `<option value="${esc(p.email)}" ${p.email === v ? 'selected' : ''}>${esc(p.name ? `${p.name} (${p.email})` : p.email)}</option>`).join('')}${v && !META.people.some((p) => p.email === v) ? `<option value="${esc(v)}" selected>${esc(v)}</option>` : ''}</select>`;
  else if (f.type === 'ref') el = `<select id="${id}"><option value=""></option>${(cache[f.ref] || []).slice().sort((a, b) => labelOf(entity(f.ref), a).localeCompare(labelOf(entity(f.ref), b))).map((r) => `<option value="${r.id}" ${r.id === v ? 'selected' : ''}>${esc(labelOf(entity(f.ref), r))}</option>`).join('')}</select>`;
  else {
    const type = { email: 'email', phone: 'tel', number: 'number', money: 'number', date: 'date' }[f.type] || 'text';
    const extra = f.type === 'money' ? 'step="0.01"' : f.type === 'number' ? `step="${f.step || 'any'}" ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''}` : '';
    el = `<input id="${id}" type="${type}" ${extra} value="${esc(v)}">`;
  }
  return `<div class="field ${f.type === 'longtext' ? 'wide' : ''}"><label for="${id}">${name}</label>${el}</div>`;
}
function readForm(ent) {
  const out = {};
  for (const f of ent.fields) { const el = $(`#f-${f.key}`); if (el) out[f.key] = f.type === 'bool' ? el.checked : el.value; }
  return out;
}
const defaults = (f) => (f.default === 'me' ? META.me.email : f.default === 'today' ? new Date().toISOString().slice(0, 10) : f.default === 'lastYear' ? new Date().getFullYear() - 1 : f.default);

async function listView(view, ent, opts = {}) {
  for (const f of ent.fields.filter((x) => x.type === 'ref')) await rows(f.ref);
  const all = await rows(ent.key, true);
  const refs = await refMaps(ent);
  const cols = ent.fields.filter((f) => f.list);
  const sysCols = ent.system || [];
  const q = (opts.q || '').toLowerCase();
  const text = (r) => `${ent.fields.map((f) => (f.type === 'ref' ? refs[f.key].get(r.data[f.key]) || '' : f.type === 'person' ? `${personName(r.data[f.key])} ${r.data[f.key] || ''}` : String(r.data[f.key] == null ? '' : r.data[f.key]))).join(' ')} ${Object.values(r.sys || {}).join(' ')}`.toLowerCase();
  const shown = q ? all.filter((r) => text(r).includes(q)) : all;
  view.innerHTML = `<div class="toolbar">
      ${META.canWrite ? `<button type="button" id="add">Add ${esc(ent.one)}</button>` : ''}
      <input type="search" id="q" placeholder="Search ${esc(ent.label.toLowerCase())}" value="${esc(opts.q || '')}" aria-label="Search">
      <a class="btn secondary" href="${BASE}/export/${ent.key}">Export to Excel (CSV)</a>
      <span class="small muted">${shown.length} of ${all.length}</span></div>
    <div id="form-area"></div>
    <div class="panel table-scroll">${shown.length ? `<table><thead><tr>${cols.map((f) => `<th class="${['money', 'number'].includes(f.type) ? 'num' : ''}">${esc(f.short || f.label)}</th>`).join('')}${sysCols.map((f) => `<th>${esc(f.label)}</th>`).join('')}</tr></thead>
      <tbody>${shown.map((r) => `<tr class="clickable" data-id="${r.id}" tabindex="0">${cols.map((f) => `<td class="${['money', 'number'].includes(f.type) ? 'num' : ''}">${show(f, r, refs)}</td>`).join('')}
        ${sysCols.map((f) => `<td>${f.key === 'status' ? statusPill(r.sys.status) : esc(f.key === 'signedAt' ? String(r.sys.signedAt || '').slice(0, 10) : r.sys[f.key] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table>`
      : `<p class="muted" style="margin:0">${all.length ? 'Nothing matches your search.' : `No ${esc(ent.label.toLowerCase())} yet.${META.canWrite ? ` Click “Add ${esc(ent.one)}” to start.` : ''}`}</p>`}</div>`;
  const qEl = $('#q');
  qEl.addEventListener('input', () => { clearTimeout(qEl.t); qEl.t = setTimeout(async () => { await listView(view, ent, { q: qEl.value }); const n = $('#q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); });
  if ($('#add')) $('#add').onclick = () => openForm(view, ent, null);
  view.querySelectorAll('tr.clickable').forEach((tr) => {
    const open = () => openForm(view, ent, all.find((r) => r.id === Number(tr.dataset.id)));
    tr.addEventListener('click', open); tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
  });
  if (opts.openId) { const r = all.find((x) => x.id === opts.openId); if (r) openForm(view, ent, r); }
}

function openForm(view, ent, rec) {
  const area = $('#form-area');
  const editable = META.canWrite && !(ent.sign && rec && rec.sys.status !== 'Draft');
  const vals = (f) => (rec ? rec.data[f.key] : defaults(f));
  area.innerHTML = `<form class="panel" id="rec-form" style="margin-bottom:16px" novalidate>
      <div class="spread"><h3 style="margin:0">${rec ? esc(labelOf(ent, rec)) || `Edit ${esc(ent.one)}` : `New ${esc(ent.one)}`}</h3>
        ${rec ? `<span class="small muted">Last changed by ${esc(personName(rec.updatedBy))} on ${esc(new Date(rec.updatedAt).toLocaleString())}</span>` : ''}</div>
      ${ent.sign && rec ? signPanel(rec) : ''}
      <fieldset ${editable ? '' : 'disabled'} style="border:0;padding:0;margin:12px 0 0"><div class="form-grid">${ent.fields.map((f) => input(f, vals(f))).join('')}</div></fieldset>
      <div class="row" style="margin-top:6px">
        ${editable ? `<button type="submit">${rec ? 'Save changes' : `Add ${esc(ent.one)}`}</button>` : ''}
        <button type="button" class="secondary" id="close">Close</button>
        ${rec && META.canWrite ? '<button type="button" class="danger" id="del">Delete</button>' : ''}
        ${rec ? '<button type="button" class="link" id="hist">History</button>' : ''}
      </div><div id="hist-area"></div>${rec ? '<div id="files-area"></div>' : ''}</form>`;
  area.scrollIntoView({ block: 'start', behavior: 'smooth' });
  const form = $('#rec-form');
  $('#close').onclick = () => { area.innerHTML = ''; };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('button[type=submit]', form); btn.disabled = true;
    try {
      if (rec) await api(`/records/${ent.key}/${rec.id}`, 'PUT', readForm(ent));
      else { const r = await api(`/records/${ent.key}`, 'POST', readForm(ent)); if (ent.sign) { flash(`${ent.one[0].toUpperCase()}${ent.one.slice(1)} added. Now attach the PDF.`); await listView(view, ent, { openId: r.id }); return; } }
      flash(rec ? 'Saved.' : `${ent.one[0].toUpperCase()}${ent.one.slice(1)} added.`);
      await listView(view, ent, { q: $('#q') ? $('#q').value : '' });
    } catch (err) { flash(err.message, 'bad'); btn.disabled = false; }
  };
  if ($('#del')) $('#del').onclick = async () => {
    if (!confirm(`Delete this ${ent.one}? This can't be undone here.`)) return;
    try { await api(`/records/${ent.key}/${rec.id}`, 'DELETE'); flash('Deleted.'); await listView(view, ent); } catch (err) { flash(err.message, 'bad'); }
  };
  if ($('#hist')) $('#hist').onclick = async () => {
    const h = (await api(`/history/${ent.key}/${rec.id}`)).history;
    $('#hist-area').innerHTML = `<table class="small" style="margin-top:12px"><tbody>${h.map((x) => `<tr><td>${esc(new Date(x.At).toLocaleString())}</td><td>${esc(personName(x.Who))}</td><td>${esc(x.Action)}${x.Detail ? `: ${esc(x.Detail)}` : ''}</td></tr>`).join('')}</tbody></table>`;
  };
  if (ent.sign && rec) wireSign(view, ent, rec);
  if (rec) filesPanel(ent, rec).catch((err) => { $('#files-area').innerHTML = `<div class="notice bad">${esc(err.message)}</div>`; });
}

// ---------------------------------------------------------------- attached files
const size = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`);
async function filesPanel(ent, rec) {
  const area = $('#files-area'); if (!area) return;
  const { files } = await api(`/files/${ent.key}/${rec.id}`);
  const href = (f) => `${BASE}/files/${ent.key}/${rec.id}/${f.id}`;
  area.innerHTML = `<div class="files"><div class="spread"><h4 style="margin:0">Files</h4>
      ${META.canWrite ? `<label class="btn secondary small-btn" style="margin:0">Attach files<input type="file" id="file-in" multiple accept="${META.files.types.map((t) => `.${t}`).join(',')}" class="hide"></label>` : ''}</div>
    ${files.length ? `<ul class="file-list">${files.map((f) => `<li><a href="${href(f)}" download>${esc(f.name)}</a> <span class="small muted">${size(f.size)} · ${esc(personName(f.by))} · ${esc(new Date(f.at).toLocaleDateString())}</span>
      ${META.canWrite ? `<button type="button" class="link" data-del="${f.id}">Remove</button>` : ''}</li>`).join('')}</ul>` : '<p class="small muted" style="margin:6px 0 0">No files attached.</p>'}
    ${META.canWrite ? `<p class="small muted" style="margin:6px 0 0">Up to ${META.files.maxMb} MB each. Stored files count toward your organization's file storage, charged from prepaid credits.</p>` : ''}</div>`;
  const inp = $('#file-in');
  if (inp) inp.onchange = async () => {
    for (const f of inp.files) {
      if (f.size > META.files.maxMb * 1048576) { flash(`${f.name} is too large (${META.files.maxMb} MB at most).`, 'bad'); continue; }
      try { await api(`/files/${ent.key}/${rec.id}?name=${encodeURIComponent(f.name)}`, 'POST', undefined, f); flash(`${f.name} attached.`); } catch (err) { flash(`${f.name}: ${err.message}`, 'bad'); }
    }
    filesPanel(ent, rec);
  };
  area.querySelectorAll('[data-del]').forEach((b) => { b.onclick = async () => {
    if (!confirm('Remove this file? It is erased after 30 days.')) return;
    try { await api(`/files/${ent.key}/${rec.id}/${b.dataset.del}`, 'DELETE'); flash('File removed.'); filesPanel(ent, rec); } catch (err) { flash(err.message, 'bad'); }
  }; });
}

// ---------------------------------------------------------------- AI assistant
async function assistant(view) {
  view.innerHTML = `<div class="panel"><h3>Ask the assistant</h3>
    <p class="small muted">Ask about your ${esc(META.name)} records: find things, add up figures, see what needs attention, or draft a note. Answers come from Claude (Anthropic), can be wrong, and should be checked. Each question uses AI, charged to your organization's prepaid credits by the tokens used.</p>
    <div class="notice warn small">Don't type or include health information (PHI), Social Security numbers or other sensitive identifiers.${KIND === 'tax' ? ' The assistant does not give tax advice; a qualified preparer must review anything about tax law (Circular 230).' : ''}</div>
    <form id="ai-form" novalidate>
      <div class="field wide"><label for="ai-q">Your question</label><textarea id="ai-q" rows="3" maxlength="4000" placeholder="For example: What is due in the next two weeks?"></textarea></div>
      <div class="row"><label for="ai-ent" class="small">Include records from</label>
        <select id="ai-ent"><option value="">No records</option>${META.entities.map((e) => `<option value="${esc(e.key)}">${esc(e.label)}</option>`).join('')}</select>
        <button type="submit" id="ai-go">Ask</button></div>
    </form><div id="ai-out" aria-live="polite"></div></div>`;
  $('#ai-form').onsubmit = async (e) => {
    e.preventDefault();
    const q = $('#ai-q').value.trim(); if (!q) { flash('Type a question.', 'bad'); return; }
    const btn = $('#ai-go'); btn.disabled = true; $('#ai-out').innerHTML = '<p class="muted">Thinking…</p>';
    try {
      const r = await api('/ai', 'POST', { question: q, entity: $('#ai-ent').value || undefined });
      $('#ai-out').innerHTML = `<div class="ai-answer">${esc(r.answer)}</div><p class="small muted">${r.tokens.toLocaleString()} tokens used</p>`;
    } catch (err) { $('#ai-out').innerHTML = `<div class="notice bad">${esc(err.message)}</div>`; }
    btn.disabled = false;
  };
}

// ---------------------------------------------------------------- Power Sign
function signPanel(rec) {
  const s = rec.sys; const st = s.status || 'Draft';
  return `<div class="notice ${st === 'Signed' ? '' : st === 'Declined' ? 'bad' : 'warn'}" style="margin-top:12px">
    <div class="spread"><div>Status: ${statusPill(st)} ${st === 'Signed' ? `signed by ${esc(s.signedName)} on ${esc(new Date(s.signedAt).toLocaleString())}` : st === 'Sent' ? `sent ${esc(new Date(s.sentAt).toLocaleString())}` : st === 'Declined' ? `declined${s.declineReason ? `: ${esc(s.declineReason)}` : ''}` : 'draft'}</div>
    <div class="row">
      ${s.fileName ? `<a class="btn secondary" href="${BASE}/requests/${rec.id}/file" target="_blank" rel="noopener">Open ${esc(s.fileName)}</a>` : ''}
      ${st === 'Draft' && META.canWrite ? `<label class="btn secondary" style="margin:0">${s.fileName ? 'Replace PDF' : 'Attach PDF'}<input type="file" id="pdf" accept="application/pdf" class="hide"></label>` : ''}
      ${['Draft', 'Sent'].includes(st) && META.canWrite && s.fileName ? `<button type="button" id="send">${st === 'Sent' ? 'Get a new signing link' : 'Send for signature'}</button>` : ''}
      ${st === 'Sent' && META.canWrite ? '<button type="button" class="secondary" id="cancel">Cancel request</button>' : ''}
      ${['Signed', 'Declined', 'Sent'].includes(st) ? `<a class="btn secondary" href="${BASE}/requests/${rec.id}/certificate" target="_blank" rel="noopener">Certificate</a>` : ''}
    </div></div><div id="link-area"></div></div>`;
}
function wireSign(view, ent, rec) {
  const pdf = $('#pdf');
  if (pdf) pdf.onchange = async () => {
    const f = pdf.files[0]; if (!f) return;
    if (f.size > 15 * 1024 * 1024) { flash('That file is too large (15 MB at most).', 'bad'); return; }
    try { await api(`/requests/${rec.id}/file?name=${encodeURIComponent(f.name)}`, 'PUT', undefined, f); flash('PDF attached.'); await listView(view, ent, { openId: rec.id }); } catch (err) { flash(err.message, 'bad'); }
  };
  if ($('#send')) $('#send').onclick = async () => {
    try {
      const r = await api(`/requests/${rec.id}/send`, 'POST', {});
      await listView(view, ent, { openId: rec.id });
      $('#link-area').innerHTML = `<p style="margin:10px 0 6px"><strong>Signing link for ${esc(rec.data.signerName)}</strong> (works for 30 days, until signed). Email it to ${esc(rec.data.signerEmail)}; it is shown only now.</p>
        <div class="linkbox"><input id="sign-link" readonly value="${esc(r.link)}"><button type="button" id="copy">Copy</button>
        <a class="btn secondary" href="mailto:${esc(encodeURIComponent(rec.data.signerEmail))}?subject=${encodeURIComponent(`Please sign: ${rec.data.title}`)}&body=${encodeURIComponent(`${rec.data.message ? `${rec.data.message}\n\n` : ''}Please review and sign here:\n${r.link}`)}">Email it</a></div>`;
      $('#copy').onclick = async () => { await navigator.clipboard.writeText(r.link).catch(() => $('#sign-link').select()); flash('Link copied.'); };
    } catch (err) { flash(err.message, 'bad'); }
  };
  if ($('#cancel')) $('#cancel').onclick = async () => {
    if (!confirm('Cancel this request? The signing link stops working and the request goes back to draft.')) return;
    try { await api(`/requests/${rec.id}/cancel`, 'POST', {}); flash('Cancelled.'); await listView(view, ent, { openId: rec.id }); } catch (err) { flash(err.message, 'bad'); }
  };
}

// ---------------------------------------------------------------- activity log (administrators)
async function activity(view) {
  const { activity: a } = await api('/activity');
  view.innerHTML = `<div class="panel table-scroll"><h3>Activity</h3><p class="small muted">Sign-ins, changes, exports and documents opened in ${esc(META.name)} for your organization (the latest 300). Kept for 7 years.</p>
    <table><thead><tr><th>When</th><th>Who</th><th>What</th><th>Details</th></tr></thead><tbody>
    ${a.map((h) => `<tr><td>${esc(new Date(h.At).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }))}</td><td>${esc(personName(h.Who))}</td><td>${esc(h.Action)}${h.RecordId ? ` <span class="small muted">#${esc(h.RecordId)}</span>` : ''}</td><td class="small">${esc(h.Detail || '')}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Nothing yet.</td></tr>'}</tbody></table></div>`;
}

// Signs the person out after the set minutes without activity (one-minute warning); activity keeps the session alive.
function idleWatch(minutes) {
  let last = Date.now(); let pinged = Date.now(); let warned = false;
  const act = () => { last = Date.now(); if (warned) { warned = false; $('#flash').classList.add('hide'); } };
  ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'focus'].forEach((t) => window.addEventListener(t, act, { passive: true }));
  setInterval(() => {
    const idle = Date.now() - last;
    if (idle >= minutes * 60000) { api('/signout', 'POST', {}).catch(() => {}).finally(() => { location.href = `${META.portal}/signin.html?idle=1`; }); return; }
    if (idle >= (minutes - 1) * 60000 && !warned) { warned = true; flash('You will be signed out in a minute because of inactivity. Move the mouse or press a key to stay signed in.', 'warn'); }
    if (last > pinged && Date.now() - pinged > 4 * 60000) { pinged = Date.now(); fetch(`${BASE}/ping`).catch(() => {}); }
  }, 15000);
}

// ---------------------------------------------------------------- start
async function draw() {
  document.querySelectorAll('#tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  const view = $('#view'); view.innerHTML = '<p class="muted">Loading…</p>';
  try { if (tab === 'overview') await overview(view); else if (tab === 'activity') await activity(view); else if (tab === 'assistant') await assistant(view); else await listView(view, entity(tab)); } catch (e) { view.innerHTML = `<div class="notice bad">${esc(e.message)}</div>`; }
}
document.addEventListener('DOMContentLoaded', async () => {
  try { META = await api('/meta'); } catch (e) { $('#app-name').textContent = 'Power Firm'; $('#view').innerHTML = `<div class="notice bad">${esc(e.message)}</div>`; return; }
  document.title = `${META.name} · Power Firm`;
  $('#app-name').textContent = META.name; $('#app-tagline').textContent = META.tagline;
  if (['books', 'tax', 'time', 'sign', 'manage', 'crm', 'sales'].includes(KIND)) { // the app's full logo (icon and name)
    $('#app-icon').remove();
    $('#app-name').innerHTML = `<img class="app-logo" src="/assets/app-logos/${KIND}.png" alt="${esc(META.name)}" style="height:48px">`;
    $('#app-name').classList.add('app-logo-title');
  } else $('#app-icon').src = `/assets/app-icons/${KIND}.svg`;
  $('#acct-name').textContent = META.me.account.name;
  $('#who').textContent = `${META.me.name || META.me.email}${META.canWrite ? '' : ' · view only'}`;
  $('#home-link').href = `${META.portal}/app.html`; $('#dash-link').href = `${META.portal}/app.html#apps`;
  const tabs = [['overview', 'Overview'], ...META.entities.map((e) => [e.key, e.label]), ...(META.ai && META.canWrite ? [['assistant', 'Assistant']] : []), ...(META.me.role === 'admin' ? [['activity', 'Activity']] : [])];
  idleWatch(META.idleMinutes || 15);
  $('#tabs').innerHTML = tabs.map(([k, l]) => `<button type="button" role="tab" data-tab="${k}">${esc(l)}</button>`).join('');
  $('#tabs').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; history.replaceState(null, '', `#${tab}`); draw(); } };
  const h = location.hash.slice(1); if (tabs.some(([k]) => k === h)) tab = h;
  draw();
});
