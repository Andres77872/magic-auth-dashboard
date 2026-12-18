import { describe, expect, it } from 'vitest';
import indexHtml from '../../../index.html?raw';
import favicon from '../../../public/favicon.svg?raw';
import tailwindCss from '@/styles/tailwind.css?raw';
import { APP_TITLE, documentTitle } from '@/utils/document-title';

/**
 * The document head every page starts from: the console's own favicon, a
 * product title pages refine, and Google Fonts linked from the HTML so the
 * browser fetches them alongside the app CSS instead of after it.
 */

const head = new DOMParser().parseFromString(indexHtml, 'text/html').head;

describe('index.html head', () => {
  it('uses the console brand mark as favicon, not the Vite logo', () => {
    const icon = head.querySelector('link[rel="icon"]');
    // A parsed document has no window, so read attributes directly.
    expect(icon?.getAttribute('href')).toBe('/favicon.svg');
    expect(icon?.getAttribute('type')).toBe('image/svg+xml');
    expect(indexHtml).not.toContain('vite.svg');
    expect(favicon).toContain('<svg');
    expect(favicon).toContain('viewBox="0 0 32 32"');
  });

  it('starts from the product title that pages refine', () => {
    expect(head.querySelector('title')?.textContent).toBe(APP_TITLE);
  });

  it('links the Geist stylesheet after preconnecting to both font hosts', () => {
    const links = [...head.querySelectorAll('link')];
    const stylesheet = links.findIndex(
      (link) =>
        link.rel === 'stylesheet' &&
        link.href.startsWith('https://fonts.googleapis.com/css2?family=Geist:')
    );
    expect(stylesheet).toBeGreaterThan(-1);
    expect(links[stylesheet].href).toContain('family=Geist+Mono:');
    expect(links[stylesheet].href).toContain('display=swap');

    const preconnects = links
      .slice(0, stylesheet)
      .filter((link) => link.rel === 'preconnect');
    expect(preconnects.map((link) => link.getAttribute('href'))).toEqual([
      'https://fonts.googleapis.com',
      'https://fonts.gstatic.com',
    ]);
    expect(preconnects[1].hasAttribute('crossorigin')).toBe(true);
  });

  it('does not also chain the fonts through a CSS @import', () => {
    expect(tailwindCss).not.toMatch(/@import\s+url\(/);
    expect(tailwindCss).not.toMatch(/@import[^;]*fonts\.googleapis\.com/);
  });
});

describe('documentTitle', () => {
  it('puts the page first and the product last', () => {
    expect(documentTitle('ana', 'Users')).toBe('ana · Users · Magic Auth');
    expect(documentTitle()).toBe('Magic Auth');
  });

  it('skips empty parts', () => {
    expect(documentTitle('', null, undefined, ' Sign in ')).toBe(
      'Sign in · Magic Auth'
    );
  });
});
