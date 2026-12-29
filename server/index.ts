// `npm run serve`: the site on one port.

import { createServer } from 'node:http';
import { site } from './site.js';

const PORT = Number(process.env['PORT'] ?? 4610);

createServer(site).listen(PORT, () => console.log(`Shiraa on http://localhost:${PORT}`));
