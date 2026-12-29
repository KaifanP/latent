import { Link } from "react-router";
import type { Citation } from "@latent/contracts";
import { stripResidualCitationText } from "@/lib/clean-summary";
import { formatTimestampMs } from "@/lib/utils";

export { stripResidualCitationText };

function chipText(c: Citation): string {
  const customLabel =
    (c as { label?: string; chip_label?: string }).label ||
    (c as { label?: string; chip_label?: string }).chip_label;
  if (customLabel) {
    const cleaned = stripResidualCitationText(customLabel);
    if (cleaned) return cleaned;
  }
  if (c.timestamp_ms != null) return `视频 ${formatTimestampMs(c.timestamp_ms)}`;
  return "查看原文要点";
}

interface Props {
  citations: Citation[];
  variant?: "assistant" | "transcript";
}

export function CitationChips({ citations, variant = "assistant" }: Props) {
  const cls =
    variant === "transcript"
      ? "citation-chip-transcript"
      : "citation-chip-assistant";

  return (
    <>
      {citations.map((c) => (
        <Link
          key={`${c.item_id}-${c.block_id}`}
          to={`/items/${c.item_id}#block-${c.block_id}`}
          className={`${cls} cursor-pointer`}
          title={
            c.timestamp_ms != null
              ? formatTimestampMs(c.timestamp_ms)
              : c.block_id
          }
        >
          {chipText(c)}
        </Link>
      ))}
    </>
  );
}

export function renderAssistantMessage(
  content: string,
  citations?: Citation[],
) {
  const visibleContent = stripResidualCitationText(content);
  if (!citations?.length) {
    return <p className="text-[15px] leading-relaxed text-text-main">{visibleContent}</p>;
  }

  // Without labels, we can't easily inline citations by exact text match
  // For the mockup we will just append them at the end.
  return (
    <div className="text-[15px] leading-relaxed text-text-main">
      <p>{visibleContent}</p>
      <div className="mt-2 flex flex-wrap gap-1">
        <CitationChips citations={citations} variant="assistant" />
      </div>
    </div>
  );
}
