const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');

class Events {
  constructor() { this.handlers = new Map(); }
  addEventListener(type, fn) {
    if (!this.handlers.has(type)) this.handlers.set(type, []);
    this.handlers.get(type).push(fn);
  }
  emit(type, e = {}) { for (const fn of this.handlers.get(type) || []) fn(e); }
}
class Element {
  constructor(width = 180, height = 48) {
    this.width = width; this.height = height;
    this.dataset = {}; this.disabled = false; this.isConnected = true;
    const values = new Map();
    this.style = {
      setProperty: (k, v) => values.set(k, v),
      removeProperty: k => values.delete(k),
      getPropertyValue: k => values.get(k) || ''
    };
  }
  closest() { return this; }
  hasAttribute() { return false; }
  getBoundingClientRect() { return { left: 100, top: 100, width: this.width, height: this.height }; }
}
const window = new Events(), reduce = new Events();
reduce.matches = false;
let time = 0, id = 0;
const scheduled = new Map();
const context = {
  window, Element, matchMedia: () => reduce,
  performance: { now: () => time },
  requestAnimationFrame: fn => { scheduled.set(++id, fn); return id; },
  cancelAnimationFrame: id => scheduled.delete(id)
};
vm.runInNewContext(read('docs/spring-buttons.js'), context);
function advance(ms, interval = 1000 / 60) {
  const end = time + ms;
  while (time < end) {
    time = Math.min(end, time + interval);
    const callbacks = [...scheduled.values()];
    scheduled.clear();
    for (const fn of callbacks) fn(time);
  }
}
function pointer(type, target, x = 170, y = 124, pointerId = 1, pointerType = 'touch') {
  window.emit(type, { target, button: 0, buttons: 1, clientX: x, clientY: y, pointerId, pointerType });
}
const value = (el, prop) => parseFloat(el.style.getPropertyValue(prop));
const moving = el => Object.hasOwn(el.dataset, 'buttonMotion');
const b = new Element();

pointer('pointerdown', b); advance(240);
assert(moving(b));
assert(value(b, '--button-sx') > 1.12);
assert(value(b, '--button-light-alpha') > .22);
pointer('pointermove', b, 240, 130); advance(240, 1000 / 120);
assert(value(b, '--button-x') > 5);
assert(value(b, '--button-sx') > value(b, '--button-sy'));
assert(value(b, '--button-light-x') > 50);
pointer('pointerup', b); advance(1200);
assert(!moving(b));
assert.equal(b.style.getPropertyValue('--button-sx'), '');
assert.equal(scheduled.size, 0);

// Compact rotation and palette-like icon buttons move less.
const compact = new Element(44, 44);
pointer('pointerdown', compact, 122, 122); advance(300);
assert(value(compact, '--button-sx') > 1.08 && value(compact, '--button-sx') < 1.14);
pointer('pointercancel', compact); advance(1200);
assert(!moving(compact));

// Native keyboard actions are never prevented; only the visual state changes.
window.emit('keydown', { target: b, key: ' ', repeat: false }); advance(200);
assert(value(b, '--button-sx') > 1.10);
window.emit('keyup', { key: ' ' }); advance(1200);
assert(!moving(b));

b.disabled = true;
pointer('pointerdown', b); advance(300);
assert(!moving(b));
b.disabled = false;
pointer('pointerdown', b); advance(150);
b.disabled = true; advance(1200);
pointer('pointerup', b);
assert(!moving(b));
b.disabled = false;

pointer('pointerdown', b); advance(60);
pointer('pointerup', b); advance(40);
pointer('pointerdown', b); advance(240);
assert(moving(b));
window.emit('blur'); assert(!moving(b)); assert.equal(scheduled.size, 0);

reduce.matches = true; reduce.emit('change');
pointer('pointerdown', b); advance(300);
assert(!moving(b));
reduce.matches = false; reduce.emit('change');
pointer('pointerdown', b); advance(200);
reduce.matches = true; reduce.emit('change');
assert(!moving(b));

const html = read('docs/index.html'), worker = read('docs/sw.js'), css = read('docs/spring-buttons.css');
for (const asset of ['spring-buttons.css?v=2', 'spring-buttons.js?v=1']) {
  assert(html.includes(asset), 'Page includes ' + asset);
  assert(worker.includes('./' + asset), 'Offline cache includes ' + asset);
}
assert(css.includes('prefers-reduced-motion'));
assert(css.includes('radial-gradient'));
assert(css.includes('button:not(#traffic-pause)::before'));
assert(css.includes('button#traffic-pause::after'));
assert(css.includes('border-radius: 999px'));
assert(css.includes('letter-spacing: -.02em'));
console.log('PASS: pointer press and drag, damped return (60/120Hz), compact controls, pointer cancellation, keyboard, disabled state, rapid re-press, blur, reduced motion and PWA assets.');
