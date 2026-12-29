import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { api } from "@/api/client";
import { getApiErrorMessage } from "@/lib/api-error-message";
import { renderAssistantMessage } from "@/components/items/CitationChips";
import { Composer } from "@/components/ui/Composer";
import { SfIcon } from "@/components/icons/SfIcon";
import { resolveMediaUrl } from "@/lib/media-url";
import { LLM_UNAVAILABLE_COPY, useCapabilities } from "@/lib/use-capabilities";
import { formatPlatform } from "@/lib/utils";

export function ChatPage() {
  const { itemId = "" } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [failedMessage, setFailedMessage] = useState<string | null>(null);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);
  const [composerText, setComposerText] = useState("");
  const capabilities = useCapabilities();
  const llmReady = capabilities.data?.llm === true;

  const itemQuery = useQuery({
    queryKey: ["item", itemId],
    queryFn: () => api.getItem(itemId),
    enabled: Boolean(itemId),
  });

  const historyQuery = useQuery({
    queryKey: ["chat", itemId],
    queryFn: () => api.listChatMessages(itemId),
    enabled: Boolean(itemId),
  });

  const send = useMutation({
    mutationFn: (message: string) => api.postChatMessage(itemId, { message }),
    onSuccess: () => {
      setFailedMessage(null);
      setPendingMessage(null);
      qc.invalidateQueries({ queryKey: ["chat", itemId] });
    },
    onError: (_err, message) => {
      setFailedMessage(message);
      setPendingMessage(null);
    },
  });

  const snap = itemQuery.data;
  const messages = historyQuery.data?.messages ?? [];

  const handleSend = (content: string) => {
    if (!llmReady) return;
    setPendingMessage(content);
    setFailedMessage(null);
    send.mutate(content);
  };

  const handleRetry = (msgToRetry: string) => {
    setPendingMessage(msgToRetry);
    send.mutate(msgToRetry);
  };

  const hasNoMessages =
    messages.length === 0 && !send.isPending && !send.isError && !failedMessage;

  return (
    <main className="relative flex h-full min-h-0 flex-1 flex-col">
      <header className="blur-nav sticky top-0 z-10">
        <div className="mx-auto flex w-full max-w-3xl min-w-0 items-center px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={() => navigate(`/items/${itemId}`)}
          className="quiet-button -ml-2 mr-2"
          aria-label="返回"
        >
          <SfIcon className="h-5 w-5">
            <polyline points="15 18 9 12 15 6" />
          </SfIcon>
        </button>
        <h2 className="title truncate text-[17px] font-semibold">
          {snap?.title || "围绕这条内容聊聊"}
        </h2>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-5 pb-36 sm:px-6">
        <div className="mx-auto w-full max-w-3xl space-y-4">
          {itemQuery.isError && (
            <div className="widget widget-md flex items-center justify-between text-sm text-red-600">
              <span>{getApiErrorMessage(itemQuery.error)}</span>
              <button
                type="button"
                className="text-sm font-medium text-accent"
                onClick={() => itemQuery.refetch()}
              >
                重试
              </button>
            </div>
          )}
          {snap && (
            <Link
              to={`/items/${itemId}`}
              className="widget widget-md widget-interactive mb-2 flex items-center gap-3"
            >
              {snap.media?.[0]?.url && (
                <img
                  src={resolveMediaUrl(snap.media[0].url)}
                  alt=""
                  className="h-16 w-16 shrink-0 rounded-[14px] object-cover"
                />
              )}
              <div className="min-w-0">
                <p className="widget-kicker">{formatPlatform(snap.url)}</p>
                <h4 className="mt-1 truncate text-[15px] font-semibold">{snap.title}</h4>
                <span className="mt-1 inline-flex items-center text-xs font-medium text-accent">
                  查看原文
                  <SfIcon className="ml-1 h-3 w-3">
                    <polyline points="9 18 15 12 9 6" />
                  </SfIcon>
                </span>
              </div>
            </Link>
          )}

          {historyQuery.isLoading ? (
            <p className="caption">加载中…</p>
          ) : historyQuery.isError ? (
            <div>
              <p className="text-sm text-red-600">{getApiErrorMessage(historyQuery.error)}</p>
              <button
                type="button"
                className="text-button mt-2"
                onClick={() => historyQuery.refetch()}
              >
                重试
              </button>
            </div>
          ) : hasNoMessages ? (
            <div className="widget widget-lg max-w-xl">
              <p className="title text-[22px] text-text-main">从这条内容开始聊聊</p>
              <p className="caption mt-1.5">可以问一个具体细节，也可以让拾映帮你理出下一步。</p>
              {!llmReady && (
                <p className="mt-3 text-sm text-text-secondary">
                  {capabilities.isError
                    ? "暂时无法确认对话是否可用。"
                    : capabilities.isLoading
                      ? "正在确认对话是否可用…"
                      : LLM_UNAVAILABLE_COPY}
                </p>
              )}
              <div className="mt-4 grid gap-2 sm:grid-cols-3">
                {["这条内容最值得记住的是什么？", "有哪些细节值得再看？", "把它和我的其他灵感连起来"].map((question) => (
                  <button
                    key={question}
                    type="button"
                    disabled={!llmReady}
                    className="widget widget-tint widget-interactive px-3 py-3 text-left text-[13px] leading-snug disabled:opacity-50"
                    onClick={() => setComposerText(question)}
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg) =>
                msg.role === "user" ? (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[80%] rounded-[20px] rounded-br-[7px] bg-accent px-4 py-2.5 text-white shadow-[0_8px_18px_-12px_rgba(152,95,72,0.45)]">
                      <p className="text-[15px]">{msg.content}</p>
                    </div>
                  </div>
                ) : (
                  <div key={msg.id} className="flex justify-start">
                    <div className="widget max-w-[85%] rounded-[20px] rounded-bl-[7px] px-4 py-3">
                      {renderAssistantMessage(msg.content, msg.citations)}
                    </div>
                  </div>
                ),
              )}

              {/* Pending or failed question bubble so user never loses their input */}
              {(send.isPending ? pendingMessage : send.isError ? failedMessage : null) && (
                <div className="flex justify-end">
                  <div className="max-w-[80%] rounded-[20px] rounded-br-[7px] bg-accent px-4 py-2.5 text-white">
                    <p className="text-[15px]">
                      {send.isPending ? pendingMessage : failedMessage}
                    </p>
                  </div>
                </div>
              )}

              {/* Clear loading indicator while waiting for assistant reply */}
              {send.isPending && (
                <div className="flex justify-start">
                  <div className="widget flex items-center gap-2.5 rounded-[20px] rounded-bl-[7px] px-4 py-3 text-sm text-text-secondary">
                    <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-accent" />
                    <span>正在思考并整理回复…</span>
                  </div>
                </div>
              )}

              {/* Error row with Retry and restore to composer option */}
              {send.isError && (
                <div className="widget widget-md flex items-center justify-between gap-3 text-sm text-red-600">
                  <div className="flex items-center gap-2">
                    <SfIcon className="h-4 w-4 shrink-0 text-red-500">
                      <circle cx="12" cy="12" r="10" />
                      <line x1="12" y1="8" x2="12" y2="12" />
                      <line x1="12" y1="16" x2="12.01" y2="16" />
                    </SfIcon>
                    <span>{getApiErrorMessage(send.error)}</span>
                  </div>
                  {failedMessage && (
                    <div className="flex shrink-0 items-center gap-3">
                      <button
                        type="button"
                        className="text-button text-xs"
                        onClick={() => {
                          setComposerText(failedMessage);
                          setFailedMessage(null);
                        }}
                      >
                        填入输入框
                      </button>
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => handleRetry(failedMessage)}
                      >
                        重试
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <Composer
        centered
        value={composerText}
        onChange={setComposerText}
        placeholder={llmReady ? "问问这条内容…" : "对话暂时不可用"}
        disabled={send.isPending || !itemId || !llmReady}
        onSend={handleSend}
      />
    </main>
  );
}
