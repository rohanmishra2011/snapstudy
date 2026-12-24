// SnapStudy: where the student's pages are kept. For now that is this browser (IndexedDB).
// Once Google sign-in exists, swap these three functions for calls to the signed-in student's account.
window.Store = (() => {
  let failed = false;
  const db = new Promise((resolve) => {
    try {
      const r = indexedDB.open('snapstudy', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('pages', { keyPath: 'id' });
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => { failed = true; resolve(null); };
    } catch { failed = true; resolve(null); }
  });
  const run = async (mode, fn) => {
    const d = await db;
    if (!d) return null;
    return new Promise((resolve) => {
      const tx = d.transaction('pages', mode), req = fn(tx.objectStore('pages'));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => { failed = true; resolve(null); };
    });
  };
  return {
    all: async () => (await run('readonly', (s) => s.getAll())) || [],
    put: (page) => run('readwrite', (s) => s.put(page)),
    remove: (id) => run('readwrite', (s) => s.delete(id)),
    get failed() { return failed; },
  };
})();
