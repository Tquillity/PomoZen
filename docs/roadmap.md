# PomoZen desktop: improvement roadmap

> Snapshot from 30 November 2026, written for the first desktop version. Many items have shipped since; see
> [CHANGELOG.md](../CHANGELOG.md) for what is done. The text below is unchanged.

Nov 30, 2026 · @Mikael

Three reviews ran in parallel against the Tauri desktop branch: product and competitors, desktop-native integration, and code quality. This doc merges them into one ranked plan. It is suggestions only; no code was changed.

## The short version

Right now PomoZen desktop is a very good website in a window. To become the best desktop pomodoro timer it needs three things, in this order:

1. **A timer you can trust with the window hidden.** Today a few real bugs can skip, double-count or silently miss an alarm, and closing the window stops everything.
2. **A real desktop presence.** Tray countdown, close-to-tray, global hotkey, actionable notifications, a mini always-on-top timer, auto-update.
3. **A product moat built on privacy.** A per-session history that enables deep, on-device insights, full data export, flow/overflow mode and an intention prompt. No competitor combines Rize-level insight with zero accounts, zero ads and an open data format.

Baseline health is good: lint is clean, 116 of 116 unit tests pass, and both the web and desktop builds succeed.

## Effort and impact key

Effort: **S** is under a day, **M** is one to three days, **L** is a week or more. Impact is how much a daily user would notice.

## Phase 1: Fix what's broken (do first)

These are confirmed bugs or problems that undermine a timer's one job. Most are small.

| # | Improvement | Why it matters | Impact | Effort |
| --- | --- | --- | --- | --- |
| 1 | **One source of truth for time.** Make `tick()` compute time left from `sessionEndAt` and ignore ticks when not running. | A tick arriving after pause, reset, mode switch or import changes the wrong session. After sleep, the wall-clock sync and the worker's catch-up tick can both subtract the sleep time, completing a phantom session and inflating stats (`useTimeStore.ts:189`, `useWallClockSync.ts`). | High | M |
| 2 | **Fix modal focus jumping every second.** Use store selectors in `useDocumentTitle`, `useTheme`, `useKeyboardShortcuts`, and keep `onClose` in a ref inside `Modal`. | The whole app re-renders each second, which re-runs the modal's focus trap and yanks keyboard focus to the first control while typing in Settings. A WCAG 2.4.3 failure, and wasted battery all day. | High | S |
| 3 | **Shrink the soundscapes.** Replace the three 57.6 MB hour-long MP3s with 2 to 5 minute seamless Opus loops. | The installer and binary are roughly 170 MB because Tauri embeds them. Loops would cut it about tenfold and speed up startup. | High | S |
| 4 | **Visible worker error state and recovery.** Add a `workerError` flag, a start timeout, and recreate the worker from `sessionEndAt`. | CLAUDE.md requires it, but today a dead worker leaves the timer frozen on "Pause" with no message. | High | M |
| 5 | **Alarm after catch-up.** Emit `timer:complete` when a session finished while the app was asleep or hidden, with a short "while you were away" note. | Users returning after sleep get no sound or notification and are silently moved on. | Med | S |
| 6 | **Don't reset the running session when editing durations.** Apply changes to the next session instead (`SettingsModal.tsx:58`). | Changing the break length mid-pomodoro throws away focus time. | Med | S |
| 7 | **Keyboard shortcut fixes.** Ignore when Ctrl, Cmd or Alt is held, when a dialog is open, and on key repeat. Only skip Space and Enter on buttons. | Ctrl+R resets the timer, Ctrl+F toggles focus mode, and all shortcuts die after clicking Start because focus stays on the button. | Med | S |
| 8 | **Protect user data on load.** Validate hydrated state with the existing Zod schemas, keep a backup of anything corrupt, and offer "export raw data" before Factory Reset. Stop writing the full history to localStorage every second. | One bad JSON blob currently gets replaced with defaults and history is lost forever. | High | M |
| 9 | **Strip web-only bits from desktop.** Title becomes "PomoZen" / "12:34 · Focus", hide SEO content (it says "runs in your browser"), drop ads.txt and pomo-ads.html, open external links in the system browser. | Polish; the app currently feels like a website. | Med | S |
| 10 | **Real desktop CSP and least privilege.** Set a strict CSP in `tauri.conf.json` (it is `null` now, so the web policy with GTM hosts and `unsafe-eval` applies) and replace `*:default` capability grants with explicit ones. | Security hygiene; also fixes a likely IPC fallback warning on Linux. | Med | S |

## Phase 2: Become a real desktop app

| # | Improvement | Why it matters | Impact | Effort |
| --- | --- | --- | --- | --- |
| 11 | **Rust-side session deadline.** Mirror `sessionEndAt` into Rust; a tokio timer fires the notification, sound and tray update even when the webview is throttled. | Webviews on Windows and Linux throttle hidden windows and Tauri can't turn that off there. A late alarm is the worst failure for a timer, and this is the prerequisite for close-to-tray. | High | M |
| 12 | **System tray with live countdown.** Menu with Start/Pause, Skip, Reset, mode, Show, Quit; icon colour per mode; countdown in tooltip (and as a label on Linux). | The single most expected desktop feature. On Fedora GNOME the tray needs the AppIndicator extension, so fall back gracefully. | High | M |
| 13 | **Close-to-tray and minimize-to-tray** (setting, default on). | Today closing the window kills the timer. | High | S |
| 14 | **Actionable native notifications.** "Start break", "Skip", "+5 min" buttons and click-to-focus, via `notify-rust` on Linux and WinRT toasts on Windows. | Lets users act without switching windows. The official plugin's action buttons are mobile-only. | High | M |
| 15 | **Always-on-top mini timer.** A small frameless window with time, intention and play/pause, toggled from tray or hotkey. | Loved in Pomofocus and others. Fully works on Windows; GNOME Wayland ignores always-on-top requests, so document the window menu option. | High | M |
| 16 | **Global hotkeys** for start/pause and show window. | Works on Windows. The plugin is X11-only, so on Wayland add a `pomozen --toggle` CLI flag (via single-instance) that users bind as a GNOME custom shortcut. | High | M |
| 17 | **Auto-update** with `tauri-plugin-updater`, signed with minisign, served from GitHub releases. Make the check visible or opt-in to honour the no-network promise. | Without it, users stay on old versions forever. Covers Windows installers and AppImage; rpm users need COPR or Flathub. | High | M |
| 18 | **Windows code signing** via Azure Artifact Signing or the free SignPath OSS programme. | Removes the SmartScreen "unknown publisher" scare. | High | M |
| 19 | **Durable data in the app data folder** via `tauri-plugin-store`, with one-time migration from localStorage and rotating automatic backups. Freeze the app `identifier`. | Data now lives inside the webview profile; changing the identifier or uninstalling can silently wipe it. | High | M |
| 20 | **Native save/open dialogs** for export and import. | Blob downloads behave inconsistently in WebView2 and WebKitGTK. | Med | S |
| 21 | **Sleep, resume and idle awareness.** Listen for OS sleep/resume and resync; optional auto-pause after N minutes idle. | Makes the timer honest across laptop lid closes. | Med | M |
| 22 | **Taskbar progress bar** and Windows overlay icon. | A glanceable countdown without opening anything. Shows on Windows and KDE/Dash-to-Dock, not vanilla GNOME. | Med | S |
| 23 | **Fedora packaging.** Flatpak for Flathub, a COPR repo, bundle GStreamer in the AppImage and add audio and appindicator deps to the rpm. | Audio may be silent on some distros today; Flathub is where Fedora users look. | Med | M |
| 24 | **Startup polish.** Hidden window plus theme background until first render; offline WebView2 installer option. | No white flash; installs on offline Windows 10. | Med | S |
| 25 | **Autostart** (opt-in, start minimized to tray). | Expected for an always-on utility. | Low | S |
| 26 | **Do Not Disturb during focus** (opt-in). GNOME can be toggled; Windows has no public API, so only read the state and stay quiet. | Nice to have, platform-limited. | Low | M |

## Phase 3: Win on product

| # | Improvement | Why it matters | Impact | Effort |
| --- | --- | --- | --- | --- |
| 27 | **Session log.** Store each session (start, end, mode, task, tag, completed or abandoned, note) and derive daily counts from it, with a store migration. | The foundation for almost everything below. Also fixes stats being calculated as count times *current* duration, so changing 25 to 50 minutes currently doubles all past focus time. | High | M |
| 28 | **Full data export and import** (tasks, sessions, settings) as JSON and CSV, with confirmation and an automatic backup before overwriting. Loosen the import caps that will reject long-time users' own backups. | Today only settings export. Owning your data is the privacy promise. | High | S |
| 29 | **Intention prompt** at Start ("What will you do?", defaults to the active task), shown under the timer and in the tray. | Session's signature feature. | High | S |
| 30 | **Overflow and Flow mode.** Keep counting past 00:00, plus an optional count-up mode that suggests a break of one fifth of time worked. | The top complaint about pomodoro timers is that they break flow. | High | M |
| 31 | **Today planner.** Drag to reorder, "finish at" time from remaining estimates, carry unfinished tasks to tomorrow. | Pomofocus and Focus To-Do users rely on it. | High | M |
| 32 | **Richer on-device insights.** Yearly heatmap, best hours of day, average focus length, estimate accuracy, weekly review. | "Rize-quality insight, 100% on device" is the gap nobody fills. | High | M |
| 33 | **Tags and projects** with a time-by-tag breakdown. | Table stakes in Focus To-Do and Session. | High | M |
| 34 | **Configurable long-break interval** (2 to 8). | Every competitor has it; it's hardcoded to 4. | Med | S |
| 35 | **Command palette (Ctrl+K)** and more shortcuts with a `?` cheat sheet. | Desktop power users and keyboard-only users. | Med | S |
| 36 | **Optional reflection** after a session: one-tap rating and a note, never blocking auto-start. | Builds the insight data; Session users love it. | Med | S |
| 37 | **Log or edit a session after the fact.** | A frequent request in Session reviews. | Med | S |
| 38 | **Sound mixer** with layered tracks, a few more offline loops (café, brown noise, fireplace) and an optional ticking sound. | Three tracks is thin next to competitors. | Med | M |
| 39 | **Commitment mode.** Optionally hide or confirm Reset and Skip during focus, and count abandoned sessions honestly. | Flow's commitment mode. | Med | S |
| 40 | **Break coaching.** Short prompts (stretch, water, 20-20-20) or a one-minute breathing animation, respecting reduced motion. | Makes breaks restorative. | Med | S |
| 41 | **Saved routines**, such as 50/10 then 30 email. | Focused Work's differentiator; helps ADHD users. | Med | M |
| 42 | **Light onboarding**: pick a rhythm, a daily goal and a sound. | First-run clarity. | Low | S |
| 43 | **Gentle progress visual**, like a plant growing across the daily goal, with no punishment. | Forest's charm without its guilt mechanics. | Low | S |

## Engineering hygiene (do alongside)

- **Tests for the risky paths**: the worker with fake timers, store migrations, corrupt-JSON hydration, stale tick after pause, the sleep race, the modal focus trap, and export-import round trip. The worker currently has zero tests.
- **CI**: add `cargo check`, `clippy` and `fmt` for `src-tauri` on every PR (Rust is only compiled at release time today), a Chromium-only Playwright job, type-aware ESLint (`no-floating-promises`), and lint plus tests before the release workflow bundles.
- **Accessibility**: one polite `role="status"` announcement on session complete, `role="alert"` on the storage error toast, and darker default mode colours (white on the short-break teal is about 2.8:1, below AA) with a contrast guard for custom colours.
- **CLAUDE.md compliance**: replace hardcoded colours (`bg-red-600`, `bg-green-500`, `bg-[#1f1f1f]` and others) with CSS variables and move the mode-switch and duration-reset rules into stores.
- **Bundle**: lazy-load the import/export code (it pulls Zod into the first chunk) and the guide modal.

## What not to build

- No accounts, cloud sync or telemetry by default. If sync ever comes: opt-in, end-to-end encrypted, bring-your-own (file or WebDAV).
- No ads, upsells or paywalled core features in the desktop app.
- No punishment mechanics: no dying trees, red broken streaks or guilt notifications. Allow rest days.
- No automatic app, URL or screen tracking.
- No mandatory end-of-session overlays; reflection stays optional.
- No AI coach that needs a network.
- Keep Start, Pause and Reset one click or key away; don't bury them.

## Suggested first sprint

Items 1 to 8 plus 11, 12 and 13. That makes the timer trustworthy, the installer small, and gives PomoZen its tray and close-to-tray, which is the moment it stops feeling like a website. The second sprint would be 14 to 19 (notifications, mini window, hotkeys, auto-update, signing, durable data), then the product phase starting with the session log and full export.

## Sources

- [Timing: best pomodoro apps for Mac 2026](https://timingapp.com/blog/best-pomodoro-apps-for-mac/)
- [Session on the App Store](https://apps.apple.com/us/app/session/id1521432881)
- [Forest review (Headway)](https://makeheadway.com/blog/forest-app-review/)
- [Super Productivity on GitHub](https://github.com/johannesjo/super-productivity)
- [Flowmo: why pomodoro doesn't work](https://dev.to/flowmo/why-pomodoro-doesnt-work-try-this-alternative-2no9)
- [Pomofocus on Product Hunt](https://www.producthunt.com/posts/pomofocus)
- [Rize review on AppSumo](https://appsumo.com/products/marketplace-rize/reviews/insightful-but-no-local-data-storage-opt-162503/)
