// Installing the office as a PC app, and how it looks once installed. Needs no permission.
const btn = document.getElementById('binst');
function icon() { // sunset, sea and the lit tower
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.beginPath(); g.roundRect(8, 8, 240, 240, 54); g.clip();
  const s = g.createLinearGradient(0, 0, 0, 180); s.addColorStop(0, '#2b1650'); s.addColorStop(.5, '#e0266f'); s.addColorStop(1, '#ffb35c'); g.fillStyle = s; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#ffe9b0'; g.beginPath(); g.arc(84, 172, 46, 0, 7); g.fill();
  g.fillStyle = '#3a1838'; g.fillRect(0, 180, 256, 76); g.fillStyle = '#ff9a5c'; for (const [x, y, w] of [[52, 190, 64], [62, 204, 44], [72, 218, 24]]) g.fillRect(x, y, w, 5);
  g.fillStyle = '#1b0d24'; g.fillRect(140, 74, 78, 182); g.fillStyle = '#ff4d95'; g.fillRect(132, 66, 94, 9);
  for (let r = 0; r < 7; r++) for (let k = 0; k < 3; k++) { g.fillStyle = (r * 3 + k * 5) % 4 ? '#ffd08a' : '#5b3560'; g.fillRect(151 + k * 21, 88 + r * 23, 13, 13); }
  return c.toDataURL('image/png');
}
function guide() { // in a browser only Claude Desktop can install, so say how
  const sh = document.getElementById('sheet'); sh.innerHTML = `<div class="hd"><div><h2>Pasang di PC</h2><p>Browser tak boleh pasang app ni. Claude Desktop boleh.</p></div><button id="gx">Tutup</button></div>
<ol style="padding-left:22px;margin:16px 0;display:grid;gap:10px"><li>Pasang atau buka <b>Claude Desktop</b> di PC, dan log masuk akaun yang sama.</li><li>Buka <b>THREESIXTYS HEADQUARTERS</b> dalam app tu.</li><li>Tekan <b>Pasang di PC</b>, kemudian sahkan.</li></ol>
<a class="pri" href="https://claude.com/download" target="_blank" rel="noopener">Muat turun Claude Desktop</a>`;
  sh.hidden = false; document.getElementById('gx').onclick = () => { sh.hidden = true; }; }
const pc = matchMedia('(pointer:fine)').matches, offerGuide = () => { btn.hidden = !pc; btn.textContent = 'Pasang di PC'; btn.onclick = guide; };
offerGuide();
try {
  const d = await window.claude?.use?.('desktop');
  if (d?.window) { // running as the installed app
    btn.hidden = true;
    d.app.dock.setIcon(icon()).catch(console.warn);
    d.window.setOptions({ width: 1360, height: 820, minWidth: 420, minHeight: 600, backgroundColor: '#1b0d24' }).catch(console.warn);
  } else if (d?.install) {
    const show = async () => { const s = await d.install.state(), open = s === 'installed' && d.install.open; if (!open && s !== 'available') return offerGuide(); btn.hidden = false; btn.textContent = open ? 'Buka app PC' : 'Pasang di PC';
      btn.onclick = () => d.install[open ? 'open' : 'request']().then(show, console.warn); };
    await show();
  }
} catch (e) { console.warn(e); }
