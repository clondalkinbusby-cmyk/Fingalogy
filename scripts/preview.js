// Builds the websites with links between local ports, then serves all three.
import { build, preview } from 'vite';
import { settings } from '../vite.config.js';
import { sites } from '../sites.config.js';

await Promise.all(Object.keys(sites).map(async (id) => {
  const config = settings(id, 'local');
  await build({ ...config, logLevel: 'warn' });
  await preview(config);
  console.log(`${id}: http://localhost:${sites[id].port}/`);
}));
