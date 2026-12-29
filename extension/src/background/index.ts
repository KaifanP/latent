import type {
  IngestItemsResponse,
  RuntimeMessage,
  SaveSettingsResponse,
} from "@/shared/protocol";
import { EMPTY_SETTINGS, studioUrl, defaultWebBaseUrl } from "@/shared/settings";
import { probeConnection } from "@/shared/connection";
import { ingestItems } from "./ingest";
import { ensureContentScript } from "./content-script";
import { loadSettings, saveSettings } from "./settings-store";

async function handleMessage(message: RuntimeMessage): Promise<unknown> {
  switch (message.type) {
    case "PING":
      return { ok: true as const };
    case "GET_SETTINGS":
      return loadSettings();
    case "SAVE_SETTINGS":
      {
        const result = await saveSettings(message.settings);
        if (result.ok) await ensureContentScript();
        return result;
      }
    case "OPEN_STUDIO": {
      const settings = await loadSettings();
      const discovered = settings.webBaseUrl ? undefined : (await probeConnection(settings)).webBaseUrl;
      const url = studioUrl(settings.webBaseUrl || discovered || defaultWebBaseUrl(settings.apiBaseUrl), message.path);
      if (!url) return { ok: false, error: "请先在连接设置中填写工作室地址" };
      await chrome.tabs.create({ url });
      return { ok: true };
    }
    case "OPEN_POPUP":
      try {
        await chrome.action.openPopup();
        return { ok: true };
      } catch {
        return { ok: false, error: "请点击工具栏上的拾映图标打开连接设置" };
      }
    case "ENSURE_CONTENT_SCRIPT":
      await ensureContentScript();
      return { ok: true };
    case "INGEST_ITEMS": {
      const settings = await loadSettings();
      return ingestItems({ items: message.items, settings });
    }
    default:
      return { ok: false, error: "UNKNOWN_MESSAGE" };
  }
}

chrome.runtime.onMessage.addListener(
  (message: RuntimeMessage, _sender, sendResponse) => {
    handleMessage(message)
      .then(sendResponse)
      .catch((err: unknown) => {
        const error = err instanceof Error ? err.message : String(err);
        const fallback: IngestItemsResponse | SaveSettingsResponse = {
          success: false,
          ingestedIds: [],
          message: error,
          error,
        };
        sendResponse(fallback);
      });
    return true;
  },
);

void loadSettings().catch(() => EMPTY_SETTINGS);
void ensureContentScript().catch(() => {
  // Permission may not be granted yet. The popup asks for it.
});
chrome.permissions.onRemoved.addListener(() => {
  void (async () => {
    const settings = await loadSettings();
    const origins: string[] = [];
    for (const origin of settings.pageOrigins ?? []) {
      if (await chrome.permissions.contains({ origins: [origin] })) origins.push(origin);
    }
    await saveSettings({ ...settings, pageOrigins: origins });
    await ensureContentScript();
  })().catch(() => {});
});
