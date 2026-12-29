// Asks for the password, once per device. Everything else on the server is encrypted, and only the password opens it.
import {openLock, readKey, saveKey} from './key.mjs';

const form = document.getElementById('form'), field = document.getElementById('password'), button = document.getElementById('open'), status = document.getElementById('status'), again = document.getElementById('again');
const TRIED = 'kanji-opened';
const AGAIN = 60_000, TRIES = 3;
const wait = (time, value) => new Promise((resolve) => setTimeout(resolve, time, value));
/** When this tab last tried to open the app by itself, so that it cannot reload forever. */
const tries = () => { try { return JSON.parse(sessionStorage.getItem(TRIED) ?? '[]').filter((at) => Date.now() - at < AGAIN); } catch { return []; } };
function stuck(text) { status.textContent = text; again.hidden = false; }
function ask() { status.textContent = ''; form.hidden = false; field.focus(); }

/** Has the service worker save the app, and shows how far it is. If the phone stops the worker, asking again goes on from what is saved. */
async function download() {
  for (let i = 0; i < 6; i++) {
    const worker = (await navigator.serviceWorker.ready).active, {port1, port2} = new MessageChannel();
    let heard = Date.now(), answer;
    port1.onmessage = ({data}) => { heard = Date.now(); if (data.of) status.textContent = `Getting the app ready… ${Math.round(100 * data.done / data.of)}%`; else answer = data; };
    worker.postMessage({open: true}, [port2]);
    while (!answer && Date.now() - heard < 15_000) await wait(150);
    port1.close();
    if (answer && !answer.failed) return answer;
    await wait(1000);
  }
  return {failed: true};
}
/** The service worker answers with the real app once it has the key and has saved the app. */
async function enter() {
  const {ready, locked} = await download();
  if (locked) { ask(); return; }
  if (!ready) { stuck('The app did not load. Check the connection. You do not need the password again.'); return; }
  sessionStorage.setItem(TRIED, JSON.stringify([...tries(), Date.now()]));
  // An older service worker can be replaced during the reload, and then the reload is lost. The page is still here, so it starts again.
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload());
  location.reload();
}
/** Starts the newest service worker. An older one does not know how to answer this page. */
async function newest() {
  const registration = await navigator.serviceWorker.register('sw.js');
  await Promise.race([registration.update().catch(() => {}), wait(8000)]);
  const coming = registration.installing ?? registration.waiting;
  if (coming) await Promise.race([new Promise((resolve) => { const look = () => { if (coming.state === 'activated' || coming.state === 'redundant') resolve(); }; coming.addEventListener('statechange', look); look(); }), wait(8000)]);
}

async function start() {
  if (!('serviceWorker' in navigator) || !crypto.subtle) { status.textContent = 'This browser cannot open the app. Try Safari or Chrome, and not a private window.'; return; }
  try { await newest(); } catch { stuck('The app could not start. Check the connection and try again.'); return; }
  const key = await Promise.race([readKey(), wait(6000, 'slow')]);
  if (key === 'slow') { stuck('This device’s storage is not answering. Close the app fully, open it again, or restart the phone. Your progress is still saved.'); return; }
  if (!key) { ask(); return; }
  // Reloading with Shift skips the service worker once, so ending up here with a key is normal. Typing the password again would not help.
  if (tries().length < TRIES) { await enter(); return; }
  stuck('The app did not load. Check the connection. You do not need the password again.');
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
    form.hidden = true;
    status.textContent = 'Opening…';
    await enter();
  } catch { status.textContent = 'Something went wrong. Check the connection and try again.'; } finally { button.disabled = false; }
});
again.addEventListener('click', () => { sessionStorage.removeItem(TRIED); location.reload(); });
start();
