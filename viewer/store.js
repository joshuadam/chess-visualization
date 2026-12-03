// Keeps the imported games and the Stockfish evaluations in IndexedDB, in this browser only.
// Every function fails quietly: without storage the page still works, it only forgets on reload.

let database = null

function open() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('chess-visualization', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('sessions')
      request.result.createObjectStore('evals')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  return database
}

async function transaction(name, mode, work) {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(name, mode)
    const result = work(tx.objectStore(name))
    tx.oncomplete = () => resolve(result?.result)
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

export async function loadSession() {
  try {
    return (await transaction('sessions', 'readonly', store => store.get('current'))) ?? null
  } catch {
    return null
  }
}

export async function saveSession(session) {
  try {
    await transaction('sessions', 'readwrite', store => store.put(session, 'current'))
  } catch {}
}

export async function clearSession() {
  try {
    await transaction('sessions', 'readwrite', store => store.delete('current'))
  } catch {}
}

export async function loadEvals() {
  try {
    const db = await open()
    return await new Promise((resolve, reject) => {
      const map = new Map()
      const request = db.transaction('evals', 'readonly').objectStore('evals').openCursor()
      request.onsuccess = () => {
        const cursor = request.result
        if (!cursor) return resolve(map)
        map.set(cursor.key, cursor.value)
        cursor.continue()
      }
      request.onerror = () => reject(request.error)
    })
  } catch {
    return new Map()
  }
}

export async function saveEvals(entries) {
  try {
    await transaction('evals', 'readwrite', store => {
      for (const [key, value] of entries) store.put(value, key)
    })
  } catch {}
}
