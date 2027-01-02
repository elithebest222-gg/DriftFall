// Players you reported. Nobody behind this page reads reports, so they work where they can: on your own device the name is not shown any more.
const KEY = 'driftfall.reported', clean = n => String(n ?? '').trim().toLowerCase().slice(0, 24); let list = null;
const read = () => { if (!list) { list = new Set(); try { const a = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(a)) for (const n of a.slice(-200)) if (typeof n === 'string') list.add(clean(n)); } catch { /* nothing kept, or this browser keeps nothing */ } } return list; };
export const isReported = name => read().has(clean(name));
export function report(name) { const n = clean(name); if (!n) return false; read().add(n); try { localStorage.setItem(KEY, JSON.stringify([...list].slice(-200))); } catch { /* it holds until the page is closed */ } return true; }
/** the name as it may be shown here */
export const shownName = name => isReported(name) ? 'Player' : name;
