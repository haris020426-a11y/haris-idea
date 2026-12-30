// Resit perbelanjaan (scan, semak, simpan) dan dokumen bisnes (invois, slip gaji dan lain-lain).
import { preparePhoto } from './photo.js';
import { bones, web } from './ui.js';

const DOC = {
  invoice: { name: 'Invoice', about: 'Ask a customer to pay', to: 'Bill to', pay: 'Record money received' },
  quotation: { name: 'Quotation', about: 'Offer a price before the sale', to: 'Quotation for' },
  receipt: { name: 'Official receipt', about: 'Confirm that a customer paid', to: 'Received from', pay: 'Record money received' },
  delivery: { name: 'Delivery order', about: 'List what was delivered', to: 'Deliver to' },
  voucher: { name: 'Payment voucher', about: 'Show who you paid and why', to: 'Pay to', pay: 'Record money paid' },
  payslip: { name: 'Payslip', about: 'Monthly salary slip for staff', to: 'Employee', pay: 'Record net pay' },
};
const NEXT = { quotation: ['invoice'], invoice: ['receipt', 'delivery'] };
const STAFF = { position: 'Position', ic: 'IC or passport no.', epfNo: 'EPF no.', socsoNo: 'SOCSO no.', taxNo: 'Income tax no.', bank: 'Paid into (bank and account)' };
const EARN = { basic: 'Basic salary', allowance: 'Allowances and commission', overtime: 'Overtime', bonus: 'Bonus' };
const HELD = { epf: 'EPF', socso: 'SOCSO', eis: 'EIS', pcb: 'PCB (income tax)', other: 'Other deductions' };
const EMPLOYER = { epf: 'EPF', socso: 'SOCSO', eis: 'EIS' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const NUM = 'type="number" step="0.01" min="0" inputmode="decimal"';
const PHOTO = 'image/jpeg,image/png,image/webp';

export function createBooks({ $, head, esc, money, api, run, refresh, toast, confirmBox, getState, go, visit }) {
  const main = $('#main'); const dialog = $('#dialog');
  let queue = []; let photo = null; let found = null; // resit yang sedang dibuka
  let year = null; let book = null; let docs = null; let draft = null;
  const picker = document.createElement('input'); picker.type = 'file'; picker.accept = PHOTO; picker.multiple = true; picker.hidden = true; document.body.append(picker);
  const sheet = document.createElement('div'); sheet.id = 'sheet'; document.body.append(sheet);
  picker.onchange = () => { queue = [...picker.files]; picker.value = ''; run(nextPhoto); };

  const nowKL = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'short', timeStyle: 'short' }).format(new Date()).replace(' ', 'T');
  const date = (s) => (s ? `${+s.slice(8, 10)} ${MONTHS[+s.slice(5, 7) - 1].slice(0, 3)} ${s.slice(0, 4)}` : '');
  const month = (s) => `${MONTHS[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}`;
  const lines = (s) => esc(s).replace(/\n/g, '<br>');
  const input = (label, name, value = '', attrs = '', hint = '') => `<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}>${hint ? `<small>${hint}</small>` : ''}</label>`;
  const options = (map, on) => Object.entries(map).map(([k, l]) => `<option value="${k}" ${k === on ? 'selected' : ''}>${esc(l)}</option>`).join('');
  const nav = (on) => `<div class="seg wrap books-nav" role="group" aria-label="Money pages">${[['duit', 'Transactions'], ['resit', 'Receipts'], ['dokumen', 'Documents']].map(([k, l]) => `<button data-tab="${k}" aria-pressed="${k === on}">${l}</button>`).join('')}</div>`;
  const open = (html, cls) => { dialog.className = cls; dialog.innerHTML = html; if (!dialog.open) dialog.showModal(); dialog.scrollTop = 0; };

  /* ---- Resit ---- */
  // Gambar yang tak jadi disimpan dibuang dari server.
  const discard = () => { if (photo) api('POST', '/receipts/discard', { image: photo }).catch(() => {}); photo = null; found = null; queue = []; };
  dialog.addEventListener('close', discard);
  async function nextPhoto() {
    const file = queue.shift(); if (!file) return;
    open('<h2>Scan receipt</h2><p class="reading" role="status">Uploading the photo…</p>', '');
    try {
      const blob = await preparePhoto(file, false, 2400); photo = (await api('POST', '/images', blob)).url;
    } catch (e) { if (queue.length) { toast(e.message); return nextPhoto(); } dialog.close(); throw e; }
    if (!getState().reader.hasKey) return check(null, '');
    await read();
  }
  async function read() {
    const mine = photo;
    open(`<h2>Scan receipt</h2><div class="review scan"><img src="${esc(web(photo))}" alt="Your receipt"><div><p class="reading" role="status">Reading the receipt…</p><p class="mute">This usually takes a few seconds.</p><div class="actions"><button type="button" data-byhand>Fill in myself</button></div></div></div>`, 'wide-dialog');
    let r = null; let bad = '';
    try { r = await api('POST', '/receipts/read', { image: mine }); } catch (e) { bad = e.message; }
    if (photo === mine && dialog.open && !$('#receipt')) check(r, bad);
  }
  function check(r, bad) {
    const s = getState(); found = r; const q = new Set(r?.unclear || []);
    const mark = (k) => (q.has(k) ? 'class="look"' : ''); const see = (k) => (q.has(k) ? ' <em>Check this</em>' : '');
    const f = (label, key, name, value, attrs = '') => `<label ${mark(key)}>${label}${see(key)}<input name="${name}" value="${esc(value ?? '')}" ${attrs}></label>`;
    const note = bad ? `<p class="hint">${esc(bad)}</p>` : !r ? '<p class="hint">Add your Claude API key in Settings and the app fills this in for you. For now, copy the details from the photo.</p>'
      : `<p class="mute">${r.isReceipt ? 'Compare these with the photo before you save.' : 'This photo doesn\'t look like a receipt. Check it before you save.'}</p>`;
    open(`<h2>Check the receipt</h2><div class="review scan"><div><a href="${esc(web(photo))}" target="_blank" rel="noopener"><img src="${esc(web(photo))}" alt="Your receipt. Opens full size"></a>${r?.items.length ? `<details><summary>${r.items.length} item${r.items.length === 1 ? '' : 's'} on the receipt</summary>${r.items.map((i) => `<div class="line"><span>${esc(i.name)}</span><span>${i.amount === null ? '' : money(i.amount)}</span></div>`).join('')}</details>` : ''}</div>
      <form id="receipt">${note}${r?.same ? `<p class="note">You may have saved this already: ${esc(r.same.seller)} ${money(r.same.amountRm)} on ${date(r.same.at)}.</p>` : ''}${r?.foreign ? `<p class="note">The receipt says ${esc(r.foreign)}. ${r.amountRm ? 'It was changed to RM at the rate in Settings.' : 'Enter the amount you paid in RM.'}</p>` : ''}
      <div class="grid two">${f('Seller', 'seller', 'seller', r?.seller, 'required maxlength="120"')}${f('Total paid (RM)', 'total', 'amountRm', r?.amountRm, 'type="number" step="0.01" min="0.01" inputmode="decimal" required')}
      ${f('Date and time', 'date', 'at', r?.at, `type="datetime-local" max="${nowKL()}" required`)}${f('Receipt no.', 'receiptNo', 'no', r?.receiptNo, 'maxlength="60"')}
      ${f('Tax included (RM)', 'tax', 'taxRm', r?.taxRm, NUM)}${f('Seller reg. no. (SSM)', '', 'regNo', r?.regNo, 'maxlength="60"')}
      <label class="wide">What was it for?<select name="category">${options(s.categories, r?.category || 'other')}</select></label>
      <div class="wide grid two" id="goods"><label>Add to stock as<select name="itemId"><option value="">Don't add to stock</option>${s.items.map((i) => `<option value="${i.id}">${esc(i.name)} (${i.stock.onHand} in stock)</option>`).join('')}<option value="new">New product</option></select></label><label id="units">Units bought<input name="qty" type="number" step="1" min="1" value="1"></label><label class="wide" id="fresh">New product name<input name="newName" maxlength="200"></label></div>
      <label class="wide">Note (optional)<input name="note" maxlength="300" placeholder="e.g. business purpose"></label></div>
      <div class="actions"><button class="primary">Save receipt</button><button type="button" data-close>${queue.length ? 'Stop here' : 'Cancel'}</button>${bad ? '<button type="button" data-reread>Read again</button>' : ''}</div>${queue.length ? `<p class="mute">${queue.length} more photo${queue.length === 1 ? '' : 's'} after this one.</p>` : ''}</form></div>`, 'wide-dialog');
    const form = $('#receipt');
    const sync = () => { const goods = form.category.value === 'stock'; $('#goods').hidden = !goods; $('#units').hidden = !form.itemId.value; $('#fresh').hidden = form.itemId.value !== 'new'; form.newName.required = goods && form.itemId.value === 'new'; form.qty.disabled = !goods || !form.itemId.value; };
    form.oninput = sync; sync();
    form.onsubmit = (e) => { e.preventDefault(); run(async () => {
      const v = Object.fromEntries(new FormData(form)); const stock = v.category === 'stock' && v.itemId;
      const body = { type: stock ? 'purchase' : 'expense', amountRm: v.amountRm, at: v.at, note: v.note, category: v.category, receipt: { image: photo, seller: v.seller, regNo: v.regNo, no: v.no, taxRm: v.taxRm, items: found?.items || [] } };
      if (stock) Object.assign(body, { qty: v.qty }, v.itemId === 'new' ? { newName: v.newName } : { itemId: v.itemId });
      const more = queue; await api('POST', '/ledger', body);
      photo = null; found = null; book = null; queue = []; dialog.close(); await refresh(); toast('Receipt saved.'); queue = more; if (queue.length) await nextPhoto();
    }, e.submitter); };
  }

  async function loadBook() { book = await api('GET', `/receipts/${year || nowKL().slice(0, 4)}`); year = book.year; }
  const title = (r) => r.receipt?.seller || (r.itemName ? `Stock: ${r.itemName}` : r.note || 'Expense');
  function receipts() {
    head('Receipts', '<button class="primary" data-scan>Scan receipt</button><button data-print="book">Print for LHDN</button><a class="btn" href="/api/export.csv" download>Export for Excel</a>');
    const s = getState();
    if (!book) { main.innerHTML = `${nav('resit')}${bones(4)}`; run(async () => { await loadBook(); if ($('.books-nav [data-tab=resit][aria-pressed=true]')) receipts(); }); return; }
    const kept = book.rows.filter((r) => r.receipt).length;
    main.innerHTML = `${nav('resit')}${s.reader.hasKey ? '' : '<section class="start"><div><strong>Let the app fill in receipts</strong><p class="mute">Add your Claude API key once. Until then you can still upload the photo and type the details.</p></div><div class="actions"><button data-tab="tetapan">Open Settings</button></div></section>'}
      <section class="tiles small"><div><span class="mute">Spent in ${book.year}</span><strong>${money(book.totalRm)}</strong><small>Expenses and stock bought</small></div><div><span class="mute">Receipts kept</span><strong>${kept}</strong><small>of ${book.rows.length} records</small></div><div><span class="mute">Without a receipt</span><strong class="${book.missing.count ? 'bad' : ''}">${money(book.missing.totalRm)}</strong><small>${book.missing.count} record${book.missing.count === 1 ? '' : 's'}</small></div><div><label for="year">Year</label><select id="year">${book.years.map((y) => `<option ${y === book.year ? 'selected' : ''}>${y}</option>`).join('')}</select></div></section>
      <div class="board"><section><h3>Receipts and expenses</h3>${book.rows.length ? book.rows.toReversed().map((r) => `<div class="line slip">${r.receipt ? `<button class="thumb" data-see="${r.id}" aria-label="Open the receipt from ${esc(title(r))}"><img src="${esc(web(r.receipt.image))}" alt="" loading="lazy"></button>` : '<span class="thumb none">No receipt</span>'}<span><strong>${esc(title(r))}</strong><small>${date(r.at)} · ${esc(s.categories[r.category])}${r.receipt?.no ? ` · no. ${esc(r.receipt.no)}` : ''}</small></span><span class="amount"><strong>${money(r.amountRm)}</strong></span></div>`).join('') : `<p class="mute empty">Nothing recorded in ${book.year}. Press "Scan receipt" to add your first one.</p>`}</section>
      <section><h3>By category</h3>${Object.entries(book.totals).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="line"><span>${esc(s.categories[k])}</span><strong>${money(v)}</strong></div>`).join('') || '<p class="mute empty">No spending yet.</p>'}<p class="hint">Keep the original receipts for 7 years too. The photos here help you find and show them quickly.</p></section></div>`;
    $('#year').onchange = (e) => { year = e.target.value; book = null; receipts(); };
  }
  function see(id) {
    const r = book.rows.find((x) => x.id === id); if (!r) return; const t = r.receipt; const s = getState();
    const row = (l, v) => (v ? `<div class="line"><span class="mute">${l}</span><span>${esc(v)}</span></div>` : '');
    open(`<h2>${esc(t.seller)}</h2><div class="review scan"><a href="${esc(web(t.image))}" target="_blank" rel="noopener"><img src="${esc(web(t.image))}" alt="Receipt. Opens full size"></a><div>${row('Total', money(r.amountRm))}${row('Date', date(r.at))}${row('Receipt no.', t.no)}${row('Seller reg. no.', t.regNo)}${row('Tax included', t.taxRm ? money(t.taxRm) : '')}${row('Category', s.categories[r.category])}${row('Stock', r.itemName ? `${r.itemName}, ${r.qty} units` : '')}${row('Note', r.note)}${t.items.length ? `<details><summary>${t.items.length} items</summary>${t.items.map((i) => `<div class="line"><span>${esc(i.name)}</span><span>${i.amount === null ? '' : money(i.amount)}</span></div>`).join('')}</details>` : ''}<div class="actions"><button data-close>Close</button><button class="danger" data-undo="${r.id}" data-kept>Delete</button></div></div></div>`, 'wide-dialog');
  }

  /* ---- Cetak ---- */
  async function print(html, name) {
    sheet.innerHTML = html;
    await Promise.all([...sheet.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
    const was = document.title; document.title = name; window.print(); document.title = was; // nama fail PDF ikut tajuk
  }
  function printBook() {
    const s = getState(); const b = s.business; const kept = book.rows.filter((r) => r.receipt); let n = 0; const ref = new Map(kept.map((r) => [r.id, ++n]));
    return print(`<article class="paper"><h1>Expense and purchase records ${book.year}</h1><p><b>${esc(b.name || '')}</b>${b.regNo ? ` (${esc(b.regNo)})` : ''}<br>Printed ${date(nowKL())}</p>
      <table><thead><tr><th>Photo</th><th>Date</th><th>Seller</th><th>Receipt no.</th><th>Category</th><th class="n">Amount (RM)</th></tr></thead><tbody>${book.rows.map((r) => `<tr><td>${ref.get(r.id) || 'None'}</td><td>${date(r.at)}</td><td>${esc(title(r))}${r.receipt?.regNo ? `<br><small>${esc(r.receipt.regNo)}</small>` : ''}</td><td>${esc(r.receipt?.no || '')}</td><td>${esc(s.categories[r.category])}</td><td class="n">${plain(r.amountRm)}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="5">Total</td><td class="n">${plain(book.totalRm)}</td></tr></tfoot></table>
      <h2>By category</h2><table><tbody>${Object.entries(book.totals).map(([k, v]) => `<tr><td>${esc(s.categories[k])}</td><td class="n">${plain(v)}</td></tr>`).join('')}</tbody></table></article>
      ${kept.map((r) => `<article class="paper shot-page"><p><b>Photo ${ref.get(r.id)}</b>: ${esc(title(r))}, ${date(r.at)}, ${money(r.amountRm)}</p><img src="${esc(web(r.receipt.image))}" alt=""></article>`).join('')}`, `Expenses ${book.year}`);
  }
  const plain = (n) => Number(n).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  /* ---- Dokumen ---- */
  function paper(d) {
    const b = d.business; const t = DOC[d.type]; const priced = d.type !== 'delivery';
    const top = `<header class="paper-top"><div>${b.logo ? `<img class="logo-img" src="${esc(web(b.logo))}" alt="">` : ''}<b class="biz">${esc(b.name)}</b>${b.regNo ? `<span>${esc(b.regNo)}</span>` : ''}${b.sstNo ? `<span>SST no. ${esc(b.sstNo)}</span>` : ''}<span>${lines(b.address)}</span><span>${esc([b.phone, b.email].filter(Boolean).join(' · '))}</span></div><div class="paper-no"><h1>${t.name}</h1><span><b>${esc(d.no)}</b></span><span>${date(d.date)}</span>${d.due ? `<span>${d.type === 'invoice' ? 'Due' : 'Valid until'} ${date(d.due)}</span>` : ''}${d.ref ? `<span>Ref. ${esc(d.ref)}</span>` : ''}${d.void ? '<strong class="void">CANCELLED</strong>' : ''}</div></header>`;
    if (d.type === 'payslip') {
      const earned = Object.keys(EARN).reduce((n, k) => n + d.pay[k], 0); const held = Object.values(d.held).reduce((n, v) => n + v, 0) + d.pay.unpaid; const employer = Object.values(d.employer).reduce((n, v) => n + v, 0);
      const rows = (map, o) => Object.entries(map).filter(([k]) => o[k]).map(([k, l]) => `<tr><td>${l}</td><td class="n">${plain(o[k])}</td></tr>`).join('');
      return `<article class="paper">${top}<div class="paper-to"><b>${esc(d.party.name)}</b><span>Pay for ${month(d.month)}</span>${Object.entries(STAFF).filter(([k]) => d.staff[k]).map(([k, l]) => `<span>${l}: ${esc(d.staff[k])}</span>`).join('')}</div>
        <div class="paper-two"><table><thead><tr><th>Earnings</th><th class="n">RM</th></tr></thead><tbody>${rows(EARN, d.pay)}</tbody><tfoot><tr><td>Total earnings</td><td class="n">${plain(earned)}</td></tr></tfoot></table><table><thead><tr><th>Deductions</th><th class="n">RM</th></tr></thead><tbody>${rows({ unpaid: 'Unpaid leave' }, d.pay)}${rows(HELD, d.held)}</tbody><tfoot><tr><td>Total deductions</td><td class="n">${plain(held)}</td></tr></tfoot></table></div>
        <p class="paper-total"><span>Net pay</span><b>RM${plain(d.totalRm)}</b></p>${employer ? `<table><thead><tr><th>Employer contributions (not deducted from pay)</th><th class="n">RM</th></tr></thead><tbody>${rows(EMPLOYER, d.employer)}</tbody><tfoot><tr><td>Total employer contributions</td><td class="n">${plain(employer)}</td></tr></tfoot></table>` : ''}${d.note ? `<p>${lines(d.note)}</p>` : ''}</article>`;
    }
    return `<article class="paper">${top}<div class="paper-to"><small>${t.to}</small><b>${esc(d.party.name)}</b>${d.party.regNo ? `<span>${esc(d.party.regNo)}</span>` : ''}<span>${lines(d.party.address)}</span><span>${esc([d.party.phone, d.party.email].filter(Boolean).join(' · '))}</span></div>
      <table><thead><tr><th>Description</th><th class="n">Qty</th>${priced ? '<th class="n">Price (RM)</th><th class="n">Amount (RM)</th>' : ''}</tr></thead><tbody>${d.lines.map((l) => `<tr><td>${lines(l.text)}</td><td class="n">${l.qty.toLocaleString('en-MY')}</td>${priced ? `<td class="n">${plain(l.price)}</td><td class="n">${plain(l.qty * l.price)}</td>` : ''}</tr>`).join('')}</tbody></table>
      ${priced ? `${d.discountRm || d.taxRm ? `<p class="paper-sum"><span>Subtotal</span><span>${plain(d.subRm)}</span></p>${d.discountRm ? `<p class="paper-sum"><span>Discount</span><span>−${plain(d.discountRm)}</span></p>` : ''}${d.taxRm ? `<p class="paper-sum"><span>SST ${d.taxPct}%</span><span>${plain(d.taxRm)}</span></p>` : ''}` : ''}<p class="paper-total"><span>${{ invoice: 'Total due', receipt: 'Total received', voucher: 'Total paid' }[d.type] || 'Total'}</span><b>RM${plain(d.totalRm)}</b></p>` : ''}
      ${d.method ? `<p>Paid by ${esc(d.method)}</p>` : ''}${d.type === 'invoice' && b.payTo ? `<p><b>Pay to</b><br>${lines(b.payTo)}</p>` : ''}${d.note ? `<p>${lines(d.note)}</p>` : ''}${{ delivery: '<div class="paper-sign"><span>Received by (name, signature, date)</span></div>', voucher: '<div class="paper-sign"><span>Approved by</span><span>Received by</span></div>' }[d.type] || ''}</article>`;
  }
  const status = (d) => (d.void ? '<span class="tag late">Cancelled</span>' : d.paid ? `<span class="tag ok">✓ ${['invoice', 'receipt'].includes(d.type) ? 'Received' : 'Paid'}</span>` : d.type === 'invoice' ? `<span class="tag ${d.due && d.due < nowKL().slice(0, 10) ? 'late' : ''}">${d.due && d.due < nowKL().slice(0, 10) ? '! Overdue' : 'Not paid'}</span>` : '');
  function documents() {
    head('Documents', '');
    const ready = Boolean(getState().business.name);
    main.innerHTML = `${nav('dokumen')}${ready ? '' : '<section class="start"><div><strong>Add your business details first</strong><p class="mute">Your name, address and logo appear at the top of every document.</p></div><div class="actions"><button class="primary" data-business>Add business details</button></div></section>'}
      <section><div class="bar"><h3>Create a document</h3>${ready ? '<button data-business>Business details</button>' : ''}</div><div class="kinds">${Object.entries(DOC).map(([k, t]) => `<button data-doc="${k}" ${ready ? '' : 'disabled'}><strong>${t.name}</strong><small>${t.about}</small></button>`).join('')}</div></section>
      <section><h3>Saved documents</h3><div id="docs">${docs ? docRows() : bones(4)}</div></section>`;
    run(async () => { docs = (await api('GET', '/docs')).docs; if ($('#docs')) $('#docs').innerHTML = docRows(); });
  }
  const docRows = () => docs.map((d) => `<div class="line"><span><button class="link" data-doc-open="${d.id}">${esc(d.no)}</button> ${status(d)}<small>${DOC[d.type].name} · ${esc(d.party.name)} · ${d.type === 'payslip' ? month(d.month) : date(d.date)}</small></span><span class="amount">${d.type === 'delivery' ? '' : `<strong>${money(d.totalRm)}</strong>`}</span></div>`).join('') || '<p class="mute empty">Nothing yet. Choose a document above.</p>';

  function show(d) {
    const t = DOC[d.type];
    open(`<div class="paper-wrap">${paper(d)}</div><div class="actions"><button class="primary" data-print="${d.id}">Print or save as PDF</button>${!d.void && t.pay && !d.paid ? `<button data-pay="${d.id}">${t.pay}</button>` : ''}${d.void ? '' : (NEXT[d.type] || []).map((k) => `<button data-doc="${k}" data-from="${d.id}">Make ${DOC[k].name.toLowerCase()}</button>`).join('')}<button data-doc="${d.type}" data-from="${d.id}">Make a copy</button>${d.void ? '' : `<button class="danger" data-void="${d.id}">Cancel document</button>`}<button data-close>Close</button></div>${d.paid ? `<p class="mute">Recorded in Money on ${date(d.paid.at)}.</p>` : ''}${d.type === 'invoice' ? '<p class="mute">This is an ordinary invoice, not an e-Invoice validated by LHDN through MyInvois.</p>' : ''}`, 'wide-dialog');
  }

  const lineRow = (l = {}, priced = true) => `<div class="doc-line ${priced ? '' : 'plain'}"><label>Description<input name="text" maxlength="300" value="${esc(l.text || '')}"></label><label>Qty<input name="qty" type="number" step="any" min="0" value="${l.qty ?? 1}"></label>${priced ? `<label>Price (RM)<input name="price" ${NUM} value="${l.price ?? ''}"></label>` : ''}<button type="button" class="x" data-drop-line aria-label="Remove this line">×</button></div>`;
  function editor(type, from) {
    const today = nowKL().slice(0, 10); const copy = from && from.type === type; const p = from?.party || {}; const priced = type !== 'delivery'; const slip = type === 'payslip'; const t = DOC[type];
    draft = { type, fromId: from && !copy ? from.id : undefined };
    const amounts = (group, map, o) => Object.entries(map).map(([k, l]) => input(`${l} (RM)`, `${group}.${k}`, o?.[k] || '', NUM)).join('');
    const body = slip ? `<div class="grid">${input('Employee name', 'party.name', p.name, 'required maxlength="160"')}${input('Pay for month', 'month', today.slice(0, 7), 'type="month" required')}${input('Payslip date', 'date', today, 'type="date" required')}${Object.entries(STAFF).map(([k, l]) => input(l, `staff.${k}`, from?.staff?.[k], 'maxlength="100"')).join('')}</div>
        <h3>Earnings</h3><div class="grid">${amounts('pay', EARN, from?.pay)}</div>
        <h3>Deductions from pay</h3><p class="mute">EPF and EIS can be estimated for a Malaysian citizen under 60. Copy SOCSO from the PERKESO table and PCB from the LHDN calculator.</p><div class="actions"><button type="button" data-suggest>Estimate EPF and EIS</button></div><div class="grid">${amounts('held', HELD, from?.held)}${amounts('pay', { unpaid: 'Unpaid leave' }, from?.pay)}</div>
        <h3>Employer contributions</h3><div class="grid">${amounts('employer', EMPLOYER, from?.employer)}</div>`
      : `<div class="grid">${input(`${t.to}`, 'party.name', p.name, 'required maxlength="160"')}${input('Reg. or IC no.', 'party.regNo', p.regNo, 'maxlength="60"')}${input('Phone', 'party.phone', p.phone, 'maxlength="60"')}${input('Email', 'party.email', p.email, 'type="email" maxlength="160"')}<label class="wide">Address<textarea class="short" name="party.address" maxlength="400">${esc(p.address || '')}</textarea></label>
        ${input('Date', 'date', today, 'type="date" required')}${['invoice', 'quotation'].includes(type) ? input(type === 'invoice' ? 'Due date (optional)' : 'Valid until (optional)', 'due', '', 'type="date"') : ''}${['receipt', 'voucher'].includes(type) ? input('Paid by', 'method', from?.method, 'maxlength="60" placeholder="e.g. bank transfer, cash"') : ''}${['invoice', 'receipt', 'delivery'].includes(type) ? input('Reference (optional)', 'ref', from && !copy ? from.no : '', 'maxlength="60" placeholder="e.g. order number"') : ''}</div>
        <h3>${type === 'voucher' ? 'What it is for' : 'Items'}</h3><div id="doc-lines">${(from?.lines || [{}]).map((l) => lineRow(priced && from?.type === 'delivery' ? { ...l, price: '' } : l, priced)).join('')}</div><div class="actions"><button type="button" data-add-line>+ Add line</button></div>
        ${priced ? `<div class="grid">${input('Discount (RM)', 'discountRm', from?.discountRm || '', NUM)}${type === 'voucher' ? '' : input('SST (%)', 'taxPct', from?.taxPct || '', NUM, 'Leave blank unless your business is registered for SST')}</div>` : ''}`;
    open(`<h2>${copy ? 'Copy of' : 'New'} ${copy ? esc(from.no) : t.name.toLowerCase()}</h2><form id="doc-form">${body}<label class="after">Note (optional)<textarea class="short" name="note" maxlength="1000">${esc(from?.note || '')}</textarea></label>${priced ? '<p class="paper-total live"><span></span><b id="doc-total"></b></p>' : ''}<div class="actions"><button class="primary">Save and view</button><button type="button" data-close>Cancel</button></div><p class="mute">The number is given when you save. A saved document can be cancelled, but not changed.</p></form>`, 'wide-dialog');
    const f = $('#doc-form'); f.oninput = total; total();
    f.onsubmit = (e) => { e.preventDefault(); run(async () => { const d = await api('POST', '/docs', gather()); draft = null; docs = null; await refresh(); show(d); }, e.submitter); };
  }
  function gather() {
    const out = { ...draft, lines: [...document.querySelectorAll('.doc-line')].map((r) => Object.fromEntries([...r.querySelectorAll('input')].map((i) => [i.name, i.value]))) };
    for (const [k, v] of new FormData($('#doc-form'))) { const [a, b] = k.split('.'); if (b) (out[a] ??= {})[b] = v; else if (!['text', 'qty', 'price'].includes(k)) out[k] = v; }
    return out;
  }
  function total() {
    const box = $('#doc-total'); if (!box) return; const g = gather(); const n = (v) => Number(v) || 0;
    if (draft.type === 'payslip') { box.previousElementSibling.textContent = 'Net pay'; box.textContent = money(Object.keys(EARN).reduce((s, k) => s + n(g.pay[k]), 0) - n(g.pay.unpaid) - Object.values(g.held).reduce((s, v) => s + n(v), 0)); return; }
    const sub = g.lines.reduce((s, l) => s + n(l.qty) * n(l.price), 0) - n(g.discountRm); box.previousElementSibling.textContent = 'Total'; box.textContent = money(sub * (1 + n(g.taxPct) / 100));
  }

  function business() {
    const b = getState().business; let logo = b.logo || '';
    open(`<h2>Business details</h2><form id="biz"><p class="mute">These appear on every new document. Documents you already saved keep the old details.</p><div class="grid two">${input('Business name', 'name', b.name, 'required maxlength="160"')}${input('SSM registration no.', 'regNo', b.regNo, 'maxlength="60"')}${input('Phone', 'phone', b.phone, 'maxlength="60"')}${input('Email', 'email', b.email, 'type="email" maxlength="160"')}<label class="wide">Address<textarea class="short" name="address" maxlength="400">${esc(b.address || '')}</textarea></label><label class="wide">How customers pay you<textarea class="short" name="payTo" maxlength="300" placeholder="Bank, account name and account number">${esc(b.payTo || '')}</textarea><small>Shown on invoices</small></label>${input('SST no. (if registered)', 'sstNo', b.sstNo, 'maxlength="60"')}<label>Logo (optional)<input type="file" id="logo" accept="${PHOTO}"><small id="logo-now">${logo ? 'Saved. Choose a file to replace it.' : 'At least 500 pixels wide or tall'}</small></label></div><div class="actions"><button class="primary">Save details</button><button type="button" data-close>Cancel</button></div></form>`, '');
    $('#biz').onsubmit = (e) => { e.preventDefault(); run(async () => { const file = $('#logo').files[0]; if (file) logo = (await api('POST', '/images', await preparePhoto(file, false, 600))).url; await api('POST', '/business', { ...Object.fromEntries(new FormData(e.target)), logo }); dialog.close(); await refresh(); toast('Business details saved.'); }, e.submitter); };
  }

  function click(b) {
    const d = b.dataset; const doc = (id) => docs?.find((x) => x.id === id);
    if ('scan' in d) picker.click();
    else if ('byhand' in d) check(null, 'Copy the details from the photo.');
    else if ('reread' in d) run(read, b);
    else if (d.see) see(d.see);
    else if (d.print === 'book') run(async () => { if (!book) await loadBook(); if (!book.rows.length) throw new Error('There is nothing to print for this year.'); await printBook(); }, b);
    else if (d.print) run(async () => { docs ||= (await api('GET', '/docs')).docs; const x = doc(d.print); await print(paper(x), `${x.no} ${x.party.name}`); }, b);
    else if ('business' in d) business();
    else if ('documents' in d) { go('dokumen'); visit(); }
    else if (d.doc) run(async () => { docs ||= (await api('GET', '/docs')).docs; editor(d.doc, doc(d.from)); });
    else if (d.docOpen) show(doc(d.docOpen));
    else if ('addLine' in d) { $('#doc-lines').insertAdjacentHTML('beforeend', lineRow({}, draft.type !== 'delivery')); $('#doc-lines').lastElementChild.querySelector('input').focus(); }
    else if ('dropLine' in d) { if (document.querySelectorAll('.doc-line').length > 1) b.closest('.doc-line').remove(); total(); }
    else if ('suggest' in d) run(async () => { const g = gather(); const r = await api('POST', '/docs/estimate', g.pay); const f = $('#doc-form'); const set = (n, v) => { f.elements[n].value = v || ''; }; set('held.epf', r.epf); set('held.eis', r.eis); set('employer.epf', r.employerEpf); set('employer.eis', r.employerEis); total(); toast('Estimated. Check them against the EPF and PERKESO tables.'); }, b);
    else if (d.pay) run(async () => { docs ||= (await api('GET', '/docs')).docs; const y = doc(d.pay); const inn = ['invoice', 'receipt'].includes(y.type); confirmBox(`${DOC[y.type].pay}?`, `${money(y.totalRm)} will be added to Money as ${inn ? 'other income' : 'an expense'}, dated now. ${inn ? 'Skip this if you already recorded the sale.' : y.type === 'payslip' ? 'EPF, SOCSO, EIS and PCB aren\'t included. Record those when you pay them.' : 'Skip this if you already recorded the payment.'}`, 'Add record', async () => { await api('POST', `/docs/${y.id}/record`, {}); docs = book = null; toast('Added to Money.'); }); });
    else if (d.void) { confirmBox('Cancel this document?', 'It stays in your list marked as cancelled, so your numbering has no gaps. This can\'t be undone.', 'Cancel document', async () => { await api('POST', `/docs/${d.void}/void`, {}); docs = null; }); $('#no').textContent = 'Keep it'; }
    else return false;
    return true;
  }
  return { click, nav, changed: () => { book = null; }, views: { resit: receipts, dokumen: documents } };
}
