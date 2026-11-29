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
