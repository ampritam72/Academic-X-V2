import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

// Preserve existing Bun-authored tests without carrying their fixture data
// into a newly published diff. Vitest provides the assertion API they use.
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('.', import.meta.url)), 'bun:test': 'vitest' } },
});
