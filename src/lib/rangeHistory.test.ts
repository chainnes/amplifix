import { describe, expect, it } from "vitest";
import {
  addRangeCheckin,
  buildCheckin,
  createMemoryStore,
  deleteRangeCheckin,
  loadRangeHistory,
  RANGE_HISTORY_KEY,
  RANGE_HISTORY_LIMIT,
  saveRangeHistory,
} from "./rangeHistory.ts";

describe("range history storage", () => {
  it("saves a completed check-in with date, notes, span, and voice type", () => {
    const store = createMemoryStore();
    const entry = buildCheckin({
      lowestMidi: 48,
      highestMidi: 72,
      mode: "guided",
      at: Date.UTC(2026, 11, 6, 15, 30),
      id: "check-1",
    });
    const saved = addRangeCheckin(entry, store);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      id: "check-1",
      lowestMidi: 48,
      highestMidi: 72,
      lowestName: "C3",
      highestName: "C5",
      semitones: 24,
      octaves: 2,
      voiceType: "tenor",
      mode: "guided",
    });
    expect(loadRangeHistory(store)[0]?.at).toBe(entry.at);
    expect(store.getItem(RANGE_HISTORY_KEY)).toContain("tenor");
  });

  it("lists newest check-ins first and can delete one entry", () => {
    const store = createMemoryStore();
    addRangeCheckin(buildCheckin({ lowestMidi: 60, highestMidi: 84, mode: "sweep", at: 1000, id: "old" }), store);
    addRangeCheckin(buildCheckin({ lowestMidi: 40, highestMidi: 64, mode: "demo", at: 2000, id: "new" }), store);
    expect(loadRangeHistory(store).map((item) => item.id)).toEqual(["new", "old"]);
    const afterDelete = deleteRangeCheckin("new", store);
    expect(afterDelete.map((item) => item.id)).toEqual(["old"]);
    expect(loadRangeHistory(store)).toHaveLength(1);
  });

  it("ignores corrupt storage and drops invalid rows", () => {
    const store = createMemoryStore({ [RANGE_HISTORY_KEY]: "{not json" });
    expect(loadRangeHistory(store)).toEqual([]);
    saveRangeHistory([], store);
    store.setItem(
      RANGE_HISTORY_KEY,
      JSON.stringify([
        { id: "bad" },
        buildCheckin({ lowestMidi: 53, highestMidi: 77, mode: "guided", at: 5, id: "ok" }),
      ]),
    );
    expect(loadRangeHistory(store).map((item) => item.id)).toEqual(["ok"]);
  });

  it("caps the stored history", () => {
    const store = createMemoryStore();
    for (let index = 0; index < RANGE_HISTORY_LIMIT + 5; index += 1) {
      addRangeCheckin(
        buildCheckin({
          lowestMidi: 57,
          highestMidi: 81,
          mode: "guided",
          at: index,
          id: `row-${index}`,
        }),
        store,
      );
    }
    expect(loadRangeHistory(store)).toHaveLength(RANGE_HISTORY_LIMIT);
    expect(loadRangeHistory(store)[0]?.id).toBe(`row-${RANGE_HISTORY_LIMIT + 4}`);
  });
});
