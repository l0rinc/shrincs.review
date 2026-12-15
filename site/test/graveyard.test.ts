import { describe, expect, it } from "vitest";
import { graveyardTotals } from "../src/lib/graveyard.ts";

describe("graveyard totals", () => {
  const tasks = new Map([["TASK-1", ["a", "b", "a"]]]);
  const findings = [{ state: "refuted", targets: ["b", "b"] }, { state: "withdrawn", targets: ["c"] }];

  it("keeps refutations when the snapshot is absent and distinguishes reported zeroes", () => {
    expect(graveyardTotals(undefined, tasks, findings).rows).toEqual([{ target: "b", releases: null, refutations: 1 }]);
    expect(graveyardTotals([], tasks, findings).rows).toEqual([{ target: "b", releases: 0, refutations: 1 }]);
  });

  it("counts a release or expiry once per target and keeps unmapped leases separate", () => {
    expect(graveyardTotals([
      { task: "TASK-1", state: "released", release_reason: "blocked-knowledge" },
      { task: "TASK-1", state: "released", release_reason: "submitted" },
      { task: "TASK-1", state: "active" },
      { task: "TASK-1", state: "revoked" },
      { task: "TASK-1", state: "fulfilled" },
      { task: "TASK-1", state: "expired" },
      { task: "TASK-2", state: "expired" },
      { task: "FND-000001", state: "expired" },
    ], tasks, findings)).toEqual({
      rows: [
        { target: "FND-000001", releases: 1, refutations: 0 },
        { target: "a", releases: 2, refutations: 0 },
        { target: "b", releases: 2, refutations: 1 },
      ],
      unassigned: 1,
    });
  });
});
