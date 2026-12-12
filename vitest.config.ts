import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // src/recommendation and src/social have their own suites on node:test (npm run test:reco, test:social).
  test: { include: ["src/**/*.test.ts"], exclude: ["src/recommendation/**", "src/social/**", "node_modules/**"] },
});
