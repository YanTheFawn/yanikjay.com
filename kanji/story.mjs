// Reading a story against the one list of part names. The app and the content check both use this.

export const plain = (text) => text.toLowerCase().replace(/’/g, "'").trim();
export const keyword = ({meaning}) => meaning.split(', ')[0];

/** The names this kanji's parts go by, in every story. */
export const partNames = (kanji, parts, deck) => kanji.parts.map((part) => parts[part]?.name ?? keyword(deck.find(({id}) => id === part) ?? {meaning: `unknown ${part}`}));

const uses = (text, name) => new RegExp(`(^|[^a-z])${plain(name)}s?([^a-z]|$)`).test(text);

/** What is wrong with a story written for the app, or collected from another author. Part names are in [brackets]. */
export function storyProblems(kanji, story, {parts, deck}) {
  const wanted = partNames(kanji, parts, deck).map(plain);
  const told = [...story.matchAll(/\[(.+?)\]/g)].map((match) => plain(match[1])), rest = plain(story.replace(/\[.+?\]/g, ' '));
  const own = kanji.meaning.split(', ').map(plain);
  return [
    ...wanted.filter((name) => !told.includes(name)).map((name) => `The story never uses [${name}].`),
    ...told.filter((name) => !wanted.includes(name)).map((name) => `[${name}] is not a part of this kanji.`),
    ...Object.values(parts).map(({name}) => plain(name)).filter((name) => !own.includes(name) && uses(rest, name)).map((name) => `“${name}” is the name of a part, but here it is an ordinary word.`),
  ];
}

/** Part names that the learner's own story leaves out. It is only a reminder; any story can be saved. */
export const namesLeftOut = (kanji, story, parts, deck) => [...new Set(partNames(kanji, parts, deck))].filter((name) => !uses(plain(story), name));
