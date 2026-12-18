// Types for the build settings read through `import.meta.env`.
// https://vite.dev/guide/env-and-mode#intellisense-for-typescript

interface ImportMetaEnv {
  /** "off" hides accounts. See config.ts. */
  readonly VITE_ACCOUNTS?: string;
}
