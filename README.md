# QFNN-FFD Research Lab Tracker — v2

This is the same tracker you had, rebuilt so all 4 of you (3 students + 1 teacher)
see the **same shared progress** no matter which device or browser you open it
from, plus a game-style day-by-day lock, a Team Progress panel, and reminders.

## What's new vs the old file

- **Today** tab — clean default screen, shows only *your* current day, not all 12 weeks at once.
- **Roadmap** tab — the full syllabus (unchanged content), now with a 🔒 lock: you must
  finish Day N (all topics ticked + task answered + "Mark Day Complete") before Day N+1
  unlocks. Finishing Day 7 of a week unlocks a **Weekly Revision Quiz**; you must
  submit that before Week N+1 opens.
- Each completed day reveals **5 quick recall questions** (your 4 topics + the day's
  task, reframed) — hidden until you tick the day, so they're a genuine self-check,
  not a spoiler. No AI/API calls involved anywhere — everything is pre-written data.
- **Team Progress** tab — visible to everyone, nobody has special admin powers.
  Shows each student's current day, days-left counter, missed days, streak, and a
  live activity feed ("Today's ... work completed by Nissi Grace").
- **Deadline counter** — starts at **89 days** (84 working days + 5 buffer) for
  everyone. Miss a day → it ticks up. Catch up / get ahead → it drops faster and
  the team feed posts an appreciation message. See "How the deadline math works" below.
- Simple **name + password** login (no real backend auth — see security note below).
- Basic **browser notifications** + a countdown-to-midnight reminder banner while
  today's work is still pending, and it's installable as a PWA (Add to Home Screen).

## 1. One-time setup: Firebase (free, ~5 minutes)

This is what makes progress sync across everyone's devices. Firebase's free tier
is more than enough for 4 people. You are NOT exposing any secret by doing this —
the config values below are meant to be public; Firebase's real security comes
from the rules you set, not from hiding these values.

1. Go to https://console.firebase.google.com → **Add project** → name it anything
   (e.g. `qfnn-ffd-tracker`) → you can turn off Google Analytics, it's not needed.
2. In the left sidebar: **Build → Firestore Database → Create database**.
   Choose "Start in production mode" and any nearby region.
3. Go to **Project settings** (gear icon, top left) → scroll to "Your apps" →
   click the **</>** (Web) icon → register an app (any nickname) → it will show
   you a `firebaseConfig` object.
4. Open `config.js` in this folder and paste those values into `FIREBASE_CONFIG`
   (keep the key names exactly as they are, just replace the `"PASTE_..."` strings).
5. Back in the Firebase console → **Firestore Database → Rules**, replace the
   rules with:

   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /qfnn_progress/{userId} {
         allow read, write: if true;
       }
       match /qfnn_feed/{docId} {
         allow read, write: if true;
       }
       match /users/{docId} {
         allow read, write: if true;
       }
     }
   }
   ```

   This keeps it simple (matches "no risky API keys / no complicated backend"),
   but note it means anyone with your Firebase project URL could technically
   read or write it, including the `users` collection that holds passwords —
   fine for a 4-person class project, not for anything sensitive. If you ever
   want it locked down further, tell me and I'll set up Firebase Authentication
   + per-user rules instead.

Until you complete this step, the app still works — it just falls back to
**local-only mode** (a banner at the top will say "Local only"), which is the
exact "resets on a different browser" problem you started with. In local-only
mode there's no password to check against, so it lets anyone in and tells you
so — that mode is for quick previewing only, not real use.

## 2. Deploy it somewhere everyone can open

Simplest free option: **GitHub Pages**.

1. Create a new GitHub repo, upload all files in this folder
   (`index.html`, `style.css`, `app.js`, `config.js`, `data.js`, `manifest.json`, `sw.js`).
2. Repo → Settings → Pages → Source: `main` branch, `/ (root)` → Save.
3. GitHub gives you a URL like `https://yourname.github.io/repo-name/` —
   send that one link to your 3 teammates + your guide. That's it — same link,
   any device, same data.

## 3. Logins

Passwords are **not** in this codebase anymore — they live in your Firestore
`users` collection (one document per person, fields: `id`, `name`, `role`,
`password`). `config.js` only has `id` / `name` / `role`, and each `id` there
must exactly match the `id` field in the matching Firestore document, e.g.:

| id (must match Firestore) | name | role |
|---|---|---|
| nissi | Nissi Grace | student |
| lakshmi | Naga Lakshmi | student |
| poornima | Poornima | student |
| naresh | Naresh | admin (Teacher) |

To change anyone's password, edit it directly in the Firestore console —
no code changes or re-deploy needed. To add/rename a person, edit both
`config.js` (id/name/role) and the matching Firestore document.

**Security note:** with the open rules above, the `users` collection (and
therefore the passwords) is technically readable by anyone who has your
Firebase project ID and knows to query it — there's no real secret-keeping
happening, just an extra step compared to before. This is a soft gate against
casual mix-ups, not real account security. If that ever matters more than
convenience, say the word and I'll switch this to real Firebase Authentication
(still free, no card needed).

## 4. How the deadline math works

- `programStartDate` in `config.js` is Day 0 for everyone (currently set to
  2026-07-24 — change it to your real start date before you begin).
- Total deadline = 89 days, fixed, shown to everyone the same.
- Each calendar day, the app computes how many day-modules you *should* have
  finished by now (`expected`) vs how many you *actually* finished
  (`completed`).
  - Behind schedule → `missed = expected − completed` → **Days Remaining goes up**.
  - Ahead of schedule (you did 2+ days' work in one sitting) → `ahead = completed − expected`
    → **Days Remaining drops faster** and the Team feed posts an appreciation message.
  - `Days Remaining = 89 − completed − ahead + missed`.
- **Streak** counts consecutive calendar days (today or yesterday, then back)
  where you completed at least one day-module. A 2+ day gap resets it to 0.

If you want the exact numbers in your original example (89 → 90 → 87) matched
more literally, tell me and I'll tune the formula — I kept it as a clean,
explainable rule instead of hard-coding your specific example.

## 5. Notifications — honest limitation

Real "buzz me even after I've closed the browser" push notifications need a
push server (VAPID keys etc.) — that's real backend infrastructure, which
goes against your "no API/backend" preference, so I didn't add it. What you
get instead, which needs zero infra:

- A reminder banner + countdown-to-midnight on the **Today** tab whenever
  today's work isn't done yet.
- An "Enable reminders on this device" button that requests browser
  notification permission and fires a local reminder around 8 PM **if the
  tab/app is still open** in the background.
- Installable as a PWA (Add to Home Screen) so it feels like a real app icon.

If later you do want true push-after-closing notifications, that's a small
addition on top of the same Firebase project (Firebase Cloud Messaging) — just
ask.

## 6. Editing content

- `data.js` — the 12-week syllabus and 5 papers (unchanged from your original
  file) plus `weeklyQuiz`, 12 sets of 5 revision questions (one set per week,
  `|`-separated). Edit freely.
- `config.js` — names/ids/roles, Firebase config, program start date, total
  working days/buffer. (Passwords live in Firestore, not here — see section 3.)

## Panels — answering "how many panels do we have"

Four tabs total: **Today**, **Roadmap** (the syllabus/micro-schedule with the
lock mechanic), **Literature (5 Papers)**, and **Team Progress** (the
"admin panel", but open to all four of you, no special login).
