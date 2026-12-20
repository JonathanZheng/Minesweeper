# Working in Infinite Minesweeper

Shared project instructions for every agent in this repo. Also read a root level CLAUDE.md if one exists. The owner keeps personal preferences and working notes in local, git ignored files that you may not have.

## What this is
An infinite Minesweeper web game with music. Every move is graded against the beat, a safe move is always provable nearby, and the board never ends. Stack: TypeScript, Vite, Vitest, PixiJS 8, Web Audio. Web first, desktop and Android later.

## Commands (macOS, use python3 for scripts)
- `npm run dev` starts the game. Lab pages: `labs/audio-lab.html`, `labs/render-lab.html`, `labs/input-lab.html`, `labs/feel-lab.html`, `labs/perf-lab.html`.
- `npm run typecheck`, `npm test` (about 10 s), `npm run build`.
- `npm run test:stress` runs the full 200 seed engine stress run. Run it before touching src/engine.

## Layout and ownership
- `src/contracts/` is the only coupling between modules. Read `docs/CONTRACTS.md` first. Change a contract only with an additive, explained change in the PR.
- `src/engine` world and solver, `src/audio` clock, music and effects, `src/render` PixiJS board, `src/input` keyboard and pointer, `src/game` rules and scoring, `src/ui` tokens, base stylesheet and labels, `labs/` test pages, `public/fonts` local webfonts and licences, `design/` approved design and screenshots, `design/prototypes/` static prototypes.
- Each area has a doc in `docs/`. Update the doc in the same PR as the behaviour.
- Own your folder. Touch another area only through its contract.

## Rules that must not break
- The audio clock (`AudioContext.currentTime`) is the only time source. Input is stamped on it when the DOM event fires.
- The engine guarantees a provably safe move within Chebyshev distance 12 after a reveal or chord, never changes player flags, and never throws from reveal, chord or toggleFlag.
- The renderer owns `world.drainDirty()`. Nobody else calls it.
- Cells show digits only. No dots under numbers. Colours come from `src/ui/tokens.ts`, never hard coded.
- Keyboard play must be as capable as mouse play.
- Respect `prefers-reduced-motion`.

## Writing and commits
- Conventional commit subjects: feat:, fix:, chore:, docs:, test:, refactor:. No co-author lines.
- No em dashes or en dashes anywhere. No week or timeline references. No cryptic labels.
- Branch names use a type prefix, for example `feat/renderer` or `chore/trim-seeds`.

## Pull requests
- Open the PR ready for review against `main`, never as a draft unless asked.
- The body has `Closes #n` for each issue it completes, and `Refs #n` for partial work. Never remove those lines when editing the body later.
- The body has a `## Tasks` checklist copied from the issues' acceptance items. Tick only what is done. Add a one line note to anything unticked.
- Include screenshots for anything visual, and open them yourself before reporting.
- State what was verified (typecheck, tests, build) and what was not.

## PR code reviews
- Comprehensive: correctness, edge cases, tests, performance, accessibility, docs and the contract rules above.
- Include inline comments pinned to file and line, plus permalinks to code at the reviewed commit, and a short verdict.
- Run the code in the worktree. Do not review from the description.
- Post the review before merging, and check that the PR head has no commit newer than the one reviewed.
- Requested changes go back to the author, who fixes them on the same branch. Re-review the new commits before merging.

## Orchestration
- Claude plans, specs, reviews and merges.
- Astra (Codex) is the default worker and writes the code in its own worktree. Use low effort for new workers.
- OpenCode with deepseek/deepseek-flash is only for easy tasks.
- GitHub Copilot coding agent is unavailable on the Free plan.
- Create the worktree with `orca worktree create --branch <type>/<name>` and start the worker inside it.
- Run `npm ci` in a new worktree before starting work.
- After the PR merges, remove the worktree and keep the branch.
