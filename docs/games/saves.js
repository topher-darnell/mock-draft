/*
  Saved games on this device (Career and Franchise).
  The game you're playing stays in localStorage. The others sit on a shelf in IndexedDB, which has far more room
  than localStorage (a franchise save is about 600 KB). If IndexedDB isn't available, the shelf falls back to localStorage.
  BHGSaves.get(key) / set(key, text) / del(key) all return promises.
*/
window.BHGSaves = (function () {
  "use strict";
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      try {
        const r = indexedDB.open("bhg-saves", 1);
        r.onupgradeneeded = () => r.result.createObjectStore("slots");
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      } catch (e) { rej(e); }
    });
    return dbp;
  }
  function run(mode, fn) {
    return db().then((d) => new Promise((res, rej) => {
      const t = d.transaction("slots", mode), q = fn(t.objectStore("slots"));
      t.oncomplete = () => res(q ? q.result : undefined);
      t.onerror = t.onabort = () => rej(t.error);
    }));
  }
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsDel = (k) => { try { localStorage.removeItem(k); } catch (e) { /* */ } };
  // older shelves lived in localStorage, so look there too
  function get(k) { return run("readonly", (s) => s.get(k)).then((v) => (v != null ? v : lsGet(k))).catch(() => lsGet(k)); }
  function set(k, v) {
    return run("readwrite", (s) => s.put(v, k)).then(() => lsDel(k))
      .catch(() => { localStorage.setItem(k, v); });          // throws if the device is full: the caller shows a message
  }
  function del(k) { return run("readwrite", (s) => s.delete(k)).catch(() => {}).then(() => lsDel(k)); }
  return { get, set, del };
})();
