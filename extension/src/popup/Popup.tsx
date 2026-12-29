import React, { useEffect, useState } from "react";
import { SfIcon } from "@/components/SfIcon";
import { probeConnection, type ConnectionState } from "@/shared/connection";
import { sendRuntimeMessage } from "@/shared/runtime";
import {
  DEFAULT_API_BASE_URL,
  EMPTY_SETTINGS,
  normalizeSettings,
  SETTINGS_KEYS,
  validateApiBaseUrl,
  defaultWebBaseUrl,
  siteOrigin,
  type ExtensionSettings,
} from "@/shared/settings";
import type {
  GetSettingsResponse,
  OpenStudioResponse,
  SaveSettingsResponse,
} from "@/shared/protocol";

async function readSettings(): Promise<ExtensionSettings> {
  try {
    const viaBg = await sendRuntimeMessage<GetSettingsResponse>({ type: "GET_SETTINGS" });
    if (viaBg) return normalizeSettings(viaBg);
  } catch {
    // Service worker may still be starting; fall back to storage.
  }
  if (typeof chrome !== "undefined" && chrome.storage?.local) {
    const stored = await chrome.storage.local.get(Object.values(SETTINGS_KEYS));
    return normalizeSettings(stored);
  }
  return { ...EMPTY_SETTINGS };
}

async function persistSettings(settings: ExtensionSettings): Promise<SaveSettingsResponse> {
  try {
    const viaBg = await sendRuntimeMessage<SaveSettingsResponse>({
      type: "SAVE_SETTINGS",
      settings,
    });
    if (viaBg) return viaBg;
  } catch {
    // Fall through to direct storage write.
  }
  const urlError = validateApiBaseUrl(settings.apiBaseUrl);
  if (urlError) return { ok: false, error: urlError };
  if (typeof chrome !== "undefined" && chrome.storage?.local) {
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
    return { ok: true, settings: normalizeSettings(settings) };
  }
  return { ok: false, error: "存储不可用" };
}

function statusLabel(state: ConnectionState | "checking" | "idle"): string {
  if (state === "connected") return "已连接";
  if (state === "unreachable") return "无法访问";
  if (state === "invite_required") return "需要邀请码";
  if (state === "checking") return "正在确认连接…";
  return "尚未连接工作室";
}

export const Popup: React.FC = () => {
  const [apiBaseUrl, setApiBaseUrl] = useState(DEFAULT_API_BASE_URL);
  const [webBaseUrl, setWebBaseUrl] = useState("");
  const [pageOrigins, setPageOrigins] = useState<string[]>([]);
  const [activeOrigin, setActiveOrigin] = useState<string | null>(null);
  const [inviteCode, setInviteCode] = useState("");
  const [physicalReaderEnabled, setPhysicalReaderEnabled] = useState(true);
  const [globallyPaused, setGloballyPaused] = useState(false);
  const [readOnClickOnly, setReadOnClickOnly] = useState(false);
  const [pausedHosts, setPausedHosts] = useState<string[]>([]);
  const [activeHost, setActiveHost] = useState("");
  const [pageAccess, setPageAccess] = useState(false);
  const [connection, setConnection] = useState<ConnectionState | "checking" | "idle">("idle");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [statusText, setStatusText] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(true);

  const applySettings = (settings: ExtensionSettings) => {
    setApiBaseUrl(settings.apiBaseUrl || DEFAULT_API_BASE_URL);
    setWebBaseUrl(settings.webBaseUrl || "");
    setPageOrigins(settings.pageOrigins ?? []);
    setInviteCode(settings.inviteCode);
    setPhysicalReaderEnabled(settings.physicalReaderEnabled !== false);
    setGloballyPaused(settings.globallyPaused === true);
    setReadOnClickOnly(settings.readOnClickOnly === true);
    setPausedHosts(settings.pausedHosts ?? []);
    setSettingsOpen(!settings.apiBaseUrl);
  };

  const currentSettings = (): ExtensionSettings =>
    normalizeSettings({
      apiBaseUrl,
      webBaseUrl,
      pageOrigins,
      inviteCode,
      physicalReaderEnabled,
      globallyPaused,
      readOnClickOnly,
      pausedHosts,
    });

  const refreshConnection = async (settings: ExtensionSettings) => {
    if (!settings.apiBaseUrl) {
      setConnection("idle");
      return;
    }
    setConnection("checking");
    const result = await probeConnection(settings);
    setConnection(result.state);
    if (result.state !== "connected") setSettingsOpen(true);
    setStatusText(result.detail);
    setStatus(result.state === "connected" ? "saved" : "error");
  };

  useEffect(() => {
    let mounted = true;
    readSettings()
      .then((settings) => {
        if (!mounted) return;
        applySettings(settings);
        if (settings.apiBaseUrl) void refreshConnection(settings);
      })
      .catch(() => {
        // The empty state asks the user to connect instead of claiming readiness.
      });
    if (typeof chrome !== "undefined" && chrome.tabs?.query) {
      void chrome.tabs.query({ active: true, currentWindow: true }).then((tabs) => {
        const tabUrl = tabs[0]?.url;
        if (!tabUrl || !mounted) return;
        try {
          const origin = siteOrigin(tabUrl);
          setActiveOrigin(origin);
          setActiveHost(origin ? new URL(tabUrl).host : "");
          if (origin) void chrome.permissions.contains({ origins: [origin] }).then((granted) => {
            if (mounted) setPageAccess(granted);
          });
        } catch {
          setActiveHost("");
        }
      });
    }
    return () => {
      mounted = false;
    };
  }, []);

  const allowPages = async () => {
    if (!activeOrigin || typeof chrome === "undefined" || !chrome.permissions?.request) return;
    const granted = await chrome.permissions.request({ origins: [activeOrigin] });
    setPageAccess(granted);
    if (granted) {
      const next = currentSettings();
      next.pageOrigins = [...new Set([...pageOrigins, activeOrigin])];
      const saved = await persistSettings(next);
      if (!saved.ok) { setStatusText(saved.error); return; }
      setPageOrigins(next.pageOrigins);
      await sendRuntimeMessage({ type: "ENSURE_CONTENT_SCRIPT" });
    }
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    const settings = currentSettings();
    const urlError = validateApiBaseUrl(settings.apiBaseUrl) || (settings.webBaseUrl && validateApiBaseUrl(settings.webBaseUrl));
    if (urlError) {
      setStatus("error");
      setStatusText(urlError);
      setConnection("idle");
      return;
    }
    setStatus("saving");
    setStatusText("正在保存并检测连接…");
    try {
      const apiOrigin = siteOrigin(settings.apiBaseUrl);
      if (!apiOrigin || !await chrome.permissions.request({ origins: [apiOrigin] })) {
        setStatus("error");
        setStatusText("连接需要访问服务地址，请允许后重试。网页读取权限可另行授予。");
        return;
      }
      const result = await persistSettings(settings);
      if (!result.ok) {
        setStatus("error");
        setStatusText(result.error);
        return;
      }
      applySettings(result.settings);
      await refreshConnection(result.settings);
    } catch (err) {
      setStatus("error");
      setConnection("unreachable");
      setStatusText(err instanceof Error ? err.message : "保存失败");
    }
  };

  const saveToggles = async (next: ExtensionSettings) => {
    applySettings(next);
    const result = await persistSettings(next);
    if (!result.ok) {
      setStatus("error");
      setStatusText(result.error);
    }
  };

  const openStudio = async () => {
    setStatusText("");
    try {
      const result = await sendRuntimeMessage<OpenStudioResponse>({ type: "OPEN_STUDIO" });
      if (!result?.ok) throw new Error(result?.error || "暂时无法打开工作室");
    } catch (err) {
      setStatus("error");
      setStatusText(err instanceof Error ? err.message : "暂时无法打开工作室");
    }
  };

  const sitePaused = Boolean(activeHost) && pausedHosts.includes(activeHost);
  const connected = connection === "connected";

  return (
    <div className="popup-container">
      <div className="popup-header">
        <div className="popup-logo-wrap">
          <SfIcon width={16} height={16}>
            <circle cx="12" cy="12" r="9" />
            <circle cx="12" cy="12" r="3.5" />
            <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
          </SfIcon>
        </div>
        <div className="popup-titles">
          <div className="popup-title">拾映</div>
          <div className="popup-subtitle">把网页上的东西收进你的书架</div>
        </div>
      </div>

      <div className="popup-card">
        <div className="popup-status-row">
          <div
            className={`popup-status-dot ${
              connection === "connected" ? "is-connected" : connection === "invite_required" ? "is-warn" : connection === "unreachable" ? "is-error" : ""
            }`}
          />
          <span>{statusLabel(connection)}</span>
        </div>
        <div className="popup-desc">
          {statusText ||
            (connected
              ? "在网页上点击拾映悬浮球，确认想留下的内容后，就能在书架里继续整理。"
              : "先保存服务连接地址。保存之后会做一次真实连接检测，再单独允许读取当前站点。")}
        </div>
        <button type="button" className="popup-open-studio" disabled={!connected} onClick={() => void openStudio()}>
          打开工作室
          <SfIcon width={14} height={14}>
            <path d="M7 17 17 7M17 7H7M17 7v10" />
          </SfIcon>
        </button>
      </div>

      <details className="popup-settings" open={settingsOpen}>
        <summary onClick={(event) => {
          event.preventDefault();
          setSettingsOpen((open) => !open);
        }}>
          连接到拾映
        </summary>
        <form className="popup-settings-form" onSubmit={handleSave}>
          <p className="popup-desc">填写服务地址和可选的网页地址，保存并检测。网页读取仅授权当前站点，连接服务不会自动读取网页。</p>
          <button type="button" className="popup-save-btn" disabled={!activeOrigin} onClick={() => void allowPages()}>
            {activeHost ? (pageAccess && pageOrigins.includes(activeOrigin!) ? `已允许 ${activeHost}` : `允许在 ${activeHost} 显示拾映`) : "请先打开一个网页再授权"}
          </button>
          <label className="popup-field">
            <span className="popup-label">服务连接地址（API）</span>
            <input
              className="popup-input"
              type="url"
              name="apiBaseUrl"
              autoComplete="off"
              spellCheck={false}
              placeholder={DEFAULT_API_BASE_URL}
              value={apiBaseUrl}
              onChange={(event) => setApiBaseUrl(event.target.value)}
            />
          </label>
          <label className="popup-field">
            <span className="popup-label">工作室网页地址（可选）</span>
            <input className="popup-input" type="url" name="webBaseUrl" autoComplete="off" spellCheck={false}
              placeholder={defaultWebBaseUrl(apiBaseUrl)} value={webBaseUrl} onChange={(event) => setWebBaseUrl(event.target.value)} />
            <small>留空时使用服务提供的网页地址；本地默认 5173。如网页运行在其他端口，请填写实际地址。</small>
          </label>
          <label className="popup-reader-toggle">
            <input
              type="checkbox"
              checked={physicalReaderEnabled}
              onChange={(event) => setPhysicalReaderEnabled(event.target.checked)}
            />
            <span>
              <strong>渲染页精准读取</strong>
              <small>从当前已打开的页面读取完整正文，并排除评论与导航</small>
            </span>
          </label>
          <label className="popup-reader-toggle">
            <input
              type="checkbox"
              checked={readOnClickOnly}
              onChange={(event) => {
                const next = currentSettings();
                next.readOnClickOnly = event.target.checked;
                void saveToggles(next);
              }}
            />
            <span>
              <strong>仅在点击后读取</strong>
              <small>打开页面时不扫描，只有点开悬浮球才在本机识别候选</small>
            </span>
          </label>
          <label className="popup-field">
            <span className="popup-label">邀请码（如需要）</span>
            <input
              className="popup-input"
              type="password"
              name="inviteCode"
              autoComplete="off"
              placeholder="仅保存在本机"
              value={inviteCode}
              onChange={(event) => setInviteCode(event.target.value)}
            />
          </label>
          <div className="popup-settings-row">
            <button type="submit" className="popup-save-btn" disabled={status === "saving"}>
              {status === "saving" ? "检测中…" : "保存并检测"}
            </button>
          </div>
        </form>
      </details>

      <details className="popup-settings">
        <summary>暂停与隐私</summary>
        <form
          className="popup-settings-form"
          onSubmit={(event) => {
            event.preventDefault();
          }}
        >
          <ul className="popup-privacy">
            <li>打开页面后只在本机识别候选，或仅在你点击悬浮球后读取。</li>
            <li>只有你确认入库，才会发送链接、标题、摘要、正文片段和媒体证据。</li>
            <li>邀请码只保存在 Chrome 本地存储，不进入网页。</li>
          </ul>
          <label className="popup-reader-toggle">
            <input
              type="checkbox"
              checked={globallyPaused}
              onChange={(event) => {
                const next = currentSettings();
                next.globallyPaused = event.target.checked;
                void saveToggles(next);
              }}
            />
            <span>
              <strong>全局暂停</strong>
              <small>所有网页都不再显示悬浮球，也不再读取</small>
            </span>
          </label>
          <button
            type="button"
            className="popup-save-btn"
            disabled={!activeHost}
            onClick={() => {
              if (!activeHost) return;
              const next = currentSettings();
              next.pausedHosts = sitePaused
                ? pausedHosts.filter((host) => host !== activeHost)
                : [...pausedHosts, activeHost];
              void saveToggles(next);
            }}
          >
            {activeHost ? (sitePaused ? `恢复 ${activeHost}` : `暂停 ${activeHost}`) : "当前页面不能暂停"}
          </button>
          <button
            type="button"
            className="popup-save-btn"
            onClick={() => {
              void saveToggles({ ...EMPTY_SETTINGS });
              setConnection("idle");
              setStatusText("本机连接设置已清除。");
            }}
          >
            清除本地设置
          </button>
        </form>
      </details>
    </div>
  );
};
