/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
    /** API **origin** only (e.g. `http://localhost:4000`). The client appends the API prefix. */
    readonly VITE_API_URL?: string;
    /** Socket.IO gateway origin (e.g. `http://localhost:4001`). */
    readonly VITE_SOCKET_URL?: string;
    /** Optional API path prefix. Defaults to `/v1`. */
    readonly VITE_API_PREFIX?: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
