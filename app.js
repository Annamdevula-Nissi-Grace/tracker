/* ============================================================
   QFNN-FFD Research Lab — app.js
   ============================================================ */

/* ---------- small helpers ---------- */
function escapeHtml(str){
  return String(str)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function todayStr(d){ d = d || new Date(); d.setHours(0,0,0,0); return d.toISOString().slice(0,10); }
function dateFromStr(s){ return new Date(s + "T00:00:00"); }
function daysBetween(a,b){ return Math.round((b-a)/86400000); }
function globalIdx(w,d){ return (w-1)*7 + d; }
function fromGlobalIdx(idx){ return { w: Math.floor((idx-1)/7)+1, d: ((idx-1)%7)+1 }; }
const TOTAL_DAYS = DATA.weeks.length * 7; // 84
function dayKey(w,d){ return w + "-" + d; }

/* ---------- auth ---------- */
let currentUser = null; // {id,name,role}

function renderLoginNames(){
  const box = document.getElementById("loginNames");
  box.innerHTML = "";
  USERS.forEach(u=>{
    const btn = document.createElement("button");
    btn.className = "login-name-btn";
    btn.innerHTML = '<span>' + escapeHtml(u.name) + '</span>' +
      '<span class="role-tag">' + (u.role === "admin" ? "Teacher" : "Student") + '</span>';
    btn.addEventListener("click", ()=>selectLoginName(u, btn));
    box.appendChild(btn);
  });
}
function selectLoginName(user, btn){
  document.querySelectorAll(".login-name-btn").forEach(b=>b.classList.remove("selected"));
  btn.classList.add("selected");
  document.getElementById("loginPassRow").classList.add("show");
  document.getElementById("loginError").textContent = "";
  const input = document.getElementById("loginPassInput");
  input.value = "";
  input.focus();
  document.getElementById("loginSubmitBtn").onclick = ()=>tryLogin(user, input.value);
  input.onkeydown = (e)=>{ if(e.key === "Enter") tryLogin(user, input.value); };
}
function tryLogin(user, pass){
  const errEl = document.getElementById("loginError");
  const btn = document.getElementById("loginSubmitBtn");
  errEl.textContent = "";

  if(!firestoreReady){
    // No Firebase connected at all (e.g. local preview/testing) — nothing to
    // check the password against, so we can't verify it. Let the person in
    // but say so clearly, rather than pretending it's secure.
    errEl.textContent = "";
    showToast("Firebase isn't connected, so the password couldn't be checked.");
    localStorage.setItem("qfnn_current_user_id", user.id);
    bootAsUser(user);
    return;
  }

  btn.disabled = true;
  btn.textContent = "Checking…";
  db.collection("users").where("id", "==", user.id).limit(1).get()
    .then(snap=>{
      btn.disabled = false;
      btn.textContent = "Enter";
      if(snap.empty){
        errEl.textContent = "No Firestore record with id \"" + user.id + "\" in the \"users\" collection.";
        return;
      }
      const record = snap.docs[0].data();
      if(String(record.password) !== String(pass)){
        errEl.textContent = "Wrong password. Try again.";
        return;
      }
      localStorage.setItem("qfnn_current_user_id", user.id);
      bootAsUser(user);
    })
    .catch(e=>{
      btn.disabled = false;
      btn.textContent = "Enter";
      console.error("login lookup failed", e);
      errEl.textContent = "Couldn't reach Firestore — check your connection and Firestore rules.";
    });
}
function tryAutoLogin(){
  const savedId = localStorage.getItem("qfnn_current_user_id");
  if(!savedId) return false;
  const user = USERS.find(u=>u.id === savedId);
  if(!user) return false;
  bootAsUser(user);
  return true;
}
function logout(){
  localStorage.removeItem("qfnn_current_user_id");
  location.reload();
}

/* ---------- per-user cloud/local state ---------- */
let STATE = null; // loaded doc for currentUser
let db = null;
let firestoreReady = false;
let saveTimer = null;

function defaultState(){
  return {
    checks: {}, notes: {},
    dayComplete: {}, dayCompleteAt: {},
    weekQuizAnswers: {}, weekQuizDone: {},
    completedDayCount: 0,
    lastActivityDate: null,
    streak: 0,
    updatedAt: Date.now()
  };
}

function initFirebase(){
  const cfg = window.FIREBASE_CONFIG;
  const configured = cfg && cfg.apiKey && cfg.apiKey.indexOf("PASTE_") !== 0;
  if(!configured){
    setConnBadge(false, "Local only");
    return false;
  }
  try{
    firebase.initializeApp(cfg);
    db = firebase.firestore();
    firestoreReady = true;
    setConnBadge(true, "Synced");
    return true;
  }catch(e){
    console.error("firebase init failed", e);
    setConnBadge(false, "Local only");
    return false;
  }
}
function setConnBadge(online, label){
  const el = document.getElementById("connBadge");
  el.textContent = label;
  el.className = "conn-badge " + (online ? "online" : "offline");
}

function loadStateLocal(userId){
  try{
    const raw = localStorage.getItem("qfnn_state_" + userId);
    return raw ? Object.assign(defaultState(), JSON.parse(raw)) : defaultState();
  }catch(e){ return defaultState(); }
}
function saveStateLocal(userId, state){
  try{ localStorage.setItem("qfnn_state_" + userId, JSON.stringify(state)); }catch(e){}
}

function loadState(userId, cb){
  if(firestoreReady){
    db.collection("qfnn_progress").doc(userId).get().then(doc=>{
      const state = doc.exists ? Object.assign(defaultState(), doc.data()) : defaultState();
      cb(state);
      // keep listening for changes from other devices
      db.collection("qfnn_progress").doc(userId).onSnapshot(snap=>{
        if(!snap.exists) return;
        const remote = Object.assign(defaultState(), snap.data());
        if(remote.updatedAt && remote.updatedAt !== STATE.updatedAt){
          STATE = remote;
          renderAll();
        }
      });
    }).catch(e=>{ console.error(e); cb(loadStateLocal(userId)); });
  } else {
    cb(loadStateLocal(userId));
  }
}
function saveState(){
  STATE.updatedAt = Date.now();
  saveStateLocal(currentUser.id, STATE);
  if(!firestoreReady) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(()=>{
    db.collection("qfnn_progress").doc(currentUser.id).set(STATE, { merge: true }).catch(e=>console.error("save failed", e));
  }, 300);
}
function pushFeed(entry){
  entry.ts = Date.now();
  if(firestoreReady){
    db.collection("qfnn_feed").add(entry).catch(e=>console.error(e));
  } else {
    const raw = localStorage.getItem("qfnn_feed_local");
    const arr = raw ? JSON.parse(raw) : [];
    arr.unshift(entry);
    localStorage.setItem("qfnn_feed_local", JSON.stringify(arr.slice(0,60)));
  }
}

/* ---------- topic/day helpers (this user) ---------- */
function getChecks(w,d,len){
  const key = dayKey(w,d);
  if(!STATE.checks[key] || STATE.checks[key].length !== len){
    STATE.checks[key] = new Array(len).fill(false);
  }
  return STATE.checks[key];
}
function countDay(w,d,len){ return getChecks(w,d,len).filter(Boolean).length; }
function isDayComplete(w,d){ return !!STATE.dayComplete[dayKey(w,d)]; }
function isWeekQuizDone(w){ return !!STATE.weekQuizDone[w]; }

function isDayUnlocked(w,d){
  const idx = globalIdx(w,d);
  if(idx === 1) return true;
  const prev = fromGlobalIdx(idx-1);
  if(!isDayComplete(prev.w, prev.d)) return false;
  if(prev.d === 7 && !isWeekQuizDone(prev.w)) return false;
  return true;
}
function isWeekUnlocked(w){ return isDayUnlocked(w,1); }

function canMarkDayComplete(w,d,len){
  const c = countDay(w,d,len);
  const note = (STATE.notes[dayKey(w,d)] || "").trim();
  return c === len && note.length > 0;
}

function markDayComplete(w,d){
  const key = dayKey(w,d);
  if(STATE.dayComplete[key]) return;
  STATE.dayComplete[key] = true;
  STATE.dayCompleteAt[key] = todayStr();
  STATE.completedDayCount = (STATE.completedDayCount||0) + 1;

  const stats = computeDeadlineStats(STATE, false);
  bumpStreak();
  saveState();

  const week = DATA.weeks.find(x=>x.num===w);
  const dayTitle = week.days[d-1].title;
  pushFeed({
    userId: currentUser.id, userName: currentUser.name,
    type: "complete", weekNum: w, dayNum: d,
    message: "Today's \"" + dayTitle + "\" work completed by " + currentUser.name
  });
  showToast("Nice! Day " + d + " (Week " + w + ") marked complete.");

  const newStats = computeDeadlineStats(STATE, false);
  if(newStats.ahead > 0){
    pushFeed({
      userId: currentUser.id, userName: currentUser.name,
      type: "milestone",
      message: "🎉 " + currentUser.name + " is ahead of schedule — great work!"
    });
    showToast("🎉 You're ahead of schedule! Appreciation logged for the team to see.");
  }
  renderAll();
}
function bumpStreak(){
  const today = todayStr();
  const yesterday = todayStr(new Date(Date.now()-86400000));
  if(STATE.lastActivityDate === today){ /* already counted */ }
  else if(STATE.lastActivityDate === yesterday){ STATE.streak = (STATE.streak||0) + 1; }
  else { STATE.streak = 1; }
  STATE.lastActivityDate = today;
}
function displayStreak(state){
  const today = todayStr();
  const yesterday = todayStr(new Date(Date.now()-86400000));
  if(!state.lastActivityDate) return 0;
  if(state.lastActivityDate === today || state.lastActivityDate === yesterday) return state.streak || 0;
  return 0; // gap of 2+ days breaks the streak
}

function submitWeekQuiz(w, val){
  STATE.weekQuizAnswers[w] = val;
  if(val && val.trim().length > 0){
    STATE.weekQuizDone[w] = true;
    pushFeed({
      userId: currentUser.id, userName: currentUser.name,
      type: "weekquiz", weekNum: w,
      message: currentUser.name + " finished the Week " + w + " revision quiz"
    });
  }
  saveState();
  renderAll();
}

/* ---------- deadline math ----------
   totalDeadline = 89 fixed (84 work days + 5 buffer).
   Each calendar day that passes without that day's module done
   adds to "missed"; finishing more than one module in a single
   calendar day builds "ahead" credit. remaining = 89 - completed
   - ahead + missed.
------------------------------------------------------------- */
function computeDeadlineStats(state){
  const total = SCHEDULE_CONFIG.totalDeadlineDays;
  const start = dateFromStr(SCHEDULE_CONFIG.programStartDate);
  const today = new Date(); today.setHours(0,0,0,0);
  const since = Math.max(0, daysBetween(start, today));
  const expected = Math.min(SCHEDULE_CONFIG.totalWorkDays, since + 1);
  const completed = state.completedDayCount || 0;
  const missed = Math.max(0, expected - completed);
  const ahead = Math.max(0, completed - expected);
  const remaining = total - completed - ahead + missed;
  return { total, expected, completed, missed, ahead, remaining };
}

/* ---------- rendering ---------- */
function computeWeekProgress(week){
  let total=0, done=0;
  week.days.forEach((day,di)=>{ total += day.topics.length; done += countDay(week.num, di+1, day.topics.length); });
  return { total, done };
}
function computeOverallProgress(){
  let total=0, done=0;
  DATA.weeks.forEach(w=>{ const p = computeWeekProgress(w); total+=p.total; done+=p.done; });
  return { total, done };
}
function circleDash(fraction, r){
  const c = 2*Math.PI*r; const f = Math.max(0,Math.min(1,fraction));
  return (f*c).toFixed(1) + " " + c.toFixed(1);
}
function renderOverall(){
  const { total, done } = computeOverallProgress();
  document.getElementById("overallCount").textContent = done + " / " + total;
  const pct = total ? done/total : 0;
  document.getElementById("ringFg").setAttribute("stroke-dasharray", circleDash(pct,24));
  document.getElementById("ringLabel").textContent = Math.round(pct*100) + "%";
}

let selectedWeek = 1;

function renderSidebar(){
  const phases = {};
  DATA.weeks.forEach(w=>{ (phases[w.phase] = phases[w.phase]||[]).push(w); });
  const sidebar = document.getElementById("sidebar");
  sidebar.innerHTML = "";
  Object.keys(phases).forEach(phaseName=>{
    const group = document.createElement("div");
    group.className = "phase-group";
    const label = document.createElement("div");
    label.className = "phase-label"; label.textContent = phaseName;
    group.appendChild(label);
    phases[phaseName].forEach(w=>{
      const { total, done } = computeWeekProgress(w);
      const pct = total ? (done/total*100) : 0;
      const unlocked = isWeekUnlocked(w.num);
      const chip = document.createElement("button");
      chip.className = "week-chip" + (w.num===selectedWeek?" active":"") + (unlocked?"":" locked");
      chip.innerHTML =
        '<div class="wnum">' + w.num + '</div>' +
        '<div class="wtitle"><span>' + escapeHtml(w.title) + (unlocked?'':' <span class="lock-ic">🔒</span>') + '</span>' +
        '<div class="wmini-bar"><div class="wmini-fill" style="width:' + pct + '%"></div></div></div>';
      if(unlocked) chip.addEventListener("click", ()=>{ selectedWeek = w.num; renderAll(); });
      group.appendChild(chip);
    });
    sidebar.appendChild(group);
  });
}

function questionBlockHtml(week, di, day){
  const dNum = di+1;
  const done = isDayComplete(week.num, dNum);
  let html = '<div class="quiz-box' + (done?'':' locked-quiz') + '">';
  html += '<div class="quiz-label">5 Quick Recall Questions ' + (done?'(unlocked)':'(unlocks after you tick "Mark Day Complete")') + '</div>';
  if(!done){
    html += '<div class="quiz-locked-msg">Finish today\'s topics and answer the task below, then mark the day complete to reveal these.</div>';
  } else {
    day.topics.forEach((t,i)=>{
      html += '<div class="quiz-q"><b>Q' + (i+1) + '.</b> Explain: ' + escapeHtml(t) + '</div>';
    });
    html += '<div class="quiz-q"><b>Q5.</b> ' + escapeHtml(day.task) + '</div>';
  }
  html += '</div>';
  return html;
}

function weekQuizHtml(week){
  const day7done = isDayComplete(week.num,7);
  if(!day7done) return "";
  const q = DATA.weeklyQuiz[week.num-1].split("|");
  const done = isWeekQuizDone(week.num);
  let html = '<div class="week-quiz-card">';
  html += '<h4>Week ' + week.num + ' Revision Quiz' + (done ? ' ✅ done' : ' — required to unlock Week ' + (week.num+1)) + '</h4>';
  q.forEach((qq,i)=>{ html += '<div class="quiz-q"><b>Q' + (i+1) + '.</b> ' + escapeHtml(qq) + '</div>'; });
  html += '<textarea class="task-answer" id="weekQuizArea-' + week.num + '" placeholder="Type your combined answers here...">' + escapeHtml(STATE.weekQuizAnswers[week.num]||"") + '</textarea>';
  html += '<div class="mark-complete-row">';
  html += '<button class="mark-complete-btn" onclick="submitWeekQuiz(' + week.num + ', document.getElementById(\'weekQuizArea-' + week.num + '\').value)">' + (done?'Update answers':'Submit & unlock next week') + '</button>';
  html += '</div></div>';
  return html;
}

function renderRoadmap(){
  const week = DATA.weeks.find(w=>w.num===selectedWeek);
  const main = document.getElementById("mainRoadmap");
  const { total, done } = computeWeekProgress(week);
  const pct = total ? (done/total*100) : 0;

  let html = '<div class="week-header">';
  html += '<div class="week-eyebrow">' + escapeHtml(week.phase) + ' &middot; Week ' + week.num + ' of 12</div>';
  html += '<h2>' + escapeHtml(week.title) + '</h2>';
  html += '<div class="week-progress-line"><span>' + done + ' / ' + total + ' topics</span>';
  html += '<div class="week-progress-track"><div class="week-progress-fill" style="width:' + pct + '%"></div></div></div></div>';
  html += '<div class="days">';

  week.days.forEach((day, di)=>{
    const dNum = di+1;
    const len = day.topics.length;
    const c = countDay(week.num, dNum, len);
    const complete = isDayComplete(week.num, dNum);
    const unlocked = isDayUnlocked(week.num, dNum);
    const dashFrac = len ? c/len : 0;
    const cardId = "day-" + week.num + "-" + dNum;

    html += '<div class="day-card' + (complete?' complete':'') + (unlocked?'':' locked') + '" id="' + cardId + '" data-week="' + week.num + '" data-day="' + dNum + '">';
    html += '  <div class="day-head" onclick="' + (unlocked ? 'toggleDay(' + week.num + ',' + dNum + ')' : '') + '">';
    html += '    <div class="day-dial"><svg width="40" height="40" viewBox="0 0 40 40">';
    html += '      <circle class="bg" cx="20" cy="20" r="17"></circle>';
    html += '      <circle class="fg" cx="20" cy="20" r="17" stroke-dasharray="' + circleDash(dashFrac,17) + '"></circle></svg>';
    html += '      <div class="num">' + (unlocked ? c + '/' + len : '🔒') + '</div></div>';
    html += '    <div class="day-title"><div class="d-eyebrow">Day ' + dNum + '</div><h3>' + escapeHtml(day.title) + '</h3></div>';
    html += '    <div class="chevron">' + (unlocked ? '&#9662;' : '') + '</div>';
    html += '  </div>';
    if(unlocked){
      html += '  <div class="day-body">';
      html += '    <ul class="topic-list">';
      day.topics.forEach((t,ti)=>{
        const checked = getChecks(week.num,dNum,len)[ti];
        html += '<li class="topic-item' + (checked?' done':'') + '" onclick="toggleTopic(' + week.num + ',' + dNum + ',' + ti + ',' + len + ')">';
        html += '<div class="qubit-box' + (checked?' checked':'') + '"></div><div class="topic-text">' + escapeHtml(t) + '</div></li>';
      });
      html += '    </ul>';
      html += '    <div class="task-box">';
      html += '      <div class="task-label">Today\'s Task</div>';
      html += '      <div class="task-q">' + escapeHtml(day.task) + '</div>';
      html += '      <textarea class="task-answer" placeholder="Mee answer ikkada raayandi (required to mark day complete)..." onchange="saveNote(' + week.num + ',' + dNum + ', this.value)">' + escapeHtml(STATE.notes[dayKey(week.num,dNum)]||"") + '</textarea>';
      html += '      <div class="task-saved-hint" id="hint-' + week.num + '-' + dNum + '"></div>';
      html += '    </div>';

      html += '    <div class="mark-complete-row">';
      if(complete){
        html += '<span class="day-complete-badge">✅ Completed ' + (STATE.dayCompleteAt[dayKey(week.num,dNum)]||"") + '</span>';
      } else {
        const can = canMarkDayComplete(week.num,dNum,len);
        html += '<button class="mark-complete-btn" ' + (can?'':'disabled') + ' onclick="markDayComplete(' + week.num + ',' + dNum + ')">Mark Day Complete</button>';
        html += '<span class="mark-complete-hint">' + (can ? "Ready — this locks in today's progress and unlocks the next day." : "Tick every topic and fill in the task answer to unlock this button.") + '</span>';
      }
      html += '    </div>';

      html += questionBlockHtml(week, di, day);
      if(dNum===7){ html += weekQuizHtml(week); }
      html += '  </div>';
    }
    html += '</div>';
  });
  html += '</div>';
  main.innerHTML = html;
}
function toggleDay(w,d){ document.getElementById("day-"+w+"-"+d).classList.toggle("open"); }
function toggleTopic(w,d,ti,len){
  if(!isDayUnlocked(w,d)) return;
  const arr = getChecks(w,d,len);
  arr[ti] = !arr[ti];
  saveState();
  const wasOpen = document.getElementById("day-"+w+"-"+d).classList.contains("open");
  renderAll();
  if(wasOpen) document.getElementById("day-"+w+"-"+d).classList.add("open");
}
function saveNote(w,d,val){
  STATE.notes[dayKey(w,d)] = val;
  saveState();
  const hint = document.getElementById("hint-"+w+"-"+d);
  if(hint){ hint.textContent = "Saved."; setTimeout(()=>{ if(hint) hint.textContent=""; },1500); }
  renderAll();
  const card = document.getElementById("day-"+w+"-"+d);
  if(card) card.classList.add("open");
}

/* ---------- Today panel ---------- */
function renderToday(){
  const stats = computeDeadlineStats(STATE);
  const idx = Math.min(TOTAL_DAYS, stats.completed + 1);
  const { w, d } = fromGlobalIdx(idx);
  const week = DATA.weeks.find(x=>x.num===w);
  const day = week ? week.days[d-1] : null;
  const dueToday = stats.missed >= 0 && stats.completed < stats.expected;

  let html = '';

  if(dueToday && stats.completed < TOTAL_DAYS){
    html += '<div class="reminder-banner" id="reminderBanner">⏰ You haven\'t ticked off today\'s work yet — finish it before the day ends or your deadline moves out by a day.'
      + '<span class="countdown" id="midnightCountdown"></span></div>';
  }
  if(stats.ahead > 0){
    html += '<div class="appreciate-banner">🎉 You\'re ' + stats.ahead + ' day(s) ahead of schedule — appreciation logged on the Team Progress feed!</div>';
  }

  html += '<div class="today-hero">';
  html += '<div class="eyebrow">' + (week ? week.phase + ' &middot; Week ' + w + ', Day ' + d : 'Program complete') + '</div>';
  html += '<h2>' + (day ? escapeHtml(day.title) : 'You have finished the full 84-day schedule 🎉') + '</h2>';
  html += '<button class="notif-btn" id="enableNotifBtn">' + notifBtnLabel() + '</button>';
  html += '<div class="notif-hint">' + notifHintText() + '</div>';
  html += '<div class="today-stats">';
  html += statBox('Days Remaining', stats.remaining, stats.remaining>stats.total ? 'bad' : (stats.remaining < stats.total-stats.completed ? 'good':''));
  html += statBox('Missed Days', stats.missed, stats.missed>0 ? 'warn':'good');
  html += statBox('Current Streak', displayStreak(STATE) + ' 🔥', '');
  html += statBox('Completed', stats.completed + ' / ' + TOTAL_DAYS, '');
  html += '</div></div>';

  if(day){
    html += '<div style="color:var(--text-dim); font-size:13px; margin-bottom:10px;">Jump into the full checklist and task on the <b>Roadmap</b> tab (Week ' + w + ' &rarr; Day ' + d + ').</div>';
    html += '<button class="mark-complete-btn" onclick="goToRoadmapDay(' + w + ',' + d + ')">Open Today\'s Day</button>';
  }

  document.getElementById("mainToday").innerHTML = html;
  startMidnightCountdown();
  const btn = document.getElementById("enableNotifBtn");
  if(btn) btn.addEventListener("click", requestNotifications);
}
function statBox(label,val,cls){
  return '<div class="today-stat ' + (cls||'') + '"><div class="val">' + val + '</div><div class="lbl">' + label + '</div></div>';
}
function goToRoadmapDay(w,d){
  document.querySelector('.tab-btn[data-tab="roadmap"]').click();
  selectedWeek = w;
  renderAll();
  setTimeout(()=>{ const card = document.getElementById("day-"+w+"-"+d); if(card) card.classList.add("open"); }, 50);
}
let midnightTimer = null;
function startMidnightCountdown(){
  clearInterval(midnightTimer);
  const el = document.getElementById("midnightCountdown");
  if(!el) return;
  function tick(){
    const now = new Date();
    const midnight = new Date(now); midnight.setHours(24,0,0,0);
    const ms = midnight - now;
    const h = Math.floor(ms/3600000), m = Math.floor((ms%3600000)/60000);
    el.textContent = h + "h " + m + "m left today";
  }
  tick();
  midnightTimer = setInterval(tick, 30000);
}

/* ---------- notifications ----------
   Best-effort, zero-backend reminders. These only fire while this
   tab (or installed PWA) is open somewhere in the background — a
   browser can't wake up and notify you after being fully closed
   without a push server, which we're deliberately not adding.
   To make "best effort" actually useful we: (a) check in at several
   points through the day, not just once, (b) re-arm every time the
   app is opened so a closed-then-reopened tab still gets covered,
   and (c) show a hard-to-miss banner across every tab, not just Today.
------------------------------------------------------------- */
const NOTIF_CHECKPOINTS = [
  { h:19, m:0,  msg: "Evening reminder — get today's work ticked off to keep your streak alive." },
  { h:22, m:30, msg: "Last call — under two hours left today before the deadline counter moves up." }
];
let reminderTimers = [];

function notifPrefKey(){ return "qfnn_notif_enabled_" + (currentUser ? currentUser.id : "anon"); }
function isNotifEnabled(){ return localStorage.getItem(notifPrefKey()) === "1"; }
function setNotifEnabled(v){ localStorage.setItem(notifPrefKey(), v ? "1" : "0"); }

function notifBtnLabel(){
  if(!("Notification" in window)) return "🔕 Reminders not supported on this browser";
  if(Notification.permission === "denied") return "🔕 Reminders blocked in browser settings";
  return isNotifEnabled() ? "🔔 Reminders on — tap to turn off" : "🔔 Enable reminders on this device";
}
function notifHintText(){
  if(isNotifEnabled()) return "You'll get an evening nudge and a last-call reminder before midnight — only while this tab or the installed app is open somewhere.";
  return "Free, no account needed. Only works while this tab (or the installed app) is open in the background — closing the browser fully still means no ping, we're not running a server.";
}

function requestNotifications(){
  if(!("Notification" in window)){
    showToast("This browser doesn't support notifications.");
    return;
  }
  if(isNotifEnabled()){
    setNotifEnabled(false);
    clearAllReminderTimers();
    showToast("Reminders turned off on this device.");
    renderAll();
    return;
  }
  Notification.requestPermission().then(perm=>{
    if(perm === "granted"){
      setNotifEnabled(true);
      new Notification("QFNN-FFD Tracker", { body: "Reminders enabled. You'll get a few check-ins through the day while this tab is open." });
      scheduleAllReminders();
      showToast("Reminders enabled — keep this tab (or the installed app) open in the background.");
    } else {
      showToast("Notifications blocked. The in-app banner will still remind you.");
    }
    renderAll();
  });
}

function clearAllReminderTimers(){
  reminderTimers.forEach(t=>clearTimeout(t));
  reminderTimers = [];
}

function scheduleAllReminders(){
  clearAllReminderTimers();
  if(!("Notification" in window) || Notification.permission !== "granted") return;
  const now = new Date();
  NOTIF_CHECKPOINTS.forEach(cp=>{
    const target = new Date(now); target.setHours(cp.h, cp.m, 0, 0);
    const delay = target - now;
    if(delay <= 0) return; // that checkpoint already passed today
    const t = setTimeout(()=>fireCheckpointReminder(cp.msg), delay);
    reminderTimers.push(t);
  });
}
function fireCheckpointReminder(msg){
  if(!STATE) return;
  const stats = computeDeadlineStats(STATE);
  if(stats.completed < stats.expected && Notification.permission === "granted"){
    new Notification("QFNN-FFD Tracker", { body: msg });
    if(navigator.vibrate) navigator.vibrate([120,60,120]);
  }
}
// Arm reminders on every load if the user previously enabled them —
// covers the case where they closed and reopened the tab.
function armRemindersIfEnabled(){
  if(isNotifEnabled() && "Notification" in window && Notification.permission === "granted"){
    scheduleAllReminders();
  }
}

/* ---------- global reminder strip (shown on every tab) ---------- */
function renderGlobalReminder(){
  const host = document.getElementById("globalReminderStrip");
  if(!host || !STATE){ if(host) host.innerHTML = ""; return; }
  const stats = computeDeadlineStats(STATE);
  if(stats.completed >= stats.expected || stats.completed >= TOTAL_DAYS){
    host.innerHTML = "";
    return;
  }
  const now = new Date();
  const hour = now.getHours();
  let level = "low";
  if(hour >= 21) level = "high";
  else if(hour >= 18) level = "mid";
  const midnight = new Date(now); midnight.setHours(24,0,0,0);
  const ms = midnight - now;
  const h = Math.floor(ms/3600000), m = Math.floor((ms%3600000)/60000);
  host.innerHTML = '<div class="global-strip ' + level + '">⏰ Today\'s work isn\'t ticked off yet — ' + h + 'h ' + m + 'm left before the deadline counter moves up.</div>';
}

/* ---------- Papers tab (unchanged logic) ---------- */
function renderPapers(){
  const main = document.getElementById("mainPapers");
  let html = '<div class="papers-intro">Top 5 research papers behind QFNN-FFD, summarized: abstract (in plain words), key terms, problem solved, results, and limitations. Click a card to expand.</div>';
  html += '<div class="paper-grid">';
  DATA.papers.forEach((p,i)=>{
    html += '<div class="paper-card" id="paper-' + i + '">';
    html += '  <div class="paper-head" onclick="togglePaper(' + i + ')"><div>';
    html += '    <div class="paper-num">Paper ' + (i+1) + '</div><h3>' + escapeHtml(p.title) + '</h3>';
    html += '    <div class="paper-meta">' + escapeHtml(p.authors) + ' &middot; ' + escapeHtml(p.venue) + '</div></div>';
    html += '    <div class="chevron">&#9662;</div></div>';
    html += '  <div class="paper-body">';
    html += '    <p><a class="paper-link" href="' + p.link + '" target="_blank" rel="noopener">' + p.link + '</a></p>';
    html += '    <div class="paper-section-label">Summary</div><p>' + escapeHtml(p.summary) + '</p>';
    html += '    <div class="paper-section-label">Key Terms</div><div class="chip-row">' + p.keyTerms.map(t=>'<span class="chip">'+escapeHtml(t)+'</span>').join('') + '</div>';
    html += '    <div class="paper-section-label">Problem Solved</div><p>' + escapeHtml(p.problem) + '</p>';
    html += '    <div class="paper-section-label">Key Results</div><p>' + escapeHtml(p.results) + '</p>';
    html += '    <div class="paper-section-label">Limitations</div><p>' + escapeHtml(p.limitations) + '</p>';
    html += '  </div></div>';
  });
  html += '</div>';
  main.innerHTML = html;
}
function togglePaper(i){ document.getElementById("paper-"+i).classList.toggle("open"); }

/* ---------- Team Progress tab ---------- */
let teamCache = {}; // userId -> state, loaded via one-off get() calls for all students
let feedCache = [];

function loadTeamData(cb){
  const students = USERS.filter(u=>u.role==="student");
  if(firestoreReady){
    Promise.all(students.map(u=>
      db.collection("qfnn_progress").doc(u.id).get().then(doc=>({ id:u.id, state: doc.exists?doc.data():defaultState() }))
    )).then(results=>{
      results.forEach(r=>{ teamCache[r.id] = Object.assign(defaultState(), r.state); });
      db.collection("qfnn_feed").orderBy("ts","desc").limit(30).get().then(snap=>{
        feedCache = snap.docs.map(d=>d.data());
        cb();
      }).catch(()=>cb());
    }).catch(()=>cb());
  } else {
    students.forEach(u=>{ teamCache[u.id] = u.id===currentUser.id ? STATE : loadStateLocal(u.id); });
    const raw = localStorage.getItem("qfnn_feed_local");
    feedCache = raw ? JSON.parse(raw) : [];
    cb();
  }
}

function renderTeam(){
  loadTeamData(()=>{
    const main = document.getElementById("mainTeam");
    let html = '<div class="papers-intro">Everyone on the team — including your tutor — sees this same panel. No separate admin login, no hidden controls.</div>';
    html += '<div class="team-grid">';
    USERS.filter(u=>u.role==="student").forEach(u=>{
      const state = teamCache[u.id] || defaultState();
      const stats = computeDeadlineStats(state);
      const idx = Math.min(TOTAL_DAYS, stats.completed+1);
      const { w, d } = fromGlobalIdx(idx);
      const doneToday = stats.completed >= stats.expected;
      html += '<div class="team-card">';
      html += '<div class="t-avatar">' + escapeHtml(u.name.slice(0,1)) + '</div>';
      html += '<div><div class="t-name">' + escapeHtml(u.name) + '</div>';
      html += '<div class="t-sub">Week ' + w + ', Day ' + d + ' of 84 &middot; <span class="pill ' + (doneToday?'done':'pending') + '">' + (doneToday?'Up to date':'Pending today') + '</span></div></div>';
      html += '<div class="t-status">';
      html += '<div class="t-stat"><div class="v">' + stats.remaining + '</div><div class="l">Days Left</div></div>';
      html += '<div class="t-stat"><div class="v">' + stats.missed + '</div><div class="l">Missed</div></div>';
      html += '<div class="t-stat"><div class="v">' + displayStreak(state) + ' 🔥</div><div class="l">Streak</div></div>';
      html += '<div class="t-stat"><div class="v">' + stats.completed + '</div><div class="l">Completed</div></div>';
      html += '</div></div>';
    });
    html += '</div>';

    html += '<div class="feed-title">Live Activity Feed</div><div class="feed-list">';
    if(feedCache.length===0){ html += '<div class="feed-empty">No activity yet today — first tick of the day shows up here.</div>'; }
    feedCache.forEach(f=>{
      const cls = f.type==="milestone" ? "milestone" : "";
      html += '<div class="feed-item ' + cls + '"><span>' + escapeHtml(f.message) + '</span><span class="fi-time">' + relTime(f.ts) + '</span></div>';
    });
    html += '</div>';
    main.innerHTML = html;
  });
}
function relTime(ts){
  if(!ts) return "";
  const mins = Math.floor((Date.now()-ts)/60000);
  if(mins < 1) return "just now";
  if(mins < 60) return mins + "m ago";
  const hrs = Math.floor(mins/60);
  if(hrs < 24) return hrs + "h ago";
  return Math.floor(hrs/24) + "d ago";
}

/* ---------- Teacher-only Reports dashboard ----------
   Naresh (role: admin) sees a completely different page from students:
   no personal roadmap, just one tab per student with a full 84-day
   tick calendar, current status, and their recent task answers.
------------------------------------------------------------- */
let selectedStudentId = null;

function dayStatusForIdx(state, stats, idx){
  const { w, d } = fromGlobalIdx(idx);
  const key = dayKey(w,d);
  if(state.dayComplete && state.dayComplete[key]){
    return { status: "done", date: state.dayCompleteAt ? state.dayCompleteAt[key] : "" };
  }
  if(idx <= stats.expected) return { status: "missed" };
  if(idx === stats.completed + 1) return { status: "today" };
  return { status: "upcoming" };
}

function renderAdminReports(){
  loadTeamData(()=>{
    const students = USERS.filter(u=>u.role==="student");
    if(!selectedStudentId) selectedStudentId = students[0].id;
    const main = document.getElementById("mainTeam");

    let html = '<div class="papers-intro">One tab per student — tick calendar, current status, and their own answers. This is the only view Naresh sees; students never see this layout.</div>';

    // student sub-tabs
    html += '<div class="student-subtabs">';
    students.forEach(u=>{
      const state = teamCache[u.id] || defaultState();
      const stats = computeDeadlineStats(state);
      const doneToday = stats.completed >= stats.expected;
      html += '<button class="student-subtab' + (u.id===selectedStudentId?' active':'') + '" onclick="selectStudentTab(\'' + u.id + '\')">'
        + escapeHtml(u.name) + '<span class="subtab-dot ' + (doneToday?'ok':'pending') + '"></span></button>';
    });
    html += '</div>';

    const su = students.find(x=>x.id===selectedStudentId);
    const state = teamCache[su.id] || defaultState();
    const stats = computeDeadlineStats(state);
    const idx = Math.min(TOTAL_DAYS, stats.completed+1);
    const { w, d } = fromGlobalIdx(idx);
    const doneToday = stats.completed >= stats.expected;
    const todayLabel = new Date().toLocaleDateString(undefined, { day:"numeric", month:"short" });

    html += '<div class="today-hero">';
    html += '<div class="eyebrow">' + escapeHtml(su.name) + ' &middot; Week ' + w + ', Day ' + d + ' of 84</div>';
    html += '<h2>On ' + todayLabel + ': ' + (doneToday
        ? escapeHtml(su.name) + '\'s work is completed ✅'
        : escapeHtml(su.name) + '\'s work is pending ⏳') + '</h2>';
    html += '<div class="today-stats">';
    html += statBox('Days Remaining', stats.remaining, stats.remaining>stats.total ? 'bad' : '');
    html += statBox('Missed Days', stats.missed, stats.missed>0 ? 'warn':'good');
    html += statBox('Current Streak', displayStreak(state) + ' 🔥', '');
    html += statBox('Completed', stats.completed + ' / ' + TOTAL_DAYS, '');
    html += '</div></div>';

    // calendar: 12 rows (weeks) x 7 columns (days)
    html += '<div class="cal-title">Full Progress Calendar — 12 weeks &times; 7 days</div>';
    html += '<div class="cal-legend"><span><i class="cal-dot done"></i>Completed</span><span><i class="cal-dot missed"></i>Missed</span><span><i class="cal-dot today"></i>Due today</span><span><i class="cal-dot upcoming"></i>Upcoming</span></div>';
    html += '<div class="cal-grid">';
    for(let w2=1; w2<=12; w2++){
      html += '<div class="cal-row"><div class="cal-wlabel">W' + w2 + '</div>';
      for(let d2=1; d2<=7; d2++){
        const gi = globalIdx(w2,d2);
        const st = dayStatusForIdx(state, stats, gi);
        html += '<div class="cal-cell ' + st.status + '" title="Week ' + w2 + ' Day ' + d2 + (st.date ? ' — done ' + st.date : '') + '">' + d2 + '</div>';
      }
      html += '</div>';
    }
    html += '</div>';

    // recent updates for this student (from their own completion history)
    html += '<div class="feed-title">' + escapeHtml(su.name) + '\'s Recent Updates</div><div class="feed-list">';
    const entries = Object.keys(state.dayComplete||{})
      .filter(k=>state.dayComplete[k])
      .map(k=>{ const [ww,dd] = k.split("-").map(Number); return { w:ww, d:dd, date: (state.dayCompleteAt||{})[k], note: (state.notes||{})[k] || "" }; })
      .sort((a,b)=> globalIdx(b.w,b.d) - globalIdx(a.w,a.d))
      .slice(0,8);
    if(entries.length===0){
      html += '<div class="feed-empty">No completed days yet for ' + escapeHtml(su.name) + '.</div>';
    }
    entries.forEach(e=>{
      const dayObj = DATA.weeks.find(x=>x.num===e.w).days[e.d-1];
      html += '<div class="feed-item"><span><b>Week ' + e.w + ', Day ' + e.d + '</b> — ' + escapeHtml(dayObj.title)
        + (e.note ? ' &middot; "' + escapeHtml(e.note.slice(0,80)) + (e.note.length>80?'…':'') + '"' : '') + '</span>'
        + '<span class="fi-time">' + escapeHtml(e.date||"") + '</span></div>';
    });
    html += '</div>';

    // team-wide combined feed underneath, so the teacher still sees cross-student activity
    html += '<div class="feed-title" style="margin-top:22px;">Team-wide Live Activity</div><div class="feed-list">';
    if(feedCache.length===0){ html += '<div class="feed-empty">No activity yet.</div>'; }
    feedCache.forEach(f=>{
      const cls = f.type==="milestone" ? "milestone" : "";
      html += '<div class="feed-item ' + cls + '"><span>' + escapeHtml(f.message) + '</span><span class="fi-time">' + relTime(f.ts) + '</span></div>';
    });
    html += '</div>';

    main.innerHTML = html;
  });
}
function selectStudentTab(id){ selectedStudentId = id; renderAdminReports(); }

/* ---------- toast ---------- */
function showToast(msg){
  const host = document.getElementById("toastHost");
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = msg;
  host.appendChild(t);
  setTimeout(()=>t.remove(), 5000);
}

/* ---------- tabs / global render ---------- */
function renderAll(){
  renderOverall();
  renderSidebar();
  renderGlobalReminder();
  const activeTab = document.querySelector(".tab-btn.active").getAttribute("data-tab");
  if(activeTab==="roadmap") renderRoadmap();
  if(activeTab==="today") renderToday();
  if(activeTab==="papers") renderPapers();
  if(activeTab==="team"){
    if(currentUser && currentUser.role==="admin") renderAdminReports();
    else renderTeam();
  }
}

document.querySelectorAll(".tab-btn").forEach(btn=>{
  btn.addEventListener("click", ()=>{
    document.querySelectorAll(".tab-btn").forEach(b=>b.classList.remove("active"));
    btn.classList.add("active");
    const tab = btn.getAttribute("data-tab");
    document.getElementById("layoutRoadmap").style.display = tab==="roadmap" ? "flex" : "none";
    document.getElementById("mainRoadmap").style.display = tab==="roadmap" ? "block" : "none";
    document.getElementById("mainToday").style.display = tab==="today" ? "block" : "none";
    document.getElementById("mainPapers").style.display = tab==="papers" ? "block" : "none";
    document.getElementById("mainTeam").style.display = tab==="team" ? "block" : "none";
    renderAll();
  });
});
document.getElementById("logoutBtn").addEventListener("click", logout);

/* ---------- boot ---------- */
function bootAsUser(user){
  currentUser = user;
  document.getElementById("loginScreen").style.display = "none";
  document.getElementById("appRoot").style.display = "block";
  document.getElementById("whoName").textContent = user.name + (user.role==="admin" ? " (Teacher)" : "");
  document.getElementById("whoAvatar").textContent = user.name.slice(0,1);

  const teamTabBtn = document.querySelector('.tab-btn[data-tab="team"]');
  if(user.role === "admin"){
    // Teacher gets a completely different page: only Reports + Literature.
    document.querySelector('.tab-btn[data-tab="today"]').style.display = "none";
    document.querySelector('.tab-btn[data-tab="roadmap"]').style.display = "none";
    teamTabBtn.textContent = "Reports";
    document.querySelectorAll(".tab-btn").forEach(b=>b.classList.remove("active"));
    teamTabBtn.classList.add("active");
    document.getElementById("mainToday").style.display = "none";
    document.getElementById("mainPapers").style.display = "none";
    document.getElementById("mainTeam").style.display = "block";
  } else {
    teamTabBtn.textContent = "Team Progress";
  }

  loadState(user.id, (state)=>{
    STATE = state;
    document.getElementById("layoutRoadmap").style.display = "none";
    document.getElementById("mainRoadmap").style.display = "none";
    renderAll();
    armRemindersIfEnabled();
    const first = document.querySelector(".day-card:not(.locked)");
    if(first) first.classList.add("open");
  });

  if("serviceWorker" in navigator){
    navigator.serviceWorker.register("sw.js").catch(()=>{});
  }
}

(function init(){
  initFirebase();
  renderLoginNames();
  if(!tryAutoLogin()){
    document.getElementById("loginScreen").style.display = "flex";
  }
})();
