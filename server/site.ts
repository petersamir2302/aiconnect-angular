// The whole site on one server: the MCP server, and the built page beside it when there is one.

import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { handleMcp } from './mcp.js';

const PAGE = join(import.meta.dirname, '../dist/sailings/browser');
// The headers Vercel sends, so the page is tested under the policy it is published with.
const { headers: [{ headers }] } = JSON.parse(readFileSync(join(import.meta.dirname, '../vercel.json'), 'utf8')) as {
  headers: { headers: { key: string; value: string }[] }[];
};
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

export function site(request: IncomingMessage, response: ServerResponse): void {
  headers.forEach(({ key, value }) => response.setHeader(key, value));
  const url = URL.parse(request.url ?? '/', 'http://localhost');
  if (!url) {
    response.writeHead(400).end();
    return;
  }
  const path = normalize(url.pathname);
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
}
