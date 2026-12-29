import { useEffect, useRef, useState } from "react";
import type { Topic } from "@latent/contracts";
import { SfIcon } from "@/components/icons/SfIcon";
import { formatTopicName } from "@/lib/utils";

interface TopicDropdownProps {
  value: string;
  topics: Topic[];
  onChange: (topicId: string) => void;
  className?: string;
}

export function TopicDropdown({
  value,
  topics,
  onChange,
  className,
}: TopicDropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const currentTopic = topics.find((t) => t.id === value);
  const currentLabel = value === "all" ? "全部主题" : formatTopicName(currentTopic?.name || "主题");

  return (
    <div ref={containerRef} className={`relative inline-block ${className ?? ""}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="inline-flex h-8 min-h-8 items-center gap-1.5 rounded-full bg-white/70 px-3 text-[13px] font-medium text-text-main shadow-[0_0_0_0.5px_rgba(90,72,60,0.14)] transition-all hover:bg-white"
      >
        <span>{currentLabel}</span>
        <SfIcon className="h-3 w-3 text-text-secondary">
          <polyline points="6 9 12 15 18 9" />
        </SfIcon>
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute right-0 top-full z-30 mt-1.5 w-[240px] rounded-2xl border border-black/10 bg-paper p-1.5 shadow-lg backdrop-blur-md"
        >
          <button
            type="button"
            role="option"
            aria-selected={value === "all"}
            onClick={() => {
              onChange("all");
              setOpen(false);
            }}
            className={`flex h-8 min-h-8 w-full items-center justify-between rounded-xl px-3 text-left text-[13px] transition-colors ${
              value === "all"
                ? "bg-accent/[0.08] font-medium text-accent"
                : "text-text-main hover:bg-black/[0.04]"
            }`}
          >
            <span>全部主题</span>
            {value === "all" && <span className="text-xs">✓</span>}
          </button>
          {topics.map((topic) => {
            const isSelected = value === topic.id;
            return (
              <button
                key={topic.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(topic.id);
                  setOpen(false);
                }}
                className={`flex h-8 min-h-8 w-full items-center justify-between rounded-xl px-3 text-left text-[13px] transition-colors ${
                  isSelected
                    ? "bg-accent/[0.08] font-medium text-accent"
                    : "text-text-main hover:bg-black/[0.04]"
                }`}
              >
                <span className="truncate">{formatTopicName(topic.name)}</span>
                {isSelected && <span className="text-xs">✓</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
