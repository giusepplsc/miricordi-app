// Tracks how many times the soft "attiva notifiche" sheet has been shown
// after saving a reminder. Limit: max 2 automatic shows.

const KEY = "miricordi.notif-permission-prompt-count";
export const MAX_AUTO_PROMPTS = 2;

export function getPromptCount(): number {
  try {
    const v = localStorage.getItem(KEY);
    return v ? parseInt(v, 10) || 0 : 0;
  } catch {
    return 0;
  }
}

export function incrementPromptCount() {
  try {
    localStorage.setItem(KEY, String(getPromptCount() + 1));
  } catch {
    /* ignore */
  }
}

export function canShowPrompt(): boolean {
  return getPromptCount() < MAX_AUTO_PROMPTS;
}

export function resetPromptCount() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
