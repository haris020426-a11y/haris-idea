// Team report research: laporan yang dihantar oleh staff AI, atau ditulis sendiri.
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const URLS = /(https?:\/\/[^\s<>"'`|]+[^\s<>"'`|.,;:!?)\]])/g;
// Teks dalam satu baris: semuanya di-escape dulu. Hanya pautan http dan **tebal** dikenali.
const inline = (s) => s.split(URLS).map((x, i) => (i % 2 ? `<a href="${esc(web(x))}" target="_blank" rel="noopener noreferrer nofollow">${esc(x.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60))} ↗</a>` : esc(x).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>'))).join('');
const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((x) => x.trim());
const BAR = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/;

// Markdown ringkas: tajuk, senarai, jadual dan perenggan. Tiada HTML daripada laporan yang dijalankan.
export function format(text) {
  const lines = String(text ?? '').split('\n'); const out = [];
  const take = (re) => { const got = []; while (lines.length && re.test(lines[0])) got.push(lines.shift().replace(re, '')); return got; };
  while (lines.length) {
    const l = lines[0]; const h = /^#{1,6}\s+(.*)$/.exec(l);
    if (!l.trim() || /^\s*(-{3,}|\*{3,})\s*$/.test(l)) lines.shift();
    else if (h) { out.push(`<h4>${inline(h[1])}</h4>`); lines.shift(); }
    else if (/^\s*[-*•]\s+/.test(l)) out.push(`<ul>${take(/^\s*[-*•]\s+/).map((x) => `<li>${inline(x)}</li>`).join('')}</ul>`);
    else if (/^\s*\d+[.)]\s+/.test(l)) out.push(`<ol>${take(/^\s*\d+[.)]\s+/).map((x) => `<li>${inline(x)}</li>`).join('')}</ol>`);
    else if (l.includes('|') && BAR.test(lines[1] || '')) {
      const top = cells(lines.shift()); lines.shift(); const rows = []; while (lines.length && lines[0].includes('|')) rows.push(cells(lines.shift()));
      out.push(`<div class="scroll" tabindex="0" role="region" aria-label="Table"><table><thead><tr>${top.map((x) => `<th>${inline(x)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${top.map((_, i) => `<td>${inline(r[i] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
    } else { const p = []; do p.push(lines.shift()); while (lines.length && lines[0].trim() && !/^(#{1,6}\s|\s*[-*•]\s|\s*\d+[.)]\s)/.test(lines[0]) && !(lines[0].includes('|') && BAR.test(lines[1] || ''))); out.push(`<p>${p.map(inline).join('<br>')}</p>`); }
  }
  return out.join('');
}

export const instructions = (url, topics) => `You are on the research team for an eBay seller in Malaysia who sells to US buyers on ebay.com in US$.
When you finish a piece of research, send it to the Price Compare app as one report.

Send: POST ${url}
Headers:
  Authorization: Bearer YOUR_TEAM_KEY
  Content-Type: application/json
JSON body:
  title   short, says the main finding (up to 200 characters)
  by      your name or role, for example "Product researcher"
  topic   one of: ${Object.keys(topics).join(', ')}
  body    the report in plain text or simple Markdown (up to 30,000 characters)
  links   list of the web pages you used

Find what sells: GET ${url.replace(/reports$/, 'best-sellers')}?q=batik with the same Authorization header.
- It lists new items located in Malaysia on ebay.com. Use category=ID instead of q for a whole category. Without q or category, it lists the categories.
- soldTotal is eBay's estimate since the listing was created. lastCheck and firstCheck show units sold since earlier checks, and are empty the first time.
- You get 12 searches a day.

How to write it:
- Start with what the seller should do and why, then the details.
- Give prices with their currency and the date you checked them. Say so when something is a guess.
- Never include passwords, keys or buyers' personal details.
- One report for each subject. The seller reads it and makes every decision.

A reply with "ok": true means the report arrived. If you get an error, read its message, fix that and send again.`;

import { bones, web } from './ui.js';
export function createReports({ $, head, api, run, refresh, toast, confirmBox, getState }) {
  const main = $('#main'); const dialog = $('#dialog');
  let rows = null; let open = null; let topic = ''; let fresh = null; // kunci baru, ditunjuk sekali
  const when = (s) => new Date(s).toLocaleString('en-GB', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const address = () => `${location.origin}/api/team/reports`;
  const load = async () => { rows = (await api('GET', '/reports')).rows; };

  function report(r, topics) {
    return `<li><details data-report="${r.id}" ${open === r.id ? 'open' : ''}><summary><span class="r-top"><strong>${esc(r.title)}</strong>${r.read ? '' : '<span class="tag late">New</span>'}</span><small>${esc(r.by)} · ${esc(topics[r.topic] || 'Other')} · ${when(r.at)}</small></summary>
      <div class="r-body">${format(r.body)}${r.links.length ? `<h4>Sources</h4><ul>${r.links.map((x) => `<li>${inline(x)}</li>`).join('')}</ul>` : ''}</div>
      <div class="actions"><button data-r-copy="${r.id}">Copy text</button>${r.read ? `<button data-r-new="${r.id}">Mark as new</button>` : ''}<button class="danger" data-r-del="${r.id}">Delete</button></div></details></li>`;
  }
  function team(t) {
    const row = (label, value) => `<div class="line"><span><small>${label}</small><code>${esc(value)}</code></span><button type="button" data-clip="${esc(value)}">Copy</button></div>`;
    return `<section id="team"><h3>Connect your AI staff</h3><p class="mute">A team key lets AI staff send reports to this page. It can only add reports and look up best sellers from Malaysia on eBay. It can't read your records, change products or publish.</p>
      ${fresh ? `<p class="note">Copy this key now. It won't be shown again. Give it only to your AI staff.</p>${row('Team key', fresh)}` : ''}
      ${t.key ? `<p>Key created ${when(t.key.at)}. ${t.key.used ? `Last report arrived ${when(t.key.used)}.` : 'No report has arrived with it yet.'}</p>${row('Send reports to', address())}` : ''}
      <div class="actions">${t.key ? '<button data-r-how>Copy instructions for AI</button><button data-r-key="again">Replace key</button><button class="danger" data-r-off>Turn off key</button>' : '<button class="primary" data-r-key="first">Create team key</button>'}</div></section>`;
  }
  const tally = () => { const n = rows.filter((r) => !r.read).length; return `${n ? `${n} new · ` : ''}${rows.length} in total`; };
  function draw() {
    const t = getState().reports; head('Team report research', '<button class="primary" data-r-add>Add report</button>');
    if (!rows) { main.innerHTML = bones(4); return; }
    const used = Object.keys(t.topics).filter((k) => rows.some((r) => r.topic === k)); if (topic && !used.includes(topic)) topic = '';
    const show = rows.filter((r) => !topic || r.topic === topic);
    main.innerHTML = `<p class="mute">Research from your AI staff. It's advice only: check the facts before you buy stock or change a price.</p>
      <section><div class="bar"><h3>Reports</h3><span class="mute" id="r-count">${tally()}</span></div>
      ${used.length > 1 ? `<div class="chips" role="group" aria-label="Show topic">${[['', 'All'], ...used.map((k) => [k, t.topics[k]])].map(([k, n]) => `<button data-r-topic="${k}" aria-pressed="${k === topic}">${esc(n)}</button>`).join('')}</div>` : ''}
      ${show.length ? `<ul class="reports">${show.map((r) => report(r, t.topics)).join('')}</ul>` : '<p class="mute">No reports yet. Connect your AI staff below, or press Add report to write one yourself.</p>'}</section>${team(t)}`;
  }
  function view() { draw(); run(async () => { await load(); if ($('#title').textContent === 'Team report research') draw(); }); }

  function form() {
    const t = getState().reports; dialog.className = 'wide-dialog';
    dialog.innerHTML = `<h2>Add report</h2><form id="r-form" class="stack"><label>Title<input name="title" maxlength="200" required></label><div class="grid"><label>From<input name="by" maxlength="60" placeholder="You"></label><label>Topic<select name="topic">${Object.entries(t.topics).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select></label></div><label>Report<textarea name="body" rows="10" maxlength="30000" required></textarea></label><label>Links, one on each line<textarea name="links" rows="2"></textarea></label><div class="actions"><button class="primary">Save report</button><button type="button" id="no">Cancel</button></div></form>`;
    $('#no').onclick = () => dialog.close();
    $('#r-form').onsubmit = (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)); run(async () => { open = (await api('POST', '/reports', { ...v, links: v.links.split(/\s+/).filter(Boolean) })).id; topic = ''; dialog.close(); await refresh(); toast('Report saved.'); }, e.submitter); };
    dialog.showModal();
  }
  const copy = async (text, msg) => { try { await navigator.clipboard.writeText(text); } catch { throw new Error('Couldn\'t copy. Select the text and copy it yourself.'); } toast(msg); };
  const makeKey = async () => { fresh = (await api('POST', '/team/key')).key; };

  // Buka laporan = dah dibaca.
  main.addEventListener('toggle', (e) => {
    const id = e.target.dataset?.report; if (!id) return;
    if (!e.target.open) { if (open === id) open = null; return; }
    open = id; const r = rows?.find((x) => x.id === id); if (!r || r.read) return;
    r.read = true; e.target.querySelector('.tag')?.remove(); if ($('#r-count')) $('#r-count').textContent = tally(); run(async () => { await api('PATCH', `/reports/${id}`, { read: true }); getState().reports.unread = rows.filter((x) => !x.read).length; });
  }, true);

  function click(b) {
    const d = b.dataset;
    if ('rAdd' in d) form();
    else if ('rTopic' in d) { topic = d.rTopic; draw(); main.querySelector(`[data-r-topic="${topic}"]`)?.focus(); }
    else if (d.rCopy) { const r = rows.find((x) => x.id === d.rCopy); run(() => copy([r.title, r.body, ...r.links].join('\n\n'), 'Report copied.')); }
    else if (d.rNew) run(async () => { open = null; await api('PATCH', `/reports/${d.rNew}`, { read: false }); await refresh(); }, b);
    else if (d.rDel) confirmBox('Delete this report?', `"${rows.find((x) => x.id === d.rDel).title}" will be deleted. This can't be undone.`, 'Delete report', () => api('DELETE', `/reports/${d.rDel}`));
    else if (d.rKey === 'first') run(async () => { await makeKey(); await refresh(); $('#team').scrollIntoView({ block: 'center' }); }, b);
    else if (d.rKey) confirmBox('Replace the team key?', 'The old key stops working straight away. You\'ll need to give your AI staff the new one.', 'Replace key', makeKey);
    else if ('rOff' in d) confirmBox('Turn off the team key?', 'AI staff can\'t send reports until you create a new key. Reports you already have stay here.', 'Turn off key', async () => { await api('DELETE', '/team/key'); fresh = null; });
    else if ('rHow' in d) run(() => copy(instructions(address(), getState().reports.topics), 'Instructions copied. Add the team key where it says YOUR_TEAM_KEY.'));
    else return false;
    return true;
  }
  return { views: { laporan: view }, click, leave() { fresh = null; } };
}
