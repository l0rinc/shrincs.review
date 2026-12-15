import { describe, expect, it } from "vitest";
import { automaticReviewLabel } from "../src/lib/automatic-review-label.ts";

const finding = { kind: "finding", verdict: "valid", status: "decided" } as const;
const proof = { ...finding, proof_related: true };
const verified = { ...proof, advisory: false, prover_verification: { at: "2026-12-10T00:00:00Z" } };

describe("automatic review labels", () => {
  it("recognises an advisory status, a legacy flag and a proof awaiting verification", () => {
    expect(automaticReviewLabel({ ...finding, status: "advisory" }, false, null)).toBe("advisory");
    expect(automaticReviewLabel({ ...finding, advisory: true }, false, null)).toBe("advisory");
    expect(automaticReviewLabel(proof, false, null)).toBe("advisory");
  });

  it("shows what the automatic review can decide after verification", () => {
    expect(automaticReviewLabel(verified, false, null)).toBe("decided");
    expect(automaticReviewLabel({ ...verified, status: "provisional" }, false, null)).toBe("provisional");
    expect(automaticReviewLabel({ ...verified, status: "confirmed" }, false, null)).toBe("decided");
    expect(automaticReviewLabel(verified, true, null)).toBe("overturned");
  });

  it("a request for information sets no outcome", () => {
    expect(automaticReviewLabel({ ...finding, verdict: "needs-info" }, false, null)).toBe("needs-info");
    expect(automaticReviewLabel({ ...verified, verdict: "needs-info" }, false, null)).toBe("needs-info");
    expect(automaticReviewLabel({ ...proof, verdict: "needs-info" }, false, null)).toBe("advisory");
  });

  it("compares a graph designation only with a decided node status", () => {
    const node = { ...verified, kind: "object" } as const;
    expect(automaticReviewLabel(node, false, "rejected")).toBe("overturned");
    expect(automaticReviewLabel(node, false, "accepted")).toBe("decided");
    expect(automaticReviewLabel(node, false, "deprecated")).toBe("decided");
    expect(automaticReviewLabel({ ...node, verdict: "invalid" }, false, "accepted")).toBe("overturned");
    expect(automaticReviewLabel({ ...node, verdict: "needs-info" }, false, "accepted")).toBe("needs-info");
  });
});
