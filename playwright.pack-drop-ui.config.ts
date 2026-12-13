import { defineConfig } from "@playwright/test";
export default defineConfig({ testDir: "./tests", testMatch: "pack-drop-ui.spec.ts", workers: 1, timeout: 60000 });
