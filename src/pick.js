// What a picked file is, no matter what it is called: the beginning of it tells. And which file of a whole folder is a ground, a building or a picture that belongs to one.
import { isPack } from './ownmap.js';
import { headOfSquare } from './squares.js';
import { openZip } from './zip.js';

const HEAD = 65536, MOST = 4000, PICTURE = /\.(png|jpe?g|webp|gif|bmp|tga)$/i, MODEL = /\.(glb|gltf|fbx|obj)$/i, NUMBERS = /\.(txt|csv|tsv|asc)$/i, HELP = /\.(mtl|bin)$/i, PACK = /\.dfmap$/i, KNOWN = [PICTURE, MODEL, NUMBERS, HELP, PACK], known = n => KNOWN.some(r => r.test(n));
const JUNK = /(^|\/)(\.|__MACOSX\/|Thumbs\.db$|desktop\.ini$)/i, PAPER = /\.(md|html?|json|pdf|url|lnk|js|css|rtf|docx?)$/i, GROUND = /(^|[^a-z])(ground|terrain|landscape|island|world|maps?|level|heights?|heightmap)([^a-z]|$)/i, DULL = /^(model|mesh|scene|object|untitled|source|export)$/i;
const WHY = {
  blend: 'it is a Blender file. Open it in Blender and save it with File, Export, glTF 2.0 (.glb)', zip: 'it is a packed folder that cannot be opened here. Unpack it first, then choose the folder',
  game: 'it comes straight out of another game. It belongs to the people who made that game and cannot be used here. Take models that you made or are allowed to share, as .glb, .fbx or .obj',
  none: 'it is no 3D model, no picture and no ground in numbers. Only the program it comes from can read it: save it there as .glb, .fbx or .obj',
};
const base = p => p.split('/').pop(), bare = n => known(n) ? n.replace(/\.\w+$/, '') : n, pathOf = f => f.path || f.webkitRelativePath || f.name;

/** looks into a file. @returns the ending it should have, 'square' (a piece of a ground), or 'paper' (a text for people), 'blend', 'zip', 'game', or null when nobody knows */
export async function kindOf(f) {
  const b = new Uint8Array(await f.slice(0, HEAD).arrayBuffer()), at = (s, i = 0) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0)); if (!b.length) return null;
  if (at('glTF')) return 'glb'; if (isPack(b)) return 'dfmap'; if (at('Kaydara FBX Binary')) return 'fbx'; if (at('\x89PNG')) return 'png'; if (at('\xff\xd8\xff')) return 'jpg'; if (at('RIFF') && at('WEBP', 8)) return 'webp'; if (at('GIF8')) return 'gif'; if (at('BLENDER')) return 'blend'; if (at('PK\x03\x04')) return 'zip'; if (headOfSquare(b, f.size)) return 'square';
  const t = new TextDecoder().decode(b).replace(/^\ufeff/, ''); if (/[\0-\x08\x0e-\x1f]/.test(t)) return /\w*Game\/Content\//.test(t.slice(0, 2000)) ? 'game' : null;   // nobody types such signs: not a text
  if (/^\s*\{/.test(t)) { if (f.size > 2e8) return null; try { return JSON.parse(b.length < f.size ? await f.text() : t).asset?.version ? 'gltf' : 'paper'; } catch { return 'paper'; } }
  if (/^\s*;\s*FBX|FBXHeaderExtension\s*:/.test(t)) return 'fbx'; if (/^\s*newmtl\s/m.test(t)) return 'mtl'; if (/^\s*v\s+[-+\d.]\S*\s+[-+\d.]\S*\s+[-+\d.]/m.test(t)) return 'obj';
  const L = t.split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#') && !/^size\b/i.test(s)); return L.length && L.slice(0, 20).every(s => /^[-+\d.eE\s,;]+$/.test(s)) && L[0].split(/[\s,;]+/).filter(Boolean).length > 1 ? 'txt' : 'paper';
}
/** packed folders (.zip) among the picked files are opened. @returns { list: all files, bad: [{ name, why }] } */
export async function unzipped(list, tell) {
  const out = [], bad = []; for (const f of list) { if (!/\.zip$|^[^.]+$/i.test(f.name) || await kindOf(f) !== 'zip') { out.push(f); continue; } try { out.push(...await openZip(f, tell, MOST)); } catch (e) { bad.push({ name: f.name, why: e.message }); } } return { list: out, bad };
}
/** a file under a name that says what it is */
async function look(f, folder) {
  const path = pathOf(f), n = base(path), out = (file, name) => { const g = name === file.name ? file : new File([file], name); return { file: g, path, dir: path.split('/').slice(0, -1).join('/') }; }; if (PICTURE.test(n)) return out(f, n); const k = await kindOf(f); if (k === 'square') return { ...out(f, n), square: true };
  if (!k || WHY[k] || k === 'paper') { if (known(n) && !(folder && k === 'paper' && NUMBERS.test(n))) return out(f, n); return k === 'paper' && folder ? null : { bad: { name: folder ? path.split('/').slice(1).join('/') || n : n, why: WHY[k] || WHY.none }, ...out(f, n) }; }
  const same = known(n) && ((k === 'txt' && NUMBERS.test(n)) || n.toLowerCase().endsWith('.' + k)); return out(f, same ? n : `${bare(n)}.${k}`);
}
/**
 * Sorts what was picked. folder: it was a whole folder, so papers and other things that lie around are left out quietly, and the names say what is the ground.
 * @returns { packs, grounds, models, squares, bad: [{ name, why }] }, the first four as lists of { file, path, others: pictures and more that belong to it }
 */
export async function sorted(list, folder, tell = () => {}) {
  const L = [...list].filter(f => !JUNK.test(pathOf(f)) && !(folder && PAPER.test(pathOf(f)))), S = { packs: [], grounds: [], models: [], squares: [], bad: [] }, helps = []; if (L.length > MOST) throw new Error(`there are ${L.length} files in it, the Maker takes up to ${MOST} at once. Choose a smaller folder`);
  for (let i = 0; i < L.length; i += 24) { tell(i, L.length); for (const r of await Promise.all(L.slice(i, i + 24).map(f => look(f, folder)))) { if (!r) continue; const n = r.file.name; if (r.square) S.squares.push(r); else if (r.bad) { S.bad.push(r.bad); helps.push(r); } else (PACK.test(n) ? S.packs : NUMBERS.test(n) ? S.grounds : MODEL.test(n) ? S.models : helps).push(r); } }
  if (folder) {   // models that are called ground, island, map ... or lie in a folder with such a name. the biggest of them is it
    const inside = r => r.path.split('/').slice(1).join('/'), G = S.models.filter(r => GROUND.test(inside(r).replace(/\.\w+$/, ''))).sort((a, b) => b.file.size - a.file.size); if (G.length && (G.length < S.models.length || G.length === 1)) { S.grounds.unshift(G[0]); S.models = S.models.filter(r => r !== G[0]); }
    for (const r of [...S.models, ...S.grounds]) { const up = r.dir.split('/').pop(), m = /^(.*)(\.\w+)$/.exec(r.file.name); if (up && DULL.test(m[1])) r.file = new File([r.file], up + m[2]); }   // house/model.obj is the house
  }
  for (const r of [...S.models, ...S.grounds]) r.others = helps.filter(q => q.dir !== r.dir).concat(helps.filter(q => q.dir === r.dir)).map(q => q.file);   // of two pictures with one name the one next to the model counts
  return S;
}
/** what was dropped on the page, with everything that is inside of dropped folders */
export async function dropped(data) {
  const E = [...data.items || []].map(i => i.webkitGetAsEntry?.()).filter(Boolean), plain = [...data.files]; if (!E.some(e => e.isDirectory)) return plain; const out = [];
  const walk = async e => { if (out.length > MOST) return; if (e.isFile) { const f = await new Promise((y, n) => e.file(y, n)).catch(() => null); if (f) { f.path = e.fullPath.replace(/^\//, ''); out.push(f); } return; } const R = e.createReader(); for (;;) { const L = await new Promise((y, n) => R.readEntries(y, n)).catch(() => []); if (!L.length) break; for (const x of L) await walk(x); } }; for (const e of E) await walk(e); return out;
}
