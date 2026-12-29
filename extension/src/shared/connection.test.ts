import { describe, expect, it } from "bun:test";
import { probeConnection } from "./connection";

function fakeFetch(routes: Record<string, { status: number }>): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    const match = Object.entries(routes).find(([key]) => url.includes(key));
    const status = match?.[1].status ?? 500;
    return new Response("{}", { status });
  }) as typeof fetch;
}

describe("probeConnection", () => {
  it("discovers a separately hosted workspace from capabilities", async () => {
    const result = await probeConnection({ apiBaseUrl: "https://api.example/api", inviteCode: "" },
      (async () => new Response(JSON.stringify({ llm: false, web_base_url: "https://web.example/latent/" }))) as typeof fetch);
    expect(result.state).toBe("connected");
    expect(result.webBaseUrl).toBe("https://web.example/latent/");
  });
  const settings = {
    apiBaseUrl: "http://127.0.0.1:3000/api",
    inviteCode: "",
  };

  it("does not treat a saved address as connected when the server is down", async () => {
    const result = await probeConnection(settings, (async () => {
      throw new Error("offline");
    }) as typeof fetch);
    expect(result.state).toBe("unreachable");
  });

  it("asks for an invite code when the API rejects the request", async () => {
    const result = await probeConnection(
      settings,
      fakeFetch({ "/health": { status: 200 }, "/capabilities": { status: 401 } }),
    );
    expect(result.state).toBe("invite_required");
  });

  it("reports connected only after health and capabilities both succeed", async () => {
    const result = await probeConnection(
      { ...settings, inviteCode: "friend" },
      fakeFetch({ "/health": { status: 200 }, "/capabilities": { status: 200 } }),
    );
    expect(result.state).toBe("connected");
  });
});
