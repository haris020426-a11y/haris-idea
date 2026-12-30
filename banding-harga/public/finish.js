// Siapkan draf dengan cepat: satu tetingkap, hanya apa yang masih kurang, kemudian terus ke draf seterusnya.
// Berat, gambar dan tiga pengesahan mesti datang daripada kau sendiri. Tiada butang untuk tanda semua sekali gus.
import { bones, checkTag, pushTag, saleLine, web } from './ui.js';

// Gambar kedai milik kedai. Dengan izin bertulis, ia boleh dimuat naik dan latarnya dikemaskan seperti gambar sendiri.
const ASK_SHOP = 'Hi, saya nak beli barang dari kedai ni dan jual semula di eBay. Boleh tak saya guna gambar produk kedai ni dalam listing eBay saya, termasuk buang latar belakang? Kalau boleh, tolong balas "Ya, boleh guna" dan hantar gambar asal tanpa watermark kalau ada. Terima kasih.';

export function createFinish({ $, esc, money, api, run, refresh, toast, getState, pic, keep, addPhotos }) {
  const dialog = $('#dialog'); let it = null; let queue = []; let asked = []; let saving = Promise.resolve(); let changed = false;
  const HANDLED = /image|packed weight|^Fill in "/i;
  const left = () => [...(it.missing || []), ...(it.unsaid?.length ? ['Tick the promises.'] : [])];
  const put = (x) => { const a = getState().items; const n = a.findIndex((i) => i.id === x.id); if (n >= 0) a[n] = x; return x; };
  // Semua simpanan beratur, dan setiap satu guna jawapan yang terbaru.
  const save = (make) => { const id = it.id; saving = saving.then(async () => { const next = put(await make(getState().items.find((i) => i.id === id) || it)); changed = true; if (it?.id === id) { it = next; paint(); } }).catch((e) => toast(e.message)); return saving; };
  const patch = (body) => save(() => api('PATCH', `/items/${it.id}`, body));

  const thumbs = () => it.listing.images.map((u) => `<img src="${esc(web(u))}" alt="">`).join('');
  const mark = (ok, n) => `<span class="num" aria-hidden="true">${ok ? '✓' : n}</span>`;
  function paint() {
    const w = !it.missing.some((m) => /packed weight/.test(m)); const need = left();
    const ok = { photo: it.listing.images.length > 0, weight: w, facts: asked.every((d) => it.listing.aspects[d.name]), vouch: !it.unsaid?.length };
    for (const li of dialog.querySelectorAll('[data-part]')) { const good = ok[li.dataset.part]; li.className = good ? 'done' : ''; li.querySelector('.num').outerHTML = mark(good, li.dataset.n); }
    $('#fin-pics').innerHTML = thumbs(); for (const c of dialog.querySelectorAll('[data-vouch]')) c.checked = !it.unsaid.includes(c.dataset.vouch) && Boolean(it.vouch?.[c.dataset.vouch]);
    const more = it.missing.filter((m) => !HANDLED.test(m)); $('#fin-more').hidden = !more.length; $('#fin-more').innerHTML = more.map((m) => `<span>${esc(m)}</span>`).join('');
    $('#fin-money').innerHTML = `<strong>${money(it.listing.price, 'USD')}</strong><small>${keep(it)}</small>${checkTag(it.check)}`;
    const ship = it.analysis.ship; const why = it.missing.find((m) => /packed weight/.test(m));
    $('#fin-ship').textContent = [it.analysis.shipRm ? `Shipping about ${money(it.analysis.shipRm)}.` : '', why || (ship && !ship.confirmed && !ship.manual ? `Estimated, so you can leave this empty. You still make a profit if it weighs ${ship.guess.high} kg.` : '')].filter(Boolean).join(' ');
    $('#fin-next').textContent = need.length ? (queue.length ? 'Next listing' : 'Close') : queue.length ? 'Ready. Next listing' : 'Ready. Close'; $('#fin-next').classList.toggle('primary', !need.length);
  }
  function draw() {
    const g = it.analysis.ship?.guess; const v = getState().vouch || {}; const l = it.listing; let n = 0;
    const ref = !l.images.length && it.ebayResults?.[0]?.image;
    dialog.className = 'wide-dialog';
    dialog.innerHTML = `<div class="bar"><h2>Finish this listing</h2><span class="mute">${queue.length ? `${queue.length} more after this` : 'Last one'}</span></div>
      <div class="finish"><div><figure class="fin-pic">${ref ? `<img src="${esc(web(ref))}" alt="">` : pic(it)}${ref ? '<figcaption>For reference only. This is another seller\'s photo and won\'t be used.</figcaption>' : ''}</figure><h3>${esc(l.title)}</h3><div id="fin-money"></div><p>${pushTag(it.sale?.push)}</p>${saleLine(it.sale)}</div>
      <ol class="setup">
        <li data-part="photo" data-n="${++n}"><span class="num"></span><div><h4>Your photos</h4><div id="fin-pics" class="listing-more"></div><label class="drop small"><input type="file" id="fin-files" accept="image/jpeg,image/png,image/webp" multiple><strong>Add photos</strong><small>Taken by you, or sent by the shop with permission</small></label><small>No photo yet? Ask the Shopee shop once, and use its photos for everything you buy there. <button type="button" class="link" id="fin-ask">Copy message to the shop</button></small></div></li>
        <li data-part="weight" data-n="${++n}"><span class="num"></span><div><h4>Packed weight</h4><div class="search"><input id="fin-kg" type="number" step="any" min="0" inputmode="decimal" aria-label="Packed weight in kg" value="${it.packedKg ?? ''}" placeholder="${g ? `About ${g.kg} kg` : 'Weight in kg'}">${g && !it.packedKg && !it.analysis.ship.safe ? `<button type="button" id="fin-guess">Confirm ${g.kg} kg</button>` : ''}</div><small id="fin-ship"></small>${g && !it.packedKg ? `<small>${esc(g.why)}</small>` : ''}</div></li>
        ${asked.length ? `<li data-part="facts" data-n="${++n}"><span class="num"></span><div><h4>Details eBay requires</h4><div class="grid two">${asked.map((d, i) => `<label>${esc(d.name)}${d.only ? `<select data-fact="${esc(d.name)}"><option value=""></option>${d.values.map((x) => `<option ${x === l.aspects[d.name] ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>` : `<input data-fact="${esc(d.name)}" maxlength="50" value="${esc(l.aspects[d.name])}" list="ff${i}"><datalist id="ff${i}">${d.values.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`}</label>`).join('')}</div></div></li>` : ''}
        ${getState().live ? `<li data-part="vouch" data-n="${++n}"><span class="num"></span><div><h4>Only you can confirm these</h4>${Object.entries(v).map(([k, t]) => `<label class="check"><input type="checkbox" data-vouch="${k}"><span>${esc(t)}</span></label>`).join('')}</div></li>` : ''}
      </ol></div><p class="hint" id="fin-more" hidden></p>
      <div class="actions"><button id="fin-next"></button><button id="fin-skip" class="danger">Disapprove</button><button id="fin-open">Open full page</button><button id="fin-close">Close</button></div>`;
    paint();
    $('#fin-files').onchange = (e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) save((now) => addPhotos(now, f)); };
    $('#fin-ask').onclick = () => run(async () => { try { await navigator.clipboard.writeText(ASK_SHOP); } catch { throw new Error('Couldn\'t copy. Allow the clipboard and try again.'); } toast('Copied. Paste it in the shop\'s Shopee chat and keep the reply.'); });
    $('#fin-kg').onchange = (e) => patch({ packedKg: e.target.value });
    if ($('#fin-guess')) $('#fin-guess').onclick = (e) => { $('#fin-kg').value = g.kg; e.currentTarget.hidden = true; patch({ packedKg: g.kg }); };
    for (const f of dialog.querySelectorAll('[data-fact]')) f.onchange = () => save((now) => api('PATCH', `/items/${now.id}`, { listing: { aspects: { ...now.listing.aspects, [f.dataset.fact]: f.value } } }));
    for (const c of dialog.querySelectorAll('[data-vouch]')) c.onchange = () => patch({ vouch: { [c.dataset.vouch]: c.checked } });
    $('#fin-next').onclick = (e) => run(async () => { await saving; await next(); }, e.currentTarget);
    $('#fin-skip').onclick = (e) => run(async () => { await saving; await api('POST', `/items/${it.id}/skip`); changed = true; toast('Disapproved. You can find it under Price check, Skipped.'); await next(); }, e.currentTarget);
    $('#fin-open').onclick = () => { const id = it.id; dialog.close(); go?.(id); };
    $('#fin-close').onclick = () => dialog.close();
  }
  let go = null;
  async function load(id) {
    dialog.className = 'wide-dialog'; if (!dialog.open) { dialog.innerHTML = `<h2>Finish this listing</h2>${bones(4)}`; dialog.showModal(); }
    it = put(await api('GET', `/items/${id}`)); asked = (it.aspectDefs || []).filter((d) => d.required && d.name !== 'Brand' && !it.listing.aspects[d.name]); draw(); dialog.scrollTop = 0;
  }
  async function next() { if (!queue.length) return dialog.close(); await load(queue.shift()); }
  return {
    open(id, rest, show) {
      queue = rest.filter((x) => x !== id); go = show; changed = false;
      dialog.addEventListener('close', () => run(async () => { await saving; if (changed) await refresh(); }), { once: true });
      run(async () => { try { await load(id); } catch (e) { dialog.close(); throw e; } });
    },
  };
}
