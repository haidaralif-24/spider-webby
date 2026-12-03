const progressKey = "spiderweb.trivia.completed";
export const emptyProgress = "[]";

export function readProgress() {
  try {
    return window.localStorage.getItem(progressKey) ?? emptyProgress;
  } catch {
    return emptyProgress;
  }
}

export function subscribeToProgress(notify: () => void) {
  window.addEventListener(progressKey, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(progressKey, notify);
    window.removeEventListener("storage", notify);
  };
}

export function completedQuestions(snapshot: string) {
  try {
    const entries: unknown = JSON.parse(snapshot);
    return new Set(Array.isArray(entries) ? entries.filter((entry): entry is string => typeof entry === "string") : []);
  } catch {
    return new Set<string>();
  }
}

export function writeProgress(completed: Set<string>) {
  try {
    if (completed.size) window.localStorage.setItem(progressKey, JSON.stringify([...completed]));
    else window.localStorage.removeItem(progressKey);
  } catch {
    return;
  }
  window.dispatchEvent(new Event(progressKey));
}
