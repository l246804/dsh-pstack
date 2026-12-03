# Contributing to dsh-pstack

dsh-pstack ports the pstack workflows to DeepSeek Harness. This file covers what a change has to satisfy before a maintainer merges it.

## Before you start

- Read `AGENTS.md` at the repository root, then the `AGENTS.md` in the directory you are changing, if it has one. Each directory document carries that directory's rules.
- Follow the [domain guide](./docs/agents/domain.md) to find terminology and decisions relevant to your change. To revisit a decision, cite the record and explain what changed.
- Put throwaway files in `.tmp/`. Do not commit them.

## Setup

Install dependencies with `pnpm install`. The CI workflow pins the Node and pnpm versions, and `package.json` declares the supported Node range. The first install needs network access because it syncs the vendored skills.

## Check your change

```sh
pnpm run ci
```

The pull request check runs this command, so run it before you push.

## Pull requests

- Keep one concern per pull request, with the documentation that change needs.
- Commit messages follow Conventional Commits. A breaking change uses the `type!:` form, for example `feat!: ...`.
- Documentation has several localized versions. Update every localized version of a changed document in the same pull request.
- Release notes are authored in an agent session following [the release notes guide](./docs/release-notes.md). Releases, version bumps, and tags are maintainer-only.
- Describe how you verified the change. A test run, a reproduced failure, or a real UI screenshot counts. "Works locally" does not.

## Review

A maintainer merges after the check passes. Be ready to explain why you chose one design over another; the domain guide explains when that rationale warrants an ADR.

## Licensing

There is no CLA. Contributions are accepted under the MIT license in `LICENSE`. Bundled upstream material and vendored skills keep their own licenses, so check the source project before copying its text or code.
