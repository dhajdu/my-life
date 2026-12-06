// Where the Supabase session is kept: the iPhone keychain (expo-secure-store).
// A keychain value should stay under about 2 KB and a session is larger, so
// each value is split into chunks: `key.n` holds the count, `key.0`, `key.1`…
// the pieces. The store is handed in so the tests can run this without a phone.

export type SecureStoreLike = {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
};

export const CHUNK = 1800;

/** The storage adapter Supabase auth takes (`auth.storage`). */
export function chunkedStorage(store: SecureStoreLike, chunk = CHUNK) {
  // Supabase passes keys like "sb-<ref>-auth-token"; the keychain allows letters, digits, ".", "-" and "_".
  const safe = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, "_");

  async function removeItem(key: string): Promise<void> {
    const k = safe(key);
    const count = Number(await store.getItemAsync(`${k}.n`)) || 0;
    for (let i = 0; i < count; i += 1) await store.deleteItemAsync(`${k}.${i}`);
    await store.deleteItemAsync(`${k}.n`);
  }

  return {
    async getItem(key: string): Promise<string | null> {
      const k = safe(key);
      const count = Number(await store.getItemAsync(`${k}.n`)) || 0;
      if (!count) return null;
      const parts: string[] = [];
      for (let i = 0; i < count; i += 1) {
        const part = await store.getItemAsync(`${k}.${i}`);
        // A missing piece means a write was cut short: no session beats a broken one.
        if (part == null) return null;
        parts.push(part);
      }
      return parts.join("");
    },
    async setItem(key: string, value: string): Promise<void> {
      const k = safe(key);
      await removeItem(key);
      const count = Math.max(1, Math.ceil(value.length / chunk));
      for (let i = 0; i < count; i += 1) await store.setItemAsync(`${k}.${i}`, value.slice(i * chunk, (i + 1) * chunk));
      await store.setItemAsync(`${k}.n`, String(count));
    },
    removeItem,
  };
}
