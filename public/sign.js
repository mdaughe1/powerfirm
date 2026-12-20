'use strict';
// The signer's page: shows the PDF, then signs or declines with the private link's token.
const $ = (s) => document.querySelector(s);
const base = location.pathname.replace(/\/$/, '');
const msg = (text, kind = 'bad') => { const m = $('#msg'); m.textContent = text; m.className = `notice ${kind === 'ok' ? '' : kind}`; };
async function post(p, body) {
  const r = await fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-pf': '1' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
  return j;
}
function finished(info) {
  $('#sign-form').classList.add('hide'); $('#decline-form').classList.add('hide');
  const d = $('#done'); d.classList.remove('hide');
  d.innerHTML = info.status === 'Signed'
    ? `<h2 style="font-size:1.2rem">Signed</h2><p>Thank you. This document was signed${info.signedName ? ` by ${info.signedName.replace(/[<>&]/g, '')}` : ''}${info.signedAt ? ` on ${new Date(info.signedAt).toLocaleString()}` : ''}.</p><p><a class="btn secondary" href="${base}/certificate" target="_blank" rel="noopener">View the signature certificate</a></p><p class="small muted">Keep this page's address if you want to see the certificate again (for 30 days from when it was sent).</p>`
    : '<h2 style="font-size:1.2rem">Declined</h2><p>You declined to sign. The sender will see this in Power Sign.</p>';
}
document.addEventListener('DOMContentLoaded', async () => {
  let info;
  try {
    const r = await fetch(`${base}/info`); info = await r.json();
    if (!r.ok) throw new Error(info.error || 'This link doesn\'t work.');
  } catch (e) { msg(e.message); return; }
  $('#doc').classList.remove('hide');
  $('#title').textContent = info.title;
  $('#from').textContent = `From ${[info.from, info.company].filter(Boolean).join(', ')}, for ${info.signerName}`;
  if (info.message) { $('#message').textContent = info.message; $('#message-box').classList.remove('hide'); }
  $('#open').href = `${base}/file`; $('#pdf').src = `${base}/file`;
  $('#name').value = info.signerName || '';
  if (info.status !== 'Sent') { finished(info); return; }
  $('#sign-form').onsubmit = async (e) => {
    e.preventDefault();
    if ($('#name').value.trim().length < 2) return msg('Type your full name to sign.');
    if (!$('#agree').checked) return msg('Tick the box to agree to sign electronically.');
    $('#sign-btn').disabled = true;
    try {
      await post('/sign', { name: $('#name').value, agree: true });
      const r = await fetch(`${base}/info`); finished(await r.json()); msg('Signed. Thank you.', 'ok');
    } catch (err) { msg(err.message); $('#sign-btn').disabled = false; }
  };
  $('#decline').onclick = () => { $('#sign-form').classList.add('hide'); $('#decline-form').classList.remove('hide'); };
  $('#back').onclick = () => { $('#decline-form').classList.add('hide'); $('#sign-form').classList.remove('hide'); };
  $('#decline-form').onsubmit = async (e) => {
    e.preventDefault();
    try { await post('/decline', { reason: $('#reason').value }); finished({ status: 'Declined' }); msg('You declined to sign.', 'warn'); } catch (err) { msg(err.message); }
  };
});
