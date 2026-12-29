// The MCP client of the SDK brings a package whose browser build Node cannot load on its own, so Vite bundles them.

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { server: { deps: { inline: [/@tensorpass/, /@modelcontextprotocol/, /@opentelemetry/] } } },
});
