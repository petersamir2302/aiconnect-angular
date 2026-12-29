// Runs the Angular CLI with the site key from the environment or .env, so the key stays out of the repository.

import { spawnSync } from 'node:child_process';

const key = process.env['AI_CONNECT_SITE_KEY'] ?? '';
const define = `AI_CONNECT_SITE_KEY=${JSON.stringify(key)}`;
const { status } = spawnSync('ng', [...process.argv.slice(2), '--define', define], { stdio: 'inherit' });
process.exit(status ?? 1);
