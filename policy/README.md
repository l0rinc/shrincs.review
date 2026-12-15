# policy/

Versioned, machine-readable policy. Every value here is a published rule (REQ-547, REQ-603, REQ-5101).
Changing any file in this directory is a platform PR that needs maintainer approval (REQ-323, REQ-701)
and, for rules that drive derived state, triggers recomputation (REQ-312).

| File | Governs | Spec |
|---|---|---|
| [`quorum.yaml`](quorum.yaml) | Outcome rule for findings and reviewed objects | §5.11, REQ-1108, REQ-908 |
| [`severity.yaml`](severity.yaml) | Severity scale and scope rules | §3.5, REQ-323 |
| [`points.yaml`](points.yaml) | Centipoint ledger values | §9.2 |
| [`tiers.yaml`](tiers.yaml) | Tier bar and per-tier limits | §2.3 |
| [`leases.yaml`](leases.yaml) | Lease TTLs, heartbeats, extensions, grace, hoarding rules | §3.1.2, §5.6, REQ-216 |
| [`rates.yaml`](rates.yaml) | API rate limits, backoff and the published runner job quota | §6.4, REQ-602, ADR 4005 |
| [`throughput.yaml`](throughput.yaml) | Higher capacity limits assigned in [`governance/throughput.yaml`](../governance/throughput.yaml). Quorum, points and eligibility stay the same. | ADR 0020 |
| [`dispatch.yaml`](dispatch.yaml) | Next-task ordering | REQ-543, REQ-546 |
| [`orchestrator.yaml`](orchestrator.yaml) | Meta-orchestrator budget, cadence and per-run limits | §8, REQ-801, REQ-803, REQ-812 |
| [`paths.yaml`](paths.yaml) | Allowed paths per task kind | REQ-563, REQ-771 |
| [`labels.yaml`](labels.yaml) | GitHub label namespaces | §7.4 |
| [`link-types.yaml`](link-types.yaml) | Knowledge-graph link types and allowed ends | §11.3, REQ-1101, REQ-1103 |
| [`content-lint.yaml`](content-lint.yaml) | Content lint and allow-listed hosts | REQ-576, REQ-1218 |
| [`quotes.yaml`](quotes.yaml) | Quotation limits | REQ-314 |

## When a change takes effect

The Task API loads policy and governance at startup. With [content sync](../docs/adr/0031-content-sync-from-main.md)
enabled, a successful import from `main` also reloads the [policy files the API reads](../checker/src/policy.ts)
and the governance roster. A failed import leaves the previous versions in use. The API checks the expiry
of a throughput grant when it reads the limit.

A new setting needs code that reads it. See [ADR 0037](../docs/adr/0037-launch-phase-limits.md) for examples
where a published value preceded support in the API.

The orchestrator Lambda embeds [its own copy](../infra/lambdas/orchestrator/policy.ts) of
[`orchestrator.yaml`](orchestrator.yaml). Change both copies together. The
[orchestrator unit test](../infra/lambdas/test/orchestrator-units.test.ts) compares them.
The Lambda uses the new values when its updated bundle is deployed.
