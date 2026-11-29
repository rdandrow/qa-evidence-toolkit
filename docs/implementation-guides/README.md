# Implementation guides (private)

This folder holds the private planning documents for this repo: implementation
handoffs, product specs, and similar guides. **Only this README is committed.**
Everything else here is gitignored, and CI fails if a file in this folder other
than this README is ever tracked. The repository is public.

Agents read the guides from here. `.claude/project-profile.md` → **Plan** lists
what each guide covers. In a fresh clone, a worktree, CI, or a cloud session the
guides aren't present, so ask the repo owner for them.

To add a guide, drop the file in this folder and list it in the profile's Plan
section. Don't `git add -f` it.

Never write extracted text, notes, or copies of a guide anywhere else in the repo.
Use the session's scratchpad (outside the repo), or this folder. The CI guard only
checks what's tracked after a push, so once a guide is committed, it's in history.
