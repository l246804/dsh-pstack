---
name: docs-drift
description: Audit living project documentation when requested directly or as part of a broader review; check accuracy, document responsibilities, redundancy, and actionable instructions, and repair authorized findings.
---

# Check project documentation drift

Audit living project documents against current evidence, then stop after a read-only report or apply approved documentation repairs. Keep implementation changes outside this skill.

## Choose the mode

- **Report:** `/docs-drift` or `/docs-drift report`. Do steps 1–5 without writing files.
- **Fix:** `/docs-drift fix`. Do the same inspection, then steps 6–7. Fix authorizes evidence-backed documentation repairs within the requested scope.

Accept optional paths or globs to add to or narrow the candidate set, plus optional exclusions. For natural-language requests or calls from another workflow, use the mode and scope established by the request and existing authorization; a bare invocation remains Report. Ask only about ambiguity that materially changes the work and cannot be resolved from context.

## 1. Discover the audit scope

Start with the requested documents and the project's existing documentation entry points, including applicable agent instructions and linked language variants. A particular filename or directory layout is not required.

Use project instructions to identify candidate documents, including required reading, procedures to follow, and documents designated for review, updates, or synchronization. Use the project's actual names, locations, and update conventions. Ordinary links may supply evidence or receive link checks without recursively adding their targets to the full scan.

Apply explicit paths, globs, narrowing, and exclusions to the candidate set. A whole-repository request broadens candidate discovery without automatically including every stored document in the audit. Read the nested agent instructions governing each candidate.

Classify every candidate using project pointers, governing instructions, and ownership and update conventions:

- **In scope:** maintained by the project or explicitly requested for review. Apply every check below; review scope alone does not grant editing rights.
- **Reference-only:** used as evidence, with maintenance assigned elsewhere and no request to audit it. Do not audit its own drift.
- **Excluded:** outside the requested scope or otherwise excluded by an explicit rule.
- **Unresolved:** the request and project evidence do not establish whether to include it. Ask before extending the scope and continue with confirmed candidates.

Determine maintenance responsibility from the request and project evidence, rather than paths, directory names, file types, or subjects. Content about an external system can still be maintained by the project. Apply the same rules to governing instructions.

Determine editability separately from audit scope. For each document in scope, identify its authoritative source, who may change it, and any required update procedure. If the inspected file is a derived copy, route repairs through its source; if that source is outside the authorized scope, report the destination. Record missing pointer targets and links used only as evidence. Complete this step when every candidate has a classification or unresolved question and the audit and repair boundaries have source-backed evidence.

## 2. Build the evidence inventory

Read every document in scope and the instructions governing it. Inventory its checkable claims about current modules, responsibilities, paths, entry points, commands, tools, configuration, dependencies, interfaces, behavior, counts, and status.

Trace those claims through current call chains, types, configuration, manifests, real directories, relevant tests, and actual artifacts. Treat paths mentioned by documentation as leads, not proof. For prescriptive guidance, identify a current caller, reachable trigger, or confirmed requirement; hypothetical risks alone do not justify adding instructions. Use existing read-only project checks when they answer a specific evidence question.

Distinguish current facts, intended requirements, and historical statements. Current implementation establishes what exists, not whether that behavior is correct. Mark a claim unverified when the repository cannot supply sufficient evidence.

Complete this step when every checkable claim in every document in scope has a source-backed disposition or an explicit evidence limitation.

## 3. Apply every check

Each check names the finding kind it reports. Apply every check to every document in scope, and give each potential finding the kind of the check that produced it. A finding with no kind is an unapplied check.

**Implementation drift.** Find stale statements or statements contradicted by current evidence about architecture, behavior, paths, commands, interfaces, configuration, dependencies, counts, and status. Report it as `Implementation drift`.

**Contradictions.** Find incompatible statements within one document or across documents. Distinguish contradictions from intentionally different levels of detail. Report it as `Contradiction`.

**Terminology and language variants.** Find one concept with conflicting names, one name denoting incompatible concepts, and definitions that diverge from actual usage. Check intentional language variants for corresponding meaning. Report a conflicting name or definition as `Terminology`, and a language pair whose meaning diverges as `Language drift`.

**Links and pointers.** Resolve repository-relative links, referenced paths, and anchors from their containing document. Check external links when feasible; classify network or access failures as unverified rather than dead. Report an unresolved link, path, or anchor as `Link`.

**Document responsibilities.** Check content against its intended audience, purpose, and maintenance boundary, using the project's actual documentation conventions. Report misplaced guidance as `Document scope`, identifying the responsible document or an unresolved ownership question. A different organization alone is not a finding.

**Redundancy.** Find semantic duplication, scattered rules, repeated guardrails, and obsolete passages. Propose consolidating rules expressing the same requirement at an identified authoritative location, with pointers where needed. Preserve intentional summaries, audience-specific views, language variants, and unique scope, exceptions, rationale, and evidence pointers. Report it as `Redundancy`.

**Implementation coupling.** Find guidance that mirrors changing headings, fields, defaults, file inventories, or script lists when a reference to the source or configuration would suffice. Check whether a particular fix has become a standing rule without evidence that its implementation choice is a lasting constraint. Long-term guidance should retain goals, constraints, and selection criteria; changeable call details belong in the maintained source or usage guide. An API name alone is not a finding: retain details needed for the document's purpose, stable contracts, and rationale that code cannot explain. Before flagging a mirrored structure, establish whether readers or tools rely on it as a documented interface, template, or discovery convention; validate such contracts against their consumers. Report unnecessary mirroring or prescriptions as `Implementation coupling`.

**Actionability.** Walk each instruction through its intended trigger, prerequisites, and consequences. Check that pointers select the right branch and steps have observable completion conditions. Find ineffective instructions, overgeneralized rules, or extra procedural layers that obstruct the stated task. Support an overgeneralization finding with a reachable case the rule misclassifies or a confirmed requirement it obstructs. Report the concrete failure or ambiguity as `Actionability`.

**Unsupported elaboration.** Find unsupported facts, assumptions, or invented elaboration accumulated during iteration. Examples include fabricated module responsibilities, command behavior, configuration defaults, design rationale, compatibility, performance conclusions, test coverage, and acceptance status. When evidence disproves a claim or establishes that a detail was invented, propose the smallest supported correction. Insufficient evidence alone makes a claim unverified, not a deletion candidate. Preserve the context of historical statements and explicit future plans. Report it as `Unsupported elaboration`.

Report style, formatting, or completeness preferences only when they substantiate one of these findings. Complete this step when every check has been applied to every document in scope and every potential finding has a location, observed statement, supporting evidence or evidence boundary, a finding kind, and a proposed action.

## 4. Resolve authority and classify findings

Use the kind of question to determine authority:

- Explicit user requirements govern requested behavior.
- Current project specifications and binding conventions govern declared constraints.
- Verifiable implementation evidence governs descriptions of current behavior.
- A document's historical context governs statements about past events.

Documentation repair is appropriate when evidence establishes the current fact and the edit only corrects its description or removes genuine redundancy or unsupported elaboration.

Classify an item as needs-user-decision or unverified and exclude it from repairs when:

- The implementation may be wrong and the documentation may state the requirement.
- A repair would change functionality, public contracts, acceptance criteria, or an established constraint.
- Requirements, specifications, tests, and implementation support incompatible answers.
- Evidence is insufficient or conflicting.
- A fix requires implementation changes, edits outside the authorized maintenance boundary, or bypassing an established update procedure.
- Existing uncommitted changes make the intended state unclear.

In Report, include these items and their evidence limits in the report and continue the read-only audit. In Fix, ask only when a concrete repair needs a decision or authorization beyond the existing scope; leave items with insufficient evidence unverified and continue authorized repairs elsewhere. Complete this step when every potential finding is classified as repairable, needs-user-decision, or unverified, and every repairable action is documentation-only.

## 5. Report

Summarize scope, ownership, exclusions, and verified documents in groups; expand findings and evidence limitations individually. Keep unresolved questions and unverified claims visible rather than counting them as clean.

Use one entry per finding:

```text
[Implementation drift | Contradiction | Terminology | Language drift | Link | Document scope | Redundancy | Implementation coupling | Actionability | Unsupported elaboration] Title
  Location: <document>:<line or section>
  Current: <statement, duplicated or coupled material, or unsupported elaboration>
  Evidence: <source and observed fact, or the evidence boundary>
  Proposal: <documentation-only correction, deletion, or consolidation>
  Disposition: repairable | needs-user-decision | unverified
```

For redundancy, name the proposed authoritative location and what each other location will retain, merge, or link to. For implementation coupling, name the source for changeable details or the lasting constraint and selection criteria the guidance should retain. For unsupported elaboration, distinguish evidence-backed correction or deletion from an unverified claim to retain. When nothing needs attention, say so and list any remaining unverified items.

Report mode ends here without writing files or creating a report artifact. Complete this step when every document in scope and potential finding has a reported outcome, and every candidate has a reported classification or unresolved question.

## 6. Approve and repair

For Fix, group the exact proposed edits by file and finding. Show exact replacement text or deletion boundaries for substantive rewrites, deletions, and consolidations, including all affected language variants. Identify edits excluded by unresolved questions.

Proceed when the user has authorized these repairs. If write authorization is missing, request approval for the concrete edit set and wait; the user may approve any subset. Preserve unrelated content and existing user changes.

Repair the authoritative source and synchronize intentional summaries and language variants where the evidence supports doing so. Regenerate or synchronize derived copies through the project's documented procedure after repairing an authorized maintained source. Preserve every unique requirement, constraint, caveat, and evidence pointer during consolidation. If a new semantic conflict appears, stop that item and request a new decision rather than expanding the approved edit.

In living documentation, replace or delete obsolete implementation descriptions. Migration and compatibility guidance should cover currently supported behavior and actions users still need. Preserve the context of historical records.

Complete this step when every approved item has been applied exactly or remains explicitly unapplied with its reason, and no unapproved file changed.

## 7. Verify and close

Re-read every changed document. Confirm that approved findings are resolved, links resolve, corresponding language views agree, consolidated content remains traceable, and no unapproved semantic change occurred. For simplifications, compare before and after to account for each unique requirement, constraint, exception, rationale, and necessary context. Judge the result by reduced maintenance burden with those meanings preserved, not a target reduction in lines or words.

Run relevant existing project checks and record their actual results. Report changed files, resolved findings, approved omissions, unresolved questions, unverified claims, and verification evidence. When no edits were approved or needed, state that no files changed.

Complete this step when every approved edit has verification evidence or a concrete remaining failure, and every check has an actual result.
