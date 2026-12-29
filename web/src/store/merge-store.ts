import { create } from "zustand";
import { persist } from "zustand/middleware";

interface MergeState {
  selectedItemIds: string[];
  sessionId: string | null;
  toggleItem: (id: string) => void;
  setSelectedItemIds: (ids: string[]) => void;
  setSessionId: (id: string | null) => void;
  pruneMissing: (validIds: string[]) => void;
  clearSelection: () => void;
  clear: () => void;
}

export const useMergeStore = create<MergeState>()(
  persist(
    (set, get) => ({
      selectedItemIds: [],
      sessionId: null,
      toggleItem: (id) => {
        const cur = get().selectedItemIds;
        const selectedItemIds = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
        set({ selectedItemIds, sessionId: null });
      },
      setSelectedItemIds: (selectedItemIds) => set({ selectedItemIds, sessionId: null }),
      setSessionId: (sessionId) => set({ sessionId }),
      pruneMissing: (validIds) => {
        const allowed = new Set(validIds);
        const selectedItemIds = get().selectedItemIds.filter((id) => allowed.has(id));
        if (selectedItemIds.length !== get().selectedItemIds.length) {
          set({ selectedItemIds, sessionId: null });
        }
      },
      clearSelection: () => set({ selectedItemIds: [] }),
      clear: () => set({ selectedItemIds: [], sessionId: null }),
    }),
    { name: "latent-merge-v2" },
  ),
);
