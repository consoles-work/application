// Тесты фронта: тот же конфиг Vite (плагины, __APP_VERSION__) + окружение браузера jsdom.
// Запуск — npm test; список тестов и порядок — docs/TESTING.md.
import { defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config";

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: "jsdom",
      setupFiles: ["src/test/setup.ts"],
      include: ["src/**/*.test.{ts,tsx}"],
      restoreMocks: true,
      coverage: {
        provider: "v8",
        include: ["src/**/*.{ts,tsx}"],
        exclude: ["src/test/**", "src/**/*.test.{ts,tsx}", "src/locales/**", "src/lib/typing/data/**", "src/vite-env.d.ts"],
        reporter: ["text-summary", "html"],
      },
    },
  })
);
