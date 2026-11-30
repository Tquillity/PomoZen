/**
 * Small fuzzy matcher for the command palette.
 *
 * Every query character must appear in order in the text. Matches score
 * higher when they are contiguous, start a word, or start the text. Returns
 * null when the query does not match.
 */
export const fuzzyScore = (query: string, text: string): number | null => {
  const q = query.toLowerCase().replace(/\s+/g, '');
  if (q.length === 0) return 0;
  const t = text.toLowerCase();

  let score = 0;
  let ti = 0;
  let previousMatch = -2;

  for (const char of q) {
    const found = t.indexOf(char, ti);
    if (found === -1) return null;

    score += 1;
    if (found === previousMatch + 1) score += 3;
    if (found === 0) score += 4;
    else if (/[\s\-/]/.test(t[found - 1])) score += 2;
    // Penalise long gaps a little.
    score -= Math.min(3, (found - ti) * 0.1);

    previousMatch = found;
    ti = found + 1;
  }

  return score;
};

export interface Searchable {
  label: string;
  keywords?: readonly string[];
}

/**
 * Filter and rank items by query. The label counts more than keywords.
 * Items keep their original order for an empty query and on ties.
 */
export const fuzzyFilter = <T extends Searchable>(items: readonly T[], query: string): T[] => {
  if (query.trim() === '') return [...items];

  return items
    .map((item, index) => {
      const labelScore = fuzzyScore(query, item.label);
      const keywordScores = (item.keywords ?? [])
        .map((keyword) => fuzzyScore(query, keyword))
        .filter((s): s is number => s !== null);
      const best = Math.max(
        labelScore === null ? -Infinity : labelScore + 1,
        ...keywordScores
      );
      return { item, index, score: best };
    })
    .filter((entry) => entry.score !== -Infinity)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.item);
};
