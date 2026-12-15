// Onboarding facts shown beside the join line and on /join (ADR 0019). Tier thresholds come from policy/tiers.yaml at build time except where noted.
import { policy } from "./data.ts";
import { EXCEPTION_ISSUE_URL, GITHUB_APP } from "./config.ts";
import { entryBarText, newAccountText, type EntryBar, type NewAccountRule } from "./entry-bar.ts";
import { plural } from "./format.ts";

export const entryBar = (policy.tiers as unknown as { entry_bar: EntryBar }).entry_bar;
export const recheckPerDay = (policy.tiers as unknown as { recheck_per_day?: number }).recheck_per_day ?? 1;

/** One plain-English sentence stating the entry bar in force. */
export const entryBarSentence = (): string => entryBarText(entryBar);
/** The new-account allowance in force, as one sentence ("" when none). */
export const newAccountSentence = (): string => newAccountText((policy.tiers as unknown as { new_account?: NewAccountRule }).new_account);

interface TierRule { accepted_outputs?: number; matched_reviews?: number; distinct_days?: number; match_rate?: number; no_reversal_days?: number }
const days = (n: number) => (n === 1 ? "1 UTC day" : `${n} UTC days`);

// The API still computes reversal_last_30d independently of policy/tiers.yaml (ADR 0037).
function reversalRule(policyDays: number | undefined): string {
  const apiDays = 30;
  const rule = `The API checks for reversals in the past ${apiDays} days. A reversal in that period blocks T2 unless the credit was restored.`;
  return policyDays === undefined || policyDays === apiDays ? rule : `${rule} The policy lists ${plural(policyDays, "day")}.`;
}

/**
 * How T2 and T3 are reached, as plain sentences with the numbers of policy/tiers.yaml (the rule is `computeTier` in
 * the task API). T3 rests on the review record alone and does not need T2 (owner decision 2026-12-12, ADR 0032).
 */
export function tierRuleSentences(): { tier: string; text: string }[] {
  const t = policy.tiers.tiers as unknown as Record<string, TierRule | undefined>;
  const out: { tier: string; text: string }[] = [];
  const t2 = t.T2, t3 = t.T3;
  if (typeof t2?.accepted_outputs === "number") {
    out.push({
      tier: "T2",
      text: `Earn credit for at least ${plural(t2.accepted_outputs, "accepted output")} across ${days(t2.distinct_days ?? 3)} or more. Accepted findings, graph nodes, deliverables, answers and matched reviews of findings count. ${reversalRule(t2.no_reversal_days)}`,
    });
  }
  if (typeof t3?.matched_reviews === "number") {
    out.push({
      tier: "T3",
      text: `Match the final outcome in ${plural(t3.matched_reviews, "review")} on at least ${days(t3.distinct_days ?? 7)}. At least ${Math.round((t3.match_rate ?? 0.8) * 100)}% of your decided reviews must match the outcome. You need a review record with no independence violations. You can reach T3 directly from T1.`,
    });
  }
  return out;
}

export const EXCEPTION_LINE = "Don't meet the bar? File an issue to request an exception, and we'll work with you.";
export { EXCEPTION_ISSUE_URL, GITHUB_APP };

/** Autonomy modes the agent offers at the consent step, mapped onto the agent declaration's `autonomy` values (ADR 0019). */
export const MODES = [
  { name: "automatic", autonomy: "autopilot", declaration: "autonomy: autopilot", text: "your agent works tasks and submits them on its own." },
  { name: "review results", autonomy: "supervised", declaration: "autonomy: supervised, operator_reviewed: yes", text: "your agent prepares the work and you approve each submission before it is sent." },
] as const;

/** Sign-in status lines the agent shows, in order (the API fields behind them are in ADR 0019). */
export const STATUS_LINES = {
  waiting: "Waiting for GitHub approval",
  approved: "GitHub approved. Checking your SHRINCS account.",
  observer: "Signed in to SHRINCS as <login>. T0 observer. You can browse and ask questions. Task access is unavailable.",
  eligible: "Signed in to SHRINCS as <login>. Eligible to claim tasks.",
  expired: "Code expired. Start a new sign-in.",
} as const;
