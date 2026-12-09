---
name: docs-drift
description: Audit living project documentation on request or during a broader review. Check accuracy, ownership, redundancy and actionable instructions. Repair authorized findings.
---

# Check project documentation drift

`/docs-drift` and `/docs-drift report` audit read-only. `/docs-drift fix` also authorizes evidence-backed documentation repairs within scope. Accept paths, globs and exclusions. Natural-language requests and parent workflows supply their own scope and authorization.

## 1. Establish scope and sources

Discover documents from the request, project entry points, governing instructions, procedures and maintained translations. A repository-wide request includes project-maintained documentation across the repository. Determine ownership from maintenance conventions, not paths or subject matter alone. Use externally maintained material as reference unless explicitly selected for audit. Check ordinary links without recursively auditing their targets.

Identify the maintained source and update procedure for derived copies. Resolve material scope or ownership ambiguity before expanding the audit; continue confirmed work.

## 2. Check against evidence

Read every in-scope document and verify its checkable claims against actual callers, types, manifests, configuration, tests or artifacts. A mentioned path is a lead, not proof. Run relevant read-only checks and identify claims that remain unverified.

Apply the checks relevant to each document:

- **Accuracy and consistency:** compare descriptions of modules, responsibilities, interfaces, commands, dependencies, counts and status with implementation evidence. Check contradictions within and across documents, terminology against actual usage, and meaning across maintained translations. Allow intentional differences in detail.
- **Links:** resolve paths and anchors from the referring file, including missing required-reading targets. Check external links when feasible; access failures remain unverified.
- **Ownership and redundancy:** find misplaced guidance, duplicate meanings and scattered rules. Identify the authoritative location and what each other location should retain or link to. Preserve intentional summaries and audience-specific views.
- **Implementation coupling:** identify volatile details better looked up at source and one-off fixes promoted to lasting rules. Before removing copied fields, templates or inventories, check whether readers or tools rely on them as interfaces or discovery conventions. Preserve those contracts and point to sources for volatile details.
- **Actionability:** walk instructions through their trigger, prerequisites, branches and observable completion. Show the concrete failure or ambiguity in ineffective or excessive procedures. An overbroad rule needs a reachable misclassification or a confirmed requirement it obstructs; hypothetical risks alone do not justify new instructions.
- **Unsupported claims:** verify rationale, compatibility, performance and coverage claims. Evidence of error or invention warrants correction; missing evidence warrants an unverified finding. Preserve explicit plans and historical context.

Report style or formatting only when it causes one of these problems.

## 3. Decide what can be repaired

User requirements establish requested behavior, project conventions establish constraints, implementation evidence establishes current behavior, and historical claims need evidence from their time. A mismatch between code and documentation may be an implementation bug; establish which side is wrong before proposing a documentation repair.

Distinguish evidence-backed, documentation-only repairs from unresolved decisions and unverified claims. Conflicting requirements, contract or acceptance changes, unclear user edits, and fixes requiring implementation or wider authority need a decision. Continue independent repairs and ask only about the concrete unresolved item.

For each finding, give its location, evidence or evidence limit, proposed action and disposition. Summarize coverage and material exclusions. In Report, return the findings here without writing files or a report artifact; say when no issues were found and identify unverified claims.

## 4. Repair the maintained source

Apply documentation-only repairs covered by existing authorization. If further approval is needed, present the exact replacement or deletion for that subset and wait. Keep unresolved items out of repairs.

Edit the maintained source, synchronize intentional summaries and translations, and regenerate copies through the project's procedure. Replace or remove stale descriptions while preserving supported migration instructions, historical context and unrelated user changes.

When consolidating, preserve each unique requirement, constraint, exception, reason, evidence pointer and necessary context. Judge simplification by preserved meaning and lower maintenance cost.

## 5. Verify and report

Re-read changed documents and review the diff for resolved findings, preserved meaning and authorized scope. Check links and translation parity, and run relevant existing checks.

Report repairs, remaining decisions or unverified claims, and actual validation results. State when no files changed.
