# Sort It Right / Asing Betul

Bilingual (EN / BM) mobile web game that trains staff to put workplace waste in the correct bin of the five-bin system.
Built from *Sort It Right: Waste Segregation Mobile Game, Design & Build Spec*. **Phase 1 (playable MVP)** and **Phase 2 (levels and leaderboard)** are done.

> **Content status: DRAFT.** The "why" texts, Ask SHE hints and all BM translations in `src/data/items.json` were written for the spec and must be reviewed by SHE before launch (spec section 8, Q4).

## Run it

```bash
npm install
npm run dev        # http://localhost:5173 (also on your Wi-Fi IP, for testing on a phone)
npm test           # unit tests (ScoreSystem, garden, lifeline, item data)
npm run validate   # check items.json and en/ms text
npm run build      # validate + typecheck + production build into dist/
npm run preview    # serve dist/ locally
```

To test on a phone before deploying, run `npm run dev` and open the "Network" URL shown, with the phone on the same Wi-Fi.

## Editing content (SHE)

Everything players read lives in data files, never in game code:

| What | File |
|---|---|
| Waste items, correct bin, SW code, "why" text, Ask SHE hint, levels | `src/data/items.json` |
| Bin colours and labels | `src/data/items.json` (`bins`) |
| Buttons, menus, messages | `src/i18n/en.json`, `src/i18n/ms.json` |

`npm run build` refuses to build if an item is missing EN/BM text, names a bin that doesn't exist, or is a Black-bin item without an SW code.

**Final art:** put the image in `public/assets/sprites/` and set the item's `"sprite"` (or the bin's `"icon"`) to the file name. While it is `null`, the game draws a placeholder.

## Deploy (Cloudflare Pages)

1. Push this folder to a GitHub repository.
2. Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git → pick the repo.
3. Build command `npm run build`, output directory `dist`. Leave the root directory empty.
4. Deploy. Every push to `main` redeploys automatically.
5. Optional: add a custom domain. **Decide the final URL before printing any QR code. It must never change once posters are out.**

## Leaderboard (Supabase)

The game works without it: until the two settings below exist, the Leaderboard and Submit score buttons are simply hidden.

1. Create a free project at supabase.com.
2. Supabase → SQL Editor → New query → paste all of `supabase/schema.sql` → Run.
   This creates the `scores` table with row-level security (anyone can read and insert, nobody can update or delete from the game),
   rejects scores above each level's maximum, and allows 1 submission per 30 seconds per phone.
3. Supabase → Project Settings → API: copy the **Project URL** and the **anon public** key.
4. Cloudflare Pages → your project → Settings → Environment variables (Production): add
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` with those values, then redeploy.
   For local testing, copy `.env.example` to `.env.local` and fill in the same values.

The anon key is meant to be public; the database rules are what protect the data. Readers never see the device id or the QR `src` tag;
view those in the Supabase table editor (e.g. to compare poster locations).

**If you change which items are in a level**, run `npm run sql` and run the new `supabase/schema.sql` in Supabase again
(the build fails until the file is regenerated, so the maximum-score check can't drift out of date).

To remove a rude or test score, delete the row in the Supabase table editor.

## QR codes

```bash
npm run qr -- https://your-final-url            # qr/qr.svg, qr/qr.png, qr/qr-poster.svg
npm run qr -- https://your-final-url pantry     # same, with ?src=pantry for that location
```

Level H error correction, black on white, 1200 px PNG, and a poster SVG captioned "Scan & play / Imbas & main".
Per open question 3, **don't print posters until SHE approves the game being reachable by open link.**

## Project layout

```
src/
  main.ts                 Phaser config and scene list
  config.ts               design size (360x740), colours, rule constants
  scenes/                 Boot, Language, Title, HowTo, Game, Pause, Results
  systems/                ScoreSystem, GardenSystem, Lifeline (pure TS, unit tested)
  view/GardenView.ts      the healing garden
  ui/ui.ts                buttons, bins, EN|BM toggle, mute
  audio/sfx.ts            self-made synthesised sounds (no licensing issues)
  i18n/                   en.json, ms.json, i18n.ts
  data/                   items.json (source of truth), items.schema.ts (types + validation)
scripts/                  validate-items.ts, make-qr.ts, make-icons.ts
tests/                    Vitest unit tests
```

## Rules where the spec was silent (Phase 1 defaults)

- Correct on the 2nd try: +10 (the combo was reset by the mistake), no speed bonus. The item still appears in "Items to remember".
- Score never goes below 0.
- Ask SHE: keeps the combo, but that item doesn't count as correct-on-1st-try for accuracy.
- Every item that ends up in its correct bin (including auto-sorted ones) cleans the garden, so a finished level always reaches 100%.
- Level 1 has 12 everyday items with one trick (tissue paper) and one scheduled-waste item (AA battery).

## Phase 2 defaults (where the spec was silent)

- All three levels are open from the start; only Hardcore is locked (until any level is finished once).
- Leaderboard opens on Hardcore first, since the spec says hardcore scores make the top table; Normal has its own tab.
- "This week" means since Monday 00:00 Malaysia time.
- Scores from runs that ran out of lives can be submitted too.
- Best score on the phone is kept per level and per mode.
- Ties are ranked by accuracy, then by who got there first.
- Access control: Option A, open link (spec default for open question 3). Don't print posters until SHE approves.
- The rude-word filter is simple on purpose. It occasionally blocks a harmless name that contains a rude word (e.g. "Scunthorpe");
  the player just picks another nickname.
