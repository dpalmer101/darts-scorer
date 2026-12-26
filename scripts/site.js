import { cpSync, rmSync } from 'node:fs';

// Only what the browser needs is deployed; tests, docs and scripts stay out.
const PUBLIC = ['index.html', 'trial.html', 'css', 'src'];

rmSync('_site', { recursive: true, force: true });
for (const path of PUBLIC) cpSync(path, `_site/${path}`, { recursive: true });
