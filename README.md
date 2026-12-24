<div align="center">

# NIGHT PHARMACY 24/7

**Check the prescriptions. Spot the ones who aren't human.**

A pixel-art paranoia game about the night shift at a 24-hour pharmacy.
Endless mode · daily shift · world leaderboard · 14 languages · no install. It runs in the browser.

### [▶ Play at nightpharmacy247.com](https://nightpharmacy247.com/)

![Night Pharmacy 24/7](docs/screenshot.jpg)

</div>

---

## The game

It's 00:00. You're alone behind the counter. People come to the window with prescriptions.
Most of them are people.

- **Read the prescription, give the right drug.** Wrong drug? That's a mistake.
- **Check the papers.** Expired dates, a name that doesn't match the ID card, a doctor who isn't licensed, a stamp that doesn't glow under UV, a dose above the maximum.
- **Watch the customer.** Some of them are aliens in human disguise. The security camera shows a lizard. Their ID photo is someone else. They never blink. Their smile is too wide. They talk… almost right.
- **Slam the shutter** on visitors. Shutter a real person and you'll lose a life too.

Every night adds a new rule or a new kind of visitor. After night 10 it never stops: just you, faster customers, more visitors, random night events (full moon, blackout, rush hour, fog) and a score that keeps climbing until the third light bulb goes out.

### Why it's hard to put down

- **Runs take 2–10 minutes**, and *Try again* is one key away.
- **Combo multiplier up to ×4** and speed bonuses reward flow; one slip resets it.
- **Your record is always on screen.** The HUD counts down "$120 to beat your record", and the game-over screen tells you how close you were.
- **World leaderboard with a weekly reset**, so there's always a realistic rank to chase ("$40 more to pass #11").
- **Daily shift.** Same customers for everyone that day, an emoji result card to share, and a day streak.
- **A clean night gives a life back.** Rare generous tips. Short notes from a manager who seems to know more than they say.

## Play

| Action | Mouse / touch | Keyboard |
|---|---|---|
| Pick a drug | click the box on the shelf | `1`–`0` |
| Serve | **Serve** | `S` / `Enter` |
| Refuse | **Refuse** | `R` |
| Shutter | **Shutter!** | `X` |
| Camera / UV lamp / Rulebook | tool buttons | `C` / `U` / `B` |
| Pause | `II` | `Esc` |

Languages: English, Español, Português, Français, Deutsch, Italiano, Русский, Türkçe, 中文, 日本語, 한국어, हिन्दी, Bahasa Indonesia, العربية. It picks the browser language automatically, and you can switch on the title screen.

## Development

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/
```

Dev-only URL flags: `?night=8` starts at a later night, and `?speed=10` fast-forwards the clock.

The stack is deliberately tiny: TypeScript and Vite, no runtime dependencies. Everything is drawn procedurally on a 100×75 canvas: characters are assembled from parts, so there are no image files. All sound is synthesized with WebAudio. The whole game is about 75 KB gzipped.

```
src/
  game/       rules, customer generation, judging, nights & scoring (pure logic)
  render/     pixel-art drawing: scene, people, camera, jump scare, title
  i18n/       14 locales; the compiler checks every locale has every key
  net/        world leaderboard (Supabase REST, optional)
  audio.ts    procedural sound
  main.ts     screens, input, game loop
```

### Adding a language

Copy `src/i18n/locales/en.ts` to `xx.ts`, translate, and register it in `src/i18n/index.ts`. `npm run build` fails if a key is missing.

## Deploy (GitHub Pages)

1. Push to `main`.
2. Repository **Settings → Pages → Source: GitHub Actions**.
3. The workflow in `.github/workflows/deploy.yml` builds and publishes. The game is live at <https://nightpharmacy247.com/>.
4. The custom domain is set in **Settings → Pages → Custom domain**; its DNS records point to GitHub Pages.

## World leaderboard (optional, free)

Without configuration the game shows a local leaderboard. To turn on the global one:

1. Create a free project at [supabase.com](https://supabase.com) (no card needed).
2. Open **SQL Editor → New query**, paste all of [`supabase/schema.sql`](supabase/schema.sql) and press **Run**. Running it again later is safe.
3. Copy the **Project URL**, the **publishable** key and a **secret** key (Project Settings → API Keys). The legacy **anon** and **service_role** keys work too.
4. Add repository secrets (Settings → Secrets and variables → Actions):
   - `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the publishable key): used by the game; this key is public by design;
   - `SUPABASE_SERVICE_ROLE_KEY` (the secret key): used only by the backup job. Never put it in the game or in `.env` files that get committed.

Boards: world and the player's own country, each for this week and all time. The country comes from the request's IP on the server (only the two-letter code is stored), or from the browser's time zone if the server can't tell. Nothing is asked from the player.

### Anti-cheat

The browser can't write to the table. It can only call three database functions:

- `start_run`: the server starts its own clock for the run;
- `checkpoint_run`: after each night, checks that the night lasted as long as a night lasts and that the money is physically possible;
- `submit_score`: final checks, then the score is stored.

Limits are hard physical limits derived from the rules (fastest customer flow, ×4 combo, rush hour, lucky cat, a golden tip from every customer), so no real player can exceed them, however good. Bot signals (answers faster than anyone can read, metronome-steady timing, scripted clicks, automated browsers) never delete a score: they hide it until you review it. Scores can't be edited or deleted through the API, and runs can't be submitted twice. A run that started while the server was unreachable is still kept, for review.

Review in the SQL editor:

```sql
select id, name, score, night, country, flags, created_at from scores where flagged order by score desc;
update scores set flagged = false where id = 123;   -- approve
delete from scores where id = 123;                  -- remove a cheater
```

No browser game can stop a determined cheater completely; this makes cheating slow, hard and visible.

### Backups and keep-alive

[`.github/workflows/backup.yml`](.github/workflows/backup.yml) downloads the whole table every 3 days and keeps it as an artifact for 30 days; older copies are deleted automatically. Every copy is complete, so the newest one always has every record. The request also keeps the free project from going to sleep. A score that couldn't be sent (offline, server asleep) is kept on the player's device and sent on their next visit.

## Official copy guard

The official addresses are listed in `src/config.ts` (`PLAY_URL`, `REPO_URL`, `OFFICIAL_HOSTS`). On any other host the game shows a permanent "Unofficial copy, play the original" banner and never talks to the world leaderboard, so re-uploads can't use or pollute it.

## License

**Source available, all rights reserved.** The code is public so you can read it and learn from it, but you may not re-host, redistribute, publish modified versions of, or commercially use the game without permission. Screenshots, videos and streams are welcome. See [LICENSE](LICENSE).

All drug names, doctors and patients are fictional.
