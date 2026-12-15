// Whether "Which class are you in?" was already answered or closed this visit.
const DISMISSED_KEY = "learnda_class_prompt_dismissed";

export const classPromptDismissed = () => {
  try { return window.sessionStorage.getItem(DISMISSED_KEY) === "1"; } catch { return false; }
};
export const dismissClassPrompt = () => {
  try { window.sessionStorage.setItem(DISMISSED_KEY, "1"); } catch { /* storage is optional */ }
};
