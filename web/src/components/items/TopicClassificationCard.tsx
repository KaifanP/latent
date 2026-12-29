import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { getApiErrorMessage } from "@/lib/api-error-message";
import { cn } from "@/lib/utils";
import { formatTopicName } from "@/lib/utils";
import type { Item, Topic } from "@latent/contracts";

interface Props {
  item: Item;
  topics: Topic[];
  isTopicsLoading?: boolean;
  onRetryTopics?: () => void;
}

export function TopicClassificationCard({
  item,
  topics,
  isTopicsLoading,
  onRetryTopics,
}: Props) {
  const qc = useQueryClient();
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>(item.topic_ids || []);
  const [isDirty, setIsDirty] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    if (!isDirty) setSelectedTopicIds(item.topic_ids || []);
  }, [item.topic_ids, isDirty]);

  const patchMutation = useMutation({
    mutationFn: (body: Parameters<typeof api.patchItem>[1]) => api.patchItem(item.id, body),
    onSuccess: (data) => {
      setIsDirty(false);
      setIsExpanded(false);
      qc.setQueryData(["item", item.id], data.item);
      qc.invalidateQueries({ queryKey: ["item", item.id] });
      qc.invalidateQueries({ queryKey: ["topics"] });
    },
  });

  const assignedTopics = (item.topic_ids || []).map((id) => {
    const topic = topics.find((entry) => entry.id === id);
    return { id, name: formatTopicName(topic?.name || id) };
  });

  const toggleTopic = (topicId: string) => {
    setIsDirty(true);
    setSelectedTopicIds((current) =>
      current.includes(topicId)
        ? current.filter((id) => id !== topicId)
        : [...current, topicId],
    );
  };

  return (
    <section className="widget widget-lg">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-[13px] text-text-secondary">收进书架</span>
          {assignedTopics.length > 0 ? (
            assignedTopics.map((topic) => (
              <span key={topic.id} className="rounded-full bg-black/[0.045] px-2.5 py-1 text-xs text-text-main">
                {topic.name}
              </span>
            ))
          ) : (
            <span className="text-[13px] text-text-secondary">尚未归类</span>
          )}
        </div>
        <button
          type="button"
          className="text-button"
          onClick={() => setIsExpanded((expanded) => !expanded)}
          aria-expanded={isExpanded}
        >
          {isExpanded ? "收起" : "调整"}
        </button>
      </div>

      {isExpanded && (
        <div className="mt-4 rounded-[18px] bg-paper p-4 sm:p-5">
          {isTopicsLoading ? (
            <p className="caption">正在加载主题…</p>
          ) : topics.length > 0 ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {topics.map((topic) => {
                const checked = selectedTopicIds.includes(topic.id);
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => toggleTopic(topic.id)}
                    className={cn(
                      "flex h-8 min-h-8 items-center gap-2 rounded-xl border px-2.5 text-left text-[13px] transition-all",
                      checked
                        ? "border-accent/35 bg-accent/[0.05] font-medium text-text-main"
                        : "border-black/10 bg-white text-text-secondary hover:border-accent/25 hover:text-text-main",
                    )}
                    aria-pressed={checked}
                  >
                    <span className="custom-check" data-checked={checked}>
                      {checked ? "✓" : ""}
                    </span>
                    <span className="truncate">{formatTopicName(topic.name)}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <p className="caption">暂时没有可选主题。</p>
              {onRetryTopics && (
                <button type="button" className="text-button" onClick={onRetryTopics}>
                  重试
                </button>
              )}
            </div>
          )}

          {patchMutation.isError && (
            <p className="mt-3 text-xs text-text-secondary">{getApiErrorMessage(patchMutation.error)}</p>
          )}

          {isDirty && (
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                className="quiet-button"
                onClick={() => {
                  setSelectedTopicIds(item.topic_ids || []);
                  setIsDirty(false);
                }}
              >
                取消
              </button>
              <button
                type="button"
                disabled={patchMutation.isPending}
                onClick={() => patchMutation.mutate({ topic_ids: selectedTopicIds })}
                className="primary-button"
              >
                {patchMutation.isPending ? "保存中…" : "保存归类"}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
