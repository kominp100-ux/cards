// 사용자 템플릿과 모아 둔 소재 보관함. 배경 그림이 커서 localStorage 대신 IndexedDB를 쓴다. 서버로 보내지 않는다.
const db = () => new Promise((ok, no) => { const r = indexedDB.open('cardnews', 2); r.onupgradeneeded = () => { for (const n of ['templates', 'inbox']) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, { keyPath: 'id' }); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const run = async (mode, fn, name = 'templates') => { const d = await db(); try { return await new Promise((ok, no) => { const t = d.transaction(name, mode), q = fn(t.objectStore(name)); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } };
export const allTemplates = () => run('readonly', (s) => s.getAll()).then((l) => l.sort((a, b) => a.made - b.made));
export const putTemplate = (t) => run('readwrite', (s) => s.put(t));
export const removeTemplate = (id) => run('readwrite', (s) => s.delete(id));
export const allItems = () => run('readonly', (s) => s.getAll(), 'inbox').then((l) => l.sort((a, b) => b.at - a.at || a.n - b.n));
export const putItems = (list) => run('readwrite', (s) => { for (const x of list) s.put(x); return {}; }, 'inbox');
export const removeItems = (ids) => run('readwrite', (s) => { for (const x of ids) s.delete(x); return {}; }, 'inbox');
