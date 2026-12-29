/** Strip internal English seed phrases (e.g. no full video stored…) from consumer summary copy. */
export function cleanSummaryText(summary?: string): string {
  if (!summary) return "";
  return summary
    .replace(/\s*[\(\[][^)\]"]*no full video[^)\]"]*[\)\]](\.{2,3}|…)?/gi, "")
    .replace(/\s*no full video(\s+(stored|saved|available))?(\.{1,3}|…)?/gi, "")
    .replace(/\s*([—–-]|:)\s*$/g, "")
    .trim();
}

/** Strip residual 「（引用区块）」 or similar citation markers from assistant copy and citation labels. */
export function stripResidualCitationText(text: string): string {
  return text
    .replace(/\s*[（(\[]\s*引用区块\s*[)\]）]?\s*/g, " ")
    .replace(/\s*引用区块\s*/g, " ")
    .replace(/[ ]{2,}/g, " ")
    .trim();
}
