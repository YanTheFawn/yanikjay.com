// Stroke geometry: reading KanjiVG paths, painting a brush line, and comparing a drawn stroke with the model.
// Everything works in KanjiVG's 109 x 109 square. Pure functions, no page access.

/** @typedef {[number, number]} Point */

export const SIZE = 109;
const POINTS = 32;
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Points along an SVG path made of the commands KanjiVG uses: M, L, C, S and their relative forms. */
export function pathPoints(d) {
  const tokens = d.match(/[a-z]|-?\d*\.?\d+(?:e-?\d+)?/gi) ?? [];
  const points = [];
  let i = 0, command = '', at = [0, 0], control = null;
  const pair = (relative) => {
    const p = [Number(tokens[i++]), Number(tokens[i++])];
    return relative ? [p[0] + at[0], p[1] + at[1]] : p;
  };
  while (i < tokens.length) {
    if (/[a-z]/i.test(tokens[i])) command = tokens[i++];
    const relative = command === command.toLowerCase();
    const kind = command.toUpperCase();
    if (kind === 'M' || kind === 'L') {
      at = pair(relative);
      points.push(at);
      control = null;
      if (kind === 'M') command = relative ? 'l' : 'L';
    } else if (kind === 'C' || kind === 'S') {
      const first = kind === 'C' ? pair(relative) : control ? [2 * at[0] - control[0], 2 * at[1] - control[1]] : at;
      const second = pair(relative), end = pair(relative), start = at;
      for (let step = 1; step <= 16; step++) {
        const t = step / 16, u = 1 - t;
        points.push([0, 1].map((axis) => u ** 3 * start[axis] + 3 * u * u * t * first[axis] + 3 * u * t * t * second[axis] + t ** 3 * end[axis]));
      }
      control = second;
      at = end;
    } else throw new Error(`Unexpected path command ${command}`);
  }
  return points;
}

export function lineLength(points) {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += distance(points[i - 1], points[i]);
  return total;
}

/** The same line as `count` evenly spaced points. */
export function resample(points, count = POINTS) {
  const gap = lineLength(points) / (count - 1);
  if (!gap) return Array.from({length: count}, () => points[0]);
  const out = [points[0]];
  let walked = 0;
  for (let i = 1; i < points.length && out.length < count - 1; i++) {
    const step = distance(points[i - 1], points[i]);
    while (step && walked + step >= gap * out.length && out.length < count - 1) {
      out.push(mix(points[i - 1], points[i], (gap * out.length - walked) / step));
    }
    walked += step;
  }
  while (out.length < count) out.push(points[points.length - 1]);
  return out;
}

/** The first part of a line, `t` from 0 to 1, ending exactly at t. */
export function upTo(points, t) {
  if (t >= 1) return points;
  const at = Math.max(0, t) * (points.length - 1), whole = Math.floor(at);
  return [...points.slice(0, whole + 1), mix(points[whole], points[Math.min(whole + 1, points.length - 1)], at - whole)];
}

/** Which way a line is heading at `t`, in degrees, for turning an arrowhead. */
export function heading(points, t) {
  const i = Math.min(points.length - 2, Math.max(0, Math.floor(t * (points.length - 1))));
  return Math.atan2(points[i + 1][1] - points[i][1], points[i + 1][0] - points[i][0]) * 180 / Math.PI;
}

const round = (n) => Math.round(n * 10) / 10;

/** An SVG path outlining a brush line: a firm start, a lighter middle, and a tip that narrows.
 * `drawn` is how much of the whole stroke these points cover, so the tip only narrows at the true end. */
export function brush(points, width = 6, drawn = 1) {
  if (points.length < 2 || lineLength(points) < 0.5) {
    const [x, y] = points[0], r = width / 2;
    return `M${round(x - r)} ${round(y)}a${r} ${r} 0 1 0 ${width} 0a${r} ${r} 0 1 0 ${-width} 0z`;
  }
  const left = [], right = [], last = points.length - 1;
  points.forEach((point, i) => {
    const before = points[Math.max(0, i - 1)], after = points[Math.min(last, i + 1)];
    const long = distance(before, after) || 1;
    const nx = -(after[1] - before[1]) / long, ny = (after[0] - before[0]) / long;
    const t = i / last * drawn;
    const press = 0.8 + 0.18 * Math.exp(-t * 9) - 0.42 * Math.max(0, (t - 0.72) / 0.28) ** 2;
    const half = width / 2 * press;
    left.push([point[0] + nx * half, point[1] + ny * half]);
    right.unshift([point[0] - nx * half, point[1] - ny * half]);
  });
  const text = (list) => list.map(([x, y]) => `${round(x)} ${round(y)}`).join('L');
  const cap = (from, to) => { const r = round(distance(from, to) / 2); return `A${r} ${r} 0 0 0 ${round(to[0])} ${round(to[1])}`; };
  return `M${text(left)}${cap(left[last], right[0])}L${text(right)}${cap(right[last], left[0])}z`;
}

/** Halfway shapes between two lines with the same number of points. */
export const morph = (from, to, t) => from.map((point, i) => mix(point, to[i], t));

const middle = (points) => points.reduce((sum, p) => [sum[0] + p[0] / points.length, sum[1] + p[1] / points.length], [0, 0]);
const apart = (a, b) => a.reduce((sum, point, i) => sum + distance(point, b[i]), 0) / a.length;

/**
 * Compares one drawn stroke with the model stroke.
 * @param {Point[]} drawn
 * @param {Point[]} model
 * @param {'trace' | 'memory'} mode Tracing asks for the right place. From memory the shape may sit a little off.
 * @returns {'good' | 'backwards' | 'off'}
 */
export function compareStroke(drawn, model, mode = 'trace') {
  const a = resample(drawn), b = resample(model);
  const modelLength = lineLength(b), ratio = lineLength(a) / modelLength;
  const reversed = [...a].reverse();
  const forward = apart(a, b), backward = apart(reversed, b);
  const place = mode === 'trace' ? 13 : 24;
  const near = Math.min(forward, backward) <= place;
  // Dots are too short for their length to mean much.
  const rightLength = modelLength < 18 ? lineLength(a) < 40 : ratio > 0.5 && ratio < (modelLength < 32 ? 2.3 : 1.8);
  if (!near || !rightLength) return 'off';
  if (backward < forward && lineLength(a) > 6) return 'backwards';
  if (modelLength >= 18) {
    // Same shape once both are centered, so a straight line does not pass for a hook.
    const ca = middle(a), cb = middle(b);
    const shape = apart(a.map((p) => [p[0] - ca[0], p[1] - ca[1]]), b.map((p) => [p[0] - cb[0], p[1] - cb[1]]));
    if (shape > Math.max(7, modelLength * 0.16)) return 'off';
  }
  return 'good';
}

/** What to say about a whole kanji drawn from memory. Facts only; the learner decides the grade. */
export function describeDrawing(drawn, model) {
  if (!drawn.length) return '';
  const strokes = (n) => `${n} stroke${n === 1 ? '' : 's'}`;
  if (drawn.length !== model.length) return `You drew ${strokes(drawn.length)}. It has ${model.length}.`;
  const results = drawn.map((line, i) => compareStroke(line, model[i], 'memory'));
  const which = (kind) => results.flatMap((result, i) => (result === kind ? [i + 1] : []));
  const name = (list) => (list.length === 1 ? `Stroke ${list[0]}` : `Strokes ${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);
  const backwards = which('backwards'), off = which('off');
  if (backwards.length) return `${name(backwards)} ${backwards.length === 1 ? 'goes' : 'go'} the other way.`;
  if (off.length) return off.length > model.length / 2 ? 'Compare your strokes with the red ones.' : `Look again at ${name(off).toLowerCase()}.`;
  return `All ${strokes(model.length)}, in the right order.`.replace('All 1 stroke,', 'One stroke,').replace('One stroke, in the right order', 'One stroke, just right');
}
