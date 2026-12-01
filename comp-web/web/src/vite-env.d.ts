/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  readonly VITE_DEV_CODE_HASH?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
