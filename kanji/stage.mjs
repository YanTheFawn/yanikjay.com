// The square you write in: shows strokes being painted, guides a trace, and takes free drawing.
import {brush, compareStroke, heading, lineLength, morph, resample, upTo} from './strokes.mjs';

const NS = 'http://www.w3.org/2000/svg';
const WIDTH = 6.4;
const svg = (name, attributes = {}, parent) => {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (parent) parent.append(node);
  return node;
};
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Long strokes take longer, as they do by hand.
const strokeTime = (points) => 260 + lineLength(points) * 7;

// The flower circle a Japanese teacher draws on perfect work: a spiral, then petals around it.
const flower = (() => {
  const points = [];
  for (let a = 0; a <= Math.PI * 4; a += 0.16) points.push([54.5 + Math.cos(a - 1.6) * (5 + a * 2.5), 54.5 + Math.sin(a - 1.6) * (5 + a * 2.5)]);
  for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.05) {
    const r = 40 + 7 * Math.abs(Math.sin(a * 4));
    points.push([54.5 + Math.cos(a - 1.6) * r, 54.5 + Math.sin(a - 1.6) * r]);
  }
  return resample(points, 420);
})();

// How far a quick tip travels in a millisecond, in the units of the 109-wide square.
const QUICK = 0.2;

/** `onRub` hears how fast the tip is moving while a stroke is painted, from 0 to about 1. */
export function createStage(onRub = () => {}) {
  const root = svg('svg', {viewBox: '0 0 109 109', class: 'stage'});
  const guides = svg('g', {class: 'guides', 'aria-hidden': 'true'}, root);
  svg('path', {d: 'M54.5 3V106M3 54.5H106'}, guides);
  const layers = Object.fromEntries(['ghost', 'ink', 'model', 'cue'].map((name) => [name, svg('g', {class: name}, root)]));
  let run = 0; // Bumped to stop whatever is animating.
  let looping = 0; // Bumped to stop only the arrow cue.
  let pen = null;

  const clear = (...names) => names.forEach((name) => { while (layers[name].firstChild) layers[name].firstChild.remove(); });

  /** Calls draw(t) every frame until t reaches 1. Resolves false if something else took over. */
  const animate = (time, draw, alive) => new Promise((done) => {
    if (calm()) { draw(1); done(alive()); return; }
    let start;
    const frame = (now) => {
      if (!alive()) { done(false); return; }
      start ??= now;
      const t = Math.min(1, (now - start) / time);
      draw(t);
      if (t < 1) requestAnimationFrame(frame); else done(true);
    };
    requestAnimationFrame(frame);
  });
  const pause = (time, alive) => new Promise((done) => setTimeout(() => done(alive()), calm() ? 0 : time));

  function stop() {
    run += 1;
    looping += 1;
    pen = null;
    root.classList.remove('writable');
    clear('cue');
    const mine = run;
    return () => run === mine;
  }

  const startMark = (points, number) => {
    // The number sits just before the stroke begins, out of its way.
    const angle = heading(points, 0) * Math.PI / 180;
    const x = Math.min(103, Math.max(6, points[0][0] - Math.cos(angle) * 7)), y = Math.min(103, Math.max(6, points[0][1] - Math.sin(angle) * 7));
    const mark = svg('g', {class: 'number', transform: `translate(${x} ${y})`});
    svg('circle', {r: 4.6}, mark);
    svg('text', {y: 2.3, 'text-anchor': 'middle'}, mark).textContent = number;
    return mark;
  };
  const arrowHead = () => svg('path', {class: 'arrow', d: 'M5.4 0L-3.4 -4.6L-1.2 0L-3.4 4.6z'});
  const place = (node, points, t) => {
    const at = upTo(points, t), [x, y] = at[at.length - 1];
    node.setAttribute('transform', `translate(${x} ${y}) rotate(${heading(points, t)})`);
  };

  /** Paints the strokes one by one, with a number at each start and an arrowhead leading the way. */
  async function paint(model, alive, {layer = 'model', speed = 1, numbers = true} = {}) {
    for (const [i, points] of model.entries()) {
      const mark = numbers ? startMark(points, i + 1) : null;
      if (mark) layers.cue.append(mark);
      if (mark && !(await pause(200 / speed, alive))) return false;
      const path = svg('path', {}, layers[layer]), arrow = arrowHead();
      layers.cue.append(arrow);
      const length = lineLength(points);
      let was = 0, then = performance.now();
      const finished = await animate(strokeTime(points) / speed, (t) => {
        const k = ease(t), now = performance.now();
        if (now > then && !calm()) onRub((k - was) * length / (now - then) / QUICK);
        was = k;
        then = now;
        path.setAttribute('d', brush(upTo(points, k), WIDTH, k));
        place(arrow, points, k);
      }, alive);
      if (!finished) return false;
      if (calm()) place(arrow, points, 0.6); else arrow.remove();
      if (mark) mark.classList.add('past');
      if (!(await pause(150 / speed, alive))) return false;
    }
    return true;
  }

  /** Shows the finished kanji, still. */
  function show(model, layer = 'model') {
    stop();
    clear('ghost', 'ink', 'model');
    for (const points of model) svg('path', {d: brush(points, WIDTH)}, layers[layer]);
  }

  /** Paints the whole kanji from an empty square. Resolves true when it finishes. */
  async function play(model, options) {
    const alive = stop();
    clear('ghost', 'ink', 'model');
    for (const points of model) svg('path', {d: brush(points, WIDTH)}, layers.ghost);
    const finished = await paint(model, alive, options);
    if (finished) await pause(500, alive);
    return finished && alive();
  }

  // An arrow that runs along the stroke to copy, again and again.
  async function cue(points, number) {
    looping += 1;
    const mine = looping, alive = () => looping === mine;
    clear('cue');
    layers.cue.append(startMark(points, number));
    const trail = svg('path', {class: 'trail'}, layers.cue), arrow = arrowHead();
    layers.cue.append(arrow);
    if (calm()) { trail.setAttribute('d', brush(points, 2)); place(arrow, points, 0.95); return; }
    while (alive()) {
      if (!(await animate(strokeTime(points) * 1.25, (t) => {
        trail.setAttribute('d', brush(upTo(points, ease(t)), 2, 0.5));
        place(arrow, points, ease(t));
      }, alive))) return;
      if (!(await pause(420, alive))) return;
    }
  }
  const endCue = () => { looping += 1; clear('cue'); };

  /** Lets the pen write. onStroke gets the points and the ink on screen. */
  function write(onStroke) {
    root.classList.add('writable');
    pen = {onStroke, active: null};
  }

  const position = (event) => {
    const box = root.getBoundingClientRect();
    return [(event.clientX - box.left) / box.width * 109, (event.clientY - box.top) / box.height * 109];
  };
  root.addEventListener('pointerdown', (event) => {
    if (!pen || pen.active || event.button > 0) return;
    event.preventDefault();
    root.setPointerCapture(event.pointerId);
    pen.active = {id: event.pointerId, points: [position(event)], path: svg('path', {}, layers.ink)};
    pen.active.path.setAttribute('d', brush(pen.active.points, WIDTH));
  });
  root.addEventListener('pointermove', (event) => {
    const active = pen?.active;
    if (!active || active.id !== event.pointerId) return;
    const moves = event.getCoalescedEvents ? event.getCoalescedEvents() : [];
    for (const move of moves.length ? moves : [event]) {
      const next = position(move), last = active.points[active.points.length - 1];
      if (Math.hypot(next[0] - last[0], next[1] - last[1]) > 0.7) active.points.push(next);
    }
    // The tip stays full while the pen is down.
    active.path.setAttribute('d', brush(active.points, WIDTH, 0.7));
  });
  const lift = (event) => {
    const active = pen?.active;
    if (!active || active.id !== event.pointerId) return;
    pen.active = null;
    const smooth = resample(active.points);
    active.path.setAttribute('d', brush(smooth, WIDTH));
    pen.onStroke(smooth, active.path);
  };
  root.addEventListener('pointerup', lift);
  root.addEventListener('pointercancel', (event) => {
    if (pen?.active?.id !== event.pointerId) return;
    pen.active.path.remove();
    pen.active = null;
  });

  const settle = (path, from, to, alive) => animate(240, (t) => {
    path.setAttribute('d', brush(morph(from, to, ease(t)), WIDTH + 1.6 * Math.sin(Math.PI * t)));
  }, alive);
  const refuse = async (path) => {
    path.classList.add('refused');
    setTimeout(() => path.remove(), calm() ? 0 : 420);
  };

  /**
   * One stroke at a time, checked as you go. Each good stroke settles into its proper shape.
   * @param {[number, number][][]} model
   * @param {{memory?: boolean, onStroke?: (result: string, done: number) => void}} options
   *   From memory, no arrow shows until a stroke has gone wrong twice.
   * @returns {Promise<number | undefined>} How many strokes needed the arrow, or undefined if stopped.
   */
  function guide(model, {memory = false, onStroke = () => {}} = {}) {
    const alive = stop();
    clear('ghost', 'ink', 'model');
    if (!memory) for (const points of model) svg('path', {d: brush(points, WIDTH)}, layers.ghost);
    return new Promise((finish) => {
      let at = 0, misses = 0, helped = 0;
      const help = () => {
        if (at >= model.length) return;
        if (memory && !layers.cue.firstChild) helped += 1;
        cue(model[at], at + 1);
      };
      guided = {help};
      if (!memory) help();
      write(async (points, path) => {
        const expected = model[at];
        if (!expected) { path.remove(); return; }
        const result = compareStroke(points, expected, memory ? 'memory' : 'trace');
        if (result !== 'good') {
          misses += 1;
          refuse(path);
          if (!memory || misses >= 2) help();
          onStroke(result, at);
          return;
        }
        at += 1;
        misses = 0;
        endCue();
        onStroke('good', at);
        const last = at === model.length;
        if (last) { pen = null; root.classList.remove('writable'); } else if (!memory) help();
        const settled = await settle(path, points, expected, alive);
        if (last && settled) finish(helped);
      });
    });
  }
  let guided = null;

  /** Free drawing from memory, with nothing checked until compare(). */
  function free(onChange = () => {}) {
    stop();
    clear('ghost', 'ink', 'model');
    const strokes = [];
    write((points, path) => { strokes.push({points, path}); endCue(); onChange(strokes.length); });
    return {
      drawn: () => strokes.map(({points}) => points),
      undo() { strokes.pop()?.path.remove(); endCue(); onChange(strokes.length); },
      clear() { strokes.splice(0).forEach(({path}) => path.remove()); endCue(); onChange(0); },
      hint(model) { if (model[strokes.length]) cue(model[strokes.length], strokes.length + 1); },
    };
  }

  /** Fades your ink and paints the right strokes over it in red. */
  function compare(model) {
    const alive = stop();
    clear('ghost', 'model');
    root.classList.add('comparing');
    return paint(model, alive);
  }

  /** The teacher's flower for a clean drawing. */
  async function praise() {
    const alive = stop();
    const path = svg('path', {class: 'flower'}, layers.cue);
    await animate(1300, (t) => path.setAttribute('d', brush(upTo(flower, ease(t)), 1.8, 0.5)), alive);
  }

  const reset = (action) => (...args) => { root.classList.remove('comparing'); return action(...args); };
  return {root, stop, show: reset(show), play: reset(play), guide: reset(guide), free: reset(free), compare, praise, help: () => guided?.help()};
}
