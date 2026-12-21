# Contributing to dsh-pstack

dsh-pstack ports the pstack workflows to DeepSeek Harness. This file covers what a change has to satisfy before a maintainer merges it.

## Before you start

- Read `AGENTS.md` at the repository root, then the `AGENTS.md` in the directory you are changing, if it has one. Each directory document carries that directory's rules.
- Follow the [domain guide](./docs/agents/domain.md) to find terminology and decisions relevant to your change. To revisit a decision, cite the record and explain what changed.

## Setup

Install dependencies with `vp install`. Installation syncs developer and bundled skills. CI also restores the pinned upstream pstack tree if it is missing, so a fresh checkout needs network access.

## Check your change

```sh
vp run ci
```

The pull request check runs the same `ci` script through `pnpm run ci`. Run it before you push; locally `vp run ci` runs the same script. Commits are checked by the `.vite-hooks/commit-msg` hook that `vp install` installs through `prepare`. Subjects must follow Conventional Commits. Merge, Revert, fixup!, squash! and amend! subjects pass through.

## Pull requests

- Keep one concern per pull request, with the documentation that change needs.
- Commit messages follow Conventional Commits. A breaking change uses the `type!:` form, for example `feat!: ...`.
- Documentation has several localized versions. Update every localized version of a changed document in the same pull request.
- Release notes are authored in an agent session following [the release notes guide](./docs/release-notes.md). Releases, version bumps, and tags are maintainer-only.
- Write the PR body as required by [AGENTS.md](./AGENTS.md#pull-requests).

## Review

A maintainer merges after the check passes. Be ready to explain why you chose one design over another; the domain guide explains when that rationale warrants an ADR.

## Licensing

There is no CLA. Contributions are accepted under the [MIT license](./LICENSE).

Bundled pstack and third-party skills retain their upstream licenses. Copyright notices for the third-party skills are in [NOTICE](./NOTICE). Check the applicable upstream license before copying text or code.
