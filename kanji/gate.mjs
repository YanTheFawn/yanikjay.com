// Asks for the password, once per device. Everything else on the server is encrypted, and only the password opens it.
import {openLock, readKey, saveKey} from './key.mjs';

const form = document.getElementById('form'), field = document.getElementById('password'), button = document.getElementById('open'), status = document.getElementById('status'), again = document.getElementById('again');
const TRIED = 'kanji-opened';
const AGAIN = 10_000, TRIES = 3;
/** When this tab last tried to open the app by itself, so that it cannot reload forever. */
const tries = () => { try { return JSON.parse(sessionStorage.getItem(TRIED) ?? '[]').filter((at) => Date.now() - at < AGAIN); } catch { return []; } };
/** The service worker answers with the real app once it has the key. */
async function enter() {
  sessionStorage.setItem(TRIED, JSON.stringify([...tries(), Date.now()]));
  await navigator.serviceWorker.ready;
  // An older service worker can be replaced during the reload, and then the reload is lost. The page is still here, so it starts again.
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload());
  location.reload();
}

async function start() {
  if (!('serviceWorker' in navigator) || !crypto.subtle) { status.textContent = 'This browser cannot open the app. Try Safari or Chrome, and not a private window.'; return; }
  try { await navigator.serviceWorker.register('sw.js'); } catch { status.textContent = 'The app could not start. Check the connection and reload.'; return; }
  if (await readKey()) {
    // Reloading with Shift skips the service worker once, so ending up here with a key is normal. Typing the password again would not help.
    if (tries().length < TRIES) { await enter(); return; }
    status.textContent = 'The app did not load. Check the connection. You do not need the password again.';
    again.hidden = false;
    return;
  }
  status.textContent = '';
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
    const lock = await response.json(), key = await openLock(lock, field.value);
    if (!key) { status.textContent = 'That is not the password. Try again.'; field.select(); return; }
    await saveKey(key, lock);
    status.textContent = 'Opening…';
    await enter();
  } catch { status.textContent = 'Something went wrong. Check the connection and try again.'; } finally { button.disabled = false; }
});
again.addEventListener('click', () => { sessionStorage.removeItem(TRIED); location.reload(); });
start();
