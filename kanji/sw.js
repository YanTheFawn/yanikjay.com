// Opens the encrypted app for a device that has the key, and keeps the encrypted files so it works without a connection.
// Saved when the app asks for them, not with every release.
const LATER = /^(audio|signs|voices)\//;
const SAVED = 'kanji-locked-1', LIST = 'locked/list.bin', PUBLIC = /\/(sw\.js|gate\.mjs|key\.mjs|lock\.json|manifest\.webmanifest|icon-\d+\.png)$/;

const storeKey = (mode, act) => new Promise((resolve) => {
  const request = indexedDB.open('kanji-key', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('key');
  request.onerror = () => resolve(undefined);
  request.onsuccess = () => { const asked = act(request.result.transaction('key', mode).objectStore('key')); asked.onsuccess = () => { request.result.close(); resolve(asked.result); }; asked.onerror = () => { request.result.close(); resolve(undefined); }; };
});
const readKey = () => storeKey('readonly', (store) => store.get('key'));
const forgetKey = () => storeKey('readwrite', (store) => store.delete('key'));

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
async function saveAll(files) {
  const waiting = files.map(({id}) => id);
  await Promise.all(Array.from({length: 6}, async () => { while (waiting.length) await bytesOf(waiting.pop()); }));
}

let list;
async function savedList(key) {
  if (list) return list;
  const saved = await (await caches.open(SAVED)).match(LIST);
  // A saved list from before a password change cannot be opened, so it counts as none.
  try { return saved ? (list = await readList(key, await saved.arrayBuffer())) : undefined; } catch { return undefined; }
}
/** Looks for a new release. The device moves to it only once all of it but the voice clips and photos is saved. */
async function update(key) {
  const response = await fetch(LIST, {cache: 'no-store'});
  if (!response.ok) throw new Error(`list: ${response.status}`);
  const copy = response.clone(), data = await response.arrayBuffer();
  let next;
  // A list that this key cannot open means that the password was changed, or that something else answered, such as the login page of a hotel's Wi-Fi.
  try { next = await readList(key, data); } catch (error) {
    if (!(await lockChanged())) throw error;
    list = undefined;
    await forgetKey();
    return undefined;
  }
  if (next.release !== (await savedList(key))?.release) {
    await saveAll(Object.entries(next.files).filter(([path]) => !LATER.test(path)).map(([, file]) => file));
    const cache = await caches.open(SAVED);
    await cache.put(LIST, copy);
    list = next;
    const used = new Set([new URL(LIST, self.registration.scope).href, ...Object.values(next.files).map(({id}) => address(id))]);
    await Promise.all((await cache.keys()).filter(({url}) => !used.has(url)).map((request) => cache.delete(request)));
  }
  return next;
}

async function answer(request, path) {
  const key = await readKey();
  if (!key) return fetch(request);
  let now = await savedList(key);
  if (request.mode === 'navigate') {
    const newest = update(key);
    // With a saved copy, a slow connection does not hold the app up.
    try { now = now ? await Promise.race([newest, new Promise((resolve) => setTimeout(resolve, 4000, now))]) : await newest; } catch { newest.catch(() => {}); }
    if (!now) return fetch(request);
  }
  const file = now?.files[path];
  if (!file) return new Response('Not found', {status: 404});
  return new Response(await decrypt(key, await bytesOf(file.id)), {headers: {'content-type': file.type, 'cache-control': 'no-store'}});
}

self.addEventListener('install', () => self.skipWaiting());
// Also clears the copies that were kept before the app had a password.
self.addEventListener('activate', (event) => event.waitUntil(caches.keys().then((names) => Promise.all(names.filter((name) => name.startsWith('kanji-') && name !== SAVED).map((name) => caches.delete(name)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || !url.href.startsWith(self.registration.scope) || PUBLIC.test(url.pathname)) return;
  const path = decodeURIComponent(url.pathname.slice(new URL(self.registration.scope).pathname.length)) || 'index.html';
  event.respondWith(answer(event.request, path));
});
// The app asks for the clips and photos it will need.
self.addEventListener('message', (event) => {
  const wanted = event.data?.keep;
  if (Array.isArray(wanted)) event.waitUntil(readKey().then(async (key) => { const now = key && await savedList(key); if (now) await saveAll(wanted.map((path) => now.files[path]).filter(Boolean)); }).catch(() => {}));
});
