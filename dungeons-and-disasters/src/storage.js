let database;

function open() {
  if (!database) {
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open('party-compass', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('characters');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch(error => {
      database = undefined;
      throw error;
    });
  }
  return database;
}

export async function getCharacter(key) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const request = db.transaction('characters').objectStore('characters').get(key);
    request.onsuccess = () => {
      if (request.result) return resolve(request.result);
      try { resolve(JSON.parse(localStorage.getItem(key))); }
      catch { resolve(null); }
    };
    request.onerror = () => reject(request.error);
  });
}

export async function putCharacter(key, character) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('characters', 'readwrite');
    transaction.objectStore('characters').put(character, key);
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
  });
}
