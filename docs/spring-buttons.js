/* Pointer-following light and damped springs. Native button actions stay intact. */
(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const states = new Map(), pointers = new Map();
  const keys = new Map();
  const active = new Set();
  const props = ['--button-x', '--button-y', '--button-sx', '--button-sy',
    '--button-light-x', '--button-light-y', '--button-light-alpha'];
  let frame = null, previous = 0;

  const channel = value => ({ value, speed: 0, target: value });
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const spring = (c, dt) => {
    c.speed += ((c.target - c.value) * 360 - c.speed * 25) * dt;
    c.value += c.speed * dt;
  };
  const still = c => Math.abs(c.value - c.target) < .001 && Math.abs(c.speed) < .01;
  const getButton = target => target instanceof Element
    ? target.closest('.lab-page button') : null;

  function stateFor(button) {
    if (states.has(button)) return states.get(button);
    const state = {
      button, x: channel(0), y: channel(0), grow: channel(1),
      stretch: channel(1), light: channel(0), held: false, point: null
    };
    states.set(button, state);
    return state;
  }

  function wake(state) {
    active.add(state);
    state.button.dataset.buttonMotion = '';
    if (frame === null) {
      previous = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  function render(s) {
    const { button } = s;
    if (s.point) {
      const rect = button.getBoundingClientRect();
      if (rect.width && rect.height) {
        button.style.setProperty('--button-light-x',
          clamp((s.point.x - rect.left) / rect.width * 100, -100, 200) + '%');
        button.style.setProperty('--button-light-y',
          clamp((s.point.y - rect.top) / rect.height * 100, -100, 200) + '%');
      }
    }
    button.style.setProperty('--button-x', s.x.value.toFixed(3) + 'px');
    button.style.setProperty('--button-y', s.y.value.toFixed(3) + 'px');
    button.style.setProperty('--button-sx', (s.grow.value * s.stretch.value).toFixed(4));
    button.style.setProperty('--button-sy', (s.grow.value / s.stretch.value).toFixed(4));
    button.style.setProperty('--button-light-alpha', clamp(s.light.value, 0, .28).toFixed(3));
  }

  function resetVisual(s) {
    active.delete(s);
    delete s.button.dataset.buttonMotion;
    for (const prop of props) s.button.style.removeProperty(prop);
    if (!s.held) states.delete(s.button);
  }

  function tick(now) {
    frame = null;
    // Small integration steps keep the spring stable at 60/120 Hz and after slow frames.
    const elapsed = clamp((now - previous) / 1000, 0, .05);
    previous = now;
    const steps = Math.max(1, Math.ceil(elapsed * 120));
    for (const s of active) {
      if (!s.button.isConnected) { s.held = false; resetVisual(s); continue; }
      if (s.button.disabled && s.held) release(s);
      const channels = [s.x, s.y, s.grow, s.stretch, s.light];
      for (let i = 0; i < steps; i++) for (const c of channels) spring(c, elapsed / steps);
      if (channels.every(still)) {
        for (const c of channels) { c.value = c.target; c.speed = 0; }
        if (!s.held) { resetVisual(s); continue; }
        render(s);
        active.delete(s);
      } else {
        render(s);
      }
    }
    if (active.size && frame === null) frame = requestAnimationFrame(tick);
  }

  function press(button, point) {
    if (!button || button.disabled || reduced.matches) return null;
    const s = stateFor(button);
    if (s.held) return null;
    const rect = button.getBoundingClientRect();
    s.held = true;
    s.compact = rect.width <= 65 || button.hasAttribute('data-accent');
    s.point = point || { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    s.start = { ...s.point };
    s.grow.target = s.compact ? 1.10 : 1.14;
    s.light.target = .25;
    s.x.target = s.y.target = 0;
    s.stretch.target = 1;
    render(s);
    wake(s);
    return s;
  }

  function release(s) {
    if (!s || !s.held) return;
    s.held = false;
    s.x.target = s.y.target = s.light.target = 0;
    s.grow.target = s.stretch.target = 1;
    wake(s);
  }

  window.addEventListener('pointerdown', e => {
    if (e.button !== 0 || pointers.has(e.pointerId)) return;
    const s = press(getButton(e.target), { x: e.clientX, y: e.clientY });
    if (s) pointers.set(e.pointerId, s);
  }, { passive: true });

  window.addEventListener('pointermove', e => {
    const s = pointers.get(e.pointerId);
    if (!s || !s.held) return;
    if (e.pointerType === 'mouse' && !(e.buttons & 1)) {
      pointers.delete(e.pointerId); release(s); return;
    }
    s.point = { x: e.clientX, y: e.clientY };
    const dx = e.clientX - s.start.x, dy = e.clientY - s.start.y;
    const travel = s.compact ? 4 : 8;
    s.x.target = travel * Math.tanh(dx / 48);
    s.y.target = travel * .65 * Math.tanh(dy / 48);
    s.stretch.target = 1 + (s.compact ? .025 : .07) * Math.tanh(Math.abs(dx) / 85);
    wake(s);
  }, { passive: true });

  function endPointer(e) {
    const s = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    release(s);
  }
  window.addEventListener('pointerup', endPointer, { passive: true });
  window.addEventListener('pointercancel', endPointer, { passive: true });
  window.addEventListener('lostpointercapture', endPointer, { passive: true });

  window.addEventListener('keydown', e => {
    if (e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return;
    const s = press(getButton(e.target), null);
    if (s) keys.set(e.key, s);
  });
  window.addEventListener('keyup', e => {
    release(keys.get(e.key));
    keys.delete(e.key);
  });
  window.addEventListener('focusout', e => {
    for (const [key, s] of keys) {
      if (s.button === e.target) { release(s); keys.delete(key); }
    }
  });

  function clearAll() {
    pointers.clear();
    keys.clear();
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    for (const state of states.values()) { state.held = false; resetVisual(state); }
  }
  window.addEventListener('blur', clearAll);
  window.addEventListener('pagehide', clearAll);
  reduced.addEventListener('change', clearAll);
})();
