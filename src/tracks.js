// Movements in files without an ending: a skeleton as text, and behind it the turns and places of its bones as numbers. Only test.html reads them, for whoever has some on their own computer.
import * as THREE from 'three';
import { slotOf } from './moves.js';

const text = b => new TextDecoder().decode(b), START = '{"path":', LONG = 700;
const isHead = (b, size) => { if (b.byteLength < 16) return 0; const n = new DataView(b).getUint32(0, true); return n > 40 && n < size && text(new Uint8Array(b, 4, 8)) === START ? n : 0; };
export const isTracks = buf => isHead(buf, buf.byteLength) > 0;
/** what a file says it is, without reading all of it. @returns the way to it in the place it comes from ('Jump/Jump_Loop'), or null: it is something else */
export async function titleOf(file) { const b = await file.slice(0, LONG).arrayBuffer(); if (!isHead(b, file.size)) return null; const m = /^\{"path":"([^"]+)"/.exec(text(new Uint8Array(b, 4))); return m ? m[1].split('.')[0] : null; }

/** small changes to other movements, single poses, starts and stops, and the moving parts of weapons */
const PIECE = /additive|(^|_)AO(_|$)|_W$|_(start|stop|pivot|pose|poses|lean_center)(_|$)|transition|preview/i;
/** in a package: what somebody does only with a special thing, in a special place or as somebody special, and what is no movement that goes on */
const SPECIAL = /hoverboard|balloon|carry|carried|fireman|robot|[a-z]bot_|heavy|injured|zombie|npc|patrol|vehicle|mount|guard|noise|break(?!action)|turn|_to_|_(into|out|bounce)(_|$)|_(in|out)tro_cmm|blade|claw|saber|sledge|spear|s(c?)ythe|hammer|grappl|missile|fists?_|from_?standing|_glider$|_prop$|lobby|front_?end|skydive_death|swim.*elimin|divejump|swim_sprint_|reload_end|crouch_?sprint|sprint.*crouch|swim.*(dbno|downed)|(dbno|downed).*(swim|fall|death)|melee|minigun|bow(_|$)|sword|_copy$|foot_?forward|\.\d+$/i;
/** in a package: the plain ones, for the things that everybody has */
const PLAIN = /(^|\/)((AssaultRifle_FrontClip|Pistol_GripClip|SniperRifle_BoltAction|Launcher)_Reload_CMM|\w*PAReload_Loop_CMM|Swim_Sprint|HangGlider_Glide(_Left|_Right)?|Dive(_Left|_Right|_B_Down)?|(Mini|Slurp)\w*_Drinking_CMM|Death_(Fwd|DBNO)|TwoHanded_Loop_Swing[12]_InMotion\w*|\w*Bandages?_\w*Cycle)$/;
/** in a package: what fits a movement although it was made for something else, and which part of it is used (0 to 1). an idle pose of one moment is enough, moves.js lets it breathe */
const ALSO = [
  [/^Crouch_Consumable\w*_Pose_CM[MF]$/, 'crouch'], [/^Hoverboard_Jump_Land_CMM$/, 'land'], [/^GrapplingHook_Travel_Up$/, 'mantle'], [/^ConsumableLarge_Swim_S_Core$/, 'swimidle'], [/^Spear_Combo_Attack1_CMM$/, 'throw'], [/^Search_End$/, 'pickup'], [/^Search_Loop$/, 'chestopen'], [/^Search_Loop$/, 'reboot'], [/^DoorOpen$/, 'cardpick'], [/^DoorOpen$/, 'door'],
  [/^Patrol_Pistol_HitReact_A$/, 'hit', 0, .55], [/^Patrol_PumpkinLauncher_HitReact_A$/, 'hithead', 0, .55], [/^M_Jog_Melee_TwoHanded_E_ScaledForTurnInPlace$/, 'step'], [/^M_Jog_NoWep_N_Core$/, 'arms_jog'], [/^Walk_N_NoWeapon$/, 'arms_walk'], [/^Crouch_NoWeapon_N_Core$/, 'arms_crouch'], [/^DualPistol_Reload_CMM$/, 'reload_dual'],
  [/^AssaultRifle_Relaxed_Intro$/, 'stand_ar', .99, 1], [/^Melee_WideGrip_Equip_CMM$/, 'stand_pick', .98, 1], [/^Crouch_PistolRelaxed_N_Core$/, 'arms_pistol'],
  [/^(AR|AssaultRifle)_Equip(_CMM)?$/, 'equip'], [/^PumpShotgun_Equip\w*$/, 'equip_shotgun'], [/^Pistol_GripClip_Equip_CMM$/, 'equip_pistol'], [/^RPG_Equip$/, 'equip_launcher'], [/^DualPistol_Equip_CMM$/, 'equip_dual'],
  [/^FireCarry_Jog_N_CMM_Core$/, 'carry'], [/^FireCarry_Jog_N_DBNO_CMM$/, 'carried'], [/^FiremansCarry_Pickup_CMM$/, 'carry_up'], [/^FiremansCarry_Pickup_DBNO_CMM$/, 'carried_up'], [/^FiremansCarry_Drop_CMM$/, 'carry_down'], [/^FiremansCarry_Drop_DBNO_CMM$/, 'carried_down'],
], ONLY = /^(equip|door|arms_|carr|stand_)/;
/** the part of a movement that is used for a slot. @returns [from, to] or nothing */
export const partOf = (name, id) => ALSO.find(a => a[1] === id && a[2] !== undefined && a[0].test(name))?.slice(2);
/** which of many files is the best one for which movement. L: [{ title }], pack: they come out of a package, only what anybody can do is wanted, held like a rifle. @returns { slot: [the best one, the next best, ...] } */
export function sortOut(L, pack = false) {
  const out = {}, main = L.some(f => /\/MainPlayer\//.test(f.title)); for (const f of L) {
    const n = f.title.split('/').pop(), id = !PIECE.test(n) && (!main || /\/MainPlayer\//.test(f.title)) && slotOf(n); if (!id || pack && (SPECIAL.test(n) || f.an?.dur < .12 /* one single pose */)) continue; const is = (re, k) => re.test(f.title) ? k : 0;
    f.fit = is(/_Core(_|$)/, 3) + is(/two_?handed|THMelee/i, 2) + is(/NoWep|NoWeapon|_Default|_Base/, 1.5) + is(/AssaultRifle|_AR/, 1) + is(/_CMM|\/Male\/|\/M_/, 1) - is(/_CMF|\/Female\/|\/F_/, 1) - is(/heavy|injured|carr|zombie|npc|vehicle|mount|hoverboard|interrogat|emote|dance|minigun|bow|sword/i, 4) + (pack ? is(PLAIN, 9) + is(/ARRelaxed|Walk_\w+_NoWeapon|Sprint_(Default|AR|Pistol)$|Shotgun/i, 4) - is(/blueprint|pistol|smg|dual|launcher|consumable/i, /^(sprint|reload)_/.test(id) ? 0 : 3) : 0) - n.length * .03; (out[id] ||= []).push(f);
  }
  if (pack) { for (const id in out) if (ONLY.test(id)) delete out[id]; for (const f of L) for (const [re, id] of ALSO) if (re.test(f.title.split('/').pop())) (out[id] ||= []).push({ ...f, fit: 20, of: f }); }
  for (const id in out) out[id].sort((a, b) => b.fit - a.fit); return out;
}

/** @returns { root, clips, title, part: it is not a movement of its own but a small change to another one, bones }. up is z there and left is right, so everything is turned over */
export function readTracks(buf) {
  const n = isHead(buf, buf.byteLength), wrong = () => { throw new Error('it is damaged'); }; if (!n) wrong(); let J; try { J = JSON.parse(text(new Uint8Array(buf, 4, n))); } catch { wrong(); } if (!Array.isArray(J.bones) || !J.bones.length || !Array.isArray(J.seqs)) wrong(); const at = 4 + n + 15 & ~15, D = new DataView(buf), size = buf.byteLength;
  const root = new THREE.Group(), bones = J.bones.map(([name, up, p], i) => { const b = new THREE.Bone(); b.name = `${name}`.replace(/[^\w-]/g, '_'); b.position.set(p[0], -p[1], p[2]); b.quaternion.set(-p[3], p[4], -p[5], p[6]).normalize(); if (up >= i) wrong(); return b; }); J.bones.forEach(([, up], i) => (up < 0 ? root : bones[up]).add(bones[i]));
  const clips = J.seqs.map(s => {
    const T = [], times = k => Float32Array.from({ length: k }, (_, i) => k > 1 ? i / (k - 1) * s.len : 0); if (!(s.len > 0) || !Array.isArray(s.tracks)) wrong();
    for (const [i, q, nq, p, np] of s.tracks) {
      const b = bones[i]; if (!b || at + q + nq * 8 > size || at + p + np * 12 > size) wrong(); const v = new Float32Array(nq * 4), w = new Float32Array(np * 3);
      for (let k = 0; k < nq * 4; k++) v[k] = D.getInt16(at + q + k * 2, true) / 32767 * (k % 2 ? 1 : -1); for (let k = 0; k < np * 3; k++) w[k] = D.getFloat32(at + p + k * 4, true) * (k % 3 === 1 ? -1 : 1); if (nq) T.push(new THREE.QuaternionKeyframeTrack(b.name + '.quaternion', times(nq), v)); if (np && J.retarget?.[i] !== 1) T.push(new THREE.VectorKeyframeTrack(b.name + '.position', times(np), w));
    }
    return new THREE.AnimationClip(s.name || '', s.len, T);
  });
  const title = `${J.path}`.split('.')[0]; return { root, clips, title, part: J.seqs.some(s => s.additive) || PIECE.test(title.split('/').pop()), bones: bones.length };
}
