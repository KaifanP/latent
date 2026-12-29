/**
 * User settings stored in chrome.storage.local.
 * Invite codes and API URLs must never be committed to git.
 */

export const SETTINGS_KEYS = {
  apiBaseUrl: "apiBaseUrl",
  webBaseUrl: "webBaseUrl",
  pageOrigins: "pageOrigins",
  inviteCode: "inviteCode",
  physicalReaderEnabled: "physicalReaderEnabled",
  globallyPaused: "globallyPaused",
  readOnClickOnly: "readOnClickOnly",
  pausedHosts: "pausedHosts",
} as const;

export const DEFAULT_API_BASE_URL = "http://127.0.0.1:3000/api";

export interface ExtensionSettings {
  apiBaseUrl: string;
  webBaseUrl?: string;
  pageOrigins?: string[];
  inviteCode: string;
  physicalReaderEnabled?: boolean;
  globallyPaused?: boolean;
  readOnClickOnly?: boolean;
  pausedHosts?: string[];
}

export const EMPTY_SETTINGS: ExtensionSettings = {
  apiBaseUrl: "",
  webBaseUrl: "",
  pageOrigins: [],
  inviteCode: "",
  physicalReaderEnabled: true,
  globallyPaused: false,
  readOnClickOnly: false,
  pausedHosts: [],
};

export function normalizeSettings(
  input: Partial<ExtensionSettings> | Record<string, unknown> | null | undefined,
): ExtensionSettings {
  const pausedHosts = Array.isArray(input?.pausedHosts)
    ? input.pausedHosts.filter((host): host is string => typeof host === "string" && host.trim().length > 0)
    : [];
  return {
    apiBaseUrl: typeof input?.apiBaseUrl === "string" ? input.apiBaseUrl.trim() : "",
    webBaseUrl: typeof input?.webBaseUrl === "string" ? input.webBaseUrl.trim() : "",
    pageOrigins: Array.isArray(input?.pageOrigins)
      ? input.pageOrigins.filter((origin): origin is string => typeof origin === "string" && siteOrigin(origin) === origin)
      : [],
    inviteCode: typeof input?.inviteCode === "string" ? input.inviteCode.trim() : "",
    physicalReaderEnabled: input?.physicalReaderEnabled !== false,
    globallyPaused: input?.globallyPaused === true,
    readOnClickOnly: input?.readOnClickOnly === true,
    pausedHosts,
  };
}

/** Empty string is allowed (user has not configured yet). */
export function validateApiBaseUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return "请输入有效的 http(s) API 地址";
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return "API 地址须以 http:// 或 https:// 开头";
  }
  return null;
}

export function itemsEndpoint(apiBaseUrl: string): string {
  return `${apiBaseUrl.trim().replace(/\/+$/, "")}/items`;
}

export function capabilitiesEndpoint(apiBaseUrl: string): string {
  return `${apiBaseUrl.trim().replace(/\/+$/, "")}/capabilities`;
}

export function healthUrl(apiBaseUrl: string): string | null {
  try {
    const url = new URL(apiBaseUrl);
    url.pathname = "/health";
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

export function siteOrigin(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.hostname.includes("*") || url.username || url.password) return null;
    return ["http:", "https:"].includes(url.protocol) ? `${url.protocol}//${url.hostname}/*` : null;
  } catch { return null; }
}

export function defaultWebBaseUrl(apiBaseUrl: string): string {
  try {
    const url = new URL(apiBaseUrl);
    if (["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) && url.port === "3000") url.port = "5173";
    url.pathname = url.pathname.replace(/\/api\/?$/, "") || "/";
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch { return ""; }
}

export function studioUrl(webBaseUrl: string, path = "/import"): string | null {
  const trimmed = webBaseUrl.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    url.search = "";
    url.hash = "";
    const target = path.replace(/^\/+/, "");
    url.pathname = `${url.pathname.replace(/\/+$/, "")}/`;
    const result = new URL(target, url);
    return result.origin === url.origin ? result.toString() : null;
  } catch {
    return null;
  }
}
