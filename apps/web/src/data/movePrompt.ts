// Whether this browser already asked a user to move its tabs into their
// account. Asked once per account: after "Move all" or "Not now", the
// prompt doesn't come back. Stored in this browser only, like the tabs.

function storageKey(userId: string) {
  return `tabber-move-prompt-done:${userId}`;
}

export function isMovePromptDone(userId: string): boolean {
  return localStorage.getItem(storageKey(userId)) !== null;
}

export function setMovePromptDone(userId: string): void {
  localStorage.setItem(storageKey(userId), "1");
}
