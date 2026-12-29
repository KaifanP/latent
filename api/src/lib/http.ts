export const DEFAULT_FETCH_TIMEOUT_MS = 8_000;
export const DEFAULT_JOB_TIMEOUT_MS = 20_000;
export const DEFAULT_MEDIA_MAX_BYTES = 8 * 1024 * 1024;

export function fetchTimeoutMs(): number {
  return Number(process.env.INGEST_FETCH_TIMEOUT_MS ?? DEFAULT_FETCH_TIMEOUT_MS);
}

export function jobTimeoutMs(): number {
  return Number(process.env.INGEST_JOB_TIMEOUT_MS ?? DEFAULT_JOB_TIMEOUT_MS);
}

export function mediaMaxBytes(): number {
  return Number(process.env.MEDIA_MAX_BYTES ?? DEFAULT_MEDIA_MAX_BYTES);
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<Response> {
  const { timeoutMs = fetchTimeoutMs(), ...rest } = init;
  const signal = AbortSignal.timeout(timeoutMs);
  if (rest.signal) {
    const controller = new AbortController();
    const onAbort = () => controller.abort();
    rest.signal.addEventListener("abort", onAbort, { once: true });
    signal.addEventListener("abort", onAbort, { once: true });
    return fetch(url, { ...rest, signal: controller.signal, redirect: rest.redirect ?? "follow" });
  }
  return fetch(url, { ...rest, signal, redirect: rest.redirect ?? "follow" });
}

export async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error(`${label} timed out after ${ms}ms`);
          err.name = "TimeoutError";
          reject(err);
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
