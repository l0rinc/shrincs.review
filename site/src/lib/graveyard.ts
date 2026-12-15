import type { SnapshotLease } from "@shrincs/checker";

type Lease = Pick<SnapshotLease, "task" | "state" | "release_reason">;
type Finding = { state: string; targets: readonly string[] };
type Counts = { releases: number; refutations: number };

/** The snapshot supplies active leases and leases ended in the last seven days. Findings span the repository. */
export function graveyardTotals(
  leases: readonly Lease[] | undefined,
  taskTargets: ReadonlyMap<string, readonly string[]>,
  findings: readonly Finding[],
) {
  const totals = new Map<string, Counts>();
  let unassigned = 0;
  const bump = (target: string, field: keyof Counts) => {
    const counts = totals.get(target) ?? { releases: 0, refutations: 0 };
    counts[field]++;
    totals.set(target, counts);
  };
  for (const lease of leases ?? []) {
    if (lease.state !== "expired" && !(lease.state === "released" && lease.release_reason !== "submitted")) continue;
    const targets = taskTargets.get(lease.task) ?? (lease.task.startsWith("FND-") ? [lease.task] : []);
    if (!targets.length) unassigned++;
    for (const target of new Set(targets)) bump(target, "releases");
  }
  for (const finding of findings) {
    if (finding.state !== "refuted") continue;
    for (const target of new Set(finding.targets)) bump(target, "refutations");
  }
  const rows = [...totals.keys()].sort().map((target) => {
    const { releases, refutations } = totals.get(target)!;
    return { target, releases: leases === undefined ? null : releases, refutations };
  });
  return { rows, unassigned };
}
