// The light of a battle royale: day at the start, an orange evening, a blue night and a bright morning for the last circle. Near the storm the sky turns violet.
// Only colours change. Nothing on the map moves, and the sun stays where it is, so shadows and what you can see from where are the same all match long.
import * as THREE from '../vendor/three/three.module.js';
import { U } from './materials.js';
import { clamp, damp } from './util.js';

const C = c => new THREE.Color(c), soft = u => u * u * (3 - 2 * u);
/** sky above, sky at the horizon, haze, sun [colour, strength], light from above and below [colour, colour, strength], night (stars, moon, lamps in the houses) */
const light = (top, hor, fog, sun, hemi, night) => ({ top: C(top), hor: C(hor), fog: C(fog), sun: C(sun[0]), bright: sun[1], up: C(hemi[0]), down: C(hemi[1]), fill: hemi[2], night });
export const GOLD = light('#3b62d8', '#ffc98a', '#f2cfa6', ['#ffae52', 3.9], ['#c3c4f6', '#c08a52', 1.3], 0), DUSK = light('#3a3da8', '#ff9a5c', '#c9908f', ['#ff8f4a', 3], ['#a79fee', '#a06f62', 1.5], .2), NIGHT = light('#101f63', '#3f83c9', '#43709f', ['#a9c2ff', 2.1], ['#7fa6ff', '#47628a', 1.9], .85), STORM = light('#3c1b80', '#a964e6', '#8b58c9', ['#e0b8ff', 2.4], ['#ba94ff', '#6e5096', 1.5], .12);
/** how much of the storm is over, and the light at that moment. null: the map's own daylight */
const DAY = [[0, null], [.26, null], [.42, GOLD], [.54, DUSK], [.66, NIGHT], [.82, NIGHT], [.95, null], [1, null]];

export class Daylight {
  /** base: the look of the map or the season. worlds that are dark anyway keep their own light */
  constructor(world) { const o = world.look, K = this.base = light(o.sky[0], o.sky[1], o.fog, o.sun, o.hemi, o.night || 0); this.w = world; this.now = light('#000', '#000', '#000', ['#000', 0], ['#000', '#000', 0], 0); this.mix(this.now, K, K, 0); this.storm = 0; this.still = K.night > .2; }
  mix(o, a, b, u) { for (const k of ['top', 'hor', 'fog', 'sun', 'up', 'down']) o[k].lerpColors(a[k], b[k], u); for (const k of ['bright', 'fill', 'night']) o[k] = a[k] + (b[k] - a[k]) * u; return o; }
  /** passed: 0 to 1, how much of the storm is over. out: metres outside the circle, negative inside */
  update(dt, passed, out = -1e9) {
    let i = 1; const p = this.still ? 0 : clamp(passed); while (i < DAY.length - 1 && p > DAY[i][0]) i++; const [t0, a] = DAY[i - 1], [t1, b] = DAY[i], L = this.mix(this.now, a || this.base, b || this.base, soft(clamp((p - t0) / (t1 - t0))));
    const s = out > 0 ? .8 : .42 * soft(clamp(1 + out / 45)); this.storm = dt ? damp(this.storm, s, 2.2, dt) : s; if (this.storm > .002) this.mix(L, L, STORM, this.storm); this.paint(L);
  }
  paint(L) { const w = this.w, W = w.water?.material.uniforms; U.skyTop.value.copy(L.top); U.skyHor.value.copy(L.hor); U.night.value = L.night; w.scene.fog?.color.copy(L.fog); W?.fogC?.value.copy(L.fog); w.sun.color.copy(L.sun); w.sun.intensity = L.bright; w.hemi.color.copy(L.up); w.hemi.groundColor.copy(L.down); w.hemi.intensity = L.fill; }
}
