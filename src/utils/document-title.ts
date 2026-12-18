/**
 * Browser tab titles: the page first, then where it lives, then the product,
 * so several open tabs (and history entries) can be told apart.
 */

export const APP_TITLE = 'Magic Auth';

/** `"alice · Users · Magic Auth"`; empty parts are skipped. */
export function documentTitle(
  ...parts: Array<string | null | undefined>
): string {
  const named = parts
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part));
  return [...named, APP_TITLE].join(' · ');
}
