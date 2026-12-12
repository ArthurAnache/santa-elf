// Search words and the "fewer words" retry. One place for both, used by every adapter and by
// searchProducts. Queries are French or English gift ideas ("plaid en laine", "wooden chess set").

// Words that never identify a product. Checked before accents are removed, so "thé" (tea) stays
// and the English "the" goes.
const STOP_WORDS = new Set(
  ("a an and the of for with to in on by gift gifts idea " +
    "le la les l un une des du de d au aux et ou en pour avec sans sur dans son sa ses cadeau cadeaux idee").split(" "),
);

/** Lower-case words without accents, stop words removed. "Plaid en laine tricotée" -> ["plaid", "laine", "tricotee"]. */
export function searchWords(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w))
    .map(stripAccents)
    .filter((w) => w.length > 1);
}

export function stripAccents(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Same word once plurals are removed: "jeux" ~ "jeu", "watches" ~ "watch", "plantes" ~ "plante". */
export function stem(w: string): string {
  return w
    .replace(/ies$/, "y")
    .replace(/(ch|sh|x|ss)es$/, "$1")
    .replace(/eaux$/, "eau")
    .replace(/([aeiou])ux$/, "$1u")
    .replace(/([^s])s$/, "$1");
}

/** True when every search word appears in the text (plural-insensitive). An empty list matches nothing. */
export function matchesAll(text: string, words: string[]): boolean {
  if (words.length === 0) return false;
  const hay = new Set(searchWords(text).map(stem));
  return words.every((w) => hay.has(stem(w)));
}

// Words that most likely qualify the product rather than name it: dropped first on a retry.
// Assumption: a heuristic, not grammar. A wrong guess only changes the order of the retries.
// Sizes, colors and generic adjectives go before materials ("plaid en laine bleu" -> "plaid laine").
const WEAK_MODIFIERS = new Set(
  ("petit petite grand grande mini gros grosse beau belle joli jolie nouveau neuf luxe original originale " +
    "personnalise personnalisee vintage classique moderne elegant elegante homme femme enfant " +
    "noir noire blanc blanche rouge bleu bleue vert verte jaune rose violet gris grise orange marron dore doree argent " +
    "small large big little tiny new cute cool best cheap premium luxury custom personalized personalised handmade " +
    "classic modern mens womens kids black white red blue green yellow pink purple grey gray gold silver brown").split(" "),
);
const MATERIALS = new Set(
  "bois laine cuir coton verre metal ceramique tricote tricotee wooden wood leather cotton wool glass metal knitted".split(" "),
);
const MODIFIER_ENDINGS = /(eux|euse|able|ible|ful|ous|less|ish|ed)$/;

export function modifierRank(w: string): number {
  if (/^\d+$/.test(w)) return 3;
  if (WEAK_MODIFIERS.has(w)) return 2;
  if (MATERIALS.has(w) || (w.length > 4 && MODIFIER_ENDINGS.test(w))) return 1;
  return 0;
}

/**
 * Queries to try, in order, when a search finds nothing: one word fewer at a time, the most
 * modifier-like word first; on a tie, the later word (French puts qualifiers after the noun:
 * "plaid laine tricotée"). A query keeps at least one likely noun when the original had one.
 * The original query is first. `max` caps the list (each entry costs one call per source).
 */
export function relaxedQueries(query: string, max = 5): string[] {
  let words = searchWords(query);
  const out = [words.join(" ")];
  const hasNoun = (ws: string[]) => ws.some((w) => modifierRank(w) === 0);
  const keepNoun = hasNoun(words);
  while (words.length > 1 && out.length < max) {
    const drop = words
      .map((w, i) => ({ i, rank: modifierRank(w) }))
      .sort((a, b) => b.rank - a.rank || b.i - a.i)
      .map(({ i }) => words.filter((_, k) => k !== i))
      .find((c) => !keepNoun || hasNoun(c));
    if (!drop) break;
    words = drop;
    out.push(words.join(" "));
  }
  return out.filter((q) => q.length > 0);
}
