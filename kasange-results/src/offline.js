const DB_NAME = "kasange-offline";
const DB_VERSION = 1;
const QUEUE_STORE = "mutation-queue";

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(QUEUE_STORE)) {
        db.createObjectStore(QUEUE_STORE, { keyPath: "id", autoIncrement: true });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run(storeName, mode, operation) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    const store = transaction.objectStore(storeName);
    const request = operation(store);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function enqueueMutation(path, options) {
  return run(QUEUE_STORE, "readwrite", (store) => store.add({
    path,
    options,
    createdAt: new Date().toISOString(),
  }));
}

export async function listMutations() {
  return run(QUEUE_STORE, "readonly", (store) => store.getAll());
}

export async function deleteMutation(id) {
  return run(QUEUE_STORE, "readwrite", (store) => store.delete(id));
}

export function cacheResponse(path, value) {
  try {
    localStorage.setItem(`kasange-cache:${path}`, JSON.stringify(value));
  } catch {
    // Storage can be unavailable in privacy mode.
  }
}

export function getCachedResponse(path) {
  try {
    const value = localStorage.getItem(`kasange-cache:${path}`);
    return value === null ? undefined : JSON.parse(value);
  } catch {
    return undefined;
  }
}
