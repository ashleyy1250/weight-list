// IndexedDB media store for photos, uploaded clips and form videos (kept out of localStorage).
const DB_NAME = 'weight-list-media';
const LEGACY_DB_NAME = 'liftloop-media';
const STORE = 'media';
let dbPromise;

function openNamed(name) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function dbExists(name) {
  if (typeof indexedDB.databases === 'function') {
    return indexedDB.databases().then((list) => list.some((d) => d.name === name));
  }
  return new Promise((resolve, reject) => {
    let existed = true;
    const req = indexedDB.open(name);
    req.onupgradeneeded = () => { existed = false; };
    req.onsuccess = () => {
      const db = req.result;
      db.close();
      if (!existed) {
        const del = indexedDB.deleteDatabase(name);
        del.onsuccess = del.onerror = del.onblocked = () => resolve(false);
      } else resolve(true);
    };
    req.onerror = () => reject(req.error);
  });
}

function readAll(db) {
  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains(STORE)) { resolve([]); return; }
    const t = db.transaction(STORE, 'readonly');
    const req = t.objectStore(STORE).getAll();
    t.oncomplete = () => resolve(req.result || []);
    t.onerror = () => reject(t.error);
  });
}

function writeAll(db, rows) {
  return new Promise((resolve, reject) => {
    if (!rows.length) { resolve(); return; }
    const t = db.transaction(STORE, 'readwrite');
    const store = t.objectStore(STORE);
    for (const row of rows) store.put(row);
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
}

function deleteDb(name) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
}

async function migrateLegacyMedia() {
  try {
    if (!(await dbExists(LEGACY_DB_NAME))) return;
    const oldDb = await openNamed(LEGACY_DB_NAME);
    const rows = await readAll(oldDb);
    oldDb.close();
    if (rows.length) {
      const next = await openNamed(DB_NAME);
      await writeAll(next, rows);
      next.close();
    }
    await deleteDb(LEGACY_DB_NAME);
  } catch (e) {
    console.warn('Could not migrate media from LiftLoop', e);
  }
}

function openDB() {
  if (!dbPromise) {
    dbPromise = migrateLegacyMedia().then(() => openNamed(DB_NAME));
  }
  return dbPromise;
}

function tx(mode, fn) {
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const store = t.objectStore(STORE);
        const req = fn(store);
        t.oncomplete = () => resolve(req?.result);
        t.onerror = () => reject(t.error);
      }),
  );
}

export const putMedia = (rec) => tx('readwrite', (s) => s.put(rec));
export const getMedia = (id) => tx('readonly', (s) => s.get(id));
export const deleteMedia = (id) => tx('readwrite', (s) => s.delete(id));
export const allMediaMeta = () => tx('readonly', (s) => s.getAll()).then((rows) => rows.map(({ blob, ...m }) => ({ ...m, size: blob?.size || 0 })));

/** Compress an image file to JPEG (max 1280px). */
export async function compressImage(file, max = 1280, quality = 0.8) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((res) => c.toBlob(res, 'image/jpeg', quality));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function estimateStorage() {
  if (!navigator.storage?.estimate) return null;
  const { usage, quota } = await navigator.storage.estimate();
  return { usage, quota };
}
