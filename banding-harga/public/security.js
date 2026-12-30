// Keselamatan akaun dalam Settings: peranti yang sedang masuk, log masuk dua langkah, cubaan yang gagal dan salinan rekod.
import { atTime, bones } from './ui.js';

export function createSecurity({ $, esc, api, run, refresh, toast, confirmBox, getState }) {
  let data = null; let asked = 0; const dialog = $('#dialog');
  const s = (n, word) => `${n.toLocaleString('en-MY')} ${word}${n === 1 ? '' : 's'}`;
  const ago = (iso) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 6 ? 'active now' : m < 60 ? `active ${m} min ago` : m < 1440 ? `active ${s(Math.round(m / 60), 'hour')} ago` : `active ${s(Math.round(m / 1440), 'day')} ago`; };
  const net = (n) => (n ? ` · network ${esc(n)}` : '');
  const WHAT = { in: 'Logged in', link: 'Password set with a setup link', password: 'Password changed', out: 'Logged out', drop: 'A device was logged out', others: 'All other devices were logged out', 'otp-on': 'Two-step login turned on', 'otp-off': 'Two-step login turned off', recovery: 'A recovery code was used', copy: 'A copy of your records was downloaded' };

  function twoStep() {
    const o = data.otp; const text = o.on ? `Logging in needs your password and a code from your phone. ${o.left ? `You have ${s(o.left, 'recovery code')} left.` : 'You have no recovery codes left. Turn it off and on again to get new ones.'}` : 'Someone who learns your password still can\'t get in without your phone. You need a free app such as Google Authenticator or Microsoft Authenticator.';
    return `<div class="line"><span><span class="tags"><span class="tag ${o.on ? 'ok' : 'late'}">${o.on ? '✓ On' : 'Off'}</span></span><strong>Two-step login</strong><small>${text}</small></span><button data-otp="${o.on ? 'off' : 'on'}">${o.on ? 'Turn off' : 'Turn on'}</button></div>`;
  }
  function devices() {
    const others = data.devices.filter((d) => !d.here); const fresh = others.filter((d) => d.fresh);
    return `<h4>Devices logged in</h4>${fresh.length ? `<div class="note">${fresh.length === 1 ? 'A device logged in for the first time.' : `${fresh.length} devices logged in for the first time.`} If it wasn't you, log it out and change your password.<div class="actions"><button data-mine>It was me</button></div></div>` : ''}
      ${data.devices.map((d) => `<div class="line"><span>${d.here || d.fresh ? `<span class="tags"><span class="tag ${d.here ? 'ok' : 'late'}">${d.here ? 'This device' : 'New'}</span></span>` : ''}<strong>${esc(d.name)}</strong><small>${ago(d.seen)}${net(d.net)} · logged in ${atTime(d.at)}</small></span>${d.here ? '' : `<button data-device="${esc(d.id)}">Log out</button>`}</div>`).join('')}
      ${others.length ? '<div class="actions"><button data-others>Log out all other devices</button></div>' : ''}`;
  }
  function attempts() {
    const f = data.failed; const last = f.last ? ` The last one was ${atTime(f.last.at)}, from ${esc(f.last.name)}${net(f.last.net)}.` : '';
    return `<p class="mute">${f.month ? `${s(f.month, 'wrong login')} refused in the last 30 days.${last}` : 'No wrong logins in the last 30 days.'} After 10 wrong tries, that address has to wait 15 minutes. Your own devices can still log in.</p>
      ${data.events.length ? `<details class="dates"><summary>Recent activity</summary><ul class="sales">${data.events.map((e) => `<li>${WHAT[e.what] || 'Activity'}${e.fresh ? ' from a new device' : ''}<small>${atTime(e.at)} · ${esc(e.name)}${net(e.net)}</small></li>`).join('')}</ul></details>` : ''}`;
  }
  function copies() {
    const b = data.backups; const gone = b.rescued && Date.now() - Date.parse(b.rescued.at) < 30 * 864e5 ? `<p class="note">${b.rescued.from ? `Your records file was damaged on ${atTime(b.rescued.at)}, so the app went back to the copy from ${esc(b.rescued.from)}. Check anything you added after that.` : `Your records file was damaged on ${atTime(b.rescued.at)} and there was no copy to go back to. The damaged file was kept.`}</p>` : '';
    return `${gone}<div class="line"><span><strong>Copies of your records</strong><small>${b.last ? `Saved on the server every day. Latest ${atTime(b.last)}, ${s(b.count, 'day')} kept.` : 'The first copy is saved today.'} Download your own as a ZIP with your records, money sheet and photos. It has no passwords, keys or eBay login.</small></span><a class="btn" href="/api/backup.zip" download>Download</a></div>`;
  }
  const inside = () => (!data ? bones(2) : `${data.local ? '' : `${twoStep()}${devices()}${attempts()}`}${copies()}`);
  const paint = () => { const box = $('#security-in'); if (box) box.innerHTML = inside(); };
  async function load() { const mine = ++asked; const got = await api('GET', '/security'); if (mine !== asked) return; const same = JSON.stringify(got) === JSON.stringify(data); data = got; if (!same || $('#security-in .bones')) paint(); }

  // ---------- Hidupkan dua langkah ----------
  function askPassword(title, text, extra, go) {
    dialog.className = ''; dialog.innerHTML = `<h2>${title}</h2><p>${text}</p><form class="stack" id="sec-form"><input type="text" name="username" value="${esc(getState().me?.user || 'Price Compare')}" autocomplete="username" hidden><label>Your password<input type="password" name="password" autocomplete="current-password" required></label>${extra}<div class="actions"><button class="primary">Continue</button><button type="button" data-sec-close>Cancel</button></div></form>`;
    const f = $('#sec-form'); f.onsubmit = (e) => { e.preventDefault(); run(() => go(Object.fromEntries(new FormData(f))), e.submitter); }; if (!dialog.open) dialog.showModal();
  }
  function turnOn() {
    askPassword('Turn on two-step login', 'First install an authenticator app on your phone, such as Google Authenticator or Microsoft Authenticator. Then confirm it\'s you.', '', async (v) => {
      const t = await api('POST', '/security/otp/start', { password: v.password });
      dialog.innerHTML = `<h2>Add this account to your phone</h2><p>In the authenticator app, choose to add an account and scan this code.</p><svg class="qr" viewBox="0 0 ${Number(t.qr.size)} ${Number(t.qr.size)}" role="img" aria-label="QR code for your authenticator app" shape-rendering="crispEdges"><path d="${esc(t.qr.d)}"/></svg>
        <p class="mute">On this phone already? <a href="${esc(t.link)}">Open it in the app</a>, or type this key by hand:</p><p class="invite"><code>${esc(t.key.replace(/(.{4})(?=.)/g, '$1 '))}</code></p><div class="actions"><button data-clip="${esc(t.key)}">Copy key</button></div>
        <form class="stack" id="sec-form"><label>Code from the app<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" maxlength="7" required><small>6 digits, and it changes every 30 seconds</small></label><div class="actions"><button class="primary">Turn on</button><button type="button" data-sec-close>Cancel</button></div></form>`;
      $('#sec-form').onsubmit = (e) => { e.preventDefault(); const code = e.target.code.value; run(async () => { const { codes } = await api('POST', '/security/otp/on', { ticket: t.ticket, code }); saveCodes(codes); await load(); }, e.submitter); };
      $('#sec-form [name=code]').focus();
    });
  }
  function saveCodes(codes) {
    dialog.innerHTML = `<h2>Save your recovery codes</h2><p>If you lose your phone, one of these gets you in instead of the app code. Each works once. Keep them somewhere other than this phone, because you won't see them again.</p><ul class="codes">${codes.map((c) => `<li><code>${esc(c)}</code></li>`).join('')}</ul><div class="actions"><button class="primary" data-clip="${esc(codes.join('\n'))}">Copy codes</button><button data-sec-close>I saved them</button></div>`;
  }
  const turnOff = () => askPassword('Turn off two-step login?', 'After this, your password alone is enough to log in.', '<label>Code from the app, or a recovery code<input name="code" autocomplete="one-time-code" maxlength="20" required></label>', async (v) => { await api('POST', '/security/otp/off', { password: v.password, code: v.code }); dialog.close(); await load(); toast('Two-step login is off.'); });

  function click(b) {
    const d = b.dataset;
    if (d.otp === 'on') turnOn(); else if (d.otp === 'off') turnOff(); else if ('secClose' in d) dialog.close();
    else if ('mine' in d) run(async () => { await api('POST', '/security/mine'); await load(); await refresh(); }, b);
    else if (d.device) { const one = data.devices.find((x) => x.id === d.device); confirmBox(`Log out ${one?.name || 'this device'}?`, 'It has to enter the password again to get back in.', 'Log out', async () => { await api('POST', '/security/logout', { id: d.device }); await load(); }); }
    else if ('others' in d) confirmBox('Log out all other devices?', 'Only the device you are using now stays logged in.', 'Log out the others', async () => { const r = await api('POST', '/security/logout', { others: true }); await load(); toast(`${s(r.gone, 'device')} logged out.`); });
    else return false;
    return true;
  }
  return { click, section: () => `<section id="security"><h3>Security</h3><div id="security-in">${inside()}</div></section>`, bind: () => { if ($('#security')) run(load); } };
}
