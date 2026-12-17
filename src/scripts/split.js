// Big headings split into their two colours under the mouse, the same way they do as they arrive.
// The split follows the mouse, stretches with its speed and springs back when it leaves.
const REST = 0.05; // how far apart the colours sit while the mouse is still, in letter heights
const MOST = 0.16;

const split = (heading) => {
  let ghost, size, raf = 0, then = 0, over = false;
  const mouse = { x: 0, y: 0 }, at = { x: 0, y: 0 }, pull = { x: 0, y: 0 }, gap = { x: 0, y: 0 }, speed = { x: 0, y: 0 };

  const frame = (now) => {
    const t = Math.max(0, Math.min(0.032, (now - then) / 1000));
    then = now;
    const length = Math.hypot(pull.x, pull.y);
    let still = !over || length < 1;
    for (const k of ['x', 'y']) {
      const limit = length > MOST * size ? (MOST * size) / length : 1;
      let goal = over ? pull[k] * limit : 0;
      if (over && k === 'x' && Math.abs(goal) < REST * size) goal = REST * size * (pull.x < 0 ? -1 : 1);
      speed[k] += ((goal - gap[k]) * 190 - speed[k] * 13) * t;
      gap[k] += speed[k] * t;
      pull[k] *= Math.pow(0.002, t);
      at[k] += (mouse[k] - at[k]) * Math.min(1, t * 16);
      if (Math.abs(goal - gap[k]) > 0.3 || Math.abs(speed[k]) > 8 || (over && Math.abs(mouse[k] - at[k]) > 0.5)) still = false;
      ghost.style.setProperty(`--${k}`, `${at[k].toFixed(1)}px`);
      ghost.style.setProperty(`--d${k}`, `${gap[k].toFixed(2)}px`);
    }
    // Nothing runs once the colours have settled, whether the mouse is resting here or has gone.
    raf = still ? 0 : requestAnimationFrame(frame);
    if (still && !over) {
      ghost.remove();
      ghost = null;
    }
  };
  const wake = () => {
    if (raf || !ghost) return;
    then = performance.now();
    raf = requestAnimationFrame(frame);
  };

  heading.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    if (!ghost) {
      // A copy of the words sits behind the real ones and carries the colours. It only exists while it is needed.
      size = parseFloat(getComputedStyle(heading).fontSize);
      ghost = document.createElement('span');
      ghost.className = 'ghost';
      ghost.setAttribute('aria-hidden', 'true');
      ghost.append(...[...heading.childNodes].map((n) => n.cloneNode(true)));
      heading.append(ghost);
      gap.x = gap.y = speed.x = speed.y = pull.x = pull.y = 0;
    }
    const box = ghost.getBoundingClientRect();
    const x = e.clientX - box.left, y = e.clientY - box.top;
    if (over) {
      pull.x += (x - mouse.x) * 0.55;
      pull.y += (y - mouse.y) * 0.55;
    } else if (!raf) Object.assign(at, { x, y });
    mouse.x = x;
    mouse.y = y;
    over = true;
    wake();
  }, { passive: true });
  ['pointerleave', 'pointercancel'].forEach((type) => heading.addEventListener(type, () => { over = false; wake(); }));
};

if (!matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)').matches) {
  document.querySelectorAll('.fluid :is(h1, h2), .say h3, .plan h3').forEach(split);
}
