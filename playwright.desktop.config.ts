/// <reference types="node" />

import { defineConfig } from "@playwright/test";
import { ON_SLOW_RUNNER } from "./electron-tests/helpers/slowRunner";

export default defineConfig({
  testDir: "./electron-tests",
  fullyParallel: false,
  workers: 1,
  timeout: 180_000,
  expect: {
    timeout: ON_SLOW_RUNNER ? 90_000 : 30_000,
  },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "line",
  outputDir: "electron-test-results",
  preserveOutput: "always",
  use: {
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
  },
});
