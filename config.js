/* ============================================================
  CONFIG.js — edit this file to set up your team + your database.
  Nothing in this file is a secret you need to hide. Firebase's
  "config" object below is meant to be public (it just tells the
  browser which project to talk to — actual security is enforced
  by the Firestore Rules you set in the Firebase console, see
  README.md).
   ============================================================ */

/* ---------- 1. YOUR FIREBASE PROJECT ----------
  Go to https://console.firebase.google.com -> Create project (free)
  -> Build -> Firestore Database -> Create database (start in
  "production mode", pick any region) -> then go to
  Project settings (gear icon) -> General -> "Your apps" -> Web app (</>)
  -> copy the firebaseConfig object it gives you and paste the
  VALUES below (keys must stay the same).
  Until you do this, the app runs in LOCAL-ONLY demo mode (data
  only saved on this one device/browser — the exact problem you
  were trying to fix), so please do this step first.
------------------------------------------------------------- */
// Import the functions you need from the SDKs you need

import { initializeApp } from "firebase/app";

import { getAnalytics } from "firebase/analytics";
const firebaseConfig = {

  apiKey: "AIzaSyB0RNXEwmsMF3XSwqCogUGt9T_bXOrV_l8",

  authDomain: "qfnn-ffd-tracker.firebaseapp.com",

  projectId: "qfnn-ffd-tracker",

  storageBucket: "qfnn-ffd-tracker.firebasestorage.app",

  messagingSenderId: "1003223339659",

  appId: "1:1003223339659:web:704b345e6e65027abfba8e",

  measurementId: "G-9VJYHZ805H"

};


/* ---------- 2. TEAM MEMBERS ----------
  role: "student" tracks daily roadmap progress.
  role: "admin"   is the teacher — same app, same permissions,
  no extra powers or hidden controls, just labeled differently
  in the Team Progress feed. The password below is only a simple
  local gate (not real security — anyone who views the page
  source can see it). Good enough to stop random people from
  picking someone else's name, not meant to stop a determined
  person. See README for a stronger option if you ever need one.
------------------------------------------------------------- */
const USERS = [
  { id: "nissi",    name: "Nissi Grace", password: "24B91A6112",  role: "student" },
  { id: "lakshmi",  name: "Naga Lakshmi", password: "24B91A61023", role: "student" },
  { id: "poornima", name: "Poornima",    password: "24B91A6115",  role: "student" },
  { id: "naresh",   name: "Naresh",      password: "1234",        role: "admin"   }
];

/* ---------- 3. DEADLINE / SCHEDULE SETTINGS ---------- */
const SCHEDULE_CONFIG = {
  // First calendar day of the program for everyone. Change this to
  // whenever your team actually starts using the tracker for real.
  programStartDate: "2026-07-24", // YYYY-MM-DD

  totalWorkDays: 84,   // 12 weeks x 7 days
  bufferDays: 5,
  get totalDeadlineDays(){ return this.totalWorkDays + this.bufferDays; } // 89
};

window.FIREBASE_CONFIG = FIREBASE_CONFIG;
window.USERS = USERS;
window.SCHEDULE_CONFIG = SCHEDULE_CONFIG;
// Initialize Firebase

const app = initializeApp(firebaseConfig);

const analytics = getAnalytics(app);