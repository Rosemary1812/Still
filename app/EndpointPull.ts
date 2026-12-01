// Endpoint motion is independent of the list index and scrollbar. The state is
// expressed in album spacings, so the same hinge applies at both narrow widths.
const unit = (x: number) => Math.max(0, Math.min(1, x));
const decay = (age: number, scale: number, shape: number) => Math.exp(-Math.pow(Math.max(0, age) / scale, shape));
const touchRise = {lag: 12, scale: 152, shape: 2.06};
const wheelRise = {lag: 29, scale: 128, shape: 1.68};
const wheelFall = {lag: 32, scale: 133, shape: 1.69};
export const touchTravel = 1.062;

export function terminalHinge() {
  let input: "touch" | "wheel" | null = null;
  let target = 0, settled = 0;
  let wheelDeadline = Infinity, touchReleased = Infinity;
  const steps: { time: number; delta: number; curve: typeof touchRise }[] = [];

  function clear() {
    steps.length = 0;
    input = null;
    target = settled = 0;
    wheelDeadline = touchReleased = Infinity;
  }

  function change(next: number, time: number) {
    if (Math.abs(next - target) < 1e-6) return false;
    const delta = next - target;
    const curve = input === 'touch' ? touchRise : delta > 0 ? wheelRise : wheelFall;
    steps.push({time, delta, curve});
    target = next;
    return true;
  }

  function advanceWheel(time: number) {
    if (time < wheelDeadline) return;
    // At the stop additional outward ticks no longer change the target. The
    // logical position can reset while the visible jacket is still returning.
    change(0, wheelDeadline);
    wheelDeadline = Infinity;
  }

  function pose(time: number) {
    if (!input) return 0;
    if (time - touchReleased > 1100) {clear();return 0;}
    while (steps.length && time - steps[0].time > 1100) { const step = steps.shift(); if (step) settled += step.delta; }
    let angle = settled;
    for (const {time: start, delta, curve} of steps) {
      angle += delta * (1 - decay(time - start - curve.lag, curve.scale, curve.shape));
    }
    // Paint may run ahead of an already timestamped wheel event still queued
    // for delivery. Project a pending return here, but commit its input state
    // only when the next wheel event supplies the chronological boundary.
    if (input === 'wheel' && time >= wheelDeadline) {
      angle -= target * (1 - decay(time - wheelDeadline - wheelFall.lag, wheelFall.scale, wheelFall.shape));
    }
    if (touchReleased < Infinity) {
      angle *= decay(time - touchReleased, 205 + 94 * target * target, 2.37);
    }
    return unit(angle);
  }

  function switchInput(kind: "touch" | "wheel", time: number) {
    const displayed = pose(time);
    clear();
    input = kind;
    settled = target = displayed;
  }

  return {
    clear, pose,
    touch(position: number, time: number) {
      if (!input && position <= 0) return;
      if (input !== 'touch' || touchReleased < Infinity) switchInput('touch', time);
      const x = Math.min(touchTravel, Math.max(0, position));
      change(unit(.98 * x - .028 * x ** 6), time);
    },
    release(time: number) {
      if (input === 'touch') touchReleased = time + 28;
    },
    wheelPosition(time: number) {
      advanceWheel(time);
      return input === 'wheel' ? target : pose(time);
    },
    wheel(position: number, time: number) {
      if (!input && position <= 0) return;
      if (input !== 'wheel') switchInput('wheel', time);
      advanceWheel(time);
      if (change(unit(position), time)) wheelDeadline = target > 0 ? time + 160 : Infinity;
    }
  };
}
