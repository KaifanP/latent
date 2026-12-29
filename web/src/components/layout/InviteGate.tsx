import { useEffect, useState, type ReactNode } from "react";
import { api } from "@/api/client";
import { getApiErrorMessage } from "@/lib/api-error-message";
import {
  clearInviteCode,
  getKnownInviteCode,
  isInviteRequiredError,
  onInviteRequired,
  persistInviteCode,
} from "@/lib/invite";
import { cn } from "@/lib/utils";

export { isInviteRequiredError };

type Phase = "checking" | "open" | "gated";

export function InviteGate({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>("checking");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        await api.listTopics();
        if (!cancelled) setPhase("open");
      } catch (err) {
        if (cancelled) return;
        const hasInvite = Boolean(getKnownInviteCode());
        // INVITE_REQUIRED or 401 without known invite code triggers gated phase
        if (isInviteRequiredError(err)) {
          setPhase("gated");
        } else if (!hasInvite) {
          // If network/other error AND no invite code → still gated (safer) with optional soft error; only open when probe succeeds.
          setPhase("gated");
          setError(getApiErrorMessage(err));
        } else {
          // Probe failed; only open when probe succeeds
          setPhase("gated");
          setError(getApiErrorMessage(err));
        }
      }
    })();

    const stop = onInviteRequired(() => {
      if (!cancelled) {
        setPhase((prev) => {
          if (prev === "open") {
            setError("需要有效邀请码，请重新输入");
          }
          return "gated";
        });
      }
    });

    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  const submit = async () => {
    const trimmed = code.trim();
    if (!trimmed) {
      setError("请输入邀请码");
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    persistInviteCode(trimmed);
    try {
      await api.listTopics();
      setPhase("open");
    } catch (err) {
      clearInviteCode();
      if (isInviteRequiredError(err)) {
        setError("邀请码无效，请重新输入");
      } else {
        setError(getApiErrorMessage(err));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (phase === "open") return children;

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      {phase === "checking" ? (
        <p className="caption">加载中…</p>
      ) : (
        <div className="widget widget-lg w-full max-w-[420px] p-8 sm:p-10">
          <img
            src="/logo-mark.png"
            alt="拾映"
            className="mx-auto mb-4 h-14 w-14 rounded-[14px]"
          />
          <p className="widget-kicker">邀请</p>
          <h1 className="title mt-2 text-[40px] font-semibold text-text-main">
            拾映
          </h1>
          <p className="mt-2 text-[15px] leading-relaxed text-text-secondary">
            请输入邀请码开始试用
          </p>
          <form
            className="mt-8 space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <div>
              <label htmlFor="invite-code" className="sr-only">
                邀请码
              </label>
              <input
                id="invite-code"
                type="text"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                value={code}
                onChange={(event) => {
                  setCode(event.target.value);
                  if (error) setError(null);
                }}
                placeholder="邀请码"
                aria-invalid={error ? true : undefined}
                className={cn(
                  "w-full rounded-2xl bg-paper px-4 py-3 text-[15px] text-text-main placeholder:text-text-secondary/70 outline-none transition-shadow",
                  error
                    ? "shadow-[inset_0_0_0_1.5px_rgba(185,28,28,0.7)]"
                    : "shadow-[inset_0_0_0_0.5px_rgba(90,72,60,0.16)] focus:shadow-[inset_0_0_0_1.5px_rgba(152,95,72,0.45)]",
                )}
              />
              {error ? (
                <p className="mt-2 text-[13px] font-medium text-red-700">
                  {error}
                </p>
              ) : null}
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="primary-button mt-2 w-full py-3"
            >
              {submitting ? "验证中…" : "进入试用"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
