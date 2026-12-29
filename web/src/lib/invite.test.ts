import { afterEach, describe, expect, it } from "bun:test";
import { ApiRequestError } from "../api/client";
import {
  INVITE_COOKIE_NAME,
  clearInviteCode,
  getKnownInviteCode,
  isInviteRequiredError,
  parseInviteCookie,
  persistInviteCode,
  serializeInviteCookie,
  serializeInviteCookieClear,
  setPendingInviteCode,
  signalInviteRequired,
  onInviteRequired,
} from "./invite";

describe("invite cookie helpers", () => {
  it("serializes latent_invite with path=/ and SameSite=Lax", () => {
    expect(serializeInviteCookie("friend")).toBe(
      `${INVITE_COOKIE_NAME}=friend; path=/; SameSite=Lax`,
    );
    expect(serializeInviteCookieClear()).toBe(
      `${INVITE_COOKIE_NAME}=; path=/; SameSite=Lax; Max-Age=0`,
    );
    expect(INVITE_COOKIE_NAME).toBe("latent_invite");
  });

  it("parses the invite cookie and ignores other cookies", () => {
    expect(parseInviteCookie("")).toBeNull();
    expect(parseInviteCookie("other=x")).toBeNull();
    expect(parseInviteCookie("latent_invite=friend")).toBe("friend");
    expect(parseInviteCookie("a=1; latent_invite=friend; b=2")).toBe("friend");
    expect(parseInviteCookie("latent_invite=")).toBeNull();
  });
});

describe("known invite code", () => {
  afterEach(() => {
    clearInviteCode();
  });

  it("prefers a just-entered pending code over an empty cookie", () => {
    setPendingInviteCode("  trial-1  ");
    expect(getKnownInviteCode()).toBe("trial-1");
  });

  it("persist + signal clears listeners' view of the code", () => {
    persistInviteCode("friend");
    expect(getKnownInviteCode()).toBe("friend");

    let fired = 0;
    const stop = onInviteRequired(() => {
      fired += 1;
    });
    signalInviteRequired();
    expect(fired).toBe(1);
    expect(getKnownInviteCode()).toBeNull();
    stop();
  });
});

describe("isInviteRequiredError", () => {
  afterEach(() => {
    clearInviteCode();
  });

  it("returns true for code INVITE_REQUIRED regardless of status", () => {
    expect(isInviteRequiredError({ code: "INVITE_REQUIRED" })).toBe(true);
    expect(isInviteRequiredError({ status: 401, code: "INVITE_REQUIRED" })).toBe(true);
    expect(isInviteRequiredError(new ApiRequestError("err", 401, "/topics", "INVITE_REQUIRED"))).toBe(true);
  });

  it("returns true for status 401 when no invite code is known", () => {
    clearInviteCode();
    expect(isInviteRequiredError({ status: 401 })).toBe(true);
    expect(isInviteRequiredError({ statusCode: 401 })).toBe(true);
    expect(isInviteRequiredError(new ApiRequestError("err", 401, "/topics"))).toBe(true);
  });

  it("returns true for status 401 when message mentions invite even if code was known", () => {
    setPendingInviteCode("any-code");
    expect(isInviteRequiredError({ status: 401, message: "Invalid invite code" })).toBe(true);
    expect(isInviteRequiredError({ status: 401, bodyMessage: "Invite required" })).toBe(true);
  });

  it("returns false for status 401 with UNAUTHORIZED when an invite code is already known", () => {
    setPendingInviteCode("valid-user-invite");
    expect(isInviteRequiredError({ status: 401, code: "UNAUTHORIZED" })).toBe(false);
    expect(isInviteRequiredError(new ApiRequestError("err", 401, "/chat", "UNAUTHORIZED"))).toBe(false);
  });

  it("returns false for other status codes or unrelated errors", () => {
    expect(isInviteRequiredError(null)).toBe(false);
    expect(isInviteRequiredError(undefined)).toBe(false);
    expect(isInviteRequiredError("error string")).toBe(false);
    expect(isInviteRequiredError({ status: 404, code: "NOT_FOUND" })).toBe(false);
    expect(isInviteRequiredError({ status: 500 })).toBe(false);
    expect(isInviteRequiredError(new Error("Network failed"))).toBe(false);
  });

  it("duck-types wrapped errors with cause or response", () => {
    expect(
      isInviteRequiredError(
        new Error("Failed request", {
          cause: { status: 401, code: "INVITE_REQUIRED" },
        }),
      ),
    ).toBe(true);
    expect(
      isInviteRequiredError({
        response: { status: 401, data: { code: "INVITE_REQUIRED" } },
      }),
    ).toBe(true);
  });
});

