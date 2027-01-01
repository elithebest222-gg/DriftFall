// Regression tests for server-authoritative build/edit restrictions.
import assert from 'node:assert/strict';
import { ACTS } from '../src/acts.js';
import { FULL } from '../src/shapes.js';

function fixture() {
  const piece = { key: 'wall:test', kind: 'wall', dead: false, world: false, owner: { team: 0 }, o: { x: 0, y: 0, z: 0 }, max: 150, hp: 150 };
  let edits = 0;
  const actor = { alive: true, downed: false, mode: 'ground', team: 0, x: 0, y: 0, z: 0, clock: 1, char: { play() {} } };
  const game = {
    world: { structures: { pieces: new Map([[piece.key, piece]]), edit() { edits++; return true; } } },
    mode: { nobuild: false }, live: true, server: false,
    editFx() {}, stat() {},
  };
  return { game, actor, piece, editCount: () => edits };
}

const mask = 0b111101101; // valid centered door edit
{
  const { game, actor, editCount } = fixture();
  assert.equal(ACTS.edit(game, actor, 'wall:test', mask), true, 'a living grounded teammate can edit their own piece during a live match');
  assert.equal(editCount(), 1);
}
for (const [name, mutate] of [
  ['no-build mode', ({ game }) => { game.mode.nobuild = true; }],
  ['non-ground movement mode', ({ actor }) => { actor.mode = 'glide'; }],
  ['inactive match', ({ game }) => { game.live = false; }],
]) {
  const f = fixture(); mutate(f);
  assert.equal(ACTS.edit(f.game, f.actor, 'wall:test', mask), false, `editing is rejected during ${name}`);
  assert.equal(f.editCount(), 0, `no structure mutation occurs during ${name}`);
}
console.log('build/edit guard tests passed');
