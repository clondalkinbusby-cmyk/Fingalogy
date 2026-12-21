// Builds the three websites into dist/com, dist/ie and dist/uk.
import { build } from 'vite';
import { settings } from '../vite.config.js';
import { sites } from '../sites.config.js';

await Promise.all(Object.keys(sites).map((id) => build({ ...settings(id), logLevel: 'warn' })));
for (const [id, s] of Object.entries(sites)) {
  console.log(`Built dist/${id} for ${s.url}`);
  const missing = ['phone', 'email', 'reportEndpoint'].filter((k) => s[k] === null);
  if (missing.length) console.warn(`  Still to be provided in sites.config.js: ${missing.join(', ')}`);
}
