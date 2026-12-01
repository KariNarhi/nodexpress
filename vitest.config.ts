/** @file Vitest: the unit and integration test projects. */
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Console output, plus an HTML report
    reporters: ["default", ["html", { outputDir: "reports/vitest" }]],
    projects: [
      {
        // No database or server needed
        test: {
          name: "unit",
          include: ["tests/unit/**/*.test.ts"],
        },
      },
      {
        // Starts the real app; needs a local MongoDB
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          globalSetup: ["tests/integration/global-setup.ts"],
          testTimeout: 15_000,
        },
      },
    ],
  },
});
