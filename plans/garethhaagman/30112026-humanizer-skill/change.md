# Install blader/humanizer agent skill

**Date:** 30 November 2026
**Author:** garethhaagman
**Type:** feature

## Description of change

Wire agents can now run the Humanizer skill to strip AI writing tells from prose.
The skill lives once under `.claude/skills/humanizer/` and is linked for Cursor.
`skills-lock.json` pins the upstream commit so installs stay reproducible.

## Implementation details

- `.claude/skills/humanizer/SKILL.md`, Humanizer v4.0.0 from `blader/humanizer` (MIT `LICENSE` alongside)
- `.agents/skills/humanizer`, symlink to the canonical `.claude/skills/humanizer` directory
- `skills-lock.json`, adds `humanizer` → `blader/humanizer@a32f244` with content hash

## Trade-offs

- **Chosen:** Manual install into `.claude/skills/` with an `.agents/skills/` symlink, matching this repo's skill-creation layout so Claude Code and Cursor share one file.
- **Rejected:** `npx skills add blader/humanizer` as the only path. The CLI clone failed in the agent sandbox (`Operation not permitted` on git hooks); the lockfile still records the upstream source and commit.
- **Rejected:** Global-only install. Project-local keeps the skill versioned with the repo.

## User input

User asked to set up the Humanizer skill after the crawl SEO work:

> "set this up also https://github.com/blader/humanizer"
