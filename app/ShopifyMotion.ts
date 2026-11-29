// Equations from design-engineering-library, cases/shopify-editions at 8a93d89.
export const clamp = (x: number, min = 0, max = 1) => Math.max(min, Math.min(max, x));
export const narrowFlightMs = 900;
export function activationEase(t: number) {
  t = clamp(t);
  return t < .3 ? .3 * (t / .3) ** 3 : 1 - .7 * ((1 - t) / .7) ** 3;
}
export function perspectiveZoom(t: number, full = 2.1) {
  return 1 / (1 - (1 - 1 / full) * clamp(t));
}
function cubic(a: number, b: number, c: number, d: number, t: number) {
  const u = 1 - t;
  return a*u**3 + 3*b*u*u*t + 3*c*u*t*t + d*t**3;
}
export function narrowIntro(index: number, count: number, time: number) {
  const visibleAt = (count - 1 - index) * 161;
  if (time < visibleAt) return null;
  const seconds = Math.max(0, (time - visibleAt - 10) / 1000);
  const frequency = Math.sqrt(190 - 8 * 8);
  return seconds >= 1 ? 1 : 1 - Math.exp(-8 * seconds) * (Math.cos(frequency * seconds) + 8 / frequency * Math.sin(frequency * seconds));
}
export function narrowPose(index: number, scroll: number, flight = 0, intro = 1, smoothing = clamp(scroll - index)) {
  const z = .9 - index * .15, t = clamp(flight);
  return {
    y: cubic(.585, 3.085, 3.585, 3.1, t) - .01,
    z: cubic(z, z - .8, -.3, 0, t) + .2,
    pitch: -.1 + (-Math.PI / 6 + .1) * intro + (-.1 + Math.PI / 6) * smoothing * intro,
    liftPitch: -.855 * (t < .5 ? 2*t*t : 1 - 2*(1-t)**2),
  };
}
// A projected plane expressed using NSH's perspective/scale/rotateX transforms.
export function narrowPlane(p: ReturnType<typeof narrowPose>, width: number, height: number) {
  const uy = 1.5 / Math.hypot(9, 1.5), uz = 9 / Math.hypot(9, 1.5);
  const halfFov = Math.tan(12.5 * Math.PI / 180);
  const distance = 1.15 * height / (halfFov * width);
  const pivot = .585;
  const y0 = pivot * Math.cos(p.pitch) - pivot;
  const z0 = pivot * Math.sin(p.pitch);
  const y = y0 * Math.cos(p.liftPitch) - z0 * Math.sin(p.liftPitch) + p.y;
  const z = y0 * Math.sin(p.liftPitch) + z0 * Math.cos(p.liftPitch) + p.z;
  const depth = distance - uz * (y - .64) - uy * z;
  const focal = height * 1.3 / (2 * halfFov);
  const scale = focal / depth;
  const angle = p.pitch + p.liftPitch;
  const centerY = height / 2 - scale * (uy * (y - .64) - uz * z);
  const sine = -(uz * Math.cos(angle) + uy * Math.sin(angle));
  const cosine = uy * Math.cos(angle) - uz * Math.sin(angle) + (centerY - height / 2) * sine / focal;
  return { x: width / 2, y: centerY, side: scale * 1.168, perspective: focal,
    tilt: Math.atan2(sine, cosine) * 180 / Math.PI, scaleY: Math.hypot(sine, cosine) };
}
export function returnPresentation(age: number, initialBackdrop: number) {
  const fade = (start: number, end: number) => { const t = clamp((age - start) / (end - start)); return 1 - t*t*(3 - 2*t); };
  return { chrome: fade(180, 655), backdrop: initialBackdrop * fade(170, 760) };
}
