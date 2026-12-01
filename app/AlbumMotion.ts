import { activationEase, perspectiveZoom, returnPresentation } from "./ShopifyMotion";
import { Easing, reduceMotion, type AnimatedValue } from "nsh";

// Timings and curves of the album shelf at shopify.com/editions, in milliseconds.
export const liftMs = 1000;
export const dropMs = 400;
export const pullMs = 700;
export const introMs = 400;
export const staggerMs = 75;
/** How far a cover rises off its shelf, as a share of its side, and how far it leans back at rest, in degrees. */
export const rise = 0.107;
export const recline = 14.9;
/** How far the camera is from the shelves, in cover sides. */
export const camera = 18.1;
/** The detail view shows a cover this many times its size on the shelf. */
export const closeUp = 1.58;
export const outQuart = Easing.out(Easing.poly(4));
export const inQuart = Easing.in(Easing.poly(4));
// SwiftUI's spring(response: 0.35, dampingFraction: 0.85) of the CD cabinet.
export const spineSpring = { stiffness: 322, damping: 30.5, mass: 1 };

/** A spine on the shelf: its size, how far it comes up under the pointer, and how fast it is falling when it is put back,
 * in points a second. `thickness` is how thick that makes an album, as a share of its cover's side. */
export const spine = { width: 33, height: 301, lift: 18, fall: 300 };
export const thickness = spine.width / spine.height;
// Cabinet CD jewel case transition: immediate pull-out feedback, overlapping lift/forward/turn/scale,
// soft weighted deceleration with no bounce, and proportional interruptible reversal.
export const takeMs = 700;
export const putBackMs = 700;
export const calmMs = 160;
export const out = 0.095;
const liftCurve = Easing.out(Easing.cubic);
const leadCurve = Easing.out(Easing.quad);
const glideCurve = Easing.bezier(0.18, 0.9, 0.22, 1);
const returnCurve = Easing.bezier(0.26, 0.04, 0.18, 1);
const settleCurve = Easing.inOut(Easing.cubic);

type Ended = Promise<{ finished: boolean }>;
type Frame = { offset: number; value: number; easing?: Easing };

export function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}

export function scaledMs(baseMs: number, fraction: number) {
  return Math.round(baseMs * (0.35 + 0.65 * clamp01(fraction)));
}

function play(value: AnimatedValue, frames: Frame[], duration: number): Ended {
  if (reduceMotion()) { value.set(frames[frames.length - 1]!.value); return Promise.resolve({ finished: true }); }
  return value.keyframes(frames, { duration });
}

export type CasePose = { x: number; y: number; scale: number; turn: number; progress: number };
export type CaseChannels = {
  x: AnimatedValue;
  y: AnimatedValue;
  scale: AnimatedValue;
  turn: AnimatedValue;
  progress: AnimatedValue;
};

/** Pulls a CD jewel case off the shelf and turns it to face the viewer with overlapping motion. */
export function takeOutCase(c: CaseChannels, from: CasePose, clearHeight: number): Ended {
  const remaining = clamp01(1 - from.progress);
  const duration = scaledMs(takeMs, remaining);
  if (reduceMotion()) {
    c.x.set(0); c.y.set(0); c.scale.set(1); c.turn.set(0);
    return c.progress.timing(1, { duration: calmMs, easing: outQuart });
  }
  const apex = Math.min(from.y, 0) - clearHeight * remaining;
  c.progress.timing(1, { duration, easing: glideCurve });
  play(c.x, [
    { offset: 0, value: from.x, easing: leadCurve },
    { offset: 0.12, value: from.x * 0.93, easing: glideCurve },
    { offset: 1, value: 0 },
  ], duration);
  play(c.y, remaining > 0.2 ? [
    { offset: 0, value: from.y, easing: liftCurve },
    { offset: 0.22, value: apex, easing: glideCurve },
    { offset: 1, value: 0 },
  ] : [
    { offset: 0, value: from.y, easing: glideCurve },
    { offset: 1, value: 0 },
  ], duration);
  play(c.turn, [
    { offset: 0, value: from.turn, easing: leadCurve },
    { offset: 0.12, value: from.turn * 0.92, easing: glideCurve },
    { offset: 1, value: 0 },
  ], duration);
  return pullPerspective(c.scale, from.scale, 1, duration);
}

/** Returns a CD jewel case continuously from its current pose back into its shelf slot. */
export function putBackCase(c: CaseChannels, from: CasePose, home: { x: number; y: number; scale: number }, clearHeight: number): Ended {
  const traveled = clamp01(from.progress);
  const duration = scaledMs(putBackMs, traveled);
  if (reduceMotion()) {
    return c.progress.timing(0, { duration: calmMs, easing: outQuart });
  }
  c.progress.timing(0, { duration, easing: returnCurve });
  c.x.timing(home.x, { duration, easing: returnCurve });
  // Turn square to the spine slightly before sliding straight down into the row.
  play(c.turn, [
    { offset: 0, value: from.turn, easing: returnCurve },
    { offset: 0.86, value: 90 },
    { offset: 1, value: 90 },
  ], duration);
  if (traveled > 0.25) {
    const hoverOverSlot = Math.min(from.y, home.y - clearHeight * Math.min(1, traveled));
    play(c.y, [
      { offset: 0, value: from.y, easing: returnCurve },
      { offset: 0.78, value: hoverOverSlot, easing: settleCurve },
      { offset: 1, value: home.y },
    ], duration);
  } else {
    c.y.timing(home.y, { duration, easing: returnCurve });
  }
  return pullPerspective(c.scale, from.scale, home.scale, duration);
}

/** Moves a value along the pull-out curve: a cubic ease-in over the first 30%, then a cubic ease-out. */
export function pull(value: AnimatedValue, from: number, to: number): Ended {
  if (reduceMotion()) { value.set(to); return Promise.resolve({ finished: true }); }
  return value.keyframes([
    { offset: 0, value: from, easing: Easing.in(Easing.cubic) },
    { offset: 0.3, value: from + (to - from) * 0.3, easing: Easing.out(Easing.cubic) },
    { offset: 1, value: to },
  ], { duration: pullMs });
}

/** Leans a cover after the pointer on a loose spring; `reach` is the largest angle about x and y, in degrees. */
export function lean(rx: AnimatedValue, ry: AnimatedValue, at: { x: number; y: number }, size: number, reach: [number, number], mass = 1) {
  if (reduceMotion() || size <= 0) return;
  const spring = { stiffness: 80, damping: 6, mass };
  rx.spring(reach[0] * (2 * at.y / size - 1), spring);
  ry.spring(reach[1] * (2 * at.x / size - 1), spring);
}

export function settle(rx: AnimatedValue, ry: AnimatedValue) {
  rx.timing(0, { duration: dropMs * 2, easing: outQuart });
  ry.timing(0, { duration: dropMs * 2, easing: outQuart });
}

export function pullPerspective(value: AnimatedValue, from: number, to: number, duration = pullMs): Ended {
  if (reduceMotion()) { value.set(to); return Promise.resolve({ finished: true }); }
  return value.keyframes(Array.from({ length: 61 }, (_, i) => ({
    offset: i / 60, value: from * perspectiveZoom(activationEase(i / 60), to / from), easing: Easing.linear,
  })), { duration });
}
export function returnChrome(value: AnimatedValue, initial: number, backdrop = false): Ended {
  if (reduceMotion()) return value.timing(0, { duration: calmMs });
  return value.keyframes(Array.from({ length: 49 }, (_, i) => {
    const state = returnPresentation(i / 48 * 760, initial);
    return { offset: i / 48, value: backdrop ? state.backdrop : state.chrome * initial, easing: Easing.linear };
  }), { duration: 760 });
}
