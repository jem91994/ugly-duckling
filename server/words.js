// Deciding when what someone typed is the thing.

/** "The Lion King!" -> "lionking". Case, accents, spaces, and a leading "the" don't matter. */
export function squash(raw) {
  return words(raw).join('');
}

function words(raw) {
  const list = String(raw ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’.]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  return list.length > 1 && ['the', 'a', 'an'].includes(list[0]) ? list.slice(1) : list;
}

const plurals = (word) => [`${word}s`, `${word}es`, word.replace(/y$/, 'ies')];
const same = (a, b) => a === b || plurals(a).includes(b) || plurals(b).includes(a);
const namesOf = (thing) => [thing.name, ...thing.also].map(squash);
const sound = (text) => text.replace(/ph/g, 'f').replace(/ck/g, 'k');

/** Is this guess right? Small slips are fine, unless they turn it into something else on the list. */
export function matches(guess, thing, everything = []) {
  const typed = squash(guess);
  if (!typed) return false;
  if (namesOf(thing).some((name) => same(name, typed))) return true;
  if (everything.some((other) => other !== thing && namesOf(other).some((name) => same(name, typed)))) return false;
  return namesOf(thing).some((name) => {
    if (digits(name) !== digits(typed)) return false; // a sequel isn't a typo
    const slips = name.length >= 10 ? 2 : name.length >= 6 ? 1 : 0;
    return slips > 0 && distance(sound(name), sound(typed)) <= slips;
  });
}

const digits = (text) => text.replace(/\D/g, '');

/** Does this hint contain the thing itself, as whole words? */
export function mentions(text, thing) {
  const said = words(text);
  return [thing.name, ...thing.also].some((name) => {
    const target = squash(name);
    for (let from = 0; from < said.length; from++) {
      let run = '';
      for (let to = from; to < said.length && run.length <= target.length; to++) {
        run += said[to];
        if (same(run, target)) return true;
      }
    }
    return false;
  });
}

/** How many letters you'd have to add, drop, change or swap to turn one into the other. */
function distance(a, b) {
  let before = [];
  let last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    before = last;
    last = row;
  }
  return last[b.length];
}
