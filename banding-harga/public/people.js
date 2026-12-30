// Akaun rakan: pemilik menambah orang dan memberi link sekali guna. Setiap orang cipta kata laluan dan sambung eBay sendiri.
export function createPeople({ $, esc, api, run, refresh, toast, confirmBox, getState }) {
  const status = (r) => (r.off ? ['', 'Turned off'] : r.waiting && !r.ready ? ['late', 'Waiting for them to open the link'] : !r.ready ? ['late', 'Link expired'] : r.ebay ? ['ok', '✓ eBay connected'] : ['late', 'eBay not connected yet']);
  function section() {
    const s = getState(); const bye = s.hasPassword ? '<button data-logout>Log out</button>' : '';
    const share = s.me ? `<br>${s.searches.used} of ${s.searches.max} eBay searches used today.` : '';
    const me = s.me || bye ? `<section class="bar"><div><h3>${s.me ? esc(s.me.name) : 'Your account'}</h3><p class="mute">${s.me ? `Username ${esc(s.me.user)}. Your records, listings and eBay account are separate from everyone else's.${share}` : 'You own this site.'}</p></div>${bye}</section>` : '';
    if (!s.people) return me; const p = s.people;
    return `${me}<section id="people"><div class="bar"><h3>Team accounts</h3><span class="mute">${p.rows.length} of ${p.max} used</span></div><p class="mute">Each person logs in to this site with their own username and password, and connects their own eBay seller account. Their stock, money, messages and listings stay separate from yours. They use your eBay API keys, but can't see or change them. Daily AI never gives the same item to two people.</p>
      ${p.rows.map((r) => { const [tone, text] = status(r); return `<div class="line"><span><span class="tags"><span class="tag ${tone}">${text}</span></span><strong>${esc(r.name)}</strong><small>Username ${esc(r.user)}</small></span><span class="end-col">${r.off ? `<button data-person-on="${r.id}">Turn on</button><button class="danger" data-person-drop="${r.id}">Delete</button>` : `<button data-person-link="${r.id}">${r.ready ? 'Reset password' : 'New link'}</button><button data-person-off="${r.id}">Turn off</button>`}</span></div>`; }).join('')}
      ${p.rows.length < p.max ? '<form id="person" class="grid"><label>Name<input name="name" required maxlength="40" autocomplete="off"></label><label>Username<input name="user" required minlength="3" maxlength="20" pattern="[A-Za-z0-9][A-Za-z0-9._\\-]*" autocomplete="off" autocapitalize="none"><small>Letters and numbers, no spaces</small></label><div class="actions wide"><button class="primary">Add person</button></div></form>' : '<p class="mute">All accounts are used. Delete one to add someone else.</p>'}
      <p class="mute">Claude and Gemini keys aren't shared, because they cost money. Each person adds their own if they want those features.</p></section>`;
  }
  // Link ditunjuk sekali sahaja, untuk pemilik hantar sendiri.
  function show(code, name) {
    const link = `${location.origin}/#setup=${code}`; const dialog = $('#dialog'); dialog.className = '';
    dialog.innerHTML = `<h2>Send this link to ${esc(name)}</h2><p>They open it to create their own password. It works once, for ${getState().people.days} days. Send it only to them, because anyone who opens it first gets the account.</p><p class="invite"><code>${esc(link)}</code></p><div class="actions"><button class="primary" data-clip="${esc(link)}">Copy link</button><button data-person-close>Done</button></div><p class="mute">You won't see this link again. You can make a new one at any time.</p>`;
    dialog.showModal();
  }
  function bind() {
    const f = $('#person'); if (!f) return;
    f.onsubmit = (e) => { e.preventDefault(); run(async () => { const v = Object.fromEntries(new FormData(f)); const { code } = await api('POST', '/people', v); await refresh(); show(code, v.name.trim()); }, e.submitter); };
  }
  function click(b) {
    const d = b.dataset; const row = (id) => getState().people.rows.find((r) => r.id === id);
    if ('logout' in d) run(async () => { await api('POST', '/logout'); try { for (const k of Object.keys(localStorage)) if (k.startsWith('pc.reply.')) localStorage.removeItem(k); } catch { /* storan ditutup */ } location.replace('/'); }, b);
    else if ('personClose' in d) $('#dialog').close();
    else if (d.personLink) run(async () => { const r = row(d.personLink); const { code } = await api('POST', `/people/${r.id}/link`); await refresh(); show(code, r.name); }, b);
    else if (d.personOff) confirmBox(`Turn off ${row(d.personOff).name}'s account?`, 'They are logged out and their Daily AI stops. Their records stay, and listings already on eBay stay live.', 'Turn off', () => api('POST', `/people/${d.personOff}/off`));
    else if (d.personOn) run(async () => { await api('POST', `/people/${d.personOn}/on`); await refresh(); toast('Account turned on.'); }, b);
    else if (d.personDrop) confirmBox(`Delete ${row(d.personDrop).name}'s account?`, 'All their records, photos and the eBay connection on this site are deleted. This can\'t be undone. Listings already on eBay stay live.', 'Delete for good', () => api('DELETE', `/people/${d.personDrop}`));
    else return false;
    return true;
  }
  return { section, bind, click };
}
