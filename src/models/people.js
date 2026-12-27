// The people: which figure belongs to which character. The skins of the page (custom/skins.json) are put in here by custom.js.
import * as THREE from '../../vendor/three/three.module.js';
import { Body, makeRig, c } from './body.js';
import { PLAIN, madeLook } from './made.js';

const plain = body => madeLook({ ...PLAIN, body });
/** ranger: whoever has no skin (config.js: skinFor). plain_m and plain_f: the bare figure of either body, for the workshop pages */
export const LOOKS = { ranger: plain('m'), plain_m: plain('m'), plain_f: plain('f') };

const built = {};
/** shared geometry for one look */
export function personGeometry(id) { if (built[id]) return built[id]; const d = LOOKS[id], l = new Body(d.sex, 3); l.jit = .05; d.make(l, c(d.skin)); const g = l.geometry(); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.9); return built[id] = g; }
/** a new rigged person: { model, mesh, skeleton } */
export function makePerson(id, material) {
  const d = LOOKS[id], bones = makeRig(d.sex), model = new THREE.Group(); model.add(bones[0]); model.updateMatrixWorld(true); const skeleton = new THREE.Skeleton(bones), mesh = new THREE.SkinnedMesh(personGeometry(id), material); model.add(mesh); mesh.bind(skeleton, new THREE.Matrix4()); mesh.castShadow = mesh.receiveShadow = true; return { model, mesh, skeleton, sex: d.sex };
}
