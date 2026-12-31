import { SAVE_KEY, parseSave, writeSave, type LoadResult, type Save } from '../core/save';

/** localStorage that never throws. Falls back to memory when the browser blocks it. */
export class Store {
  /** False when progress will be lost on reload. */
  persistent = true;
  private memory: string | null = null;

  load(): LoadResult {
    let text: string | null = null;
    try {
      text = localStorage.getItem(SAVE_KEY);
    } catch {
      this.persistent = false;
    }
    return parseSave(text ?? this.memory);
  }

  write(s: Save): boolean {
    const text = writeSave(s);
    this.memory = text;
    try {
      localStorage.setItem(SAVE_KEY, text);
      this.persistent = true;
    } catch {
      this.persistent = false;
    }
    return this.persistent;
  }

  /** Keep a copy of a save we could not read before it is replaced. */
  setAside(): void {
    try {
      const old = localStorage.getItem(SAVE_KEY);
      if (old !== null) localStorage.setItem(`${SAVE_KEY}-old`, old);
    } catch {
      // Nothing to keep if storage is blocked.
    }
  }
}
