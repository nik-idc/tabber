// A thin promise wrapper around IndexedDB, the browser's built-in database.
// IndexedDB reports results through callbacks; these helpers turn them into
// promises so the rest of the app can use async/await.

const DB_NAME = "tabber";
const DB_VERSION = 1;

/** Object store names. A store is like a table. */
export const TABS_STORE = "tabs";
export const SCORES_STORE = "scores";

let dbPromise: Promise<IDBDatabase> | undefined;

/** Opens the database once and reuses the connection afterwards. */
export function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    // Runs when the database is created or DB_VERSION goes up. This is the
    // only place where stores can be created or changed.
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore(TABS_STORE, { keyPath: "id" });
      db.createObjectStore(SCORES_STORE);
    };

    request.onsuccess = () => {
      const db = request.result;
      // Another browser tab is upgrading the database. Step aside.
      db.onversionchange = () => {
        db.close();
        dbPromise = undefined;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  }).catch((error: unknown) => {
    // Let the next call try again instead of failing forever.
    dbPromise = undefined;
    throw error;
  });

  return dbPromise;
}

/** Resolves with the request's result. */
export function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Resolves when all of the transaction's changes are saved. */
export function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}
