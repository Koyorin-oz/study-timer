<div align="center">

<img src="docs/banner.png" alt="Focus Studio" width="100%" />

<br />

**A study timer that got a bit out of hand.**<br />
**Pomodoro timer, to-do list, exam countdowns and stats, all in one tab. No sign-up, no ads.**

<br />

[![Deploy](https://github.com/oomxxrr/study-timer/actions/workflows/pages/pages-build-deployment/badge.svg)](https://github.com/oomxxrr/study-timer/actions/workflows/pages/pages-build-deployment)
![HTML](https://img.shields.io/badge/HTML-E34F26?logo=html5&logoColor=white)
![CSS](https://img.shields.io/badge/CSS-1572B6?logo=css&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-vanilla-F7DF1E?logo=javascript&logoColor=black)
![Frameworks](https://img.shields.io/badge/frameworks-none-7c6cf2)
![PWA](https://img.shields.io/badge/PWA-installable-5A0FC8?logo=pwa&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-ffd166)

### [→ Try it live](https://oomxxrr.github.io/study-timer/)

[Overview](#overview) ·
[How a session goes](#how-a-session-goes) ·
[Features](#features) ·
[How the timer works](#how-the-timer-works) ·
[Running it](#running-it) ·
[Preview](#preview)

<br />

<img src="docs/demo.gif" alt="Picking a task from the Study Coach, running a focus session, adding a task, checking stats and switching colours" width="880" />

<sub>Starting a task from the Study Coach, a focus session finishing, adding a task, the stats page and the colour themes.</sub>

</div>

## Overview

I wanted a Pomodoro timer for revising, and every app I tried was either full of ads, wanted an account, or didn't know what an exam was. So I made my own, and then kept adding stuff.

You pick your subjects, add your tasks and exams, and press start. The timer remembers what you were working on, so at the end of the week you can see exactly how long you spent on each subject (and which ones you've been avoiding).

There's a **Study Coach** on the dashboard that looks at your deadlines and exams and tells you what to do next. It's just rules, not AI, but it's honestly pretty good at catching the thing you forgot about.

Everything is saved in your browser. Nothing gets uploaded anywhere, and it works offline once you've opened it.

## How a session goes

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="screenshots/dashboard.png" alt="Dashboard" />
      <p><b>1. See what's on.</b> Today's goal, your streak, what's due and how many days until each exam. The coach suggests what to start with.</p>
    </td>
    <td width="50%" valign="top">
      <img src="screenshots/timer.png" alt="Timer" />
      <p><b>2. Pick a task and press start.</b> 25/5, 50/10 or 90/20, or your own times. Put some rain or café sounds on, or your Spotify.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="screenshots/focus-mode.png" alt="Full-screen focus mode" />
      <p><b>3. Go full screen.</b> Press <code>F</code> and everything else disappears. Switching tabs counts as a distraction, so no sneaky YouTube.</p>
    </td>
    <td width="50%" valign="top">
      <img src="screenshots/stats.png" alt="Statistics" />
      <p><b>4. See how you did.</b> Time per day and per subject, streaks, a heatmap like the one on GitHub, and whether you're doing better than last week.</p>
    </td>
  </tr>
</table>

## Features

| Area | Feature | Details |
|---|---|---|
| **Timer** | Presets | 25/5, 50/10, 90/20 deep work, or set your own focus and break lengths. |
| | Long breaks | A longer break after every few sessions (you pick how many). |
| | Auto-start | Optionally starts the break, or the next session, by itself. |
| | Stopwatch | For when you don't want a countdown. Reminds you to take a break after a while. |
| | Focus mode | Full screen, just the timer. Press `F`. |
| | Distractions | A button to log them, and leaving the tab counts automatically. |
| | Sounds | Bell, chime, digital, soft, or upload your own. Desktop notifications too. |
| **Music** | Ambient sounds | Rain, fireplace, café, white noise and nature. Mix them however you like. |
| | Spotify | Paste a playlist link and it plays in the corner. It keeps going when you change page. |
| **Tasks** | The basics | Add, edit, tick off and delete (with undo). |
| | Details | Subject, priority, due date, type (homework, revision, work…), notes and how many sessions you think it'll take. |
| | Today | Tap ☀️ to plan a task for today. Tap ▶️ to start a timer on it. |
| | Sorting | Grouped into overdue, today, tomorrow, this week and later. Search and filters too. |
| **Study** | Subjects | IGCSE, GCSE, A-Level, IB Diploma, AP, SAT and American High School. |
| | Exam countdown | Days left for every exam, on the dashboard. |
| | Revision planner | Give it an exam and your topics and it spreads revision sessions over the days before. |
| | Weekly overview | Time spent on each subject this week, side by side. |
| **Work** | Projects | Deadlines, progress and time tracked per project. |
| | Meetings | Add them to the calendar with a reminder. |
| **Stats** | Reports | Week, month and all time, with arrows showing if you're up or down. |
| | Charts | Per day, per subject, a 20-week heatmap and a 12-week trend. |
| | History | Every session you've done, with notes. Export to CSV. |
| **Other** | Calendar | Exams, deadlines, meetings and study time on one calendar. Export to Google, Apple or Outlook. |
| | Looks | Dark and light mode and 6 accent colours. Works on phones. |
| | App | Install it on your phone or laptop. Works offline. |
| | Backup | Download your data and restore it on another device. |

## How the timer works

The timer is a small state machine. Each focus session ends in a break, and every few sessions the break is a long one.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Focus
    Focus --> ShortBreak: session done
    Focus --> LongBreak: every 4th session
    ShortBreak --> Focus: break over
    LongBreak --> Focus: break over
    Focus --> ShortBreak: skip (time so far is saved)
```

Each phase can be **idle**, **running** or **paused**.

**It doesn't count down.** That sounds weird, but browsers slow down timers in background tabs, so taking 1 off every second goes wrong if you switch tabs. Instead, when you press start it saves the exact time the session *ends* (`endsAt`). Every tick just works out `endsAt - now`. However late a tick comes, the number on screen is right.

```js
// press start
t.endsAt = Date.now() + t.remaining;

// every tick
const remaining = t.endsAt - Date.now();
if (remaining <= 0) complete();
```

**It keeps ticking in the background.** The ticks come from a tiny Web Worker, which browsers don't slow down as much as a normal `setInterval`.

**Refreshing doesn't break it.** The timer's state is saved, so if you reload the page mid-session it carries on from where it was.

## Other things I found interesting

**One place for all the data.** Everything lives in one object in `storage.js`. Screens read it with `getState()` and change it with `update()`, which saves it and redraws the page. That made bugs a lot easier to find.

**No libraries.** The charts are SVG I draw myself, the icons are SVG too, and the rain, fire and café sounds are generated in code with the Web Audio API, so there are no audio files.

**Works offline.** A service worker saves the app's files, so it still opens without internet. When you're online it always grabs the newest version first.

## Tech stack

| Part | What I used |
|---|---|
| App | HTML, CSS and JavaScript modules. No frameworks, no build step |
| Charts | Hand-drawn SVG |
| Sound | Web Audio API |
| Saving | `localStorage` |
| Offline | Service worker + web app manifest |
| Music | Spotify's embed player |
| Hosting | GitHub Pages |

## Running it

It uses JavaScript modules, so you can't just double-click `index.html`. You need a local server:

```bash
git clone https://github.com/oomxxrr/study-timer.git
cd study-timer
python -m http.server
```

Then open `localhost:8000`. Or in VS Code, install **Live Server**, right-click `index.html` and choose *Open with Live Server*.

Click **"explore with sample data"** on the welcome screen to see it filled in.

## Project structure

<details>
<summary>Open the tree</summary>

```text
├── index.html              The page itself: sidebar, content area, music panel
├── css/style.css           All the styling, dark and light mode, phone layout
├── sw.js                   Service worker (offline)
├── manifest.webmanifest    App name and icons for installing
├── icons/                  App icons
├── docs/                   Banner and demo GIF for this README
├── screenshots/
└── js/
    ├── app.js              Starts everything, page switching, shortcuts, Spotify
    ├── timer.js            The timer logic
    ├── storage.js          Saving, loading, backup and restore
    ├── analytics.js        Stats maths and the Study Coach
    ├── charts.js           Bar, donut, line, heatmap and ring charts
    ├── sound.js            Alarms and ambient sounds
    ├── actions.js          Forms for tasks, subjects, projects and events
    ├── components.js       Bits of HTML used on lots of pages
    ├── ui.js               Pop-ups, toasts and notifications
    ├── data.js             Subjects, presets, colours, quotes
    ├── icons.js            Icons
    ├── utils.js            Date and formatting helpers
    └── views/              One file per page
        ├── dashboard.js
        ├── timer.js
        ├── tasks.js
        ├── subjects.js
        ├── calendar.js
        ├── stats.js
        └── settings.js
```

</details>

## Preview

<table>
  <tr>
    <td width="50%"><img src="screenshots/tasks.png" alt="Tasks" /><p align="center"><sub>Tasks, grouped by when they're due</sub></p></td>
    <td width="50%"><img src="screenshots/calendar.png" alt="Calendar" /><p align="center"><sub>Calendar with exams and study time</sub></p></td>
  </tr>
  <tr>
    <td width="50%"><img src="screenshots/subjects.png" alt="Subjects" /><p align="center"><sub>Subjects and the weekly overview</sub></p></td>
    <td width="50%"><img src="screenshots/settings.png" alt="Settings" /><p align="center"><sub>Settings</sub></p></td>
  </tr>
  <tr>
    <td width="50%"><img src="screenshots/dashboard-light.png" alt="Light mode" /><p align="center"><sub>Light mode</sub></p></td>
    <td width="50%"><img src="screenshots/onboarding.png" alt="Welcome screen" /><p align="center"><sub>Picking your subjects on the first visit</sub></p></td>
  </tr>
</table>

### On a phone

<table>
  <tr>
    <td width="33%"><img src="screenshots/mobile-timer.png" alt="Timer on a phone" /><p align="center"><sub>Timer</sub></p></td>
    <td width="33%"><img src="screenshots/mobile-dashboard.png" alt="Dashboard on a phone" /><p align="center"><sub>Dashboard</sub></p></td>
    <td width="33%"><img src="screenshots/mobile-tasks.png" alt="Tasks on a phone" /><p align="center"><sub>Tasks</sub></p></td>
  </tr>
</table>

## Shortcuts

| Key | What it does |
|---|---|
| `Space` | Start / pause |
| `R` / `S` | Reset / skip |
| `D` | Log a distraction |
| `F` | Full-screen focus mode |
| `M` | Music panel |
| `N` | New task (on the Tasks page) |
| `1` – `7` | Switch pages |

## What's next

- Syncing between devices
- An AI chat coach
- More themes

Found a bug or got an idea? Open an issue.

## License

[MIT](LICENSE)

<div align="center">
<br />
<img src="favicon.svg" width="48" alt="Focus Studio logo" />
<br />
<sub>Made by <a href="https://github.com/oomxxrr">oomxxrr</a></sub>
</div>
