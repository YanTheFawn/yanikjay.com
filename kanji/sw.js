// Opens the encrypted app for a device that has the key, and keeps the encrypted files so it works without a connection.
// Saved when the app asks for them, not with every release.
const LATER = /^(audio|signs|voices|town)\//;
const SAVED = 'kanji-locked-1', LIST = 'locked/list.bin', LEFTOVERS = 'locked/leftovers', PUBLIC = /\/(sw\.js|gate\.mjs|key\.mjs|lock\.json|manifest\.webmanifest|icon-\d+\.png)$/;

const storeKey = (mode, act) => new Promise((resolve) => {
  const request = indexedDB.open('kanji-key', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('key');
  request.onerror = () => resolve(undefined);
  request.onsuccess = () => { const asked = act(request.result.transaction('key', mode).objectStore('key')); asked.onsuccess = () => { request.result.close(); resolve(asked.result); }; asked.onerror = () => { request.result.close(); resolve(undefined); }; };
});
// Read once: opening the storage for every file is slow.
let known;
const readKey = async () => (known ??= await storeKey('readonly', (store) => store.get('key')));
const forgetKey = () => { known = undefined; return storeKey('readwrite', (store) => store.delete('key')); };

/** Whether the password was changed since this device opened the lock. A device from before the lock was noted counts as changed. */
async function lockChanged() {
  const opened = await storeKey('readonly', (store) => store.get('lock'));
  if (!opened) return true;
  const response = await fetch('lock.json', {cache: 'no-store'});
  return (await response.json()).salt !== opened;
}

const decrypt = async (key, data) => crypto.subtle.decrypt({name: 'AES-GCM', iv: data.slice(0, 12)}, key, data.slice(12));
const readList = async (key, data) => JSON.parse(new TextDecoder().decode(await decrypt(key, data)));
const address = (id) => new URL(`locked/${id}`, self.registration.scope).href;

/** The encrypted bytes of one file: the saved copy, or a new one that is then saved. */
async function bytesOf(id) {
  const cache = await caches.open(SAVED), saved = await cache.match(address(id));
  if (saved) return saved.arrayBuffer();
  const response = await fetch(address(id));
  if (!response.ok) throw new Error(`${id}: ${response.status}`);
  await cache.put(address(id), response.clone());
  return response.arrayBuffer();
}
async function saveAll(files, step = () => {}) {
  const waiting = files.map(({id}) => id);
  let done = 0;
  await Promise.all(Array.from({length: 6}, async () => { while (waiting.length) { await bytesOf(waiting.pop()); step(++done, files.length); } }));
}

/** The release in use. A page keeps the one it started with, and the next time the app is opened it moves to the newest saved one. */
let list;
async function savedList(key) {
  if (list) return list;
  const saved = await (await caches.open(SAVED)).match(LIST);
  // A saved list from before a password change cannot be opened, so it counts as none.
  try { return saved ? (list = await readList(key, await saved.arrayBuffer())) : undefined; } catch { return undefined; }
}
/** Looks for a new release, and saves all of it but the voice clips and photos. Says which release is now saved, or undefined if the password was changed. */
async function update(key, step) {
  const response = await fetch(LIST, {cache: 'no-store'});
  if (!response.ok) throw new Error(`list: ${response.status}`);
  const copy = response.clone(), data = await response.arrayBuffer(), cache = await caches.open(SAVED);
  let next;
  // A list that this key cannot open means that the password was changed, or that something else answered, such as the login page of a hotel's Wi-Fi.
  try { next = await readList(key, data); } catch (error) {
    if (!(await lockChanged())) throw error;
    list = undefined;
    await forgetKey();
    return undefined;
  }
  const saved = await cache.match(LIST), had = saved && await readList(key, await saved.arrayBuffer()).catch(() => undefined);
  if (next.release !== had?.release) {
    await saveAll(Object.entries(next.files).filter(([path]) => !LATER.test(path)).map(([, file]) => file), step);
    await cache.put(LEFTOVERS, new Response(''));
    await cache.put(LIST, copy);
  } else if (list?.release === next.release && await cache.match(LEFTOVERS)) {
    // The files of the release before go only now: until the app was opened again, a page could still ask for them.
    const used = new Set([LIST, ...Object.values(next.files).map(({id}) => `locked/${id}`)].map((path) => new URL(path, self.registration.scope).href));
    await Promise.all((await cache.keys()).filter(({url}) => !used.has(url)).map((request) => cache.delete(request)));
  }
  return next.release;
}

/** The answer, or `other` if it takes too long. An iPhone's storage sometimes never answers, and waiting for it would leave the screen blank. */
const within = (work, time, other) => Promise.race([work, new Promise((resolve) => setTimeout(resolve, time, other))]);
const reply = async (key, file) => new Response(await decrypt(key, await bytesOf(file.id)), {headers: {'content-type': file.type, 'cache-control': 'no-store'}});

/** The saved app's page, if this device has it. */
async function savedPage() {
  const key = await readKey();
  if (!key) return undefined;
  list = undefined;
  const file = (await savedList(key))?.files['index.html'];
  return file && await (await caches.open(SAVED)).match(address(file.id)) ? {key, page: await reply(key, file)} : undefined;
}
/** Opens the town game, which is saved the first time it is opened. A device that cannot open it goes to the app, which knows what to do. */
async function openTown(request) {
  const key = await within(readKey(), 3000), file = key && (await within(savedList(key), 3000))?.files['town/index.html'];
  try { if (file) return await reply(key, file); } catch { /* It was never saved here, and there is no connection. */ }
  return fetch(request); // gate/town/index.html, which goes to the app and keeps what follows the #.
}
/** Saves the whole game, so that its voices also work the first time without a connection. */
async function saveTown() {
  const key = await readKey(), now = key && await savedList(key);
  if (now) await saveAll(Object.entries(now.files).filter(([path]) => path.startsWith('town/')).map(([, file]) => file));
}
/** Opens the app from what is saved, at once, and looks for a new release after that. Without a saved copy the password screen opens: it can show how far the download is. */
async function openApp(request, opened) {
  const saved = await within(savedPage().catch(() => undefined), 3000);
  opened(saved?.key);
  return saved ? saved.page : fetch(request);
}
async function lookForNew(key) {
  if (!key) return;
  const before = list?.release, release = await update(key);
  if (release && release !== before) for (const page of await self.clients.matchAll({type: 'window'})) page.postMessage({release});
}
async function answer(request, path) {
  const key = await readKey();
  if (!key) return fetch(request);
  const file = (await savedList(key))?.files[path];
  return file ? reply(key, file) : new Response('Not found', {status: 404});
}

self.addEventListener('install', () => self.skipWaiting());
// Also clears the copies that were kept before the app had a password.
self.addEventListener('activate', (event) => event.waitUntil(caches.keys().then((names) => Promise.all(names.filter((name) => name.startsWith('kanji-') && name !== SAVED).map((name) => caches.delete(name)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || !url.href.startsWith(self.registration.scope) || PUBLIC.test(url.pathname)) return;
  const path = decodeURIComponent(url.pathname.slice(new URL(self.registration.scope).pathname.length)) || 'index.html';
  if (event.request.mode !== 'navigate') { event.respondWith(answer(event.request, path)); return; }
  if (path === 'town') { event.respondWith(Response.redirect(`${self.registration.scope}town/`)); return; }
  if (path === 'town/' || path === 'town/index.html') { event.respondWith(openTown(event.request)); event.waitUntil(saveTown().catch(() => {})); return; }
  event.waitUntil(new Promise((resolve) => { event.respondWith(openApp(event.request, resolve)); }).then(lookForNew).catch(() => {}));
});
// The password screen asks for the whole app, and hears how far it is.
self.addEventListener('message', (event) => {
  const [port] = event.ports;
  if (!event.data?.open || !port) return;
  event.waitUntil((async () => {
    const key = await readKey();
    port.postMessage(key && await update(key, (done, of) => port.postMessage({done, of})) ? {ready: true} : {locked: true});
  })().catch(() => port.postMessage({failed: true})));
});
// The app asks for the clips and photos it will need.
self.addEventListener('message', (event) => {
  const wanted = event.data?.keep;
  if (Array.isArray(wanted)) event.waitUntil(readKey().then(async (key) => { const now = key && await savedList(key); if (now) await saveAll(wanted.map((path) => now.files[path]).filter(Boolean)); }).catch(() => {}));
});
