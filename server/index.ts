// Serves the MCP server, and the built page beside it when there is one: `npm run serve` is the whole site.

import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { handleMcp } from './mcp.js';

const PORT = Number(process.env['PORT'] ?? 4610);
const PAGE = join(import.meta.dirname, '../dist/sailings/browser');
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

createServer((request, response) => {
  const path = normalize(new URL(request.url ?? '/', 'http://localhost').pathname);
  if (path === '/api/mcp') {
    handleMcp(request, response).catch((error: unknown) => {
      console.error(error);
      response.headersSent ? response.end() : response.writeHead(500).end();
    });
    return;
  }
  const file = join(PAGE, path === '/' ? 'index.html' : path);
  if (!file.startsWith(PAGE) || !existsSync(file) || !statSync(file).isFile()) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(response);
}).listen(PORT, () => console.log(`Shiraa on http://localhost:${PORT}`));
