// Only validated structured payloads enter this queue. No image, token or key is stored.
import { GET } from '../utils/api';
function transaction(scope, action) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('av-structured-scans', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('pending');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction('pending', 'readwrite');
      const store = tx.objectStore('pending');
      const result = action(store, scope);
      tx.oncomplete = () => {
        db.close();
        resolve(result.result);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
export async function queue(scope) {
  const { key } = await GET('/tests/omr/queue-key');
  const secret = await crypto.subtle.importKey(
    'raw',
    Uint8Array.from(atob(key), (x) => x.charCodeAt(0)),
    'AES-GCM',
    false,
    ['encrypt', 'decrypt'],
  );
  const cipher = (iv) => ({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(scope) });
  return {
    async add(payload) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const encrypted = await crypto.subtle.encrypt(
        cipher(iv),
        secret,
        new TextEncoder().encode(JSON.stringify(payload)),
      );
      await transaction(scope, (s) => s.put({ encrypted, iv }, scope + payload.request_id));
    },
    async remove(id) {
      await transaction(scope, (s) => s.delete(scope + id));
    },
    async list() {
      const records = await transaction(scope, (s) => s.getAll(IDBKeyRange.bound(scope, scope + '~')));
      return Promise.all(
        records.map(async (r) =>
          JSON.parse(
            new TextDecoder().decode(await crypto.subtle.decrypt(cipher(r.iv), secret, r.encrypted)),
          ),
        ),
      );
    },
  };
}
