# EKEEP

![Built with Gemini AI](https://img.shields.io/badge/Built%20with-Gemini%20AI-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white)

> Designed, built, and refined in collaboration with **Google Gemini** & **Antigravity**.


**100% offline-first personal life tracker for Android.**  
No accounts. No cloud sync. No ads or trackers. Everything is stored locally on your device in SQLite.

## Download APK

Grab the latest standalone Android APK from GitHub Releases:  
[Download Latest Release](https://github.com/AshwajeetPatil/ekeep/releases/latest)

## Features

- **Timeline** — Today's greeting, `Next Up` priority card, subscription & trial overview, filterable upcoming window (`7d` / `14d` / `30d` / `All`), search, and undo snackbar.
- **Voice Quick-Log** — On-device speech recognition with an inline listening dock and editable draft review to log multiple groceries, bills, reminders, or routines in one go.
- **E-Pantry & 2-Cylinder LPG Radar** — Track daily staples with `Fresh` / `Running Low` / `Out` states, quantity steppers, learned restock pace, `Quick Bag` multi-add, a 2-cylinder LPG lifecycle (`full` → `empty` → `booked` → `full`, plus 1-cylinder mode and `+5d` extend), and a shareable Shopping List.
- **Household Upkeep** — Grouped recurring home maintenance (`Water & Kitchen`, `Cooling & Appliances`, `Home Care`, `Other`) with flexible service windows and history logs.
- **Vehicle Service Booklets** — Track free/paid service stages by both time and kilometers, odometer updates, tyre air checks, PUC, and insurance renewals (plus voice/paste booklet entry).
- **Subscriptions & Trials** — Separate INR & USD monthly burn totals, active free trial tracking, promo/one-time passes (`No Auto-Renew`), and optional no-billing-date entries.
- **Birthdays & Celebrations** — Month-wise birthday directory with optional birth years, calculated ages, gift ideas, and annual celebrations.
- **Appointments** — Timed schedule cards in 12-hour format with location and countdowns.
- **Daily Routines** — Ruled notebook checklist with tap-to-scratch progress and scheduled daily local alerts.
- **Category-Aware Notification Actions** — Actionable Android buttons tailored per category (e.g., `Restocked` / `Add List` / `+1d`, `Booked` / `+5d`, `Renewed` / `+1d`, `Convert` / `+1d`, `Serviced` / `+3d`, `Done` / `+15m` / `+1h`, `Wished` / `+2h`, `Done` / `+30m`) with haptic + notification-shade confirmation.
- **JSON Backup & Restore** — Export, preview, import, or clear all local SQLite data anytime from Settings.
- **Dark & Light Mode** — Choose your theme during first-run onboarding or anytime in Settings.

## Tech Stack

- **Expo** (`~58.1.2`) & **React Native** (`0.88.2`) with **React** (`19.3.0`) and **TypeScript** (`~6.0.3`)
- **Storage**: `expo-sqlite` (on-device WAL database)
- **Notifications**: `expo-notifications` (local channels + category actions)
- **Voice**: `expo-speech-recognition` (on-device Android speech recognizer)
- **Graphics & Icons**: `react-native-svg` & `lucide-react-native`

## Local Setup

```bash
npm install
npx expo start
```

> **Note:** Because EKEEP uses `expo-speech-recognition` and `expo-dev-client`, you need an Android development build (or release APK) to test voice logging and full notification actions — Expo Go does not include those native modules.

## Bug Reports & Feedback

- **Report a Bug / Issues:** [github.com/AshwajeetPatil/ekeep/issues](https://github.com/AshwajeetPatil/ekeep/issues)
- **Feedback & Ideas:** [github.com/AshwajeetPatil/ekeep/discussions](https://github.com/AshwajeetPatil/ekeep/discussions)
- **Source Code:** [github.com/AshwajeetPatil/ekeep](https://github.com/AshwajeetPatil/ekeep)
