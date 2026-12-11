import { pages } from './routes.mjs';

const origin = 'https://broadwaypixels.com';
export function isPrivatePage(path) {
  return path === '/account' || path.startsWith('/account/') || path === '/dashboard' || path.startsWith('/dashboard/');
}

// Share the real route inventory so new public pages are not silently omitted.
export const indexablePages = [...pages].filter(([path, file]) => (
  file.endsWith('.html') && !isPrivatePage(path)
));

export function sitemapXml() {
  const entries = indexablePages.map(([path]) => `  <url><loc>${origin}${path}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`;
}

export const robotsTxt = `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`;
