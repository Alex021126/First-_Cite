# First-_Cite

A small personal website project with a homepage, profile page, and a canvas mini-game.

## Structure

- `index.html`: homepage entry
- `personal.html`: profile page entry
- `assets/css/`: shared and page-level styles
- `assets/js/`: page scripts
- `assets/images/`: site image assets
- `assets/icons/`: favicon and UI icons
- `pages/games/pulse-runner/`: mini-game files

## Profile PDF

The **Download PDF** link serves a two-page US Letter resume directly from GitHub Pages. The file and the **Print** button both use the print rules in `assets/css/personal.css`.

After editing `personal.html` or the print rules, run `python3 scripts/export_profile.py` with `lxml`, `pypdf` and Chrome or Chromium installed. Set `CHROME_BIN` if the browser is outside the default paths. The script checks the page count and text before replacing the PDF. Review both pages and commit `assets/docs/Zuo-Rongxin-CV.pdf` with the profile. Update the cache version in `service-worker.js` so returning visitors get the new file.

## Thunder Wing scores

Open the trophy button or press `L`. A flight is paused while browsing the leaderboard. My runs keeps the latest 10 nonzero results on this device, independently of the existing personal best. Choosing Post score after a flight shares that result. Old personal bests lack run metadata and stay local.

The board shows one best result per anonymous player for today, this week (starting Monday), or all time. UTC submission time determines eligibility. Names are not unique. Clearing browser data or switching devices creates a different identity. The public list can be read without signing in. Sign-in starts on the first post. If a request fails, retry the same run from My runs.

### Backend

The configured Supabase project already has the schema. For a new project, enable anonymous sign-ins and run `supabase/migrations/20261226000100_thunder_leaderboard.sql` once. Keep `thunder_private` out of exposed schemas. Set the project URL and publishable key in `pages/games/pulse-runner/leaderboard.js`. Never put an admin key or database password in the repository. The browser client is the MIT-licensed UMD build of `@supabase/supabase-js` 2.121.0.

The submission RPC checks the player identity, elapsed time, wave, and a score ceiling. Submissions are rate-limited per player and retries use the same run ID. Scores still originate in the browser. This is a casual leaderboard without server-side replay verification. Monitor anonymous signups and enable bot protection with a compatible challenge in the client if needed.
