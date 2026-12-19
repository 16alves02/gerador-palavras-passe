import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// base './' para o build funcionar a partir de qualquer subcaminho
// (ex.: GitHub Pages num subdiretório) sem reescrever URLs de assets.
export default defineConfig({
  base: "./",
  plugins: [react()],
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
