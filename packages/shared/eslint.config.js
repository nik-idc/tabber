import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  js.configs.recommended,
  tseslint.configs.recommended,
  // One ESLint process can load several configs (editors do), so each config
  // names its own folder. https://tseslint.com/parser-tsconfigrootdir
  {
    languageOptions: {
      parserOptions: { tsconfigRootDir: import.meta.dirname },
    },
  },
);
