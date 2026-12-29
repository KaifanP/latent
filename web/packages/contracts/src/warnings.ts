import { ITEM_SELECT_SOFT_LIMIT } from "./types";
import type { ApiWarning } from "./types";

export function hasItemSelectSoftLimitWarning(
  warnings: ApiWarning[] | undefined,
): boolean {
  return (
    warnings?.some((w) => w.code === "ITEM_LIMIT") ?? false
  );
}

/** Consumer-facing copy — do not surface raw warning codes in UI. */
export const SOFT_LIMIT_USER_MESSAGE = `已超过建议条数 ${ITEM_SELECT_SOFT_LIMIT}，仍可继续`;
