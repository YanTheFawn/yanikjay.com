import {KANJI, LOOKALIKES, PARTS} from './data/kanji.mjs';
import {EXTRA, PHOTOS, PLACES, signKey, signReading} from './data/signs.mjs';
import {STROKES} from './data/strokes-data.mjs';
import {emptyProgress, finishLesson, isMet, mixUps, nextNew, nextReview, nextTask, readProgress, review, sentencePieces, STORAGE_KEY, strength, today, waits, waitText, wordsOpen} from './deck.mjs';
import {hush, keepVoice, sounds, speak} from './sound.mjs';
import {createStage} from './stage.mjs';
import {namesLeftOut} from './story.mjs';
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
  for (const item of rest.flat(Infinity)) {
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
const fill = (node, ...children) => { node.textContent = ''; node.append(...children.flat(Infinity).filter(Boolean)); return node; };
const say = (text) => { document.getElementById('say').textContent = text; };

let stage = null; // The square on screen, stopped when the screen changes.
let keys = {}; // This screen's shortcuts.
function screen(name, children, shortcuts = {}) {
  hush();
  keys = shortcuts;
  app.className = name.replace('.', ' ');
  fill(app, children);
  scrollTo(0, 0);
}
function newStage(label) {
  stage?.stop();
  stage = createStage((speed) => sound('marker', speed));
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

/** A sentence with small kana over its kanji and a line under the whole word being taught.
 * `hide` shows the kanji as kana, waiting to be written. */
function sentence(kanji, hide) {
  const word = h('span.word'), line = h('p.sentence', {lang: 'ja'});
  for (const piece of sentencePieces(kanji.sentence)) {
    const {text, reading} = piece;
    if (piece.word && !word.parentNode) line.append(word);
    (piece.word ? word : line).append(text === kanji.id && hide ? h('mark', reading) : reading ? ruby(text, reading) : text);
  }
  return line;
}

const SPEAKER = 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z';
/** Icons in the style guide's outline family. */
function icon(...paths) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  node.setAttribute('viewBox', '0 0 24 24');
  node.setAttribute('class', 'icon');
  node.setAttribute('aria-hidden', 'true');
  for (const d of paths) { const path = document.createElementNS(node.namespaceURI, 'path'); path.setAttribute('d', d); node.append(path); }
  return node;
}
/** A button that says a word or sentence. It works even when the app's own sounds are off. */
const listen = (key, label) => h('button.listen', {'aria-label': `Hear ${label}`, onclick: async () => {
  if (!(await speak(key))) say('The recording did not play. Check your connection and try again.');
}}, icon(SPEAKER, 'M15.5 9a4.2 4.2 0 0 1 0 6', 'M18 6.5a7.8 7.8 0 0 1 0 11'));
function soundSwitch() {
  const button = h('button.listen', {onclick: () => { save({...progress, sound: !progress.sound}); draw(); if (progress.sound) sounds.stroke(3); else hush(); }});
  const draw = () => {
    button.setAttribute('aria-label', progress.sound ? 'Turn sounds off' : 'Turn sounds on');
    fill(button, progress.sound ? icon(SPEAKER, 'M15.5 9a4.2 4.2 0 0 1 0 6', 'M18 6.5a7.8 7.8 0 0 1 0 11') : icon(SPEAKER, 'M16 9.5l5 5', 'M21 9.5l-5 5'), h('span', progress.sound ? 'Sound on' : 'Sound off'));
  };
  draw();
  return button;
}
const sound = (name, ...rest) => { if (progress.sound) sounds[name](...rest); };
const wordKey = ({word, reading}) => `${word}|${reading}`;

/** A story with the names of its parts picked out. */
const storyText = (story) => h('p.story', story.split(/\[([^\]]+)\]/).map((piece, i) => (i % 2 ? h('b', piece) : piece)));
const storyOf = (kanji) => progress.stories[kanji.id] ?? kanji.story;

function storyBlock(kanji) {
  const box = h('div.story-box');
  // A reminder, never a block: a story in other words than the app's makes its parts harder to recognise later.
  const leftOut = () => {
    const names = progress.stories[kanji.id] ? namesLeftOut(kanji, progress.stories[kanji.id], PARTS, KANJI) : [];
    return names.length > 0 && h('p.note', 'Your story is saved. Other stories call ', names.length > 1 ? 'these parts ' : 'this part ', names.flatMap((name, i) => [i ? ' and ' : '', h('b', name)]), ', so using the same words will help later.');
  };
  const read = () => fill(box, storyText(storyOf(kanji)), leftOut(), kanji.note && h('p.note', kanji.note), h('p.quiet-links',
    h('button.link', {onclick: edit}, 'Edit story')));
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
/** The words open so far. The rest arrive one at a time, so a new reading never comes with two others. */
const wordList = (kanji) => {
  const open = kanji.words.slice(0, wordsOpen(progress, kanji.id)), later = kanji.words.length - open.length;
  return [h('table.words', h('tbody', open.map(wordRow))),
    later > 0 && h('p.quiet.later', isMet(progress, kanji.id) ? `${later} more ${later === 1 ? 'word' : 'words'} to come as this one sticks.` : `Starts with one word. ${later} more come later.`)];
};
const wordRow = ({word, reading, gloss}) => h('tr', h('th', {scope: 'row', lang: 'ja'}, word), h('td', {lang: 'ja'}, reading), h('td', gloss), h('td', listen(wordKey({word, reading}), reading)));
const spokenSentence = (kanji) => h('div.spoken', sentence(kanji), listen(kanji.sentence, 'the sentence'));
/** Look-alikes side by side, once both are known well enough to compare. */
const compare = (kanji) => {
  const others = mixUps(progress, kanji.id, LOOKALIKES);
  return others.length > 0 && h('section.mixups', h('h2', 'Easy to mix up'), h('div.pair', [kanji.id, ...others].map((id) => h('span', h('b', {lang: 'ja'}, id), byId.get(id).meaning.split(', ')[0]))));
};
const example = (kanji) => h('div.example', spokenSentence(kanji), h('p', kanji.english));

const top = (label, onBack, detail) => h('header.top', h('button.link', {onclick: onBack}, label), h('span.count', detail ?? ''), soundSwitch());
/** The writing square on one side, everything about it on the other. */
const desk = (square, tools, side, asking) => h(asking ? 'div.desk.asking' : 'div.desk', h('div.square', square.root, tools), side);

// Home

function home() {
  stage?.stop();
  stage = null;
  const now = new Date(), {due, met, fresh, sentences} = today(ids, progress, now), task = nextTask(ids, progress, now);
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const plan = [due && count(due, 'review', 'reviews'), sentences && count(sentences, 'new sentence', 'new sentences'), fresh && `${fresh} new kanji`].filter(Boolean).join(', ').replace(/, (?=[^,]*$)/, ' and ');
  const start = () => { keepData(); study(); };
  const done = task.type === 'done', upNext = nextNew(ids, progress);
  const more = () => { keepData(); begin(upNext); };
  const tile = (id) => {
    const state = strength(progress, id), kanji = byId.get(id), isNext = upNext?.type === 'lesson' && upNext.kanji === id;
    return h(`button.tile.${state}${isNext ? '.next' : ''}`, {lang: 'ja', onclick: () => { location.hash = `#/${id}`; },
      'aria-label': `${id}, ${kanji.meaning}, ${isNext ? 'next to learn' : {new: 'not learned yet', learning: 'learning', known: 'known well'}[state]}`}, id);
  };
  const steps = h('ol.how', h('li', h('b', 'Learn it.'), ' Watch the strokes, trace them, then write it from memory.'),
    h('li', h('b', 'Recall it.'), ' It comes back just before you would forget. Swipe right if you knew it, left if you forgot. The better you know it, the longer it stays away.'),
    h('li', h('b', 'Keep it.'), ' Once it should last three weeks, it gets a red circle.'));
  screen('home', [
    h('header.masthead',
      soundSwitch(),
      h('div', h('h1', 'Kanji'),
        h('p.plan', !done ? `Today: ${plan}.` : task.next ? `Done for today, nice work. Your next review is in ${waitText(task.next - now)}.` : 'Nothing is planned for today.')),
      done ? upNext && h('button', {onclick: more}, upNext.type === 'lesson' ? 'Learn one more' : 'Try one more sentence')
        : h('button.main', {onclick: start}, !met ? 'Learn your first kanji' : due ? 'Start reviews' : sentences ? 'Write a sentence' : 'Learn the next kanji')),
    !saving && h('p.warning', 'This browser is not letting the app save, so progress will be lost when you close it. Leave private browsing to fix this.'),
    met ? h('details.how-box', h('summary', 'How it works'), steps) : steps,
    h('ul.places', h('li', h('button', {onclick: () => { location.hash = '#/signs'; }}, h('strong', 'Signs in Japan'), h('span', signsLine())))),
    h('section.sheet-box', h('h2', `${met} of ${ids.length} learned`),
      h('div.sheet', ids.map(tile)),
      h('p.quiet', 'Once a kanji should last a week, you also write it inside a sentence.')),
    settings(),
  ], done ? {} : {' ': start, Enter: start});
}
const keepData = () => { navigator.storage?.persist?.().catch(() => {}); };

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
      '; strokes are drawn here as brush lines. Review timing by ts-fsrs (MIT). Voice: ', jp('VOICEVOX:冥鳴ひまり、VOICEVOX:玄野武宏、VOICEVOX:雀松朱司'), '. Type: Klee One, Instrument Serif and Instrument Sans (SIL Open Font License). Stories and sentences were written for this app.'),
      h('p', 'Sign photos, all cropped and from Wikimedia Commons: ', [...new Map(Object.values(PHOTOS).map((photo) => [photo.page, photo])).values()].flatMap(({page, author, license, link}, i) => [i ? ', ' : '', h('a', {href: page, target: '_blank', rel: 'noopener noreferrer'}, author), ' (', link ? h('a', {href: link, target: '_blank', rel: 'noopener noreferrer'}, license) : license.toLowerCase(), ')']), '. Signs without a photo are drawn for this app.')));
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

// Signs. Working one out is practice, not a review: it never changes a kanji's schedule.

const isKanji = (text) => /[\u4e00-\u9fff]/u.test(text);
const signId = (place, sign) => `${place.id}/${sign.id}`;
const unread = (place) => place.signs.filter((sign) => !progress.signs.includes(signId(place, sign)));
const knowsAll = (sign) => [...sign.id].filter(isKanji).every((id) => isMet(progress, id));

function placeRow(place) {
  const read = place.signs.length - unread(place).length, ready = unread(place).filter(knowsAll).length;
  return h('li', h('button', {onclick: () => { location.hash = `#/signs/${place.id}`; }}, h('strong', place.name),
    h('span', read === place.signs.length ? `All ${read} read` : ready ? `${ready} use only kanji you know` : `${read} of ${place.signs.length} read`)));
}

function signsLine() {
  const left = PLACES.flatMap(unread), ready = left.filter(knowsAll).length, all = PLACES.flatMap(({signs}) => signs).length;
  return ready ? `${ready} you could read now` : left.length < all ? `${all - left.length} of ${all} read` : 'Stations, streets, shops';
}
function places() {
  stage?.stop();
  const back = () => { location.hash = '#/'; };
  screen('page.signs', [top('Home', back, ''), h('h1', 'Signs in Japan'), h('p.quiet', 'What you see when you travel. Kanji you have learned are underlined, and the others show how they are read.'), h('ul.places', PLACES.map(placeRow))], {Escape: back});
}

/** The sign as you would meet it: a photo of only the sign, or one drawn in the usual style. */
const board = (place, sign) => (PHOTOS[sign.id] ? h('img.close', {src: PHOTOS[sign.id].close, alt: `A photo of a sign: ${sign.id}`}) : h(`div.board.${sign.look ?? place.id}`, {lang: 'ja'}, sign.id));
/** Kanji you have learned stand out; the others show their reading unless `all` is set, when every one does. */
const signText = (sign, all) => h('p.sign-text', {lang: 'ja'}, sentencePieces(sign.text).map(({text, reading}) => {
  if (!reading) return text;
  const known = [...text].every((id) => isMet(progress, id));
  return h(known ? 'span.known' : 'span', all || !known ? ruby(text, reading) : text);
}));

function photoOf(sign) {
  const {wide, size, box: [left, top, width, height], author, license} = PHOTOS[sign.id];
  return h('figure.where', h('div', h('img', {src: wide, width: size[0], height: size[1], alt: 'The place where the sign was photographed'}), h('span.ring', {style: `left:${left}%;top:${top}%;width:${width}%;height:${height}%`})),
    h('figcaption', `Photo: ${author}, ${license}, cropped`));
}

function signsAt(place) {
  stage?.stop();
  const back = () => { location.hash = '#/signs'; };
  const read = place.signs.length - unread(place).length;
  const start = () => readSign(place, unread(place).length ? unread(place) : place.signs);
  const list = h('ul.sign-list', place.signs.map((sign) => h('li', h('button', {onclick: () => readSign(place, [sign, ...unread(place).filter((other) => other !== sign)]), 'aria-label': `${sign.id}${progress.signs.includes(signId(place, sign)) ? ', read' : ''}`},
    h('b', {lang: 'ja'}, [...sign.id].map((character) => h(isKanji(character) && isMet(progress, character) ? 'span.known' : 'span', character))),
    h('span', progress.signs.includes(signId(place, sign)) ? sign.english : knowsAll(sign) ? 'You know every kanji' : '')))));
  let scene = null;
  if (place.scene) {
    const {wide, size, author, license} = PHOTOS[place.signs[0].id];
    scene = h('figure.scene', h('div.pan', {tabindex: '0', role: 'group', 'aria-label': 'A street full of signs. Scroll sideways to see all of it.'}, h('div', h('img', {src: wide, width: size[0], height: size[1], alt: ''}),
      place.signs.map((sign) => { const [left, top, width, height] = PHOTOS[sign.id].box;
        return h(progress.signs.includes(signId(place, sign)) ? 'button.spot.read' : 'button.spot', {style: `left:${left}%;top:${top}%;width:${width}%;height:${height}%`, 'aria-label': `Read ${sign.id}`, onclick: () => readSign(place, [sign, ...unread(place).filter((other) => other !== sign)])}); }))),
    h('figcaption', `Tap an outlined sign. Photo: ${author}, ${license}, cropped`));
  }
  screen('page.signs', [top('All places', back, `${read} of ${place.signs.length} read`), h('h1', place.name), scene,
    h('button.main', {onclick: start}, unread(place).length ? read ? 'Keep reading' : 'Read the first sign' : 'Read them again'), list], {Escape: back, ' ': start, Enter: start});
}

/** Work one sign out, look, then say whether you had it. */
function readSign(place, queue) {
  const [sign, ...rest] = queue;
  if (!sign) { signsAt(place); return; }
  const back = () => signsAt(place);
  const line = h('h1.question', 'What does it say?'), body = h('div.answer'), tools = h('div.tools');
  const text = h('div', signText(sign)), seen = h('div.seen', board(place, sign));
  const sheet = h('div.sign', seen, text, line, body, tools);
  const rate = (knew) => {
    if (knew) { sound('stroke', 5); save({...progress, signs: [...new Set([...progress.signs, signId(place, sign)])]}); } else sound('nudge');
    readSign(place, knew ? rest : [...rest, sign]);
  };
  const reveal = () => {
    line.textContent = sign.english;
    line.classList.remove('question');
    fill(text, signText(sign, true));
    if (PHOTOS[sign.id]) fill(seen, photoOf(sign));
    fill(body, h('div.spoken', h('p', {lang: 'ja'}, signReading(sign)), listen(signKey(sign), signReading(sign))), h('p.story', sign.where),
      h('table.words', h('tbody', [...new Set([...sign.id].filter(isKanji))].map((id) => h('tr', h('th', {scope: 'row', lang: 'ja'}, id), h('td', byId.has(id) ? byId.get(id).meaning.split(', ')[0] : EXTRA[id]),
        h('td', isMet(progress, id) ? h('b.known', 'You know this one') : byId.has(id) ? 'Coming up in your lessons' : 'Not one of the 111'))))));
    fill(tools, h('button', {onclick: () => rate(false)}, 'Not yet'), h('button.main', {onclick: () => rate(true)}, 'I read it'));
    swipeable(sheet, rate, ['Not yet', 'Read it']);
    keys = {Escape: back, ArrowLeft: () => rate(false), ArrowRight: () => rate(true), '1': () => rate(false), '3': () => rate(true)};
    say(`${signReading(sign)}, ${sign.english}`);
    if (progress.sound) speak(signKey(sign));
  };
  const lit = [...new Set([...sign.id].filter(isKanji))], known = lit.filter((id) => isMet(progress, id)).length;
  fill(body, h('p.quiet', known === lit.length ? 'You know every kanji here.' : known ? `You know ${known} of the ${lit.length} kanji here.` : 'All new kanji, so their readings are shown. Take a guess.'));
  fill(tools, h('button.main', {onclick: reveal}, 'Show answer'));
  screen('page.signs', [top(place.name, back, `${place.signs.length - unread(place).length} of ${place.signs.length} read`), sheet], {Escape: back, ' ': reveal, Enter: reveal});
}

// One kanji, opened from the sheet

function browse(id) {
  const kanji = byId.get(id), strokes = model(id), square = newStage(`Stroke order of ${id}`);
  const at = ids.indexOf(id), go = (step) => { if (ids[at + step]) location.replace(`#/${ids[at + step]}`); };
  const hint = h('p.coach', {'aria-live': 'polite'}, '');
  const play = () => { hint.textContent = ''; square.play(strokes); };
  const trace = async () => {
    hint.textContent = 'Start at the dot and follow the arrow.';
    if (await square.guide(strokes, {onStroke: coach(hint, strokes.length)}) !== undefined) reward(square, hint, 'Lovely.');
  };
  const back = () => { location.hash = '#/'; };
  const learned = isMet(progress, id), due = learned && nextReview(progress, id) - new Date();
  const status = !learned ? 'Not learned yet' : due > 0 ? `Next review in ${waitText(due)}` : 'Ready to review';
  // A kanji can be learned out of turn, but not before the kanji inside it.
  const first = kanji.parts.filter((part) => byId.has(part) && !isMet(progress, part));
  const learn = () => { keepData(); begin({type: 'lesson', kanji: id}); };
  const invite = !learned && (first.length
    ? h('p.invite', 'Learn ', first.flatMap((part, i) => [i ? ' and ' : '', h('a', {href: `#/${part}`, lang: 'ja'}, part)]), ' first. They are part of this one.'.replace('They are', first.length > 1 ? 'They are' : 'It is'))
    : h('button.main.wide', {onclick: learn}, 'Learn this kanji'));
  screen('page', [
    top('All kanji', back, status),
    desk(square, [hint, h('div.tools', h('button', {onclick: play}, 'Watch'), h('button', {onclick: trace}, 'Trace')), invite],
      h('div.side', h('h1', kanji.meaning), storyBlock(kanji), wordList(kanji), example(kanji), compare(kanji),
        h('p.quiet-links.pager', at > 0 && h('button.link', {onclick: () => go(-1)}, 'Previous'), at < ids.length - 1 && h('button.link', {onclick: () => go(1)}, 'Next')))),
  ], {Escape: back, ArrowLeft: () => go(-1), ArrowRight: () => go(1), r: play});
  play();
}

// Studying

let last;
function study() {
  const now = new Date(), task = nextTask(ids, progress, now, last);
  if (task.type === 'done') { last = undefined; home(); return; }
  begin(task);
}
function begin(task) {
  last = task.kanji;
  if (location.hash.length > 2) history.replaceState(null, '', '#/');
  if (task.type === 'lesson') lesson(byId.get(task.kanji)); else card(task.kind, byId.get(task.kanji));
}
const leave = () => { last = undefined; home(); };
function leftText() {
  const {due, fresh, sentences} = today(ids, progress, new Date());
  return [due && `${due} to review`, sentences && `${sentences} ${sentences === 1 ? 'sentence' : 'sentences'}`, fresh && `${fresh} new`].filter(Boolean).join(', ');
}

/** What to say, and play, after each stroke of a guided drawing. */
const coach = (line, total) => (result, done) => {
  line.classList.toggle('wrong', result !== 'good');
  if (result === 'good') sound('stroke', done - 1); else sound('nudge');
  if (result === 'backwards') line.textContent = 'So close! That one runs the other way. Follow the arrow.';
  else if (result === 'off') line.textContent = 'Almost. Start at the dot and follow the arrow.';
  else line.textContent = done < total ? `${done} of ${total}` : '';
};

/** Draws the flower on a clean drawing, and says what it is the first time. */
function reward(square, line, text) {
  sound('done');
  line.textContent = text;
  if (!progress.flower) {
    fill(line, `${text} The flower is a `, h('b', 'hanamaru'), ' (', jp('はなまる'), '), the mark teachers in Japan draw on really good work.');
    save({...progress, flower: true});
  }
  return square.praise();
}

/** A part is learned under its name, so one that is renamed is taught again. */
const partKey = (part) => `${part} ${PARTS[part].name}`;

/** Watch, then trace, then draw from memory. New parts come first, watched and traced. */
async function lesson(kanji) {
  const newParts = kanji.parts.filter((part) => PARTS[part] && !progress.parts.includes(partKey(part)));
  for (const part of newParts) {
    if (!(await partLesson(part, kanji))) return;
    save({...progress, parts: [...new Set([...progress.parts, partKey(part)])]});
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
    const tell = coach(line, strokes.length);
    let misses = 0;
    const helped = await square.guide(strokes, {memory: true, onStroke: (result, done) => {
      if (result === 'good') misses = 0; else misses += 1;
      tell(result, done);
      if (result !== 'good' && misses < 2) line.textContent = result === 'backwards' ? 'So close! That one runs the other way.' : 'Good try. Picture the story and have another go.';
    }});
    if (helped === undefined) return;
    finish(helped);
  };
  const finish = (helped) => {
    steps.forEach((node) => { node.className = 'done'; node.removeAttribute('aria-current'); });
    save(finishLesson(progress, kanji.id, helped === 0, new Date()));
    if (helped) { sound('done'); line.textContent = 'You got there. It comes back in a minute, while it is fresh.'; } else reward(square, line, `You wrote “${kanji.meaning.split(', ')[0]}” from memory!`);
    const said = kanji.words[0];
    setTimeout(() => { if (progress.sound && line.isConnected) speak(wordKey(said)); }, 1000);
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
      sound('done');
      line.textContent = `Nice. That part is called ${name}.`;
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

const GRADES = [['Forgot', 'Back in a minute'], ['Hard', 'You got it, slowly'], ['Got it', 'You knew it'], ['Easy', 'No effort']];
const FORGOT = 1, GOT_IT = 3;
function grades(id) {
  const times = waits(progress, id, new Date());
  const rate = (rating) => { if (rating === FORGOT) sound('nudge'); else sound('stroke', rating + 2); save(review(progress, id, rating, new Date())); study(); };
  return {
    rate,
    node: h('div.grades', {role: 'group', 'aria-label': 'How well did you know it?'}, GRADES.map(([name, help], i) => h('button', {onclick: () => rate(i + 1), title: help}, h('strong', name), h('span', waitText(times[i]))))),
    keys: {...Object.fromEntries(GRADES.map((_, i) => [String(i + 1), () => rate(i + 1)])), ArrowLeft: () => rate(FORGOT), ArrowRight: () => rate(GOT_IT)},
  };
}

/** Lets an answered card be thrown right for "got it" or left for "forgot". Up and down still scroll. */
function swipeable(node, onSwipe, [left, right] = ['Forgot', 'Got it']) {
  const FAR = 96;
  const stamps = [h('span.stamp.left', {'aria-hidden': 'true'}, left), h('span.stamp.right', {'aria-hidden': 'true'}, right)];
  node.append(...stamps);
  node.classList.add('swipeable');
  let drag = null, gone = false;
  const place = (x) => {
    node.style.transform = x ? `translateX(${x}px) rotate(${x / 28}deg)` : '';
    stamps[0].style.opacity = Math.min(1, Math.max(0, -x / FAR));
    stamps[1].style.opacity = Math.min(1, Math.max(0, x / FAR));
  };
  node.addEventListener('pointerdown', (event) => {
    if (gone || drag || event.button > 0 || event.target.closest('textarea')) return;
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp, moving: false};
  });
  node.addEventListener('pointermove', (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const x = event.clientX - drag.x, y = event.clientY - drag.y;
    if (!drag.moving) {
      if (Math.abs(y) > 12 && Math.abs(y) > Math.abs(x)) { drag = null; return; }
      if (Math.abs(x) < 12) return;
      drag.moving = true;
      node.setPointerCapture(event.pointerId);
      node.classList.add('dragging');
    }
    place(x);
  });
  const end = (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const {moving, x: from, at} = drag, x = event.clientX - from;
    drag = null;
    if (!moving) return;
    node.classList.remove('dragging');
    // A drag that ends on a button must not also press it.
    const swallow = (click) => { click.stopPropagation(); click.preventDefault(); };
    node.addEventListener('click', swallow, {capture: true, once: true});
    setTimeout(() => node.removeEventListener('click', swallow, {capture: true}), 50);
    const quick = Math.abs(x) > 40 && Math.abs(x) / (event.timeStamp - at) > 0.6;
    if (event.type === 'pointercancel' || (Math.abs(x) < FAR && !quick)) { place(0); return; }
    gone = true;
    place(Math.sign(x) * (innerWidth + 80));
    setTimeout(() => onSwipe(x > 0), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180);
  };
  node.addEventListener('pointerup', end);
  node.addEventListener('pointercancel', end);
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
    const {node, rate, keys: gradeKeys} = grades(id);
    const replay = () => (writing && drawn.length ? square.compare(strokes) : square.play(strokes));
    const verdict = writing ? describeDrawing(drawn, strokes) : '';
    line.textContent = verdict;
    if (/^(All|One stroke,)/.test(verdict)) { sound('done'); line.textContent = `Lovely. ${verdict}`; }
    fill(tools, node, h('p.swipe-hint', 'Or swipe the card: right if you got it, left if you forgot.'));
    side.parentNode.classList.remove('asking');
    swipeable(side.parentNode, (knew) => rate(knew ? GOT_IT : FORGOT));
    fill(side, [kind === 's' && spokenSentence(kanji), kind === 's' && h('p.english', kanji.english), h('h1', kanji.meaning), storyBlock(kanji), wordList(kanji), kind !== 's' && example(kanji), compare(kanji),
      h('p.quiet-links', h('button.link', {onclick: replay}, 'Play the strokes again'))]);
    square.root.setAttribute('aria-label', `Stroke order of ${kanji.id}`);
    keys = {Escape: leave, r: replay, ...gradeKeys};
    say(`${kanji.id}, ${kanji.meaning}`);
    replay();
    if (kind === 's' && progress.sound) setTimeout(() => { if (node.isConnected) speak(kanji.sentence); }, 700);
  };

  screen('page', [top('Stop for now', leave, leftText()), desk(square, [line, tools], side, true)], {Escape: leave, ' ': reveal, Enter: reveal});
  if (writing) {
    const undo = h('button', {onclick: () => paper.undo(), disabled: true}, 'Undo'), wipe = h('button', {onclick: () => paper.clear(), disabled: true}, 'Clear');
    const check = h('button.main', {onclick: reveal}, 'Show answer');
    let before = 0;
    paper = square.free((count) => {
      if (count > before) sound('stroke', count - 1);
      before = count;
      undo.disabled = wipe.disabled = count === 0;
      check.textContent = count ? 'Check' : 'Show answer';
    });
    line.textContent = 'Write it from memory.';
    fill(tools, undo, wipe, h('button', {onclick: () => paper.hint(strokes)}, 'Hint'), check);
    keys.z = () => paper.undo();
  } else {
    square.show(strokes);
    square.root.addEventListener('click', () => { if (side.parentNode.classList.contains('asking')) reveal(); });
    fill(tools, h('button.main', {onclick: reveal}, 'Show answer'));
  }
}

// Addresses: #/ is home, #/休 is one kanji and #/signs/station is one place's signs. Studying stays on the home address.
function route() {
  const id = decodeURIComponent(location.hash.slice(2));
  const place = PLACES.find((one) => id === `signs/${one.id}`);
  if (byId.has(id)) browse(id); else if (place) signsAt(place); else if (id === 'signs') places(); else home();
}
addEventListener('hashchange', route);
route();
// A new day may have started since the app was last on screen.
document.addEventListener('visibilitychange', () => { if (!document.hidden && app.className === 'home') home(); });
if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(keepVoice).catch(() => {});
