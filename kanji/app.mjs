import {KANJI, PARTS} from './data/kanji.mjs';
import {STROKES} from './data/strokes-data.mjs';
import {emptyProgress, finishLesson, isMet, nextTask, readProgress, review, sentencePieces, STORAGE_KEY, strength, today, waits, waitText} from './deck.mjs';
import {createStage} from './stage.mjs';
import {describeDrawing, pathPoints, resample} from './strokes.mjs';

const app = document.getElementById('app');
const ids = KANJI.map(({id}) => id);
const byId = new Map(KANJI.map((kanji) => [kanji.id, kanji]));
const model = (id) => STROKES[id].map((d) => resample(pathPoints(d)));

/** A part's strokes, enlarged to fill the square. */
function partModel(part) {
  const [host, first, last, ...more] = PARTS[part].from;
  const chosen = model(host).filter((_, i) => (i + 1 >= first && i + 1 <= last) || more.includes(i + 1));
  const xs = chosen.flat().map((p) => p[0]), ys = chosen.flat().map((p) => p[1]);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  const scale = Math.min(1.9, 72 / Math.max(right - left, bottom - top));
  return chosen.map((points) => points.map(([x, y]) => [54.5 + (x - (left + right) / 2) * scale, 54.5 + (y - (top + bottom) / 2) * scale]));
}

// Saved data. Blocked storage still lets you study, and says so.
let saving = true;
let progress = (() => {
  try { return readProgress(localStorage.getItem(STORAGE_KEY) ?? '') ?? emptyProgress(); } catch { saving = false; return emptyProgress(); }
})();
function save(next) {
  progress = next;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)); saving = true; } catch { saving = false; }
}

/** Makes an element: h('p.note', {onclick}, 'text', child). */
function h(tag, ...rest) {
  const [name, ...classes] = tag.split('.');
  const node = document.createElement(name);
  if (classes.length) node.className = classes.join(' ');
  if (name === 'button') node.type = 'button';
  for (const item of rest.flat()) {
    if (item === null || item === undefined || item === false) continue;
    if (typeof item === 'object' && !(item instanceof Node)) {
      for (const [key, value] of Object.entries(item)) {
        if (value === undefined || value === false) continue;
        if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
        else node.setAttribute(key, value === true ? '' : value);
      }
    } else node.append(item);
  }
  return node;
}
const fill = (node, ...children) => { node.textContent = ''; node.append(...children.flat().filter(Boolean)); return node; };
const say = (text) => { document.getElementById('say').textContent = text; };

let stage = null; // The square on screen, stopped when the screen changes.
let keys = {}; // This screen's shortcuts.
function screen(name, children, shortcuts = {}) {
  keys = shortcuts;
  app.className = name;
  fill(app, children);
  scrollTo(0, 0);
}
function newStage(label) {
  stage?.stop();
  stage = createStage();
  stage.root.setAttribute('role', 'img');
  stage.root.setAttribute('aria-label', label);
  return stage;
}
addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey || event.target.closest('input, textarea')) return;
  const onButton = event.target.closest('button, a, summary') && (event.key === ' ' || event.key === 'Enter');
  const action = keys[event.key.length === 1 ? event.key.toLowerCase() : event.key];
  if (!action || onButton) return;
  event.preventDefault();
  action();
});

const jp = (text, tag = 'span') => h(tag, {lang: 'ja'}, text);
const ruby = (text, reading) => h('ruby', {lang: 'ja'}, text, h('rt', reading));

/** A sentence with small kana over its kanji. `hide` shows that kanji as kana, waiting to be written. */
function sentence(kanji, hide) {
  return h('p.sentence', {lang: 'ja'}, sentencePieces(kanji.sentence).map(({text, reading}) => {
    if (text === kanji.id) return h(hide ? 'mark.blank' : 'mark', hide ? reading : ruby(text, reading));
    return reading ? ruby(text, reading) : text;
  }));
}
/** A story with the names of its parts picked out. */
const storyText = (story) => h('p.story', story.split(/\[([^\]]+)\]/).map((piece, i) => (i % 2 ? h('b', piece) : piece)));
const storyOf = (kanji) => progress.stories[kanji.id] ?? kanji.story;

function storyBlock(kanji) {
  const box = h('div.story-box');
  const read = () => fill(box, storyText(storyOf(kanji)), kanji.note && h('p.note', kanji.note), h('p.quiet-links',
    h('button.link', {onclick: edit}, 'Edit story'),
    h('a.link', {href: `https://kanji.koohii.com/study/kanji/${encodeURIComponent(kanji.id)}`, target: '_blank', rel: 'noopener noreferrer'}, 'Other people’s stories on Koohii')));
  const edit = () => {
    const field = h('textarea', {rows: 5, 'aria-label': `Your story for ${kanji.meaning}`});
    field.value = storyOf(kanji);
    const finish = (text) => {
      const stories = {...progress.stories};
      if (!text.trim() || text.trim() === kanji.story) delete stories[kanji.id]; else stories[kanji.id] = text.trim();
      save({...progress, stories});
      read();
    };
    fill(box, field, h('p.quiet-links', h('button.link', {onclick: () => finish(field.value)}, 'Save story'), h('button.link', {onclick: read}, 'Cancel'),
      progress.stories[kanji.id] && h('button.link', {onclick: () => finish('')}, 'Use the original')));
    field.focus();
  };
  read();
  return box;
}
const wordList = (kanji) => h('table.words', h('tbody', kanji.words.map(({word, reading, gloss}) => h('tr', h('th', {scope: 'row', lang: 'ja'}, word), h('td', {lang: 'ja'}, reading), h('td', gloss)))));
const example = (kanji) => h('div.example', sentence(kanji), h('p', kanji.english));

const top = (label, onBack, detail) => h('header.top', h('button.link', {onclick: onBack}, label), h('span.count', detail ?? ''));
/** The writing square on one side, everything about it on the other. */
const desk = (square, tools, side, asking) => h(asking ? 'div.desk.asking' : 'div.desk', h('div.square', square.root, tools), side);

// Home

function home() {
  stage?.stop();
  stage = null;
  const now = new Date(), {due, met, fresh, sentences} = today(ids, progress, now), task = nextTask(ids, progress, now);
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const plan = [due && count(due, 'review', 'reviews'), fresh && count(fresh, sentences ? 'new sentence' : 'new kanji', sentences ? 'new sentences' : 'new kanji')].filter(Boolean).join(' and ');
  const start = () => { navigator.storage?.persist?.().catch(() => {}); study(); };
  const done = task.type === 'done';
  const tile = (id) => {
    const state = strength(progress, id), kanji = byId.get(id);
    return h(`button.tile.${state}`, {lang: 'ja', onclick: () => { location.hash = `#/${id}`; }, 'aria-label': `${id}, ${kanji.meaning}, ${{new: 'not met yet', learning: 'learning', known: 'known well'}[state]}`}, id);
  };
  screen('home', [
    h('header.masthead',
      h('div', h('h1', 'Kanji'),
        h('p.plan', done ? (task.next ? `Done for today. The next card is back in ${waitText(task.next - now)}.` : 'Nothing to study. Raise the number of new kanji a day to begin.') : `${plan}.`)),
      !done && h('button.main', {onclick: start}, met ? 'Study' : 'Write your first kanji')),
    !saving && h('p.warning', 'This browser is not letting the app save, so progress will be lost when you close it. Leave private browsing to fix this.'),
    h('section.sheet-box', h('h2', met ? `${met} of ${ids.length} met` : `${ids.length} kanji, in the order you will meet them`),
      h('div.sheet', ids.map(tile)),
      h('p.quiet', sentences ? 'You have met them all, so sentences are part of each day now.' : 'Once you have met them all, you will write each one again inside a sentence.')),
    settings(),
  ], done ? {} : {' ': start, Enter: start});
}

function settings() {
  const status = h('p.quiet', {role: 'status'}, progress.backupAt ? `Last backup: ${new Date(progress.backupAt).toLocaleDateString(undefined, {day: 'numeric', month: 'long'})}.` : 'Progress is kept only on this device. Save a backup now and then.');
  const perDay = h('output', String(progress.perDay));
  const change = (by) => { save({...progress, perDay: Math.min(20, Math.max(0, progress.perDay + by))}); home(); document.querySelector(by < 0 ? '#fewer' : '#more').focus(); };
  const file = h('input.unseen', {type: 'file', accept: '.json,application/json', tabindex: '-1', 'aria-hidden': 'true', onchange: async () => {
    const chosen = file.files[0];
    if (!chosen) return;
    const restored = readProgress(await chosen.text());
    file.value = '';
    if (!restored) { status.textContent = 'That file is not a backup from this app. Your progress has not changed.'; return; }
    const cards = Object.keys(restored.cards).length;
    if (!confirm(`Replace the progress on this device with this backup of ${cards} cards?`)) return;
    save(restored);
    home();
  }});
  return h('section.settings',
    h('div.row', h('span', {id: 'per-day'}, 'New kanji a day'), h('span.stepper', {role: 'group', 'aria-labelledby': 'per-day'},
      h('button', {id: 'fewer', onclick: () => change(-1), 'aria-label': 'Fewer', disabled: progress.perDay <= 0}, '−'), perDay, h('button', {id: 'more', onclick: () => change(1), 'aria-label': 'More', disabled: progress.perDay >= 20}, '+'))),
    h('div.row', h('span', 'Backup'), h('span', h('button.link', {onclick: () => backup(status)}, 'Save a backup'), h('button.link', {onclick: () => file.click()}, 'Restore'), file)),
    status,
    h('details', h('summary', 'Credits'), h('p',
      'Stroke order from ', h('a', {href: 'https://kanjivg.tagaini.net', target: '_blank', rel: 'noopener noreferrer'}, 'KanjiVG'), ', copyright Ulrich Apel, used under ',
      h('a', {href: 'https://creativecommons.org/licenses/by-sa/3.0/', target: '_blank', rel: 'noopener noreferrer'}, 'CC BY-SA 3.0'),
      '; strokes are drawn here as brush lines. Review timing by ts-fsrs (MIT). Type: Klee One, Instrument Serif and Instrument Sans (SIL Open Font License). Stories and sentences were written for this app.')));
}

async function backup(status) {
  const stamped = {...progress, backupAt: new Date().toISOString()};
  const name = `kanji-backup-${stamped.backupAt.slice(0, 10)}.json`;
  const file = new File([JSON.stringify(stamped)], name, {type: 'application/json'});
  // On an iPhone home screen app a download has nowhere to go, so the share sheet offers Save to Files.
  if (navigator.maxTouchPoints > 1 && navigator.canShare?.({files: [file]})) {
    try { await navigator.share({files: [file]}); } catch (error) {
      if (error.name === 'AbortError') return;
      status.textContent = 'The backup was not saved. Try again.';
      return;
    }
  } else {
    const url = URL.createObjectURL(file), link = h('a', {href: url, download: name});
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  save(stamped);
  status.textContent = 'Backup saved.';
}

// One kanji, opened from the sheet

function browse(id) {
  const kanji = byId.get(id), strokes = model(id), square = newStage(`Stroke order of ${id}`);
  const at = ids.indexOf(id), go = (step) => { if (ids[at + step]) location.replace(`#/${ids[at + step]}`); };
  const hint = h('p.coach', {'aria-live': 'polite'}, '');
  const play = () => { hint.textContent = ''; square.play(strokes); };
  const trace = async () => {
    hint.textContent = 'Start at the dot and follow the arrow.';
    if (await square.guide(strokes, {onStroke: coach(hint, strokes.length)}) !== undefined) { hint.textContent = ''; square.praise(); }
  };
  const back = () => { location.hash = '#/'; };
  screen('page', [
    top('All kanji', back, isMet(progress, id) ? '' : 'Not met yet'),
    desk(square, [hint, h('div.tools', h('button', {onclick: play}, 'Watch'), h('button', {onclick: trace}, 'Trace'))],
      h('div.side', h('h1', kanji.meaning), storyBlock(kanji), wordList(kanji), example(kanji),
        h('p.quiet-links.pager', at > 0 && h('button.link', {onclick: () => go(-1)}, 'Previous'), at < ids.length - 1 && h('button.link', {onclick: () => go(1)}, 'Next')))),
  ], {Escape: back, ArrowLeft: () => go(-1), ArrowRight: () => go(1), r: play});
  play();
}

// Studying

let last;
function study() {
  const now = new Date(), task = nextTask(ids, progress, now, last);
  if (task.type === 'done') { last = undefined; home(); return; }
  last = task.kanji;
  if (task.type === 'lesson') lesson(byId.get(task.kanji)); else card(task.kind, byId.get(task.kanji));
}
const leave = () => { last = undefined; home(); };
function leftText() {
  const {due, fresh} = today(ids, progress, new Date());
  return [due && `${due} to review`, fresh && `${fresh} new`].filter(Boolean).join(', ');
}

/** What to say after each stroke of a guided drawing. */
const coach = (line, total) => (result, done) => {
  line.classList.toggle('wrong', result !== 'good');
  if (result === 'backwards') line.textContent = 'Right place, wrong direction. Follow the arrow.';
  else if (result === 'off') line.textContent = 'Not quite. Start at the dot and follow the arrow.';
  else line.textContent = done < total ? `${done} of ${total}` : '';
};

/** Watch, then trace, then draw from memory. New parts come first, watched and traced. */
async function lesson(kanji) {
  const newParts = kanji.parts.filter((part) => PARTS[part] && !progress.parts.includes(part));
  for (const part of newParts) {
    if (!(await partLesson(part, kanji))) return;
    save({...progress, parts: [...new Set([...progress.parts, part])]});
  }
  const strokes = model(kanji.id), square = newStage(`Stroke order of ${kanji.id}`);
  const steps = ['Watch', 'Trace', 'From memory'].map((name) => h('li', name));
  const line = h('p.coach', {'aria-live': 'polite'}, ''), tools = h('div.tools'), more = h('div.more');
  const step = (n) => steps.forEach((node, i) => { node.className = i < n ? 'done' : i === n ? 'now' : ''; if (i === n) node.setAttribute('aria-current', 'step'); else node.removeAttribute('aria-current'); });
  const setTools = (...buttons) => fill(tools, buttons);

  const watch = async () => {
    step(0);
    line.textContent = `${strokes.length} stroke${strokes.length === 1 ? '' : 's'}. Watch where each one starts and which way it goes.`;
    line.classList.remove('wrong');
    setTools(h('button', {onclick: watch}, 'Watch again'), h('button', {onclick: slowly}, 'Slower'), h('button.main', {onclick: trace}, 'My turn'));
    keys = {Escape: leave, ' ': trace, Enter: trace, r: watch};
    await square.play(strokes);
  };
  const slowly = () => square.play(strokes, {speed: 0.5});
  const trace = async () => {
    step(1);
    line.textContent = 'Start at the dot and follow the arrow.';
    line.classList.remove('wrong');
    setTools(h('button', {onclick: watch}, 'Watch again'));
    keys = {Escape: leave, r: watch};
    if (await square.guide(strokes, {onStroke: coach(line, strokes.length)}) === undefined) return;
    memory();
  };
  const memory = async () => {
    step(2);
    line.textContent = 'Now without the lines. Think of the story.';
    line.classList.remove('wrong');
    setTools(h('button', {onclick: () => square.help()}, 'Show the next stroke'), h('button', {onclick: trace}, 'Trace again'));
    keys = {Escape: leave};
    const say = coach(line, strokes.length);
    let misses = 0;
    const helped = await square.guide(strokes, {memory: true, onStroke: (result, done) => {
      if (result === 'good') misses = 0; else misses += 1;
      if (result !== 'good' && misses < 2) { line.classList.add('wrong'); line.textContent = result === 'backwards' ? 'Right place, wrong direction. Try again.' : 'Not that one. Try again.'; } else say(result, done);
    }});
    if (helped === undefined) return;
    finish(helped);
  };
  const finish = (helped) => {
    steps.forEach((node) => { node.className = 'done'; node.removeAttribute('aria-current'); });
    save(finishLesson(progress, kanji.id, helped === 0, new Date()));
    line.textContent = helped ? 'You will see it again in a minute.' : `That is ${kanji.meaning.split(', ')[0]}, from memory.`;
    if (!helped) square.praise();
    setTools(h('button.main', {onclick: study}, 'Next'));
    keys = {Escape: leave, ' ': study, Enter: study};
    fill(more, h('h2', 'Where you will read it'), wordList(kanji), example(kanji));
  };
  screen('page', [
    top('Stop for now', leave, leftText()),
    desk(square, [line, tools], h('div.side', h('ol.steps', steps), h('h1', kanji.meaning), storyBlock(kanji), more)),
  ]);
  watch();
}

function partLesson(part, kanji) {
  return new Promise((done) => {
    const {name, hint} = PARTS[part], strokes = partModel(part), square = newStage(`Strokes of the part called ${name}`);
    const line = h('p.coach', {'aria-live': 'polite'}, ''), tools = h('div.tools');
    const quit = () => { done(false); leave(); };
    const next = () => done(true);
    const watch = () => {
      line.classList.remove('wrong');
      line.textContent = 'Watch where each stroke starts and which way it goes.';
      fill(tools, h('button', {onclick: watch}, 'Watch again'), h('button.main', {onclick: trace}, 'My turn'));
      keys = {Escape: quit, ' ': trace, Enter: trace, r: watch};
      square.play(strokes);
    };
    const trace = async () => {
      line.textContent = 'Start at the dot and follow the arrow.';
      fill(tools, h('button', {onclick: watch}, 'Watch again'));
      keys = {Escape: quit, r: watch};
      if (await square.guide(strokes, {onStroke: coach(line, strokes.length)}) === undefined) return;
      line.textContent = `That part is called ${name}.`;
      fill(tools, h('button.main', {onclick: next}, 'Next'));
      keys = {Escape: quit, ' ': next, Enter: next};
    };
    screen('page', [
      top('Stop for now', quit, leftText()),
      desk(square, [line, tools], h('div.side', h('p.quiet', `A new part. You need it for “${kanji.meaning.split(', ')[0]}”.`), h('h1', name), h('p.story', hint))),
    ]);
    watch();
  });
}

const GRADES = [['Again', 'I did not know it'], ['Hard', 'I got it, slowly'], ['Good', 'I knew it'], ['Easy', 'No effort']];
function grades(id) {
  const now = new Date(), times = waits(progress, id, now);
  const rate = (rating) => { save(review(progress, id, rating, new Date())); study(); };
  return {
    node: h('div.grades', {role: 'group', 'aria-label': 'How well did you know it?'}, GRADES.map(([name, help], i) => h('button', {onclick: () => rate(i + 1), title: help}, h('strong', name), h('span', waitText(times[i]))))),
    keys: Object.fromEntries(GRADES.map((_, i) => [String(i + 1), () => rate(i + 1)])),
  };
}

function card(kind, kanji) {
  const strokes = model(kanji.id), id = `${kind}:${kanji.id}`;
  const writing = kind !== 'r';
  const square = newStage(writing ? 'Write the kanji here' : `The kanji to recall: ${kanji.id}`);
  const line = h('p.coach', {'aria-live': 'polite'}, ''), tools = h('div.tools'), side = h('div.side');
  const front = {
    w: () => [h('h1', kanji.meaning), storyText(storyOf(kanji))],
    r: () => [h('h1.question', 'What does it mean?'), h('p.quiet', 'Say it to yourself, with a word that uses it.')],
    s: () => [sentence(kanji, true), h('p.english', kanji.english)],
  }[kind];
  fill(side, front());
  let paper;

  const reveal = async () => {
    const drawn = writing ? paper.drawn() : [];
    const {node, keys: gradeKeys} = grades(id);
    const replay = () => (writing && drawn.length ? square.compare(strokes) : square.play(strokes));
    line.textContent = writing ? describeDrawing(drawn, strokes) : '';
    fill(tools, node);
    side.parentNode.classList.remove('asking');
    fill(side, [kind === 's' && sentence(kanji), kind === 's' && h('p.english', kanji.english), h('h1', kanji.meaning), storyBlock(kanji), wordList(kanji), kind !== 's' && example(kanji),
      h('p.quiet-links', h('button.link', {onclick: replay}, 'Play the strokes again'))]);
    square.root.setAttribute('aria-label', `Stroke order of ${kanji.id}`);
    keys = {Escape: leave, r: replay, ...gradeKeys};
    say(`${kanji.id}, ${kanji.meaning}`);
    replay();
  };

  screen('page', [top('Stop for now', leave, leftText()), desk(square, [line, tools], side, true)], {Escape: leave, ' ': reveal, Enter: reveal});
  if (writing) {
    const undo = h('button', {onclick: () => paper.undo(), disabled: true}, 'Undo'), wipe = h('button', {onclick: () => paper.clear(), disabled: true}, 'Clear');
    const check = h('button.main', {onclick: reveal}, 'Show answer');
    paper = square.free((count) => {
      undo.disabled = wipe.disabled = count === 0;
      check.textContent = count ? 'Check' : 'Show answer';
    });
    line.textContent = 'Write it from memory.';
    fill(tools, undo, wipe, h('button', {onclick: () => paper.hint(strokes)}, 'Hint'), check);
    keys.z = () => paper.undo();
  } else {
    square.show(strokes);
    fill(tools, h('button.main', {onclick: reveal}, 'Show answer'));
  }
}

// Addresses: #/ is home and #/休 is one kanji. Studying stays on the home address.
function route() {
  const id = decodeURIComponent(location.hash.slice(2));
  if (byId.has(id)) browse(id); else home();
}
addEventListener('hashchange', route);
route();
// A new day may have started since the app was last on screen.
document.addEventListener('visibilitychange', () => { if (!document.hidden && app.className === 'home') home(); });
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
