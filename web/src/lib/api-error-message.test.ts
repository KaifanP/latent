import { describe, expect, it } from "bun:test";
import { ApiRequestError } from "../api/client";
import {
  getApiErrorMessage,
  getTopicClassificationErrorMessage,
  getTopicClassificationStatusCaption,
} from "./api-error-message";

describe("getApiErrorMessage", () => {
  it("prioritizes LLM_NOT_CONFIGURED with exact Chinese UX string", () => {
    const err = new ApiRequestError(
      "API 500: missing key",
      500,
      "/items/123/chat",
      "LLM_NOT_CONFIGURED",
      "missing GEMINI_API_KEY",
    );
    expect(getApiErrorMessage(err)).toBe(
      "未配置 Gemini API 密钥，请在服务端设置 GEMINI_API_KEY 后重试。",
    );
  });

  it("prioritizes LLM_UPSTREAM with exact Chinese UX string", () => {
    const err = new ApiRequestError(
      "API 502: upstream failed",
      502,
      "/items/123/chat",
      "LLM_UPSTREAM",
      "gemini failed",
    );
    expect(getApiErrorMessage(err)).toBe("Gemini 上游调用失败，请稍后重试。");
  });

  it("handles other specific api error codes", () => {
    expect(
      getApiErrorMessage(
        new ApiRequestError("API 400", 400, "/items", "VALIDATION_ERROR"),
      ),
    ).toBe("请求参数验证失败，请检查输入。");

    expect(
      getApiErrorMessage(
        new ApiRequestError("API 404", 404, "/items/x", "NOT_FOUND"),
      ),
    ).toBe("未找到该内容。");

    expect(
      getApiErrorMessage(
        new ApiRequestError("API 500", 500, "/items", "INGEST_OTHER"),
      ),
    ).toBe("解析失败，请粘贴链接或手动补全内容。");
  });

  it("falls back to generic 401 when code is UNAUTHORIZED", () => {
    const err = new ApiRequestError("API 401", 401, "/items", "UNAUTHORIZED");
    expect(getApiErrorMessage(err)).toBe(
      "未配置或无效的 API 密钥，请检查服务端配置后重试。",
    );
  });

  it("maps INVITE_REQUIRED before the generic 401 API-key fallback", () => {
    const err = new ApiRequestError(
      "API 401",
      401,
      "/topics",
      "INVITE_REQUIRED",
      "A valid invite code is required",
    );
    expect(getApiErrorMessage(err)).toBe("需要有效邀请码才能继续试用。");
  });

  it("maps 401 without code but invite-ish message to invite copy", () => {
    const err = new ApiRequestError(
      "API 401: Please provide an invite code",
      401,
      "/items",
      undefined,
      "Please provide an invite code",
    );
    expect(getApiErrorMessage(err)).toBe("需要有效邀请码才能继续试用。");
  });

  it("maps 401 without code to invite copy", () => {
    const err = new ApiRequestError("API 401: Unauthorized", 401, "/items");
    expect(getApiErrorMessage(err)).toBe("需要有效邀请码才能继续试用。");
  });

  it("duck-types wrapped errors and plain objects for invite copy", () => {
    expect(getApiErrorMessage({ status: 401, code: "INVITE_REQUIRED" })).toBe(
      "需要有效邀请码才能继续试用。",
    );
    expect(
      getApiErrorMessage({
        status: 401,
        message: "Invite code is required",
      }),
    ).toBe("需要有效邀请码才能继续试用。");
    expect(
      getApiErrorMessage(
        new Error("wrapped", {
          cause: { status: 401, code: "INVITE_REQUIRED" },
        }),
      ),
    ).toBe("需要有效邀请码才能继续试用。");
  });

  it("maps RATE_LIMITED to the trial hourly chat cap copy", () => {
    const err = new ApiRequestError(
      "API 429",
      429,
      "/items/1/chat",
      "RATE_LIMITED",
      "Trial chat hourly limit reached",
    );
    expect(getApiErrorMessage(err)).toBe(
      "试用对话次数已达本小时上限，请稍后再试。",
    );
  });
});

describe("getTopicClassificationErrorMessage", () => {
  it("maps LLM_NOT_CONFIGURED, LLM_UPSTREAM, and other", () => {
    expect(getTopicClassificationErrorMessage("LLM_NOT_CONFIGURED")).toBe(
      "未配置 Gemini API 密钥",
    );
    expect(getTopicClassificationErrorMessage("LLM_UPSTREAM")).toBe(
      "Gemini 上游调用失败",
    );
    expect(getTopicClassificationErrorMessage("other")).toBe("服务异常");
  });
});

describe("getTopicClassificationStatusCaption", () => {
  it("formats classification captions correctly", () => {
    expect(getTopicClassificationStatusCaption("pending")).toBe("主题分类中…");
    expect(getTopicClassificationStatusCaption("ready")).toBe("已自动分类");
    expect(getTopicClassificationStatusCaption("ready", undefined, 0.92)).toBe(
      "已自动分类（置信度 92%）",
    );
    expect(
      getTopicClassificationStatusCaption("failed", "LLM_NOT_CONFIGURED"),
    ).toBe("自动分类失败：未配置 Gemini API 密钥");
    expect(
      getTopicClassificationStatusCaption("failed", "LLM_UPSTREAM"),
    ).toBe("自动分类失败：Gemini 上游调用失败");
    expect(getTopicClassificationStatusCaption("skipped")).toBe(
      "已跳过自动分类",
    );
  });
});
