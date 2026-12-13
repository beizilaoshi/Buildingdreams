import { defineConfig } from 'vitest/config';
// Explicit opt-in: these read the local Mod sample and access external CDNs.
export default defineConfig({ test: { include: ['tests/**/*.bench.test.ts'], fileParallelism: false } });
