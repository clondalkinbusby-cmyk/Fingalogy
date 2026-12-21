// Builds the three websites into dist, or with --test into dist-test with links between the test addresses.
import { build } from 'vite';
import { settings } from '../vite.config.js';
import { privacyApproved, sites } from '../sites.config.js';

const test = process.argv.includes('--test');
await Promise.all(Object.keys(sites).map((id) => build({ ...settings(id, test ? 'test' : 'live'), logLevel: 'warn' })));
if (!privacyApproved) console.warn('The privacy notice is still marked as a draft (privacyApproved in sites.config.js).');
for (const [id, s] of Object.entries(sites)) {
  console.log(`Built ${test ? 'dist-test' : 'dist'}/${id} for ${test ? s.testUrl : s.url}`);
  const missing = ['phone', 'email', 'reportEndpoint'].filter((k) => s[k] === null);
  if (missing.length) console.warn(`  Still to be provided in sites.config.js: ${missing.join(', ')}`);
}
