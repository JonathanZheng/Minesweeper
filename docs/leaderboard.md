# Global leaderboard

Finished runs can be saved to a Supabase project so players can compare scores. The schema lives in `supabase/migrations/`, and `supabase/tests/leaderboard.sql` checks its rules.

## Who can do what

Players are anonymous Supabase auth users with a display name of 1 to 20 characters. Nobody touches the tables directly: row level security is on, there are no policies, and every table grant is revoked from `anon` and `authenticated`. The public functions are called through PostgREST (`/rest/v1/rpc/<name>`).

| Function | Who can call it | What it does |
| --- | --- | --- |
| `set_player_name(p_name)` | signed in | Creates or renames the caller's player. Names are trimmed and cannot hold control characters. |
| `submit_run(p_track, p_mode, p_difficulty, p_daily_date, p_score, p_cells, p_combo, p_perfect, p_duration, p_replay)` | signed in, name set | Saves one finished run and returns its id. |
| `leaderboard(p_difficulty, p_daily_date, p_track, p_mode, p_limit)` | anyone | Returns each player's best run on a board, best first, with `rank` and `is_me`. |
| `leaderboard_with_me(p_difficulty, p_daily_date, p_track, p_mode, p_limit)` | anyone | Returns the caller's best verified run with its full board rank plus the requested leading rows, without duplicates. |

## Boards

A board is always one board difficulty (`relaxed`, `standard` or `tricky`) plus one of these:

- **Daily:** pass `p_daily_date`. Every beat mode shares the board, like the local personal bests.
- **Track:** leave `p_daily_date` null and pass `p_track` and `p_mode` (`soft`, `medium` or `hard`).

Each player appears once per board with their highest score. `p_limit` defaults to 50 and is capped at 100.

For `leaderboard_with_me`, the limit defaults to zero for an own-rank lookup. Visitors and players without a run get only the requested leading rows. Global starts with 50 and lets players switch to 100 on a full page. A personal best outside the page appears below the table. Equal scores sort by earliest submission, then player ID.

## What `submit_run` checks

It refuses a run when:

- the caller is not signed in or has not set a name,
- the score is more than 120 per cell opened (no honest run reaches that), or combo or perfect count exceed the cells,
- the replay is missing, has no `events` array or numeric `seed`, has more than 50,000 events or is over 2 MB,
- the replay's board difficulty or track differ from the run, or for a daily run its seed is not the date written as digits (2026-12-21 is 20261221),
- the player already submitted in the last 10 seconds or 500 times in the last day.

## Replay verification

New and existing runs start as `pending`. Both boards select only `verified` rows before ranking. A pending or rejected personal best cannot displace a verified score. Submission success means the replay is queued.

Run one scheduled Node worker on a trusted host every minute, without overlapping invocations. This keeps engine work outside database transactions and isolates each replay in a child process. Each invocation checks up to 25 pending rows, oldest first. A conditional update records the verdict only while the row is pending. Database or worker startup failures leave rows queued for retry.

Enable the scheduler's no-overlap setting or use `flock -n /var/lock/minesweeper-verifier.lock npm run verify:runs` on Linux with a writable lock path. A batch of 25 timeouts can take over six minutes.

Check progress in the SQL editor with `select verification, count(*) from public.runs group by verification`. Divide the pending count by 25 and round up for the estimated minutes to clear the current backlog if a full batch completes each minute. Skipped invocations and retries increase the wait.

1. Apply all migrations in order. Expect empty boards until the worker processes the backlog.
2. On the worker host run `npm ci` and `npm run build:verifier` from the game checkout. Rebuild when game rules change. The bundle uses the same world, game and time bank as the browser with recorded audio seconds and no renderer or Web Audio context.
3. Inject `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from the host secret store into the scheduled command `npm run verify:runs`. Keep the service key out of browser builds and source control. Monitor failures and the number of pending rows.

The worker checks the track grid using the recorded timing error to infer device offset. It replays moves, hints and mode changes, requires game over and compares final mode, score, cells, best combo, perfect count and whole elapsed seconds. A timeout allows 250 ms for frame delay. Mismatches and replays exceeding the 15 second or 256 MiB heap budget are rejected. Long stalls or changes to engine rules can invalidate honest recordings. This checks consistency only. A fabricated sequence of legal inputs can still pass.

## Setup

1. Turn on anonymous sign-ins: Supabase dashboard, Authentication, Sign In / Providers, Allow anonymous sign-ins.
2. Apply the migrations in filename order. With the Supabase CLI: `supabase db push --db-url <connection string>`. Or run the file in the SQL editor.
3. Check the rules by running `supabase/tests/leaderboard.sql` against the database. It rolls itself back and prints `leaderboard checks passed`.

The game only needs the project URL and the publishable key, which are safe to ship in the browser. The secret key and database password must never reach client code.

## Browser client

Copy `.env.example` to `.env` in the project root. Fill in `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from the project settings, then restart Vite or rebuild. For hosted builds set those two variables in the build environment. Vite defines only the public URL and publishable key. Leave either blank to play locally without online scores.

The browser loads Supabase on demand. Global reads need no sign-in. Posting starts off. Enable it in Settings with a display name. On submission the library restores the anonymous session or signs in, then the client sets the name and sends track, beat mode, difficulty, daily date if applicable, score, cells, combo, perfect count, duration in seconds and the replay with its seed and every move. The game sends no email or device identifiers. Clearing browser storage can lose the anonymous identity.

The outbox keeps up to 20 pending runs in `sweep.outbox.v1`, oldest dropped first. Storage failures leave changes in memory only. With posting enabled, a page load or finished game retries pending runs in order under the current name. A sign-in failure, network error or rate limit stops the pass. Invalid runs are discarded. Turning posting off pauses retries. Replay playback never posts. An interrupted response after a successful insert can cause a duplicate submission, but only one best appears per player.

## Display name moderation

The owner must apply all migrations in filename order to hosted Supabase before deploying the client. The old database cannot return the blocked name error. The database replaces existing blocked names with Player. It rejects new matches against a short English word list after folding case and common substitutions. Spaces and punctuation other than mapped symbols separate words. This can miss variants and catch innocent substrings. Review reports manually. Rejected names leave scores queued for retry after the player changes their name.

To add a word, copy the definition of `public.blocked_player_name` into a new migration using `create or replace function`. Add a lowercase alternative separated by `|` inside the pattern. Use the whole word group for terms that occur inside ordinary names. Add blocked and allowed examples to `supabase/tests/leaderboard.sql` and run it before deploying.

In the Supabase SQL editor, find the player by name and check the score and track to distinguish duplicate names. Use the matching UUID in the owner commands below.

```sql
select p.id, p.name, p.name_locked, r.track, r.score, r.created_at
from public.players p left join public.runs r on r.player_id = p.id
where p.name = 'Reported name';

select public.moderate_player_name('00000000-0000-0000-0000-00000000000a', 'Player');
```

The replacement applies to all boards and stays in place when the game resends a saved name. Pass null in place of 'Player' to allow player edits again. The next accepted name will then replace the owner name.
