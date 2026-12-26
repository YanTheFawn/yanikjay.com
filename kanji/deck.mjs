// What to study next, and when each card comes back. Pure functions; app.mjs owns the screen.
// The FSRS scheduling and saved-card checks come from Kirakira's card-deck.mjs.
import {createEmptyCard, fsrs} from './vendor/ts-fsrs.mjs';

/** @typedef {1 | 2 | 3 | 4} Rating 1 Again, 2 Hard, 3 Good, 4 Easy. */
/** @typedef {{card: Record<string, unknown>, log: {at: string, rating: Rating}[]}} CardProgress */
/** @typedef {{version: 1, cards: Record<string, CardProgress>, parts: string[], stories: Record<string, string>, perDay: number, sound: boolean, flower: boolean, backupAt?: string}} Progress */

// Card ids: "w:休" write it from the story, "r:休" recall it from the kanji, "s:休" write it in a sentence.
export const STORAGE_KEY = 'kanji-v1';
export const PER_DAY = 5;
const MAX_PER_DAY = 20;
// A card due this soon is shown now when nothing else is left, so a session can finish.
const AHEAD = 20 * 60 * 1000;
const KNOWN_DAYS = 21;
const scheduler = fsrs();

export const emptyProgress = () => ({version: 1, cards: {}, parts: [], stories: {}, perDay: PER_DAY, sound: true, flower: false});

const revive = (card) => ({...card, due: new Date(card.due), ...(card.last_review ? {last_review: new Date(card.last_review)} : {})});
const store = (card) => JSON.parse(JSON.stringify(card));

/** Progress after rating a card; the given progress is not changed. */
export function review(progress, id, rating, now) {
  const saved = progress.cards[id];
  const next = scheduler.next(saved ? revive(saved.card) : createEmptyCard(now), now, rating).card;
  return {...progress, cards: {...progress.cards, [id]: {card: store(next), log: [...(saved?.log ?? []), {at: now.toISOString(), rating}]}}};
}

/** When a card would come back for each rating, in milliseconds from now. */
export function waits(progress, id, now) {
  return [1, 2, 3, 4].map((rating) => new Date(review(progress, id, rating, now).cards[id].card.due) - now);
}

/** Progress after a kanji's first lesson. `clean` means it was drawn from memory without help. */
export function finishLesson(progress, kanji, clean, now) {
  const rating = clean ? 3 : 1;
  return review(review(progress, `w:${kanji}`, rating, now), `r:${kanji}`, rating, now);
}

export const isMet = (progress, kanji) => Boolean(progress.cards[`w:${kanji}`]);

/** When the first of a learned kanji's two cards comes back. */
export const nextReview = (progress, kanji) => new Date(Math.min(...['w', 'r'].map((kind) => progress.cards[`${kind}:${kanji}`]).filter(Boolean).map(({card}) => Date.parse(card.due))));

/** new, learning or known, for the practice sheet. */
export function strength(progress, kanji) {
  if (!isMet(progress, kanji)) return 'new';
  const days = ['w', 'r'].map((kind) => progress.cards[`${kind}:${kanji}`]?.card.stability ?? 0);
  return Math.min(...days) >= KNOWN_DAYS ? 'known' : 'learning';
}

const sameDay = (a, b) => a.toDateString() === b.toDateString();

/** How many new kanji or sentences were started today. */
export function startedToday(progress, now) {
  return Object.entries(progress.cards).filter(([id, {log}]) => !id.startsWith('r:') && log[0] && sameDay(new Date(log[0].at), now)).length;
}

/** The next kanji or sentence never seen. Sentences wait until every kanji has been met. */
export function nextNew(kanji, progress) {
  const lesson = kanji.find((id) => !isMet(progress, id));
  if (lesson) return {type: 'lesson', kanji: lesson};
  const sentence = kanji.find((id) => !progress.cards[`s:${id}`]);
  return sentence ? {type: 'card', kind: 's', kanji: sentence} : undefined;
}

const dueTime = ([, {card}]) => Date.parse(card.due);
const asTask = ([id]) => ({type: 'card', kind: id[0], kanji: id.slice(2)});

/**
 * What to do now: reviews first, then today's new kanji, then cards that are nearly due.
 * @param {string[]} kanji The deck in learning order.
 * @param {Progress} progress
 * @param {Date} now
 * @param {string} [last] The kanji just shown, avoided when there is a choice because its other card gives the answer away.
 */
export function nextTask(kanji, progress, now, last) {
  const inDeck = new Set(kanji);
  const cards = Object.entries(progress.cards).filter(([id]) => inDeck.has(id.slice(2))).sort((a, b) => dueTime(a) - dueTime(b));
  const pick = (list) => list.find(([id]) => id.slice(2) !== last) ?? list[0];
  const due = cards.filter((entry) => dueTime(entry) <= now);
  const fresh = startedToday(progress, now) < progress.perDay ? nextNew(kanji, progress) : undefined;
  const lastOnly = due.length > 0 && due.every(([id]) => id.slice(2) === last);
  if (due.length && !(lastOnly && fresh)) return asTask(pick(due));
  if (fresh) return fresh;
  const soon = cards.filter((entry) => dueTime(entry) <= now.getTime() + AHEAD);
  if (soon.length) return asTask(pick(soon));
  return {type: 'done', next: cards.length ? new Date(dueTime(cards[0])) : undefined};
}

/** Counts for the home screen. */
export function today(kanji, progress, now) {
  const inDeck = new Set(kanji);
  const due = Object.entries(progress.cards).filter((entry) => inDeck.has(entry[0].slice(2)) && dueTime(entry) <= now.getTime() + AHEAD).length;
  const met = kanji.filter((id) => isMet(progress, id)).length;
  const left = Math.max(0, progress.perDay - startedToday(progress, now));
  const unseen = met < kanji.length ? kanji.length - met : kanji.filter((id) => !progress.cards[`s:${id}`]).length;
  return {due, met, fresh: Math.min(left, unseen), sentences: met === kanji.length};
}

const finite = (value) => typeof value === 'number' && Number.isFinite(value);
const validDate = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value));
// A saved card FSRS can schedule; a damaged one would otherwise stay at the front of the deck.
const isSavedCard = (entry) => validDate(entry?.card?.due) && Array.isArray(entry.log) && entry.log.every((line) => validDate(line?.at))
  && ['stability', 'difficulty', 'scheduled_days', 'reps', 'lapses', 'learning_steps'].every((field) => finite(entry.card[field]))
  && [0, 1, 2, 3].includes(entry.card.state) && (entry.card.last_review === undefined || validDate(entry.card.last_review));

/** Progress from saved text or a backup file, keeping every readable card. Undefined if it is not this app's data. */
export function readProgress(text) {
  let value;
  try { value = JSON.parse(text); } catch { return undefined; }
  if (value?.version !== 1 || !value.cards || typeof value.cards !== 'object') return undefined;
  const progress = emptyProgress();
  progress.cards = Object.fromEntries(Object.entries(value.cards).filter(([id, entry]) => /^[wrs]:.$/u.test(id) && isSavedCard(entry)));
  if (Array.isArray(value.parts)) progress.parts = value.parts.filter((part) => typeof part === 'string');
  if (value.stories && typeof value.stories === 'object') {
    progress.stories = Object.fromEntries(Object.entries(value.stories).filter(([, story]) => typeof story === 'string'));
  }
  if (Number.isInteger(value.perDay)) progress.perDay = Math.min(MAX_PER_DAY, Math.max(0, value.perDay));
  progress.sound = value.sound !== false;
  progress.flower = value.flower === true;
  if (validDate(value.backupAt)) progress.backupAt = value.backupAt;
  return progress;
}

/** "10 min", "3 days": how long until a card comes back. */
export function waitText(ms) {
  const minutes = Math.max(1, Math.round(ms / 60000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr`;
  const days = Math.round(hours / 24);
  if (days < 45) return `${days} day${days === 1 ? '' : 's'}`;
  const months = Math.round(days / 30.4);
  return months < 12 ? `${months} months` : `${Math.round(days / 36.5) / 10} yr`;
}

/** A sentence as pieces: plain kana, or kanji with a reading. `word` is true inside the word being taught. */
export function sentencePieces(sentence) {
  let word = false;
  return sentence.split(/([{}])/).flatMap((part) => {
    if (part === '{' || part === '}') { word = part === '{'; return []; }
    return [...part.matchAll(/([\u4e00-\u9fff]+)\(([ぁ-ん]+)\)|[^\u4e00-\u9fff]+/gu)].map((match) => ({text: match[1] ?? match[0], ...(match[1] && {reading: match[2]}), word}));
  });
}
