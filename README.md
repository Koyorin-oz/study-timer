# Focus Studio, with an AI study planner and automatic focus mode

## What this fork adds

This is a fork of [oomxxrr/study-timer](https://github.com/oomxxrr/study-timer), which built the timer, tasks, subjects, exams and stats. Their app already tracks *what* you study. This fork adds two things a student actually struggles with: **deciding when to study**, and **staying on the session once it starts**. Everything else still works the same way, with no account, no build step, and data kept in your browser.

**[→ Try the fork live](https://koyorin-oz.github.io/study-timer/)** · Changes are in [PR #1](https://github.com/Koyorin-oz/study-timer/pull/1).

<table>
  <tr>
    <td width="50%"><img src="screenshots/planner.png" alt="Study planner with a week of AI-proposed sessions" /></td>
    <td width="50%"><img src="screenshots/focus-auto.png" alt="Focus mode turning on by itself, with a message explaining why" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Built-in AI planning a week around exams and free time</sub></td>
    <td align="center"><sub>Focus mode switching on by itself when a session starts</sub></td>
  </tr>
</table>

**AI study planner, no key needed.**
- *Problem:* you know your exams and homework, but turning them into "what do I do at 17:00 on Tuesday" is the part that gets skipped.
- *What it does:* open **Planner**, type the hours you're free each day, and press **Generate plan**. The AI schedules urgent work first, spreads exam revision over the days before each exam, and mixes subjects. It works for everyone straight away, without signing up or pasting a key.
- *You stay in control:* sessions arrive as proposals you accept, edit or reject. The app checks every one and only allows slots inside your free time that don't clash with your calendar. Anything the AI invents outside those slots is thrown away.

**Your own key, or fully offline.**
- *Problem:* a shared AI can be busy, rate-limited, or not wanted at all.
- *What it does:* in *Settings → AI planner* you can use your own OpenAI, Claude, Gemini or OpenAI-compatible key, which is stored only in your browser and never included in backups. Or switch the planner to **Offline**, which runs entirely on your device. If the built-in AI is unreachable, the planner falls back to offline by itself, so Generate always gives you a plan.

**One plan, everywhere you look.**
- *Problem:* a timetable you don't see is a timetable you don't follow.
- *What it does:* accepted sessions show on the **Calendar**, in the dashboard's **Today's plan**, and in the `.ics` export for Google, Apple or Outlook calendars. Press ▶ on a session and the timer starts already linked to its subject and task. When the focus session ends, that session is marked done.

**Automatic focus mode.**
- *Problem:* a Pomodoro timer only measures time; it can't tell whether you spent the 25 minutes on the task or in another tab.
- *What it does:* as soon as a focus session starts, the timer goes fullscreen and locks the app to the session, with no button to press. A short message explains why the screen changed and what leaving does, then disappears after a few seconds. Switching tab, leaving fullscreen, another window taking focus or reloading each counts as a **lock break**. It either pauses the timer until you come back, or keeps it running and takes the time away off the session. Time spent elsewhere never counts as study.
- *Honest about limits:* browsers can't block Alt+Tab or other apps, so it detects them rather than pretending to block them. You can turn it off in *Settings → Timer*.

**A relay built so the shared key can't be abused.**
- *Problem:* a static site can't hide an API key, and an open proxy gets used as a free chatbot.
- *What it does:* the built-in AI goes through one small Vercel function, [`api/plan.js`](api/plan.js), that holds the key in an environment variable. It only accepts planning requests from this site, has a fixed model, prompt and output size, caps request size, rate-limits each visitor, and stores nothing. [Details and setup](#study-planner-ai).

<sub>Below is the original README by <a href="https://github.com/oomxxrr">oomxxrr</a>, updated to cover the new features.</sub>

---

<div align="center">

<img src="docs/banner.png" alt="Focus Studio" width="100%" />

<br />

**A study timer that got a bit out of hand.**<br />
**Pomodoro timer, to-do list, exam countdowns and stats, all in one tab. No sign-up, no ads.**

<br />

[![Deploy](https://github.com/Koyorin-oz/study-timer/actions/workflows/pages/pages-build-deployment/badge.svg)](https://github.com/Koyorin-oz/study-timer/actions/workflows/pages/pages-build-deployment)
![HTML](https://img.shields.io/badge/HTML-E34F26?logo=html5&logoColor=white)
![CSS](https://img.shields.io/badge/CSS-1572B6?logo=css&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-vanilla-F7DF1E?logo=javascript&logoColor=black)
![Frameworks](https://img.shields.io/badge/frameworks-none-7c6cf2)
![PWA](https://img.shields.io/badge/PWA-installable-5A0FC8?logo=pwa&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-ffd166)

### [→ Try it live](https://koyorin-oz.github.io/study-timer/)

[What this fork adds](#what-this-fork-adds) ·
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

Everything is saved in your browser. Nothing gets uploaded anywhere (except what you choose to send to the AI planner), and it works offline once you've opened it.

The live site counts anonymous visits with [GoatCounter](https://www.goatcounter.com): which page was opened, browser, screen size and country. It uses no cookies and stores no IP addresses or personal data, and none of your tasks or sessions. To turn it off in your own copy, set `GOATCOUNTER_CODE` to `""` in [`js/visits.js`](js/visits.js).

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
| | Focus lock | Locks you into the timer while a session runs: fullscreen, keyboard captured where the browser allows it, and leaving the tab, window or fullscreen pauses (or flags) the session. [More below](#focus-lock). |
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
| | Study planner | Builds a weekly timetable from your tasks, exams, deadlines and free time, with a built-in AI assistant (no key needed), your own AI key, or fully offline. You accept or edit each session. [More below](#study-planner-ai). |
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

## Study planner (AI)

The **Planner** page turns what you have to do into sessions on a weekly calendar.

1. Fill in **when you can study**: time windows for each day, like `17:00-20:00` or `10:00-12:30, 14:00-17:00`.
2. Press **Generate plan**. It looks at your open tasks (and how many sessions each one still needs), upcoming exams and deadlines, project deadlines, and what's already on your calendar.
3. The proposed sessions show up with dashed borders. Tick or cross each one, click one to change it, or press **Accept all**.
4. Accepted sessions appear on the Calendar, on the dashboard's *Today's plan*, and in the `.ics` export. Press ▶ on a session to start the timer already linked to its subject and task. When the focus session finishes, the planned session is marked done.

There are two engines:

- **AI assistant** (default). Plans from your subjects, tasks, exams and free slots, and you can give it notes like "Physics is my weakest subject". Out of the box it uses **Built-in AI**: no key, nothing to set up. In *Settings → AI planner* you can switch to your own key for OpenAI, Anthropic (Claude), Google Gemini, or any OpenAI-compatible URL (OpenRouter, Groq, a local Ollama).
- **Offline.** Runs on your device, with no account or network. It schedules earliest deadlines first, spreads exam revision over the days before the exam, and mixes subjects so you don't do the same one twice in a row. If Built-in AI is unreachable or over its limit, the planner falls back to this automatically.

Both engines can only use **free slots the app works out itself**: inside your availability, and not clashing with timed events or sessions you already accepted. Anything the AI returns outside those slots is thrown away, so it can't invent times.

**How Built-in AI works without exposing a key.** The site is static (GitHub Pages), so any key in its code would be public. Instead the browser talks to a small relay, [`api/plan.js`](api/plan.js), a Vercel function that holds the shared Google Gemini key in an environment variable. The relay:

- only does planning: the model (`gemini-3.5-flash-lite`), system prompt and output cap are fixed on the server, the incoming data is whitelisted and size-capped (64 KB), and only a cleaned-up `{ summary, sessions }` plan comes back. It can't be used as a general chatbot.
- only answers pages from allowed origins (`https://koyorin-oz.github.io`, `localhost`, plus any in `ALLOWED_ORIGINS`).
- rate-limits each IP address (8 plans per 10 minutes, 40 a day) and caps each server instance at 1,500 a day. These limits live in memory, so they're a first line of defence. Add a Vercel Firewall rate-limit rule for a hard cap.
- stores nothing. Google's API terms apply to what it forwards.

The relay's address is one constant, `BUILTIN_AI_URL` in [`js/ai.js`](js/ai.js).

**Your own key.** In *Settings → AI planner*, pick a provider and paste your key:

- It's stored only in your browser, in a separate `localStorage` entry. It is **never included in backups**, and it's sent only to the provider you picked.
- Turn off *Remember key* to keep it for the current tab only (better on shared computers).
- You pay the provider for what you use. Planning a few weeks on a small model costs a fraction of a cent.

### Deploying the relay

1. On [vercel.com/new](https://vercel.com/new), import this repository. Name the project `focus-studio-ai`, so it gets `https://focus-studio-ai.vercel.app` (otherwise update `BUILTIN_AI_URL`).
2. Leave **Framework Preset** on *Other* and **Root Directory** on `./`. There is no build step.
3. Under **Environment Variables**, add `GEMINI_API_KEY` with a key from [Google AI Studio](https://aistudio.google.com/apikey). Optional: `PLANNER_MODEL` (default `gemini-3.5-flash-lite`) and `ALLOWED_ORIGINS` (extra comma-separated origins).
4. Deploy, then press *Test connection* in *Settings → AI planner* on the live site.

## Focus lock

It's **on by default**: every focus session (each Pomodoro) locks by itself, with no button to press. A short message at the top explains why the screen switched to focus mode, then fades out after a few seconds. To turn it off, use the **Lock** button on the timer or *Settings → Timer → Focus lock*. When a focus session starts:

- The timer goes **fullscreen**, and in Chrome/Edge the **Keyboard Lock API** captures keys like `Esc` (you have to hold `Esc` to leave fullscreen).
- You can't open other pages of the app until the session ends, and closing or reloading the tab asks *"Leave site?"*.
- **Leaving is detected**: switching tab, minimising, another window taking focus, leaving fullscreen, or reloading. Each one is a *lock break*:
  - **Pause** (default): the timer stops the moment you leave. A screen asks you to come back, and it carries on from there.
  - **Flag & deduct**: the timer keeps going, but the time you were away is taken off the session and the session is saved with the number of lock breaks.
- *End session* saves the time you've done (like Skip) and unlocks.

**Limits (it's a web page):** browsers don't let a site block Alt+Tab / Cmd+Tab, the Windows key, other apps or your phone, and they show their own "press Esc to exit" message. So focus lock doesn't pretend to block them. It detects them and makes sure time spent elsewhere never counts. The keyboard capture only works in Chromium browsers, and fullscreen isn't available on iPhone (detecting when you leave still works there).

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
git clone https://github.com/Koyorin-oz/study-timer.git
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
├── api/plan.js           Built-in AI relay (Vercel function, holds the shared key)
├── vercel.json           Vercel settings for the relay
└── js/
    ├── app.js              Starts everything, page switching, shortcuts, Spotify
    ├── timer.js            The timer logic
    ├── focuslock.js        Focus lock: fullscreen, keyboard lock, leave detection
    ├── planner.js          Free slots, the built-in planner, checking AI plans
    ├── ai.js               Calls Built-in AI (the relay) or your own provider
    ├── prompt.js           The planner prompt, shared with the relay
    ├── storage.js          Saving, loading, backup and restore
    ├── visits.js           Anonymous visit counting (GoatCounter, no cookies)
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
        ├── planner.js
        ├── stats.js
        └── settings.js
```

</details>

## Preview

<table>
  <tr>
    <td width="50%"><img src="screenshots/planner.png" alt="Study planner" /><p align="center"><sub>Study planner with AI-proposed sessions</sub></p></td>
    <td width="50%"><img src="screenshots/focus-lock.png" alt="Focus lock" /><p align="center"><sub>Focus lock: leaving pauses the session</sub></p></td>
  </tr>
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
| `1` – `8` | Switch pages (not while focus lock is on) |

## What's next

- Syncing between devices
- An AI chat coach (the planner already uses AI to build your timetable)
- More themes

Found a bug or got an idea? Open an issue.

## License

[MIT](LICENSE)

<div align="center">
<br />
<img src="favicon.svg" width="48" alt="Focus Studio logo" />
<br />
<sub>Made by <a href="https://github.com/oomxxrr">oomxxrr</a>, edited by <a href="https://github.com/Koyorin-oz">Kxyorin</a></sub>
</div>
