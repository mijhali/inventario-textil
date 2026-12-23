import { defineConfig } from "vitest/config";

// Tests de la lógica de la web (sin navegador): lib/*.test.ts.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: { include: ["lib/**/*.test.ts"] },
});
