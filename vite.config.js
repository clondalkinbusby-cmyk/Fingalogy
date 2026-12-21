import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { live, sites } from './sites.config.js';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

// Fills the {{name}} marks in the HTML and writes robots.txt and sitemap.xml.
function website(id, local) {
  const site = sites[id];
  const link = (k) => (local ? `http://localhost:${sites[k].port}/` : `${sites[k].url}/`);
  const contact = (label, value, scheme) => `${label}: ${value ? `<a href="${scheme}:${esc(value.replace(/\s/g, ''))}">${esc(value)}</a>` : 'To be provided'}`;
  const seo = [
    live ? '' : '<meta name="robots" content="noindex">',
    `<link rel="canonical" href="${site.url}/">`,
    `<link rel="alternate" hreflang="en-IE" href="${sites.ie.url}/">`,
    `<link rel="alternate" hreflang="en-GB" href="${sites.uk.url}/">`,
    `<link rel="alternate" hreflang="x-default" href="${sites.com.url}/">`,
  ].filter(Boolean).join('\n');
  const values = { id, seo, comUrl: link('com'), ieUrl: link('ie'), ukUrl: link('uk') };
  if (site.company) {
    Object.assign(values, {
      lang: site.lang, place: site.place, company: site.company, endpoint: esc(site.reportEndpoint ?? ''), mailbox: esc(site.email ?? ''),
      street: esc(site.street).replaceAll(', ', '<br>'), town: site.town, postcode: site.postcode,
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
      handler: (html) => html.replace(/\{\{(\w+)\}\}/g, (_, k) => {
        if (!(k in values)) throw new Error(`Unknown mark {{${k}}} in the page for ${id}`);
        return values[k];
      }),
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: live ? `User-agent: *\nAllow: /\nSitemap: ${site.url}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n' });
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${site.url}/</loc></url></urlset>\n` });
    },
  };
}

export const settings = (id, local = false) => {
  if (!sites[id]) throw new Error(`Choose a site with --mode: ${Object.keys(sites).join(', ')}`);
  return {
    configFile: false,
    root: here(id === 'com' ? './international' : './country'),
    publicDir: false,
    assetsInclude: ['**/*.hdr'],
    plugins: [website(id, local)],
    server: { port: sites[id].port, strictPort: true, fs: { allow: [here('.')] } },
    preview: { port: sites[id].port, strictPort: true },
    build: { outDir: here(`./${local ? 'dist-local' : 'dist'}/${id}`), emptyOutDir: true, chunkSizeWarningLimit: 900 },
  };
};

export default defineConfig(({ mode, command }) => settings(mode, command === 'serve'));
