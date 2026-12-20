# Global leaderboard

Finished runs can be saved to a Supabase project so players can compare scores. The schema lives in `supabase/migrations/`, and `supabase/tests/leaderboard.sql` checks its rules.

## Who can do what

Players are anonymous Supabase auth users with a display name of 1 to 20 characters. Nobody touches the tables directly: row level security is on, there are no policies, and every table grant is revoked from `anon` and `authenticated`. The whole public API is three functions, called through PostgREST (`/rest/v1/rpc/<name>`).

| Function | Who can call it | What it does |
| --- | --- | --- |
| `set_player_name(p_name)` | signed in | Creates or renames the caller's player. Names are trimmed and cannot hold control characters. |
| `submit_run(p_track, p_mode, p_difficulty, p_daily_date, p_score, p_cells, p_combo, p_perfect, p_duration, p_replay)` | signed in, name set | Saves one finished run and returns its id. |
| `leaderboard(p_difficulty, p_daily_date, p_track, p_mode, p_limit)` | anyone | Returns each player's best run on a board, best first, with `rank` and `is_me`. |

## Boards

A board is always one board difficulty (`relaxed`, `standard` or `tricky`) plus one of these:

- **Daily:** pass `p_daily_date`. Every beat mode shares the board, like the local personal bests.
- **Track:** leave `p_daily_date` null and pass `p_track` and `p_mode` (`soft`, `medium` or `hard`).

Each player appears once per board with their highest score. `p_limit` defaults to 50 and is capped at 100.

## What `submit_run` checks

It refuses a run when:

- the caller is not signed in or has not set a name,
- the score is more than 120 per cell opened (no honest run reaches that), or combo or perfect count exceed the cells,
- the replay is missing, has no `events` array or numeric `seed`, has more than 50,000 events or is over 2 MB,
- the replay's board difficulty or track differ from the run, or for a daily run its seed is not the date written as digits (2026-12-21 is 20261221),
- the player already submitted in the last 10 seconds or 500 times in the last day.

These checks stop impossible and abusive submissions. They do not prove a score is honest, because the client reports the score. Every run keeps its replay so scores can be verified by playing the replay back later.

## Setup

1. Turn on anonymous sign-ins: Supabase dashboard, Authentication, Sign In / Providers, Allow anonymous sign-ins.
2. Apply the migration. With the Supabase CLI: `supabase db push --db-url <connection string>`. Or run the file in the SQL editor.
3. Check the rules by running `supabase/tests/leaderboard.sql` against the database. It rolls itself back and prints `leaderboard checks passed`.

The game only needs the project URL and the publishable key, which are safe to ship in the browser. The secret key and database password must never reach client code.
