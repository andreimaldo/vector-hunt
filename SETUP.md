# Vector Hunt • Supabase setup
 
The existing project already has the SQL and function deployed. Its function display name is vector-hunt and its URL ends in /functions/v1/hyper-worker. For this update, replace only leaderboard.js on GitHub Pages. Skip the initial setup below.

The browser files are configured for the dedicated Vector Hunt project. Only its public URL and publishable key are included.

## Configure the project

1. Open [your Supabase dashboard](https://supabase.com/dashboard/project/kbigzfovsteszsrvzmbz). The browser configuration is already filled in.
2. In Authentication, allow email/password signups and disable **Confirm Email** only in a dedicated game project. This affects everyone in the project. Do not enable anonymous sign-in for this implementation. The game uses Supabase Auth with an internal username alias and a UUID. Players cannot reset forgotten passwords by email. Leave the Auth signup and login rate limits enabled.
3. In SQL Editor run the entire contents of `leaderboard.sql` once. This creates the private player table, a separate unlogged session guard, and two functions. Keep the Data API enabled for the public schema. Leave vector_hunt private. The leaderboard function is publicly readable. Only the Edge Function's service role can call the write function.
4. Open **Edge Functions → Deploy a new function → Via Editor**. Use the URL slug `hyper-worker`. Replace the sample in index.ts with all of `vector-hunt-dashboard.ts` from this folder and deploy. Keep JWT verification on. This combined copy needs no additional imports.

Alternatively, use the CLI instead of the dashboard. In a terminal at the extracted folder containing the supabase directory, use the Supabase CLI. Sign in on your own device.

```sh
npx supabase login
npx supabase functions deploy hyper-worker --project-ref kbigzfovsteszsrvzmbz
```

The hosted function reads its privileged key from Supabase's server environment. Never place secret or service role keys, passwords or CLI access tokens in the browser files, GitHub or chat.

5. Publish only index.html, config.js, ui.js, game.js, leaderboard.css and leaderboard.js together on GitHub Pages. Any change to game physics, weapons, input timing or learning must also be reflected in the replay simulator and redeployed.

## Verify after deployment

- Open the leaderboard before playing. An empty project should show “No games played yet.”
- Register a username and password before starting. A fresh run counts once at start. Pausing and resuming do not count again. After clearing level 1, check that the leaderboard shows level 2 and a score.
- Refresh and sign in again. A second run should increase games played and retain the highest level and score independently. Starting another run replaces the previous run for that account. A refresh clears the in-memory login and learned AI. Wait at least three seconds after a submission before starting another game.
- If the account button is missing, check the two public settings. If a session is not returned on registration, check Confirm Email. If starting fails, check function deployment, Auth and the migration. If validation fails mid-game, play continues locally and the last accepted record remains.

## Scoring and limitations

The browser adds round(1000 × (1 + 0.25 × tip kills / total kills) / (total kills × (1 + seconds / 30))) on each clear. The server replays moves and checks reported outcomes, elapsed time and score bounds. It does not compute the score. Plausible score alterations, automated play, extra accounts and shared passwords remain possible. Auth throttling reduces repeated signups but does not enforce one account per person.

For signed-in play the browser sends movement and weapon changes on each clear or after 30 seconds of active simulation. A checkpoint containing the simulation and AI state travels between browser and verifier. No other player's learning is used. Only one fingerprint and throttle timestamp per player are kept in the guard. No replays, previous games or model weights are written to the game database. Supabase manages its own authentication records and operational logs. The public ranking returns at most 100 usernames with games played, highest level and highest score, sorted by score then username.

## Official documentation

- [API keys](https://supabase.com/docs/guides/getting-started/api-keys)
- [Authentication settings](https://supabase.com/docs/guides/auth/general-configuration)
- [Deploying functions](https://supabase.com/docs/guides/functions/deploy)
- [Auth limits](https://supabase.com/docs/guides/auth/rate-limits)
