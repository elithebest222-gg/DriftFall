// Opens a packed folder (.zip) on this computer, one file after the other. Nothing is sent anywhere.
const LAST = 65557, ALL = 6e8, dec = new TextDecoder(), head = async (f, a, b) => new DataView(await f.slice(a, b).arrayBuffer());

/** unpacks one file. n: how big it says it is, more than that is never read */
async function inflate(blob, n) {
  const R = blob.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), out = new Uint8Array(n); let at = 0; for (;;) { const { done, value } = await R.read(); if (done) break; if (at + value.length > n) { R.cancel().catch(() => {}); throw new Error('it is damaged'); } out.set(value, at); at += value.length; } if (at !== n) throw new Error('it is damaged'); return out;
}
/** everything in a .zip as files with a path, like a folder that was picked. tell(i, n): how far it is. @throws what is wrong with it */
export async function openZip(file, tell = () => {}, most = 4000) {
  const from = Math.max(0, file.size - LAST), T = await head(file, from, file.size); let e = T.byteLength - 22; while (e >= 0 && T.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('it is damaged');
  const n = T.getUint16(e + 10, true), size = T.getUint32(e + 12, true), start = T.getUint32(e + 16, true); if (n === 65535 || start === 0xffffffff) throw new Error('it is too big. Unpack it first, then choose the folder'); if (n > most) throw new Error(`there are ${n} files in it, the Maker takes up to ${most} at once`);
  const D = await head(file, start, start + size), top = file.name.replace(/\.\w+$/, '') || 'zip', list = [], out = []; let sum = 0; for (let i = 0, p = 0; i < n; i++) {
    if (p + 46 > D.byteLength || D.getUint32(p, true) !== 0x02014b50) throw new Error('it is damaged'); const u = o => D.getUint16(p + o, true), v = o => D.getUint32(p + o, true), name = dec.decode(new Uint8Array(D.buffer, p + 46, u(28))).replace(/\\/g, '/').replace(/^\/+/, ''), q = { name, how: u(10), packed: v(20), size: v(24), at: v(42) }; if (u(8) & 1) throw new Error('it has a password. Unpack it first, then choose the folder'); p += 46 + u(28) + u(30) + u(32); if (name.endsWith('/')) continue; sum += q.size; list.push(q);
  }
  if (sum > ALL) throw new Error('there is too much in it for a browser. Unpack it first, then choose the folder');
  const one = async q => { const H = await head(file, q.at, q.at + 30); if (H.byteLength < 30 || H.getUint32(0, true) !== 0x04034b50) throw new Error('it is damaged'); const a = q.at + 30 + H.getUint16(26, true) + H.getUint16(28, true), part = file.slice(a, a + q.packed); if (q.how !== 0 && q.how !== 8) throw new Error('it is packed in a way the browser does not know. Unpack it first, then choose the folder'); const f = new File([q.how ? await inflate(part, q.size) : part], q.name.split('/').pop()); f.path = `${top}/${q.name}`; return f; };
  for (let i = 0; i < list.length; i += 16) { tell(i, list.length); out.push(...await Promise.all(list.slice(i, i + 16).map(one))); } return out;   // a few at once: each one waits for the page several times
}
