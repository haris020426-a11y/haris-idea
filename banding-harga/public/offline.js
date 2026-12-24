// Bila server menjawab, buang pekerja lama dan buka app semula.
async function check() {
  try {
    await fetch('/api/state', { cache: 'no-store' });
    for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    location.replace('/');
  } catch { setTimeout(check, 2000); }
}
if (!/^(localhost|127\.)/.test(location.hostname)) {
  document.querySelector('h1').textContent = 'Can\'t reach Price Compare';
  document.querySelector('#how').textContent = 'Your records are safe. Check your internet connection.';
}
check();
