# Shark Mindset — Survivor Point Tracker

A classroom point tracker built around a *Survivor* theme. Tribes ("Shivers") earn points,
the leaderboard goes up on the TV, and full-screen event animations mark the big moments.

It is one file — `index.html` — with no server, no build step and no accounts. Open it in a
browser and it works.

## Running it

- **Easiest:** double-click `index.html`.
- **On the class computer / TV:** host it with GitHub Pages (Settings → Pages → deploy from
  `main`, root folder) and bookmark the link.

> Each way of opening it keeps its **own** saved data, because browsers separate storage by
> address. Pick one (the Pages link, say) and always use that one.

## Class periods

The row of pill buttons under the header is one tab per class period. Each period keeps its
own tribes, scores, undo history, Apex Predators table, idols table and tribe logos. Switching
periods switches all of it.

- **+ Add period** adds another one.
- **Rename period** / **Remove period** are next to the "Now scoring" heading.
- **Undo** and **Reset scores** only affect the period you are currently on.
- The "Now scoring" banner always shows which class you are scoring, so you can't accidentally
  give points to the wrong period.

It starts with Period 1 through Period 6, six tribes each. Add, rename or remove to match the
real schedule.

## Tabs

| Tab | What it does |
|---|---|
| **Leaderboard** | Big score cards, leader highlighted. The TV Event buttons live here. |
| **Add Points** | Give and take points. Quick buttons are editable; `Custom (+/-)` takes any number. Add or remove tribes here. |
| **Point Menu** | The reference chart of what earns what. |
| **Apex Predators** | Individual student standings. |
| **Idols** | Where hidden idols were placed, who found them, what they were used on. |
| **Logos & Media** | Logos, event videos, and backup/restore. |

## Putting it on the TV

- **AirPlay / TV** opens a second window in TV layout. Mirror that window to the TV and keep
  scoring in the first one — scores and event animations appear on the TV instantly, and the
  TV follows whichever period you switch to.
- **TV View** turns the current window into the big layout instead.

### Two different screens from one iPad over AirPlay does not work

**AirPlay mirrors the whole iPad screen.** There is no way to put the leaderboard on the TV
while keeping Add Points private on the iPad over AirPlay — whatever is on the iPad is what
the TV shows. That's an iPadOS limitation, not something this app can change.

Three ways around it:

1. **Two devices, synced** (best, and what the sync feature is for). iPad in her hand on
   Add Points; a laptop/Chromebook plugged into the TV showing TV View. Both signed in to
   the same account. See [`SUPABASE_SETUP.md`](SUPABASE_SETUP.md).
2. **A laptop instead of the iPad.** Open two windows with the AirPlay / TV button — one on
   the TV, one on the laptop screen. Works today, no setup.
3. **A wired iPad, with Stage Manager.** A recent iPad (M1/M2 iPad Air, recent iPad Pro) can
   genuinely *extend* rather than mirror — but only over a **cable** (USB-C/HDMI), not over
   AirPlay, and on iPadOS 17.4+ it wants an external keyboard and mouse connected first.
   Fiddly, and it rules out going wireless, so option 1 is the one I'd use.

## Logos and videos

**[`assets/media.js`](assets/media.js) is the one file to edit.** Add the picture to
`assets/logos/` (or the clip to `assets/video/`), write its path in `media.js`, commit —
and it appears on every computer that opens the app, in every class period, with nothing
typed into the app itself.

```js
tribes: {
  'Great Whites': 'assets/logos/great-whites.png',
  ...
},
events: {
  tribal: 'assets/video/tribal-council.mp4',
  ...
}
```

Tribe names there must match the tribe names in the app (capitals don't matter).

The app's **Logos & Media** tab is the other way in. Typing a path or using **Upload…**
there saves to *that one browser only* and overrides `media.js` on that computer — useful
for a quick change, but it doesn't travel. The tab shows which source each logo is coming
from. Videos can't be uploaded (too large for browser storage); press **Test** to preview one.

A missing or mistyped path never breaks anything — it falls back to the shark emoji.
See [`assets/logos/README.md`](assets/logos/README.md) and
[`assets/video/README.md`](assets/video/README.md).

## Accounts and cross-device sync

Optional, and **off until you set it up** — see
[`SUPABASE_SETUP.md`](SUPABASE_SETUP.md) (about 10 minutes, free).

Once it's on, a **Sign in to sync** button appears in the header. Sign in with the same
email on the iPad and on the computer driving the TV, and both show the same points,
updating live within a second. Each teacher's data is private to their own account.

This is also the only way to get **iPad in hand + leaderboard on the TV** (see above).

The header chip tells you where things stand:

| Chip | Meaning |
|---|---|
| **Saved** | On this computer. Not synced (sync off, or signed out). |
| **Saving to account…** | On this computer, going up to the account now. |
| **Synced** | On this computer *and* in the account. Other devices have it. |
| **Saved here · not synced** | Safe on this computer; can't reach the server. Retrying. |

## Saving — what is and isn't kept

Every change saves immediately, as you make it. Nothing needs to be pressed. The chip in the
header shows the time of the last save, and turns red if the browser ever refuses to save.

**Closing the tab, quitting the browser, shutting down or logging off is safe** — everything is
there next time, on the same computer, in the same browser, at the same address.

**Without sync set up**, saved data does not follow you to a different computer, a different
browser, or an incognito/guest window. It can also be wiped by a school policy that clears
browser data at logout. (With sync on and signed in, it does follow you — that's the point
of it.) Either way:

> **Press "Download backup" in Logos & Media now and then** — end of a unit, before a school
> break, or any time losing the scores would hurt. "Restore from backup" loads it again, on
> any computer.

A backup is a file you hold. It survives things an account does not — a Supabase project
paused over the summer, a password nobody can remember, or a bad restore.
