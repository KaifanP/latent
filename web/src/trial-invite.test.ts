import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { INVITE_COOKIE_NAME, INVITE_HEADER_NAME } from "./lib/invite";

test("trial invite: cookie name, header, SameSite, no build-time invite env", () => {
  expect(INVITE_COOKIE_NAME).toBe("latent_invite");
  expect(INVITE_HEADER_NAME).toBe("X-Invite-Code");

  const inviteSource = readFileSync(
    path.join(import.meta.dir, "lib/invite.ts"),
    "utf8",
  );
  expect(inviteSource).toContain("path=/; SameSite=Lax");

  const clientSource = readFileSync(
    path.join(import.meta.dir, "api/client.ts"),
    "utf8",
  );
  expect(clientSource).toContain("INVITE_HEADER_NAME");
  expect(clientSource).toContain("getKnownInviteCode");
  expect(clientSource).toContain("signalInviteRequired");

  const envSource = readFileSync(
    path.join(import.meta.dir, "vite-env.d.ts"),
    "utf8",
  );
  expect(envSource).not.toMatch(/VITE_.*INVITE|INVITE.*VITE_/);
});

test("trial invite: gate probes topics and /trial explains the complete desktop path", () => {
  const gateSource = readFileSync(
    path.join(import.meta.dir, "components/layout/InviteGate.tsx"),
    "utf8",
  );
  expect(gateSource).toContain("api.listTopics");
  expect(gateSource).toContain("INVITE_REQUIRED");
  expect(gateSource).toContain("persistInviteCode");
  expect(gateSource).toContain("请输入邀请码开始试用");

  const trialSource = readFileSync(
    path.join(import.meta.dir, "pages/TrialPage.tsx"),
    "utf8",
  );
  expect(trialSource).toContain("试用说明");
  expect(trialSource).toContain("在网页上拾起");
  expect(trialSource).toContain("在收件箱看它落下");
  expect(trialSource).toContain("在书架看清");
  expect(trialSource).toContain("到工作台织在一起");

  const shellSource = readFileSync(
    path.join(import.meta.dir, "components/layout/AppShell.tsx"),
    "utf8",
  );
  expect(shellSource).toContain('to="/trial"');
  expect(shellSource).toContain("试用说明");
});

test("trial invite: gate uses isInviteRequiredError and does not open on probe failure", () => {
  const gateSource = readFileSync(
    path.join(import.meta.dir, "components/layout/InviteGate.tsx"),
    "utf8",
  );
  expect(gateSource).toContain("isInviteRequiredError");
  expect(gateSource).not.toMatch(/catch\s*\([^)]*\)\s*\{[^}]*setPhase\("open"\)/);
});
