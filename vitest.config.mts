import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  // Next enforces this poison-pill import at the client boundary. Unit tests
  // execute trusted server modules using Next's own empty server entry.
  resolve: { alias: {
    "server-only": fileURLToPath(new URL("./node_modules/next/dist/compiled/server-only/empty.js", import.meta.url)),
  } },
  test: {
    coverage: { provider: "v8", include: ["lib/tutoring/**/*.ts"], exclude: ["lib/tutoring/**/*.test.ts", "lib/tutoring/types.ts"] },
  },
});
