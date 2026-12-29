import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { api } from "@/api/client";
import { Composer } from "@/components/ui/Composer";
import { SfIcon } from "@/components/icons/SfIcon";
import {
  ITEM_SELECT_SOFT_LIMIT,
  SOFT_LIMIT_USER_MESSAGE,
  hasItemSelectSoftLimitWarning,
} from "@latent/contracts";
import { resolveMediaUrl } from "@/lib/media-url";
import { LLM_UNAVAILABLE_COPY, useCapabilities } from "@/lib/use-capabilities";
import { useMergeStore } from "@/store/merge-store";

function mergeFailureCopy(action: "generate" | "revise") {
  return action === "generate"
    ? "整理草案暂时没有生成。请重试，或回书架换两条更完整的内容。"
    : "这次修改尚未完成。请稍后重试。";
}

export function MergePage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const capabilities = useCapabilities();
  const llmReady = capabilities.data?.llm === true;
  const { selectedItemIds, sessionId, setSessionId, clearSelection } = useMergeStore();
  const [reviseText, setReviseText] = useState("");
  const [failedRevise, setFailedRevise] = useState<string | null>(null);

  const sessionQuery = useQuery({
    queryKey: ["merge", sessionId],
    queryFn: () => api.getMergeSession(sessionId!),
    enabled: Boolean(sessionId),
  });

  const session = sessionQuery.data?.session;
  const targetItemIds = selectedItemIds.length > 0 ? selectedItemIds : (session?.item_ids ?? []);

  const itemsQuery = useQuery({
    queryKey: ["merge-items", targetItemIds.join(",")],
    queryFn: async () => {
      const listed = await api.listItems();
      const wanted = new Set(targetItemIds);
      return listed.items.filter((item) => wanted.has(item.id));
    },
    enabled: targetItemIds.length > 0,
  });

  const createSession = useMutation({
    mutationFn: () => api.createMergeSession(selectedItemIds),
    onSuccess: (data) => {
      setSessionId(data.session.id);
      clearSelection();
      qc.setQueryData(["merge", data.session.id], data);
    },
  });

  const revise = useMutation({
    mutationFn: (content: string) => api.reviseMergeSession(sessionId!, content),
    onSuccess: (data) => {
      setFailedRevise(null);
      setReviseText("");
      qc.setQueryData(["merge", sessionId], data);
    },
    onError: (_error, content) => {
      setFailedRevise(content);
      setReviseText(content);
    },
  });

  const showSoftLimit =
    targetItemIds.length > ITEM_SELECT_SOFT_LIMIT ||
    hasItemSelectSoftLimitWarning(session?.warnings);
  const showEmpty = targetItemIds.length === 0 && !sessionId;
  const canGenerate = selectedItemIds.length >= 2;
  const itemsById = new Map((itemsQuery.data ?? []).map((item) => [item.id, item]));

  return (
    <main className="relative flex min-h-0 flex-1 flex-col">
      <header className="blur-nav sticky top-0 z-10">
        <div className="flex w-full max-w-4xl items-center px-5 py-4 sm:px-8">
        <button
          type="button"
          onClick={() => navigate("/topics")}
          className="quiet-button -ml-2 mr-2"
          aria-label="回到书架"
        >
          <SfIcon className="h-5 w-5">
            <polyline points="15 18 9 12 15 6" />
          </SfIcon>
          <span className="ml-1">书架</span>
        </button>
        <div>
          <h2 className="title text-[15px] font-semibold">工作台</h2>
          <p className="caption">把几条内容放在一起，织成新的线索</p>
        </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-5 py-6 pb-36 sm:px-8">
        <div className="w-full max-w-4xl">
          {showEmpty ? (
            <div className="widget widget-lg py-14 text-center">
              <h1 className="title text-[34px] font-semibold">先放两条内容到工作台</h1>
              <p className="caption mx-auto mt-3 max-w-md">
                从书架挑选想一起整理的内容；它们不会被改动，只会成为这次草稿的材料。
              </p>
              <Link to="/topics" className="primary-button mt-6">
                去书架选择
              </Link>
            </div>
          ) : (
            <>
              {itemsQuery.isError && (
                <div className="mb-5 flex items-center gap-2 text-sm text-text-secondary">
                  <SfIcon className="h-4 w-4 text-accent">
                    <circle cx="12" cy="12" r="9" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </SfIcon>
                  <span>暂时无法加载工作台里的内容。</span>
                  <button type="button" className="text-button" onClick={() => itemsQuery.refetch()}>
                    重试
                  </button>
                </div>
              )}

              {itemsQuery.isLoading && targetItemIds.length > 0 && !itemsQuery.data && (
                <p className="caption py-2">加载中…</p>
              )}

              <section className="mb-4">
                <div className="mb-3 flex items-end justify-between px-1">
                  <h1 className="text-[13px] font-semibold text-text-secondary">这次整理的内容</h1>
                  <span className="caption">{targetItemIds.length} 条</span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {targetItemIds.map((id) => {
                    const item = itemsById.get(id);
                    const cover = resolveMediaUrl(item?.media?.[0]?.url);
                    return (
                      <div key={id} className="widget widget-md flex min-w-0 items-center gap-3">
                        {cover ? (
                          <img src={cover} alt="" className="h-14 w-14 shrink-0 rounded-[14px] object-cover" />
                        ) : (
                          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[14px] bg-paper text-text-secondary">
                            <SfIcon className="h-5 w-5">
                              <rect x="3" y="3" width="18" height="18" rx="2" />
                              <circle cx="8.5" cy="8.5" r="1.5" />
                              <polyline points="21 15 16 10 5 21" />
                            </SfIcon>
                          </div>
                        )}
                        <p className="line-clamp-2 text-[15px] font-semibold leading-snug">
                          {item
                            ? item.status === "failed"
                              ? "未能读取这篇内容"
                              : item.title || item.id
                            : "正在读取这条材料"}
                        </p>
                      </div>
                    );
                  })}
                </div>
                {targetItemIds.length < 2 && (
                  <p className="caption mt-3 px-1">
                    再选一条即可生成。
                    <Link to="/topics" className="ml-2 text-button">回书架继续选择</Link>
                  </p>
                )}
              </section>

              {showSoftLimit && (
                <div className="mb-7 inline-flex items-center gap-1.5 text-[13px] text-text-secondary">
                  <SfIcon className="h-4 w-4 text-accent">
                    <circle cx="12" cy="12" r="9" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </SfIcon>
                  {SOFT_LIMIT_USER_MESSAGE}
                </div>
              )}

              {!sessionId && (
                <section className="widget widget-lg mt-3">
                  <h2 className="text-[17px] font-medium">准备好后，生成整理草稿</h2>
                  <p className="caption mt-2">
                    拾映先生成带来源的材料摘要，供你对照阅读。初稿按规则整理；对话可用时，可以继续请它分析共同点和差异。
                  </p>
                  <button
                    type="button"
                    disabled={createSession.isPending || !canGenerate}
                    onClick={() => createSession.mutate()}
                    className="primary-button mt-5"
                  >
                    {createSession.isPending ? "正在整理…" : "生成整理草稿"}
                  </button>
                  {!canGenerate && (
                    <p className="caption mt-3">生成按钮先停着，还差一条内容。</p>
                  )}
                  {createSession.isError && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-text-secondary">
                      <span>{mergeFailureCopy("generate")}</span>
                      <button type="button" className="text-button" onClick={() => createSession.mutate()}>
                        重试
                      </button>
                      <Link to="/topics" className="text-button">
                        回书架调整
                      </Link>
                    </div>
                  )}
                </section>
              )}

              {sessionQuery.isLoading && <p className="caption">加载中…</p>}
              {sessionQuery.isError && (
                <div className="mt-4 flex items-center gap-2 text-sm text-text-secondary">
                  <span>整理草稿暂时无法打开。</span>
                  <button type="button" className="text-button" onClick={() => sessionQuery.refetch()}>
                    重试
                  </button>
                </div>
              )}

              {session?.draft && (
                <section className="widget widget-lg mt-3">
                  <h1 className="title mb-8 text-2xl font-semibold">{session.draft.title}</h1>
                  {session.draft.sections?.length ? (
                    <div className="space-y-8">
                      {session.draft.sections.map((section) => (
                        <section key={`${section.kind}-${section.heading}`}>
                          <h2 className="title mb-2 text-lg font-semibold text-accent">{section.heading}</h2>
                          <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-text-main">{section.body}</p>
                        </section>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-10">
                      <p className="caption">这是早前保存的行程草稿。重新生成后会改成通用整理。</p>
                      {(session.draft.days ?? []).map((day) => (
                        <section key={day.title}>
                          <h2 className="title mb-4 text-lg font-semibold text-accent">{day.title}</h2>
                          <div className="space-y-5 text-[15px] leading-relaxed text-text-main">
                            {day.entries.map((entry, index) => (
                              <div key={`${day.title}-${index}-${entry.title}`}>
                                <h3 className="font-medium">{entry.title}</h3>
                                <p className="mt-1 text-text-secondary">{entry.description}</p>
                              </div>
                            ))}
                          </div>
                        </section>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {sessionId && !llmReady && (
                <p className="caption mt-4">{capabilities.isLoading ? "正在确认修改是否可用…" : LLM_UNAVAILABLE_COPY}</p>
              )}

              {revise.isError && (
                <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-text-secondary">
                  <span>{mergeFailureCopy("revise")}</span>
                  {failedRevise && (
                    <>
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => setReviseText(failedRevise)}
                      >
                        填回输入框
                      </button>
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => revise.mutate(failedRevise)}
                      >
                        重试
                      </button>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {Boolean(sessionId && session) && (
        <Composer
          className="px-5 sm:px-8"
          placeholder={llmReady ? "继续整理这份草稿…" : "继续修改暂时不可用"}
          maxWidthClass="max-w-4xl"
          disabled={revise.isPending || !llmReady}
          clearOnSend={false}
          value={reviseText}
          onChange={setReviseText}
          onSend={(content) => {
            if (!llmReady) return;
            setFailedRevise(null);
            revise.mutate(content);
          }}
        />
      )}
    </main>
  );
}
