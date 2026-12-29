import { describe, expect, it } from "bun:test";
import {
  itemsEndpoint,
  normalizeSettings,
  studioUrl,
  validateApiBaseUrl,
  defaultWebBaseUrl,
  siteOrigin,
} from "./settings";

describe("settings helpers", () => {
  it("migrates local API settings to Web and keeps configured deployments", () => {
    expect(defaultWebBaseUrl("http://127.0.0.1:3000/api")).toBe("http://127.0.0.1:5173/");
    expect(defaultWebBaseUrl("https://trial.example/latent/api")).toBe("https://trial.example/latent");
    expect(siteOrigin("https://example.com/article")).toBe("https://example.com/*");
    expect(siteOrigin("http://localhost:5174/import")).toBe("http://localhost/*");
    expect(siteOrigin("chrome://extensions")).toBeNull();
    expect(normalizeSettings({ pageOrigins: ["https://*/*", "https://example.com/*"] }).pageOrigins).toEqual(["https://example.com/*"]);
  });
  it("trims stored fields", () => {
    expect(
      normalizeSettings({ apiBaseUrl: " https://api.example/api/ ", inviteCode: " abc " }),
    ).toEqual({
      apiBaseUrl: "https://api.example/api/",
      webBaseUrl: "",
      pageOrigins: [],
      inviteCode: "abc",
      physicalReaderEnabled: true,
      globallyPaused: false,
      readOnClickOnly: false,
      pausedHosts: [],
    });
  });

  it("defaults the physical reader on and preserves an explicit rollback", () => {
    expect(normalizeSettings(null).physicalReaderEnabled).toBe(true);
    expect(normalizeSettings({ physicalReaderEnabled: false }).physicalReaderEnabled).toBe(false);
  });

  it("accepts empty API base and http(s) URLs", () => {
    expect(validateApiBaseUrl("")).toBeNull();
    expect(validateApiBaseUrl("http://127.0.0.1:3000/api")).toBeNull();
    expect(validateApiBaseUrl("https://trial.example/api")).toBeNull();
    expect(validateApiBaseUrl("ftp://nope")).toContain("http");
    expect(validateApiBaseUrl("not a url")).not.toBeNull();
  });

  it("builds the items endpoint", () => {
    expect(itemsEndpoint("http://127.0.0.1:3000/api/")).toBe(
      "http://127.0.0.1:3000/api/items",
    );
  });

  it("opens the explicit Web origin and preserves a deployment prefix", () => {
    expect(studioUrl("http://127.0.0.1:5174", "/items/item_test")).toBe(
      "http://127.0.0.1:5174/items/item_test",
    );
    expect(studioUrl("https://trial.example/latent/", "/import?highlight=one,two")).toBe(
      "https://trial.example/latent/import?highlight=one,two",
    );
    expect(studioUrl("")).toBeNull();
    expect(studioUrl("javascript:alert(1)")).toBeNull();
  });
});
