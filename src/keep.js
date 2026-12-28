// Things that stay in this browser: the map somebody is working on in the Maker, and the one they want to try in the game.
const open = () => new Promise((y, n) => { const q = indexedDB.open('driftfall-map', 1); q.onupgradeneeded = () => q.result.createObjectStore('map'); q.onsuccess = () => y(q.result); q.onerror = () => n(q.error); });
async function store(mode, f) { const db = await open(); try { return await new Promise((y, n) => { const t = db.transaction('map', mode), q = f(t.objectStore('map')); t.oncomplete = () => y(q.result); t.onerror = t.onabort = () => n(t.error); }); } finally { db.close(); } }
export const keep = (key, value) => store('readwrite', s => s.put(value, key)), drop = key => store('readwrite', s => s.delete(key));
export async function kept(key) { try { return await store('readonly', s => s.get(key)) || null; } catch (e) { console.warn('kept map:', e); return null; } }
