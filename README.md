# ⚔️ VS Arena — 1v1 Tournament

1v1 fighting tournament bracket for the browser. Add fighters with photos, watch the matchmaking draw animate, crown a champion, and hear synthesized fight audio — all client-side, no build step, no dependencies.

## ✨ Features

- 🖼️ **Roster setup** — add fighters with face photos (auto-cropped square), edit or remove anytime
- 🎲 **Animated matchmaking draw** — slot-reel shuffle, clash streaks, screen shake, slam-in VS reveal
- 🏆 **Full bracket engine** — rounds, pairings, byes for odd counts, winner advancement, undo, champion detection
- 👑 **Win celebration** — animated crown, winner zoom, loser dim/shrink
- 🔊 **Grand fight audio** — Web Audio API synthesized cues (match found, VS gong, victory fanfare, round clear, champion anthem) with mute toggle and mobile unlock
- 📱 **Landscape-first** — big photo frames that dominate the viewport, with a rotate prompt for portrait phones
- 💾 **Persistence** — roster and mute state saved to localStorage

## 🚀 Run it

Just open `index.html` — or drop the folder into [Netlify Drop](https://app.netlify.com/drop). No install, no build.

## 🌐 Live on GitHub Pages

This app is hosted on **GitHub Pages**, so you can play it right in your browser — no download needed.

> 🔗 **Play here:** `https://<your-username>.github.io/<your-repo>/`

To enable it yourself: push the files to a GitHub repo → **Settings → Pages** → set source to the `main` branch (root) → save.

## ⚠️ Memory note

Roster data — including fighter photos — lives in your browser's **localStorage**. That means it's stored locally on *your* device and browser only:

- ✅ Refreshing the page **keeps** your roster and images (they're saved automatically)
- ❌ Clearing browser data / site data will remove them
- ❌ Switching browsers, devices, or using private/incognito mode starts fresh
- ❌ There's no server or account — nothing is uploaded or shared

So treat the roster as temporary: build it, play the tournament, and re-add fighters if you clear your browser data.

## 🗂️ Project structure
