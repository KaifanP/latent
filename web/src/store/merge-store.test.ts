import { expect, test } from "bun:test";

const memory = new Map<string, string>();
(globalThis as { localStorage?: Storage }).localStorage = {
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, value) => {
    memory.set(key, String(value));
  },
  removeItem: (key) => {
    memory.delete(key);
  },
  clear: () => memory.clear(),
  key: (index) => [...memory.keys()][index] ?? null,
  get length() {
    return memory.size;
  },
} as Storage;

const { useMergeStore } = await import("./merge-store");

test("starts empty and clears session when selection changes", () => {
  const store = globalThis.localStorage
    ? useMergeStore
    : useMergeStore;
  store.getState().clear();
  expect(store.getState().selectedItemIds).toEqual([]);
  expect(store.getState().sessionId).toBeNull();

  store.getState().toggleItem("a");
  store.getState().toggleItem("b");
  store.setState({ sessionId: "merge_1" });
  store.getState().toggleItem("c");
  expect(store.getState().selectedItemIds).toEqual(["a", "b", "c"]);
  expect(store.getState().sessionId).toBeNull();

  store.getState().pruneMissing(["a", "c"]);
  expect(store.getState().selectedItemIds).toEqual(["a", "c"]);

  store.setState({ sessionId: "merge_2" });
  store.getState().clearSelection();
  expect(store.getState().selectedItemIds).toEqual([]);
  expect(store.getState().sessionId).toBe("merge_2");
});
