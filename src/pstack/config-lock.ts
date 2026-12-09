import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

/** Hold across the synchronous read/modify/write; dispose before doing asynchronous work. */
export function lockConfigurationFile(path: string): DatabaseSync {
  mkdirSync(dirname(path), { recursive: true });
  const lock = new DatabaseSync(`${path}.lock`, { timeout: 2000 });
  try {
    // SQLite releases the writer lock on close or process exit; JSON remains the store.
    lock.exec("BEGIN IMMEDIATE");
    return lock;
  } catch (error) {
    lock.close();
    throw error;
  }
}
