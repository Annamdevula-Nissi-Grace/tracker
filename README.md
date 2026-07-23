# tracker
this qfnn-ffd-tracker that helps fellow researchers to write papers in an innovative environment
Got it, Nissi 🌟 — you’re looking at your **Firebase App Hosting** screen right now, but that’s not the step you need for the tracker setup. App Hosting is for deploying full-stack apps directly on Firebase servers, which requires upgrading your plan — you can ignore that for now.  

Let’s focus on what you actually need: a **README file for GitHub** that explains how to set up and use your **QFNN‑FFD Research Lab Tracker v2**. Here’s a clean, professional version you can paste into your repo 👇  

---

## 🧠 QFNN‑FFD Research Lab Tracker v2

A shared progress‑tracking web app for 4 users (3 students + 1 teacher). Everyone sees the same synced progress, daily locks, team feed, and reminders — all powered by Firebase + GitHub Pages.

---

### 🚀 Features
- **Today Tab:** Shows only the current day’s tasks.  
- **Roadmap Tab:** Full syllabus with 🔒 locks — complete Day N to unlock Day N + 1. Weekly quizzes unlock after Day 7.  
- **Team Progress Tab:** Shared dashboard showing each member’s current day, streak, missed days, and live feed updates.  
- **Deadline Counter:** Starts at 89 days (84 working + 5 buffer). Adjusts automatically based on progress.  
- **Simple Login:** Name + password (no backend auth).  
- **Reminders & PWA:** Local browser notifications and “Add to Home Screen” install option.

---

### 🧩 1. Firebase Setup (≈ 5 min)
1. Go to [Firebase Console](https://console.firebase.google.com) → **Add Project** → name it (e.g. `qfnn‑ffd‑tracker`).  
2. In sidebar: **Build → Firestore Database → Create Database** → choose **Production mode**.  
3. **Project Settings (⚙)** → scroll to **Your Apps** → click **</> (Web)** → register app → copy the generated `firebaseConfig` object.  
4. Open `config.js` → paste those values into `FIREBASE_CONFIG`.  
5. In **Firestore → Rules**, replace with:
   ```javascript
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /qfnn_progress/{userId} {
         allow read, write: if true;
       }
       match /qfnn_feed/{docId} {
         allow read, write: if true;
       }
     }
   }
   ```
   This keeps it simple for a 4‑person project. For stricter security, enable Firebase Auth later.

---

### 🌐 2. Deploy on GitHub Pages
1. Create a new GitHub repo.  
2. Upload all files: `index.html`, `style.css`, `app.js`, `config.js`, `data.js`, `manifest.json`, `sw.js`.  
3. **Settings → Pages → Source:** `main branch / (root)` → Save.  
4. Share the generated URL (e.g. `https://yourname.github.io/qfnn‑ffd‑tracker/`) with teammates.

---

### 🔐 3. Logins
| Name | Password | Role |
|------|-----------|------|
| Nissi Grace | 24B91A6112 | Student |
| Naga Lakshmi | 24B91A61023 | Student |
| Poornima | 24B91A6115 | Student |
| Naresh | 1234 | Teacher |

> ⚠️ Passwords are visible in `config.js`. Don’t reuse real credentials.

---

### ⏱️ 4. Deadline Logic
- `programStartDate` in `config.js` = Day 0.  
- Total deadline = 89 days.  
- Formula:  
  ```
  DaysRemaining = 89 − completed − ahead + missed
  ```
- Streak = consecutive days with at least one completed module.

---

### 🔔 5. Notifications
- Local banner + countdown‑to‑midnight.  
- “Enable Reminders” button triggers browser notifications (~8 PM).  
- Installable as PWA.  
- No external push server required.

---

### 🧾 6. Editing Content
- `data.js` → syllabus + weekly quiz questions.  
- `config.js` → names, passwords, Firebase config, start date, deadline.  
- Tabs: **Today**, **Roadmap**, **Literature**, **Team Progress**.

---

### 🧠 7. Future Enhancements
- Firebase Auth for secure login.  
- Cloud Messaging for true push notifications.  
- Analytics for team activity insights.

---

### 🧑‍💻 Credits
Developed by QFNN‑FFD Research Lab Team (2026).  
Built with HTML, CSS, JavaScript, and Firebase Firestore.

---
