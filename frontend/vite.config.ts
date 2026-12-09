import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { PUBLIC_SEARCH_PAGES, ROUTE_PATHS, searchTags } from './src/routes/routePaths';
import type { SearchPage } from './src/routes/routePaths';

const escape = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
const metadata = (page: SearchPage, origin: string) => searchTags(page, origin).map(spec => {
  const attrs = Object.entries(spec.attrs ?? {}).map(([key, value]) => ` ${key}="${escape(value)}"`).join('');
  // JSON-LD is raw script text: HTML entities would corrupt JSON. Escape '<' to prevent script breakout.
  const body = spec.tag === 'script' ? `${(spec.text ?? '').replace(/</g, '\\u003c')}</script>`
    : spec.tag === 'title' ? `${escape(spec.text ?? '')}</title>` : '';
  return `<${spec.tag} data-search-metadata${attrs}>${body}`;
}).join('\n    ');
const replaceMetadata = (html: string, page: SearchPage, origin: string) => {
  const block = /<!-- search metadata -->[\s\S]*?<!-- \/search metadata -->/;
  if (!block.test(html)) throw new Error('Search metadata block is missing from index.html.');
  return html.replace(block, `<!-- search metadata -->\n    ${metadata(page, origin)}\n    <!-- /search metadata -->`);
};

/** No API/build-time data sync: only stable entry pages enter the sitemap. */
function searchArtifacts(): Plugin {
  let origin = '';
  return {
    name: 'codemastery-search', enforce: 'post',
    configResolved(config) {
      // PUBLIC_ORIGIN is already the release ingress input. Dev and ordinary local builds stay noindex.
      origin = config.command === 'build' ? process.env.PUBLIC_ORIGIN ?? '' : '';
      if (origin && !/^https:\/\/[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(origin)) {
        throw new Error('PUBLIC_ORIGIN must be a bare https://hostname origin (no port, path or wildcard).');
      }
      const host = origin.slice('https://'.length);
      if (origin && /^[0-9.]+$/.test(host)) throw new Error('PUBLIC_ORIGIN must be a hostname, not an IP address.');
      if (origin && host.includes('localhost')) throw new Error('PUBLIC_ORIGIN must not be localhost.');
    },
    transformIndexHtml(html) {
      return replaceMetadata(html, { title: 'CodeMastery' }, origin).replace('</head>',
        `<meta name="application-public-origin" content="${escape(origin)}" />\n  </head>`);
    },
    generateBundle(_, bundle) {
      const entry = bundle['index.html'];
      if (!entry || entry.type !== 'asset') throw new Error('Search artifacts require the built index.html.');
      const html = String(entry.source);
      const pages = [...PUBLIC_SEARCH_PAGES, { path: ROUTE_PATHS.COURSE_DETAIL, document: 'seo-course.html', title: 'Course details | CodeMastery' }];
      const locations: string[] = [];
      for (const page of pages) {
        this.emitFile({ type: 'asset', fileName: page.document, source: replaceMetadata(html,
          { ...page, path: page.path === ROUTE_PATHS.COURSE_DETAIL ? undefined : page.path, indexable: true }, origin) });
        // Only document selection; route activation and authorization still belong to the router/backend.
        const pattern = page.path.replace(':courseId', '[^/]+');
        const location = page.path === '/' ? '= /' : `~* ^${pattern}/*$`;
        locations.push(`location ${location} { try_files /${page.document} =404; }`,
          `location = /${page.document} { internal; }`);
      }
      this.emitFile({ type: 'asset', fileName: 'seo-locations.conf', source: locations.join('\n') + '\n' });
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: origin
        ? `User-agent: *\nDisallow:\n\nSitemap: ${origin}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n' });
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: '<?xml version="1.0" encoding="UTF-8"?>\n'
        + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + (origin ? PUBLIC_SEARCH_PAGES.map(page => `  <url><loc>${escape(origin + page.path)}</loc></url>\n`).join('') : '')
        + '</urlset>\n' });
    },
  };
}

export default defineConfig({
  plugins: [react(), searchArtifacts()],
  envDir: '..',
});
