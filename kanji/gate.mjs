// Asks for the password, once per device. Everything else on the server is encrypted, and only the password opens it.
import {openLock, readKey, saveKey} from './key.mjs';

const form = document.getElementById('form'), field = document.getElementById('password'), button = document.getElementById('open'), status = document.getElementById('status');
const TRIED = 'kanji-opened';
/** The service worker answers with the real app once it has the key. */
async function enter() {
  sessionStorage.setItem(TRIED, String(Date.now()));
  await navigator.serviceWorker.ready;
  // An older service worker can be replaced during the reload, and then the reload is lost. The page is still here, so it starts again.
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload());
  location.reload();
}

async function start() {
  if (!('serviceWorker' in navigator) || !crypto.subtle) { status.textContent = 'This browser cannot open the app. Try Safari or Chrome, and not a private window.'; return; }
  try { await navigator.serviceWorker.register('sw.js'); } catch { status.textContent = 'The app could not start. Check the connection and reload.'; return; }
  const justTried = Date.now() - Number(sessionStorage.getItem(TRIED) ?? 0) < 10_000;
  if (await readKey()) {
    if (!justTried) { await enter(); return; }
    status.textContent = 'The app did not load. Check the connection and reload.';
  } else status.textContent = '';
  form.hidden = false;
  field.focus();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  button.disabled = true;
  status.textContent = 'Checking…';
  try {
    const response = await fetch('lock.json', {cache: 'no-store'});
    if (!response.ok) throw new Error('offline');
    const key = await openLock(await response.json(), field.value);
    if (!key) { status.textContent = 'That is not the password. Try again.'; field.select(); return; }
    await saveKey(key);
    status.textContent = 'Opening…';
    await enter();
  } catch { status.textContent = 'Something went wrong. Check the connection and try again.'; } finally { button.disabled = false; }
});
start();
