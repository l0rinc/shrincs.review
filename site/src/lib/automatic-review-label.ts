import type { NodeStatus, SnapshotDesignation } from "@shrincs/checker";

type Review = Pick<SnapshotDesignation, "kind" | "verdict" | "status" | "advisory" | "proof_related" | "prover_verification">;

/** Label the automatic review itself. The record's current outcome is shown separately. */
export function automaticReviewLabel(d: Review, overturned: boolean, node: NodeStatus | null) {
  // Older snapshots can lack the explicit advisory flag. Verification ends the proof-related hold.
  if (d.status === "advisory" || d.advisory === true || (d.proof_related && !d.prover_verification)) return "advisory";
  if (d.verdict === "needs-info") return "needs-info";
  if (overturned) return "overturned";
  // For graph objects the checker returns the opposite decision if counted reviews overturn the designation.
  if (d.kind === "object" && (node === "accepted" || node === "rejected")) {
    const expected = d.verdict === "valid" ? "accepted" : "rejected";
    if (node !== expected) return "overturned";
  }
  return d.status === "provisional" ? "provisional" : "decided";
}
