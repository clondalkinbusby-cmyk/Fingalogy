import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { live, privacyApproved, sites } from './sites.config.js';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

// target: 'live' links to the real domains, 'test' to the test addresses, 'local' to this computer.
const folders = { live: 'dist', test: 'dist-test', local: 'dist-local' };

// Fills the {{name}} marks in the HTML and writes robots.txt and sitemap.xml.
function website(id, target) {
  const listed = live && target === 'live';
  const site = sites[id];
  const link = (k) => ({ live: sites[k].url, test: sites[k].testUrl, local: `http://localhost:${sites[k].port}` })[target] + '/';
  const contact = (label, value, scheme) => `${label}: ${value ? `<a href="${scheme}:${esc(value.replace(/\s/g, ''))}">${esc(value)}</a>` : 'To be provided'}`;
  // The privacy page exists on the country sites only.
  const seo = (path) => [
    listed ? '' : '<meta name="robots" content="noindex">',
    `<link rel="canonical" href="${site.url}${path}">`,
    `<link rel="alternate" hreflang="en-IE" href="${sites.ie.url}${path}">`,
    `<link rel="alternate" hreflang="en-GB" href="${sites.uk.url}${path}">`,
    path === '/' ? `<link rel="alternate" hreflang="x-default" href="${sites.com.url}/">` : '',
  ].filter(Boolean).join('\n');
  const values = { id, comUrl: link('com'), ieUrl: link('ie'), ukUrl: link('uk') };
  if (site.company) {
    Object.assign(values, {
      lang: site.lang, place: site.place, company: site.company, endpoint: esc(site.reportEndpoint ?? ''), mailbox: esc(site.email ?? ''),
      street: esc(site.street).replaceAll(', ', '<br>'), town: site.town, postcode: site.postcode,
      draftNote: privacyApproved ? '' : '<p class="draft"><strong>Draft for review.</strong> This notice has not been approved yet.</p>',
      phone: contact('Phone', site.phone, 'tel'), email: contact('Email', site.email, 'mailto'),
      jsonld: JSON.stringify({
        '@context': 'https://schema.org', '@type': 'LocalBusiness', name: site.company, url: `${site.url}/`,
        ...(site.phone && { telephone: site.phone }), ...(site.email && { email: site.email }),
        address: { '@type': 'PostalAddress', streetAddress: site.street, addressLocality: site.town, postalCode: site.postcode, addressCountry: site.country },
      }),
    });
  }
  return {
    name: 'fingalogy-website',
    transformIndexHtml: {
      order: 'pre',
      // {{#ie}}...{{/ie}} keeps a passage for one country only.
      handler: (html, { path }) => html.replace(/\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_, k, text) => (k === id ? text : '')).replace(/\{\{(\w+)\}\}/g, (_, k) => {
        if (k === 'seo') return seo(path.replace('index.html', ''));
        if (!(k in values)) throw new Error(`Unknown mark {{${k}}} in the page for ${id}`);
        return values[k];
      }),
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: listed ? `User-agent: *\nAllow: /\nSitemap: ${site.url}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n' });
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${(site.company ? ['/', '/privacy.html'] : ['/']).map((p) => `<url><loc>${site.url}${p}</loc></url>`).join('')}</urlset>\n` });
    },
  };
}

export const settings = (id, target = 'live') => {
  if (!sites[id]) throw new Error(`Choose a site with --mode: ${Object.keys(sites).join(', ')}`);
  return {
    configFile: false,
    root: here(id === 'com' ? './international' : './country'),
    publicDir: false,
    assetsInclude: ['**/*.hdr'],
    plugins: [website(id, target)],
    server: { port: sites[id].port, strictPort: true, fs: { allow: [here('.')] } },
    preview: { port: sites[id].port, strictPort: true },
    build: { outDir: here(`./${folders[target]}/${id}`), emptyOutDir: true, chunkSizeWarningLimit: 900, rolldownOptions: { input: id === 'com' ? here('./international/index.html') : [here('./country/index.html'), here('./country/privacy.html')] } },
  };
};

export default defineConfig(({ mode, command }) => settings(mode, command === 'serve' ? 'local' : 'live'));
