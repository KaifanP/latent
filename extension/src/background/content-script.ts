import { loadSettings } from "./settings-store";

const SCRIPT_ID = "latent-content";

export async function ensureContentScript(): Promise<void> {
  if (typeof chrome === "undefined" || !chrome.permissions || !chrome.scripting) return;
  const settings = await loadSettings();
  const origins: string[] = [];
  for (const origin of settings.pageOrigins ?? []) {
    if (await chrome.permissions.contains({ origins: [origin] })) origins.push(origin);
  }
  const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [SCRIPT_ID] });
  if (origins.length === 0) {
    if (existing.length) await chrome.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
    return;
  }
  if (existing.length === 0) {
    await chrome.scripting.registerContentScripts([
      {
        id: SCRIPT_ID,
        js: ["content/index.js"],
        matches: origins,
        runAt: "document_idle",
        persistAcrossSessions: true,
      },
    ]);
  } else {
    await chrome.scripting.updateContentScripts([{ id: SCRIPT_ID, matches: origins }]);
  }
  const tabs = await chrome.tabs.query({ url: origins });
  await Promise.all(
    tabs.map(async (tab) => {
      if (tab.id == null) return;
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ["content/index.js"],
        });
      } catch {
        // Restricted pages, discarded tabs, and already-closed tabs are skipped.
      }
    }),
  );
}
