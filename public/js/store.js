// 사용자 템플릿과 모아 둔 소재 보관함. 배경 그림이 커서 localStorage 대신 IndexedDB를 쓴다. 서버로 보내지 않는다.
// 준비된 예시를 고친 것은 다른 보관함(cardnews-edits)에 둔다. 버전을 올리지 않아야 예전 코드로 되돌려도 템플릿과 만든 카드가 열린다
const open = (name, version, stores) => new Promise((ok, no) => { const r = indexedDB.open(name, version); r.onupgradeneeded = () => { for (const n of stores) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, { keyPath: 'id' }); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const db = (store) => (store === 'edits' ? open('cardnews-edits', 1, ['edits']) : store === 'kept' ? open('cardnews-kept', 1, ['kept']) : open('cardnews', 2, ['templates', 'inbox']));
const run = async (mode, fn, name = 'templates') => { const d = await db(name); try { return await new Promise((ok, no) => { const t = d.transaction(name, mode), q = fn(t.objectStore(name)); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } };
export const allTemplates = () => run('readonly', (s) => s.getAll()).then((l) => l.sort((a, b) => a.made - b.made));
export const putTemplate = (t) => run('readwrite', (s) => s.put(t));
export const removeTemplate = (id) => run('readwrite', (s) => s.delete(id));
export const allItems = () => run('readonly', (s) => s.getAll(), 'inbox').then((l) => l.sort((a, b) => b.at - a.at || a.n - b.n));
export const putItems = (list) => run('readwrite', (s) => { for (const x of list) s.put(x); return {}; }, 'inbox');
export const removeItems = (ids) => run('readwrite', (s) => { for (const x of ids) s.delete(x); return {}; }, 'inbox');
export const allEdits = () => run('readonly', (s) => s.getAll(), 'edits');
export const putEdit = (x) => run('readwrite', (s) => s.put(x), 'edits');
export const removeEdit = (id) => run('readwrite', (s) => s.delete(id), 'edits');
// 보관한 소재의 답변. 이것도 따로 두어야 예전 코드로 되돌렸을 때 만든 카드와 섞이지 않는다
export const getKept = (id) => run('readonly', (s) => s.get(id), 'kept');
export const putKept = (x) => run('readwrite', (s) => s.put(x), 'kept');
export const trimKept = (ids) => run('readwrite', (s) => { s.getAllKeys().onsuccess = (e) => { for (const k of e.target.result) if (!ids.includes(k)) s.delete(k); }; return {}; }, 'kept');
