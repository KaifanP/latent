export const INVITE_COOKIE_NAME = "latent_invite";
export const INVITE_HEADER_NAME = "X-Invite-Code";

/** In-memory code so a just-entered value is sent before the cookie is written. */
let pendingInviteCode: string | null = null;
const inviteRequiredListeners = new Set<() => void>();

function cookieAttrs(): string {
  const secure =
    typeof location !== "undefined" && location.protocol === "https:"
      ? "; Secure"
      : "";
  return `; path=/; SameSite=Lax${secure}`;
}

export function serializeInviteCookie(code: string): string {
  return `${INVITE_COOKIE_NAME}=${encodeURIComponent(code)}${cookieAttrs()}`;
}

export function serializeInviteCookieClear(): string {
  return `${INVITE_COOKIE_NAME}=${cookieAttrs()}; Max-Age=0`;
}

export function parseInviteCookie(cookieHeader: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq < 0) continue;
    if (trimmed.slice(0, eq) !== INVITE_COOKIE_NAME) continue;
    const raw = trimmed.slice(eq + 1);
    try {
      const value = decodeURIComponent(raw);
      return value.length > 0 ? value : null;
    } catch {
      return raw.length > 0 ? raw : null;
    }
  }
  return null;
}

export function getKnownInviteCode(): string | null {
  if (pendingInviteCode) return pendingInviteCode;
  if (typeof document === "undefined") return null;
  return parseInviteCookie(document.cookie);
}

export function setPendingInviteCode(code: string | null): void {
  const trimmed = code?.trim() ?? "";
  pendingInviteCode = trimmed.length > 0 ? trimmed : null;
}

export function persistInviteCode(code: string): void {
  const trimmed = code.trim();
  pendingInviteCode = trimmed.length > 0 ? trimmed : null;
  if (typeof document === "undefined") return;
  if (pendingInviteCode) {
    document.cookie = serializeInviteCookie(pendingInviteCode);
  } else {
    document.cookie = serializeInviteCookieClear();
  }
}

export function clearInviteCode(): void {
  pendingInviteCode = null;
  if (typeof document !== "undefined") {
    document.cookie = serializeInviteCookieClear();
  }
}

export function onInviteRequired(listener: () => void): () => void {
  inviteRequiredListeners.add(listener);
  return () => {
    inviteRequiredListeners.delete(listener);
  };
}

export function signalInviteRequired(): void {
  clearInviteCode();
  for (const listener of inviteRequiredListeners) listener();
}

/**
 * Duck-types error to detect if invite code is required or invalid.
 * Handles ApiRequestError, plain objects, and wrapped errors.
 */
export function isInviteRequiredError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const anyErr = err as Record<string, any>;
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

  if (code === "INVITE_REQUIRED") {
    return true;
  }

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

  if (status === 401) {
    if (!getKnownInviteCode()) {
      return true;
    }
    const msg = String(
      anyErr.bodyMessage ??
      anyErr.message ??
      cause?.bodyMessage ??
      cause?.message ??
      response?.data?.message ??
      ""
    ).toLowerCase();
    if (msg.includes("invite")) {
      return true;
    }
  }

  return false;
}

