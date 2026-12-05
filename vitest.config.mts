import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Task 01 has no tutor behavior. Remove this allowance with the first test suite.
    passWithNoTests: true,
    coverage: { provider: "v8" },
  },
});
