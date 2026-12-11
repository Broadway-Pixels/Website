import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { pages, legacyPages } from '../lib/routes.mjs';
import { indexablePages, isPrivatePage, sitemapXml, robotsTxt } from '../lib/seo.mjs';

test('sitemap covers every public HTML route but not private account/dashboard pages', async () => {
  const expected = [];
  for (const [path, file] of pages) {
    if (!file.endsWith('.html') || isPrivatePage(path)) continue;
    const html = await readFile(new URL(`..${file}`, import.meta.url), 'utf8');
    if (/<meta\b[^>]*name=["']robots["'][^>]*content=["'][^"']*noindex/i.test(html)) continue;
    expected.push(`https://broadwaypixels.com${path}`);
    const canonical = html.match(/rel=["']canonical["'][^>]*href=["']([^"']+)/i)?.[1];
    if (canonical) assert.equal(canonical, `https://broadwaypixels.com${path}`, path);
  }
  const actual = [...sitemapXml().matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  assert.deepEqual(actual, expected);
  assert.equal(new Set(actual).size, actual.length);
  assert.equal(actual.length, 14);
  assert.ok(actual.includes('https://broadwaypixels.com/terms'));
  for (const retired of ["/support", "/contact", "/faq"]) assert.ok(!actual.includes("https://broadwaypixels.com" + retired));
  assert.ok(!actual.some((url) => /\.(?:html|png)$|#|\?/.test(url)));
  for (const [path] of indexablePages) assert.ok(!legacyPages.has(path), path);
  assert.ok(!actual.includes('https://broadwaypixels.com/account'));
  assert.ok(!actual.includes('https://broadwaypixels.com/dashboard'));
  assert.ok(!actual.includes('https://broadwaypixels.com/account/privacy'));
});

test('build and local preview both serve discoverable XML and robots files', async () => {
  assert.match(sitemapXml(), /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0\.9">/);
  assert.match(robotsTxt, /User-agent: \*\nAllow: \//);
  assert.match(robotsTxt, /Sitemap: https:\/\/broadwaypixels\.com\/sitemap\.xml/);
  const build = await readFile(new URL('../scripts/build-static.mjs', import.meta.url), 'utf8');
  const server = await readFile(new URL('../server.mjs', import.meta.url), 'utf8');
  for (const source of [build, server]) {
    assert.match(source, /sitemapXml/);
    assert.match(source, /robotsTxt/);
    assert.match(source, /sitemap\.xml/);
    assert.match(source, /robots\.txt/);
  }
});
