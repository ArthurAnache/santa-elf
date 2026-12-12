import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // src/recommendation has its own suite on node:test (npm run test:reco).
  test: { include: ["src/**/*.test.ts"], exclude: ["src/recommendation/**", "node_modules/**"] },
});
