/// <reference types="vite/client" />

/** Injected by vite.config.ts at build time: VITE_BUILD_SHA, Vercel/GitHub SHA or git HEAD. */
declare const __ADMIN_BUILD_SHA__: string;

/** Injected by vite.config.ts at build time alongside the API base in version.json. */
declare const __ADMIN_API_BASE__: string;

/** Newest `picky-server/migrations/*` file at build time; the skew check compares it with /health. */
declare const __ADMIN_EXPECTED_MIGRATION__: string;
