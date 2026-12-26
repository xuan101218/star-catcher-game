export const GAME_SECONDS = 60;
export const MAX_LIVES = 3;
export const WIDTH = 900;
export const HEIGHT = 540;

export function initialState() {
  return { score: 0, lives: MAX_LIVES, time: GAME_SECONDS, combo: 0, running: false, paused: false };
}

export function collect(state) {
  const combo = state.combo + 1;
  return { ...state, combo, score: state.score + 10 + (combo % 5 === 0 ? 25 : 0) };
}

export function hit(state) {
  return { ...state, combo: 0, lives: Math.max(0, state.lives - 1) };
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function overlaps(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y) < a.radius + b.radius;
}
