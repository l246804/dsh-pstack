---
name: docs-drift
description: Audit living project documentation on request or during a broader review. Check accuracy, ownership, redundancy and actionable instructions. Repair authorized findings.
---

# Check project documentation drift

`/docs-drift` and `/docs-drift report` run steps 1–5 read-only. `/docs-drift fix` also authorizes steps 6–7 for evidence-backed documentation repairs. Accept paths, globs and exclusions. For natural-language requests and parent workflows, use their scope and existing authorization. Ask only about material ambiguity left unresolved by context.

## 1. Establish scope and ownership

Start from the request, actual project entry points, required reading, procedures, update instructions and linked translations. Read governing instructions at each level and apply explicit inclusions and exclusions. A repository-wide request broadens discovery. Ordinary links need link checks and may supply evidence without making their targets full audit candidates.

Classify **every candidate**, including governing instructions, by project ownership and update conventions. Paths, file types and external subject matter alone do not establish ownership.

- **In scope** covers project-maintained or explicitly requested documents. Apply every check.
- **Reference-only** covers evidence maintained elsewhere unless explicitly selected for audit.
- **Excluded** covers documents outside scope or explicitly excluded.
- **Unresolved** requires clarification before extending scope. Continue confirmed work.

Record the basis for each classification, missing pointer targets and evidence-only links. Separately identify each in-scope document's authoritative source, editing authority and required update procedure. Audit scope alone grants no write authority. For a derived copy, identify the source even if it is beyond repair scope. Done when every candidate has a classification or an unresolved question, and both boundaries have source-backed evidence.

## 2. Verify claims

Read each in-scope document. Inventory its checkable claims about modules, ownership, paths, entry points, commands, tools, configuration, dependencies, contracts, behavior, counts and status. Trace them to actual callers, types, manifests, directories, tests or artifacts. A mentioned path is a lead. Run relevant read-only checks where they answer the question.

For instructions, find a current caller, reachable trigger or confirmed requirement; hypothetical risks alone do not justify them. Distinguish present behavior, intended requirements and history. Give every checkable claim supporting evidence or an explicit evidence limit.

## 3. Apply every check to every document

Use the finding kind in the first column. Report style, formatting or completeness only when it causes one of these problems.

| Kind | Check |
| --- | --- |
| Implementation drift | Compare current descriptions with verified implementation, interfaces, configuration, counts and status. |
| Contradiction | Find incompatible statements within or across documents, allowing intentional differences in detail. |
| Terminology | Compare names, concepts and actual usage in both directions. |
| Language drift | Compare corresponding meanings across maintained translations. |
| Link | Resolve relative paths, links and anchors from the referring file. Check external links when feasible. Access failures remain unverified. |
| Document scope | Identify misplaced guidance from audience, purpose and maintenance responsibility. Name the owner or the ownership question. |
| Redundancy | Locate duplicate meanings, scattered rules, repeated guardrails and obsolete passages. Name the authoritative location and what each other location should retain, merge or link to. Preserve intentional summaries, audience views, translations, scope, exceptions, reasons and evidence pointers. |
| Implementation coupling | Find copied headings, fields, defaults, inventories or scripts better looked up at source, and one-off fixes promoted to lasting rules. First check whether readers or tools rely on them as interfaces, templates or discovery conventions. Verify such contracts against consumers. Retain necessary APIs, stable constraints, selection criteria and rationale. Name the source for volatile details. |
| Actionability | Walk each instruction through its trigger, prerequisites, branch, consequences and observable completion. Show the concrete failure or ambiguity, including ineffective instructions and extra procedural layers that obstruct the task. For an overbroad rule, identify a reachable misclassification or confirmed requirement it obstructs. |
| Unsupported elaboration | Check claims such as rationale, compatibility, performance and test coverage. Propose the smallest correction when evidence disproves a claim or establishes invention. Lack of evidence warrants an unverified finding. Preserve historical context and explicit plans. |

Done when every check has run on every document, and every finding has a location, evidence, kind and proposed action.

## 4. Classify findings

User requirements govern requested behavior, binding project conventions govern constraints, implementation evidence establishes current behavior, and historical context governs past events.

Mark a documentation-only correction **repairable** when evidence settles it. Use **needs-user-decision** for conflicting requirements, possible implementation bugs, unclear uncommitted changes, changes to contracts or acceptance criteria, and repairs requiring implementation, wider ownership or a different update procedure. Use **unverified** for insufficient or conflicting evidence. Keep unresolved items out of repairs. In Fix, ask only when a concrete change needs a decision or further authority, and continue independent work.

Done when every finding is repairable, needs-user-decision or unverified, and every repair is documentation-only.

## 5. Report

Group coverage, owners, exclusions and verified documents. Give each finding and evidence limit its own entry:

```text
[Finding kind] Title
  Location: <document and line or section>
  Current: <statement or passage>
  Evidence: <source and observation or evidence limit>
  Proposal: <specific documentation change>
  Disposition: repairable | needs-user-decision | unverified
```

Account for every candidate and finding, including unresolved questions. If clean, say so and list any unverified items. Report ends here without writing files or creating a report artifact.

## 6. Apply authorized repairs

Group edits by file and finding, including translations. Show exact replacement text or deletion boundaries for substantive rewrites and consolidations. Identify withheld edits. Use existing authorization or request approval for the concrete edit set and wait. Apply only the authorized subset.

Edit the maintained source, synchronize intentional summaries and translations, and regenerate copies through the project's procedure. Preserve unrelated content and user changes. Replace or remove stale descriptions in living documents. Keep currently supported migration actions and historical context. If a new semantic conflict emerges, stop that item and request a decision. Account for each approved edit or explain why it remains unapplied.

## 7. Verify and close

Re-read every changed file. Check resolved findings, links, translation parity and the final diff against authorized scope. For consolidation, trace each unique requirement, constraint, exception, reason, evidence pointer and necessary context from old to new. Judge simplification by preserved meaning and lower maintenance cost, not by a target reduction in lines or words.

Run relevant existing checks. Report changed files, dispositions, approved omissions, unresolved questions, unverified claims and actual verification results or specific failures. State when no files changed.
