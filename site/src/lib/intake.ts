import type { SnapshotIntake } from "@shrincs/checker";

/** The snapshot retains intake records after rejection, withdrawal or redaction. */
export const INTAKE_NOTES = {
  intake: {
    source: "open pull request",
    heading: "Awaiting review",
    detail: "The submission passed the intake checks. Its claim is unverified.",
  },
  "intake-rejected": {
    source: "intake record",
    heading: "Rejected at intake",
    detail: "The submission no longer passes the intake checks.",
  },
  withdrawn: {
    source: "closed pull request",
    heading: "Withdrawn before merge",
    detail: "The pull request closed without a merge.",
  },
  redacted: {
    source: "intake record",
    heading: "Record redacted",
    detail: "The project has redacted this intake record.",
  },
} satisfies Record<SnapshotIntake["state"], { source: string; heading: string; detail: string }>;
