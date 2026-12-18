/**
 * Word search, the way api.auth's list routes search: the query is split into
 * words on whitespace and on the "·" of dashboard labels, and every word must
 * appear, case-insensitively, in one of the searched values. Lists filtered in
 * the browser use it so they find what the server would find.
 */

/** The distinct lower-case words of a search; none for a blank one. */
export function searchWords(search: string): string[] {
  const words = search.toLocaleLowerCase().split(/[\s·]+/);
  return [...new Set(words.filter(Boolean))];
}

/** Whether every word of `search` appears in one of `values`. A blank search matches everything. */
export function matchesSearch(
  search: string,
  values: ReadonlyArray<string | number | null | undefined>
): boolean {
  const words = searchWords(search);
  if (words.length === 0) return true;
  const text = values
    .filter((value) => value !== null && value !== undefined)
    .join('\n')
    .toLocaleLowerCase();
  return words.every((word) => text.includes(word));
}
