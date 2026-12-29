import type { TopicClassificationError } from "@latent/contracts";

export const INVITE_REQUIRED_MESSAGE = "需要有效邀请码才能继续试用。";

interface ExtractedError {
  code?: string;
  status?: number;
  message?: string;
  bodyMessage?: string;
}

export function extractErrorDetails(error: unknown): ExtractedError {
  if (!error || typeof error !== "object") {
    return {
      message: typeof error === "string" ? error : undefined,
    };
  }

  const anyErr = error as Record<string, any>;
  const cause =
    anyErr.cause && typeof anyErr.cause === "object" ? (anyErr.cause as Record<string, any>) : undefined;
  const response =
    anyErr.response && typeof anyErr.response === "object"
      ? (anyErr.response as Record<string, any>)
      : undefined;

  const code =
    typeof anyErr.code === "string"
      ? anyErr.code
      : typeof cause?.code === "string"
        ? cause.code
        : typeof response?.data?.code === "string"
          ? response.data.code
          : undefined;

  const rawStatus =
    anyErr.status ??
    anyErr.statusCode ??
    cause?.status ??
    cause?.statusCode ??
    response?.status;

  const status =
    typeof rawStatus === "number"
      ? rawStatus
      : typeof rawStatus === "string" && !isNaN(Number(rawStatus))
        ? Number(rawStatus)
        : undefined;

  const bodyMessage =
    typeof anyErr.bodyMessage === "string"
      ? anyErr.bodyMessage
      : typeof response?.data?.message === "string"
        ? response.data.message
        : typeof cause?.bodyMessage === "string"
          ? cause.bodyMessage
          : undefined;

  const message =
    typeof anyErr.message === "string"
      ? anyErr.message
      : typeof anyErr.bodyMessage === "string"
        ? anyErr.bodyMessage
        : undefined;

  return { code, status, message, bodyMessage };
}

export function getApiErrorMessage(error: unknown): string {
  const { code, status, message, bodyMessage } = extractErrorDetails(error);
  const msgLower = (bodyMessage || message || "").toLowerCase();

  // 1. LLM hard errors preferred first
  if (code === "LLM_NOT_CONFIGURED" || msgLower.includes("llm_not_configured")) {
    return "未配置 Gemini API 密钥，请在服务端设置 GEMINI_API_KEY 后重试。";
  }

  if (code === "LLM_UPSTREAM" || msgLower.includes("llm_upstream")) {
    return "Gemini 上游调用失败，请稍后重试。";
  }

  // 2. Ingest specific error codes
  if (code === "INGEST_ANTI_BOT") {
    return "目标网站触发反爬限制，请手动补全内容。";
  }

  if (code === "INGEST_TIMEOUT") {
    return "抓取超时，请检查链接后重试。";
  }

  if (code === "INGEST_LOGIN_REQUIRED") {
    return "该内容需要登录才可查看，请手动补全。";
  }

  if (code === "INGEST_OTHER") {
    return "解析失败，请粘贴链接或手动补全内容。";
  }

  // 3. Other known API error codes
  if (code === "VALIDATION_ERROR") {
    return "请求参数验证失败，请检查输入。";
  }

  if (code === "NOT_FOUND" || status === 404) {
    return "未找到该内容。";
  }

  if (code === "ITEM_LIMIT") {
    return "超出条目数量限制。";
  }

  if (code === "LINK_EXPIRED") {
    return "链接已过期。";
  }

  // Invite required: map INVITE_REQUIRED BEFORE the generic 401 API-key fallback.
  // Also: if status===401 and (code missing OR body/message mentions invite) -> invite Chinese copy, NOT API key copy.
  if (
    code === "INVITE_REQUIRED" ||
    msgLower.includes("invite_required") ||
    (status === 401 && (!code || msgLower.includes("invite")))
  ) {
    return INVITE_REQUIRED_MESSAGE;
  }

  if (code === "RATE_LIMITED" || status === 429) {
    return "试用对话次数已达本小时上限，请稍后再试。";
  }

  // 4. Heuristics for 401 / 502 / network
  if (
    code === "UNAUTHORIZED" ||
    status === 401 ||
    msgLower.includes("api key") ||
    msgLower.includes("api-key") ||
    msgLower.includes("unauthorized")
  ) {
    return "未配置或无效的 API 密钥，请检查服务端配置后重试。";
  }

  if (
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msgLower.includes("timeout") ||
    msgLower.includes("upstream")
  ) {
    return "上游服务暂时不可用，请稍后重试。";
  }

  // Generic fallback with body message if present
  if (bodyMessage) {
    return bodyMessage;
  }

  if (status) {
    return `请求失败（HTTP ${status}），请稍后重试。`;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  if (typeof error === "string" && error.length > 0) {
    return error;
  }

  return "发生未知错误，请稍后重试。";
}

/**
 * Maps soft TopicClassificationError to Chinese UX string.
 * Soft classification failure is stored on Item; ingest/complete can still succeed.
 */
export function getTopicClassificationErrorMessage(
  error?: TopicClassificationError | string,
): string {
  if (error === "LLM_NOT_CONFIGURED") {
    return "未配置 Gemini API 密钥";
  }
  if (error === "LLM_UPSTREAM") {
    return "Gemini 上游调用失败";
  }
  if (error === "other") {
    return "服务异常";
  }
  return "其他错误";
}

export function getTopicClassificationStatusCaption(
  status?: string,
  error?: TopicClassificationError | string,
  confidence?: number,
): string | null {
  if (!status) return null;
  if (status === "pending") {
    return "主题分类中…";
  }
  if (status === "ready") {
    if (confidence != null && !Number.isNaN(confidence)) {
      return `已自动分类（置信度 ${Math.round(confidence * 100)}%）`;
    }
    return "已自动分类";
  }
  if (status === "failed") {
    return `自动分类失败：${getTopicClassificationErrorMessage(error)}`;
  }
  if (status === "skipped") {
    return "已跳过自动分类";
  }
  return null;
}
