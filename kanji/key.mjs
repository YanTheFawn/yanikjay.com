// The key that opens the app. The password itself is never saved or sent anywhere.
const bytes = (text) => Uint8Array.from(atob(text), (character) => character.charCodeAt(0));

/** The content key, or null if the password is wrong. The key it returns cannot be copied out of the browser. */
export async function openLock({salt, rounds, iv, key}, password) {
  const typed = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFKC').trim()), 'PBKDF2', false, ['deriveKey']);
  const wrapping = await crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt: bytes(salt), iterations: rounds}, typed, {name: 'AES-GCM', length: 256}, false, ['unwrapKey']);
  try { return await crypto.subtle.unwrapKey('raw', bytes(key), wrapping, {name: 'AES-GCM', iv: bytes(iv)}, 'AES-GCM', false, ['decrypt']); } catch { return null; }
}

// sw.js reads the same place.
const open = () => new Promise((resolve, reject) => {
  const request = indexedDB.open('kanji-key', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('key');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
const run = async (mode, act) => { const db = await open(); return new Promise((resolve, reject) => { const request = act(db.transaction('key', mode).objectStore('key')); request.onsuccess = () => { db.close(); resolve(request.result); }; request.onerror = () => { db.close(); reject(request.error); }; }); };
export const readKey = () => run('readonly', (store) => store.get('key')).catch(() => undefined);
/** Also keeps which lock the key is for, so that sw.js can tell a changed password from a bad connection. */
export const saveKey = async (key, {salt}) => { await run('readwrite', (store) => store.put(salt, 'lock')); await run('readwrite', (store) => store.put(key, 'key')); };
