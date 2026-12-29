import type { RuntimeMessage } from "./protocol";

type TestHandler = (message: RuntimeMessage) => Promise<unknown>;

let testHandler: TestHandler | null = null;

/** Test-only: intercept background messages without chrome. */
export function setTestRuntimeHandler(handler: TestHandler | null): void {
  testHandler = handler;
}

export function sendRuntimeMessage<T>(message: RuntimeMessage): Promise<T> {
  if (testHandler) {
    return testHandler(message) as Promise<T>;
  }

  return new Promise((resolve, reject) => {
    if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) {
      reject(new Error("扩展运行时不可用"));
      return;
    }
    try {
      chrome.runtime.sendMessage(message, (response: T) => {
        const err = chrome.runtime.lastError;
        if (err) {
          reject(new Error(err.message));
          return;
        }
        resolve(response);
      });
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}
