import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, collect, hit, clamp, overlaps, GAME_SECONDS, MAX_LIVES } from './logic.mjs';

test('新游戏从满时间、满生命、零分开始', () => {
  assert.deepEqual(initialState(), { score: 0, lives: MAX_LIVES, time: GAME_SECONDS, combo: 0, running: false, paused: false });
});
test('每五颗连续星星奖励 25 分，状态不可变', () => {
  const initial = initialState();
  let state = initial;
  for (let i = 0; i < 5; i++) state = collect(state);
  assert.equal(state.score, 75);
  assert.equal(state.combo, 5);
  assert.equal(initial.score, 0);
  assert.equal(collect(state).score, 85);
});
test('撞击中断连击且生命不低于零', () => {
  let state = collect(initialState());
  for (let i = 0; i < 5; i++) state = hit(state);
  assert.equal(state.combo, 0);
  assert.equal(state.lives, 0);
});
test('边界和圆形碰撞', () => {
  assert.equal(clamp(-10, 30, 870), 30);
  assert.equal(clamp(950, 30, 870), 870);
  assert.equal(overlaps({x: 0, y: 0, radius: 10}, {x: 15, y: 0, radius: 10}), true);
  assert.equal(overlaps({x: 0, y: 0, radius: 10}, {x: 21, y: 0, radius: 10}), false);
});
