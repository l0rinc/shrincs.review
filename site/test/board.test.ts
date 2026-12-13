// The task board's view model (site/src/lib/board.ts): the column cap, the "Show all" target and the empty stub
// (UX audit: the board was about 48,500px tall; KICKOFF19 section 5).
import { describe, expect, it } from "vitest";
import { TASK_STATES, type SnapshotTaskLive } from "@shrincs/checker";
import { COLUMN_CAP, boardColumns, boardTotals, columnCap, facetHref, facetRows, followUpTaskIndex, slotText, liveTaskRow } from "../src/lib/board.ts";

type Row = { id: string; state: (typeof TASK_STATES)[number]; kind: string; track: string; slots: number; active: number; fulfilled: number };
const row = (n: number, over: Partial<Row> = {}): Row => ({
  id: `TASK-${String(n).padStart(6, "0")}`, state: "open", kind: "area-review", track: "general", slots: 1, active: 0, fulfilled: 0, ...over,
});
const many = (count: number, over: Partial<Row> = {}) => Array.from({ length: count }, (_, i) => row(i + 1, over));

describe("liveTaskRow", () => {
  const live: SnapshotTaskLive = {
    id: "TASK-000123", state: "open", slots: 3, active: 1, fulfilled: 1,
    holders: [{ id: 1, login: "alice", lease: "LSE-000001" }],
  };
  it("lists a generated task under its actual kind and track", () => {
    const task = liveTaskRow({
      ...live, kind: "statement-check", skill_track: "formal-methods", min_tier: "T2", priority: 5, subject: "PRF-example",
    });
    expect(task).toMatchObject({ ...live, title: "PRF-example", min_tier: "T2", priority: 5, live: true });
    expect(facetRows([task], "kind", "statement-check")).toEqual([task]);
    expect(facetRows([task], "track", "formal-methods")).toEqual([task]);
    expect(facetRows([task], "track", "general")).toEqual([]);
  });
  it("matches follow-ups by their full subject ID, independently of the task state", () => {
    const subject = "LEAD-auto-FND-000001-1";
    const first = { ...live, kind: "lead-research", subject };
    const next = { ...first, id: "TASK-000124", state: "done" as const };
    const other = { ...first, id: "TASK-000125", subject: subject + "0" };
    const byLead = followUpTaskIndex([
      first, next, other, live, { ...first, subject: undefined }, { ...first, subject: "ASK-000001#question" },
      { ...first, subject: "LEAD-000001" }, { ...first, kind: "area-review" },
    ]);
    expect([...byLead.keys()]).toEqual([subject, other.subject]);
    expect(byLead.get(subject)).toEqual([first, next]);
    expect(byLead.get(other.subject)).toEqual([other]);
    expect(followUpTaskIndex([]).size).toBe(0);
  });
  it("prefers the generated finding review title over its subject ID", () => {
    const metadata = { title: "Review FND-005030 (round 1)", kind: "finding-review", min_tier: "T2" } as const;
    const task = liveTaskRow({ ...live, ...metadata, id: "TASK-900966", subject: "FND-005030", skill_track: "general" });
    expect(task).toMatchObject({ ...metadata, track: "general" });
    expect(facetRows([task], "kind", "finding-review")).toEqual([task]);
  });
  it("keeps the ID fallback without inventing a minimum tier for older snapshots", () => {
    expect(liveTaskRow(live)).toMatchObject({ ...live, title: live.id, kind: "unknown", track: "general", min_tier: "", priority: 0 });
    expect(liveTaskRow({ ...live, id: "FND-000001" })).toMatchObject({ kind: "finding-review", targets: ["FND-000001"] });
  });
});

describe("columnCap", () => {
  it("is 20 unless the build overrides it", () => {
    expect(COLUMN_CAP).toBe(20);
    expect(columnCap({})).toBe(20);
    expect(columnCap({ BOARD_COLUMN_CAP: "" })).toBe(20);
  });
  it("takes a whole number above zero from BOARD_COLUMN_CAP", () => {
    expect(columnCap({ BOARD_COLUMN_CAP: "1" })).toBe(1);
    expect(columnCap({ BOARD_COLUMN_CAP: "50" })).toBe(50);
  });
  it("ignores a value that is not a whole number above zero", () => {
    for (const bad of ["0", "-3", "2.5", "many", " "]) expect(columnCap({ BOARD_COLUMN_CAP: bad })).toBe(20);
  });
});

describe("boardColumns", () => {
  it("returns one column per task state, in protocol order, with or without tasks", () => {
    const cols = boardColumns([]);
    expect(cols.map((c) => c.state)).toEqual([...TASK_STATES]);
    for (const c of cols) expect(c).toMatchObject({ total: 0, shown: [], moreHref: null });
  });

  it("shows every task and no link when a column is at or under the cap", () => {
    const open = boardColumns(many(20)).find((c) => c.state === "open")!;
    expect(open.total).toBe(20);
    expect(open.shown).toHaveLength(20);
    expect(open.moreHref).toBeNull();
  });

  it("caps a longer column at 20 cards, in the given order, and links the state's facet page", () => {
    const rows = many(21);
    const open = boardColumns(rows).find((c) => c.state === "open")!;
    expect(open.total).toBe(21);
    expect(open.shown.map((t) => t.id)).toEqual(rows.slice(0, 20).map((t) => t.id));
    expect(open.moreHref).toBe("/board/state/open/");
  });

  it("applies the cap to each column on its own", () => {
    const cols = boardColumns([...many(600), ...many(3, { state: "full" }), ...many(25, { state: "retired" })]);
    const by = Object.fromEntries(cols.map((c) => [c.state, c]));
    expect(by.open).toMatchObject({ total: 600, moreHref: "/board/state/open/" });
    expect(by.open!.shown).toHaveLength(20);
    expect(by.full).toMatchObject({ total: 3, moreHref: null });
    expect(by.full!.shown).toHaveLength(3);
    expect(by.retired).toMatchObject({ total: 25, moreHref: "/board/state/retired/" });
    expect(by.proposed).toMatchObject({ total: 0, shown: [], moreHref: null });
    // The page can never show more than cap x states cards, whatever the number of tasks.
    expect(cols.reduce((s, c) => s + c.shown.length, 0)).toBeLessThanOrEqual(COLUMN_CAP * TASK_STATES.length);
  });

  it("keeps finished tasks (done) apart from tasks whose pull requests are still open (awaiting-outcome)", () => {
    // The API reports `done` once every slot's pull request is merged, and for a review task whose subject is decided.
    const cols = boardColumns([...many(2), ...many(30, { state: "done", slots: 3, fulfilled: 3 }), ...many(4, { state: "awaiting-outcome", fulfilled: 1 })]);
    const by = Object.fromEntries(cols.map((c) => [c.state, c]));
    expect(by.done).toMatchObject({ total: 30, moreHref: "/board/state/done/" });
    expect(by.done!.shown).toHaveLength(20);
    expect(by["awaiting-outcome"]).toMatchObject({ total: 4, moreHref: null });
    expect(by.open).toMatchObject({ total: 2 });
    expect(facetRows([...many(2), ...many(3, { state: "done" })], "state", "done")).toHaveLength(3);
  });

  it("takes another cap", () => {
    const open = boardColumns(many(2), 1).find((c) => c.state === "open")!;
    expect(open.shown.map((t) => t.id)).toEqual(["TASK-000001"]);
    expect(open.total).toBe(2);
    expect(open.moreHref).toBe("/board/state/open/");
  });
});

describe("facet pages", () => {
  it("builds the facet page address", () => {
    expect(facetHref("state", "awaiting-outcome")).toBe("/board/state/awaiting-outcome/");
    expect(facetHref("kind", "area-review")).toBe("/board/kind/area-review/");
    expect(facetHref("track", "formal-methods")).toBe("/board/track/formal-methods/");
  });
  it("lists the tasks of one kind, track or state, in the given order", () => {
    const rows = [row(1), row(2, { kind: "triage", track: "writing" }), row(3, { state: "paused" }), row(4, { kind: "triage" })];
    expect(facetRows(rows, "kind", "triage").map((t) => t.id)).toEqual(["TASK-000002", "TASK-000004"]);
    expect(facetRows(rows, "track", "writing").map((t) => t.id)).toEqual(["TASK-000002"]);
    expect(facetRows(rows, "state", "paused").map((t) => t.id)).toEqual(["TASK-000003"]);
    expect(facetRows(rows, "state", "done")).toEqual([]);
  });
});

describe("totals and slot text", () => {
  const reported = (n: number, over: Partial<Row> = {}) => ({ ...row(n, over), live: true });

  it("adds up tasks, slots, active leases and fulfilled slots", () => {
    expect(boardTotals([reported(1, { slots: 3, active: 1 }), reported(2), reported(3, { slots: 2, active: 1, fulfilled: 1 })]))
      .toBe("3 tasks · 2 of 6 slots leased · 1 fulfilled");
    expect(boardTotals([reported(1)])).toBe("1 task · 0 of 1 slot leased");
    expect(boardTotals([])).toBe("0 tasks");
  });
  it("keeps unlimited leases out of the finite slot count and includes all submissions", () => {
    expect(boardTotals([reported(1, { slots: 0, active: 3 })])).toBe("1 task · 3 leases on 1 task with no slot limit");
    expect(boardTotals([reported(1, { slots: 0 })])).toBe("1 task · 0 leases on 1 task with no slot limit");
    expect(boardTotals([reported(1, { slots: 2, active: 1, fulfilled: 1 }), reported(2, { slots: 0, active: 1, fulfilled: 2 })]))
      .toBe("2 tasks · 1 of 2 slots leased · 1 lease on 1 task with no slot limit · 3 fulfilled");
  });
  it("keeps tasks absent from the snapshot out of every lease count", () => {
    const local = { ...row(1, { slots: 3 }), live: false };
    expect(boardTotals([local])).toBe("1 task · lease data unavailable");
    expect(boardTotals([local, reported(2, { active: 1 }), reported(3, { slots: 0, active: 2 })]))
      .toBe("3 tasks · 1 of 1 slot leased · 2 leases on 1 task with no slot limit · no lease data for 1 task");
    expect(slotText(local)).toBe("3 slots · lease data unavailable");
    expect(slotText({ ...local, slots: 0 })).toBe("No slot limit · lease data unavailable");
  });
  it("writes the slots of a task with the right plural", () => {
    expect(slotText({ live: true, slots: 3, active: 1, fulfilled: 0 })).toBe("1 of 3 slots leased");
    expect(slotText({ live: true, slots: 1, active: 0, fulfilled: 0 })).toBe("0 of 1 slot leased");
    expect(slotText({ live: true, slots: 2, active: 1, fulfilled: 1 })).toBe("1 of 2 slots leased, 1 fulfilled");
  });
  it("says so when a task has no slot limit (0 in the task API)", () => {
    expect(slotText({ live: true, slots: 0, active: 3, fulfilled: 0 })).toBe("3 leased, no slot limit");
    expect(slotText({ live: true, slots: 0, active: 1, fulfilled: 2 })).toBe("1 leased, 2 fulfilled, no slot limit");
  });
});

describe("liveTaskRow: a task with no task file, known only from the API snapshot (issue 6058)", () => {
  const live = { state: "full" as const, slots: 4, active: 4, fulfilled: 0, holders: [] };
  it("takes the title, kind and minimum tier of a generated T2 review from the snapshot", () => {
    const r = liveTaskRow({ ...live, id: "TASK-900966", title: "Review FND-005030 (round 1)", kind: "finding-review", min_tier: "T2", targets: ["FND-005030"] });
    expect(r).toMatchObject({
      id: "TASK-900966", title: "Review FND-005030 (round 1)", kind: "finding-review", track: "general", min_tier: "T2",
      targets: ["FND-005030"], priority: 0, state: "full", slots: 4, active: 4, live: true,
    });
    expect(facetRows([r], "kind", "finding-review")).toHaveLength(1);
    expect(liveTaskRow({ ...live, id: "TASK-900967", title: "t", kind: "object-review", min_tier: "T1", skill_track: "engineering", priority: 50 }))
      .toMatchObject({ track: "engineering", priority: 50, targets: [], min_tier: "T1" });
  });
  it("does not claim a minimum tier when an older snapshot has none", () => {
    const r = liveTaskRow({ ...live, id: "TASK-900966" });
    expect(r).toMatchObject({ title: "TASK-900966", kind: "unknown", track: "general", min_tier: "", targets: [], priority: 0 });
  });
});
