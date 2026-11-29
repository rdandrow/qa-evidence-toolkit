# Implementation guides

The planning documents this repo is built from. Agents read them through
`.claude/project-profile.md` → **Plan**.

| Guide | What it covers |
| --- | --- |
| [`suite-handoff.md`](suite-handoff.md) | The suite: goals, decisions, current state (§5), architecture, module specs, AI policy, the phase plan with progress (§10), and the test strategy (§11). Start here. |
| [`compare-spec.md`](compare-spec.md) | The original Compare (Splitshot) product spec: features, acceptance criteria, and risks. Where it differs from the suite handoff, the handoff wins. |

Keep them current. When a phase step lands, mark it in `suite-handoff.md` §10 and
update §5 in the same pull request. Add new guides here as Markdown. **Never commit PDFs**,
here or anywhere else: they're gitignored, and CI rejects any tracked PDF.
