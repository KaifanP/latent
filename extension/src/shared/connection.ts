import type { ExtensionSettings } from "./settings";
import { capabilitiesEndpoint, healthUrl } from "./settings";

export type ConnectionState = "connected" | "unreachable" | "invite_required";

export type ProbeResult = {
  state: ConnectionState;
  detail: string;
  webBaseUrl?: string;
};

type ProbeResponse = Pick<Response, "ok" | "status" | "json">;

export async function probeConnection(
  settings: Pick<ExtensionSettings, "apiBaseUrl" | "inviteCode">,
  fetchImpl: typeof fetch = fetch,
): Promise<ProbeResult> {
  const health = healthUrl(settings.apiBaseUrl);
  if (!health) {
    return { state: "unreachable", detail: "工作室地址还不是一个有效链接。" };
  }
  try {
    const alive = await fetchImpl(health, { method: "GET" });
    if (!alive.ok) {
      return { state: "unreachable", detail: "工作室没有响应，请确认它已经启动。" };
    }
  } catch {
    return { state: "unreachable", detail: "无法访问工作室。请确认地址和服务是否都已就绪。" };
  }

  const headers: Record<string, string> = { Accept: "application/json" };
  const invite = settings.inviteCode.trim();
  if (invite) headers["X-Invite-Code"] = invite;
  let capabilities: ProbeResponse;
  try {
    capabilities = await fetchImpl(capabilitiesEndpoint(settings.apiBaseUrl), { headers });
  } catch {
    return { state: "unreachable", detail: "健康检查通过了，但工作室接口无法访问。" };
  }
  if (capabilities.status === 401) {
    return { state: "invite_required", detail: "需要邀请码。请向工作室的运行者索取，它只保存在本机。" };
  }
  if (!capabilities.ok) {
    return { state: "unreachable", detail: "工作室接口没有按预期响应。" };
  }
  try {
    const body = await capabilities.json();
    const webBaseUrl = typeof body.web_base_url === "string" && /^https?:\/\//.test(body.web_base_url) ? body.web_base_url : undefined;
    return { state: "connected", detail: "工作室已连接，可以开始拾取。", webBaseUrl };
  } catch {
    return { state: "unreachable", detail: "工作室接口没有返回有效的连接信息。" };
  }
}
