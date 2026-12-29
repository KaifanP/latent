function compact(value?: string | null): string {
  return (value ?? "").replace(/\s+/g, "").trim();
}

/** True when two passages would read as the same block on the detail page. */
export function isNearDuplicateText(left?: string | null, right?: string | null): boolean {
  const a = compact(left);
  const b = compact(right);
  if (!a || !b) return false;
  if (a === b) return true;
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  if (shorter.length < 24) return false;
  return longer.includes(shorter) && shorter.length / longer.length >= 0.72;
}
