import {
  EMPTY_SETTINGS,
  SETTINGS_KEYS,
  normalizeSettings,
  validateApiBaseUrl,
  type ExtensionSettings,
} from "@/shared/settings";
import type { SaveSettingsResponse } from "@/shared/protocol";

export async function loadSettings(): Promise<ExtensionSettings> {
  if (typeof chrome === "undefined" || !chrome.storage?.local) {
    return { ...EMPTY_SETTINGS };
  }
  const stored = await chrome.storage.local.get(Object.values(SETTINGS_KEYS));
  return normalizeSettings(stored);
}

export async function saveSettings(
  input: ExtensionSettings,
): Promise<SaveSettingsResponse> {
  const settings = normalizeSettings(input);
  const urlError = validateApiBaseUrl(settings.apiBaseUrl);
  if (urlError) {
    return { ok: false, error: urlError };
  }
  if (settings.webBaseUrl && validateApiBaseUrl(settings.webBaseUrl)) {
    return { ok: false, error: "请输入有效的 http(s) 工作室网页地址" };
  }
  if (typeof chrome === "undefined" || !chrome.storage?.local) {
    return { ok: false, error: "存储不可用" };
  }
  await chrome.storage.local.set({
    [SETTINGS_KEYS.apiBaseUrl]: settings.apiBaseUrl,
    [SETTINGS_KEYS.webBaseUrl]: settings.webBaseUrl,
    [SETTINGS_KEYS.pageOrigins]: settings.pageOrigins,
    [SETTINGS_KEYS.inviteCode]: settings.inviteCode,
    [SETTINGS_KEYS.physicalReaderEnabled]: settings.physicalReaderEnabled !== false,
    [SETTINGS_KEYS.globallyPaused]: settings.globallyPaused === true,
    [SETTINGS_KEYS.readOnClickOnly]: settings.readOnClickOnly === true,
    [SETTINGS_KEYS.pausedHosts]: settings.pausedHosts ?? [],
  });
  return { ok: true, settings };
}
