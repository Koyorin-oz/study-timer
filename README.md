# Focus Studio

**A Pomodoro timer, task manager, revision planner and focus-stats dashboard in one browser tab, for students and professionals.**

🔗 **Live demo:** https://oomxxrr.github.io/study-timer/

![Focus Studio dashboard](screenshots/dashboard.png)

Built with plain **HTML, CSS and JavaScript**: no frameworks, no build step, no backend. Everything is saved privately in your browser.

---

## Features

### ⏱️ Timer
- Pomodoro presets: **25/5**, **50/10** and **90/20 deep work**, or your own times
- Start, pause, resume, reset and skip, plus automatic long breaks after *N* sessions
- Optional auto-start for breaks and focus sessions
- **Circular progress ring**, session counter and "ends at" time
- **Stopwatch mode** with break reminders
- **Full-screen focus mode** (press `F`)
- **Distraction counter**, and a "focus guard" that counts leaving the tab as a distraction
- Session notes, and linking each session to a subject and task
- Alarm sounds (bell, chime, digital, soft, or upload your own) and desktop notifications
- **Stays accurate in background tabs** (see *How it works* below)

### 🎧 Focus sounds
- Ambient sounds you can mix: **rain, fireplace, café, white noise, nature**. They are generated live with the Web Audio API, so the app ships no audio files
- **Spotify player** docked in the corner. Paste any playlist link and it keeps playing while you move around the app

### ✅ Tasks
- Add, edit, complete and delete tasks (with undo)
- Priorities, due dates, descriptions, task types (homework, revision, assignment, work) and estimated sessions
- Grouped into *Overdue / Today / Tomorrow / Next 7 days / Later*
- Search, filters, sorting and a completion progress bar
- "Plan for today" ☀️ and one-click "focus on this task" ▶️

### 🎓 For students
- Subjects from **IGCSE, GCSE, A-Level, IB Diploma, AP, SAT and American High School**
- **Exam countdown**, plus an automatic **revision planner** that spreads sessions over the days before an exam
- Homework tracker, daily study targets and time per subject
- **Weekly revision overview**

### 💼 For professionals
- Projects with deadlines, progress and time tracking
- Work task lists, meeting reminders and deep-work sessions

### 📊 Statistics
- Daily, weekly, monthly and all-time reports
- Focus per day, a **GitHub-style consistency heatmap**, a 12-week trend line and a subject/project breakdown
- Goals, streaks, best day, distractions and change compared with the previous period
- Full session history, with **CSV export**

### ✨ Study Coach
A built-in, rule-based assistant that suggests your **next best task**. It weighs deadlines, priority, upcoming exams and what you planned for today. It also gives tips: overdue work, subjects you've neglected, how far you are from your goal, distraction trends and the time of day you focus best.

### 🎨 Design & extras
- Dark and light mode (or follow the system setting) with 6 accent colours
- Responsive on desktop, tablet and phone (sidebar → icon rail → bottom navigation)
- Customisable dashboard, daily motivation line and keyboard shortcuts
- Calendar with exams, meetings, deadlines and study time, **exportable to Google, Apple or Outlook Calendar (.ics)**
- Backup and restore (JSON), plus sample data to explore the app

| Timer | Statistics |
|---|---|
| ![Timer](screenshots/timer.png) | ![Statistics](screenshots/stats.png) |

| Tasks | Calendar |
|---|---|
| ![Tasks](screenshots/tasks.png) | ![Calendar](screenshots/calendar.png) |

| Light mode | Mobile |
|---|---|
| ![Light mode](screenshots/dashboard-light.png) | ![Mobile](screenshots/mobile.png) |

---

## How it works

**An accurate timer.** Browsers slow down `setInterval` in background tabs, so a timer that subtracts 1 every second drifts. Focus Studio instead stores the exact moment the phase **ends** (`endsAt`) and calculates `remaining = endsAt - Date.now()` on every tick. A tiny Web Worker keeps ticking reliably in the background. The timer state is saved, so even a page refresh doesn't lose a running session.

**One source of truth.** All data lives in one object in `storage.js`. Screens read it with `getState()` and change it with `update()`, which saves to `localStorage` and redraws the current screen.

**No libraries.** The charts are hand-drawn SVG, the icons are inline SVG, and the sounds are synthesised with the Web Audio API.

## Project structure

```
study-timer/
├── index.html          # App shell: sidebar, page container, music panel
├── favicon.svg
├── css/style.css       # Design system, dark/light themes, responsive layouts
└── js/
    ├── app.js          # Start-up, routing, shared actions, shortcuts, reminders, Spotify
    ├── storage.js      # State + localStorage (load, save, migrate, import/export)
    ├── timer.js        # Pomodoro + stopwatch engine (timestamp based)
    ├── sound.js        # Alarm sounds and ambient sound generator
    ├── analytics.js    # Stats calculations + Study Coach rules
    ├── charts.js       # SVG bar, donut, line, heatmap and ring charts
    ├── actions.js      # Forms: tasks, subjects, projects, events, revision planner
    ├── components.js   # Reusable HTML pieces (task rows, cards, chips)
    ├── ui.js           # Modals, toasts, confirm dialogs, notifications
    ├── data.js         # Qualifications, presets, colours, quotes
    ├── icons.js        # Icon set
    ├── utils.js        # Date and formatting helpers
    └── views/          # One file per page: dashboard, timer, tasks, subjects,
                        # calendar, stats, settings
```

## Run it locally

The app uses JavaScript modules, so it needs to be served over HTTP (opening the file directly won't work):

- **VS Code:** install the *Live Server* extension → right-click `index.html` → *Open with Live Server*
- **Python:** `python -m http.server` in the project folder, then open http://localhost:8000

## Keyboard shortcuts

| Key | Action |
|---|---|
| `Space` | Start / pause |
| `R` / `S` | Reset / skip |
| `D` | Log a distraction |
| `F` | Full-screen focus mode |
| `N` | New task (Tasks page) |
| `M` | Music panel |
| `1`–`7` | Switch pages |

## Limitations & ideas

- Data is stored per browser. Use *Settings → Backup* to move between devices.
- A web page can't block other websites, so the "focus guard" counts tab switches instead.
- Calendar sync is one-way (.ics export).
- Ideas for the future: offline support (PWA), an optional AI chat coach, cloud sync.

## Licence

MIT. See [LICENSE](LICENSE).
