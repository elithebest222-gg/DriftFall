// Lets Node run the game's browser modules unchanged: "three" and "three/addons/..." come from vendor/, exactly like the import map in index.html.
import * as M from 'node:module';

const root = new URL('../vendor/three/', import.meta.url), find = s => s === 'three' ? new URL('three.module.js', root).href : s.startsWith('three/addons/') ? new URL('addons/' + s.slice(13), root).href : null;
if (M.registerHooks) M.registerHooks({ resolve(s, c, next) { const u = find(s); return u ? { url: u, format: 'module', shortCircuit: true } : next(s, c); } });
else M.register('data:text/javascript,' + encodeURIComponent(`const root=${JSON.stringify(root.href)};export async function resolve(s,c,next){const u=s==='three'?root+'three.module.js':s.startsWith('three/addons/')?root+'addons/'+s.slice(13):null;return u?{url:u,format:'module',shortCircuit:true}:next(s,c);}`));
