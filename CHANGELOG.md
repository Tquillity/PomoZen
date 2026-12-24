# Changelog

All notable changes to PomoZen are listed here. The newest version is at the top.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and
PomoZen uses [semantic versioning](https://semver.org/). The desktop release
workflow copies the section for each version into the GitHub release and into
the update notes the app shows before it installs an update, so every release
needs a section here.

## [Unreleased]

### Fixed
- Space now starts the timer the same way the Start button does, so ticking
  and ambient sounds play for keyboard users too.
- The cycle meter no longer jumps to the next pomodoro while the finished one
  is running into overtime.
- Completing the active task stops it from collecting further pomodoros.
- A Flow session left running (overnight, laptop asleep) now stops by itself
  after 4 hours and logs at most 4 hours instead of the whole night.
- Turning off "Sound Effects" now also silences button clicks.
- Alarm, click, tick and ambient sounds are now stored by the website's
  offline cache, so they also play offline. On iPhone and iPad the alarm is
  unlocked by the first Start tap.
- Decoded breathing-voice audio is released after each session.
- The reflection card no longer disappears while you type a note when the
  mouse leaves it.
- Dragging a text selection out of a dialog no longer closes it.
- "Clear All" tasks now asks first.
- Blocks moved on a bigger screen are pulled back into view on a smaller one,
  and there is a "Reset layout" command in the command palette (Ctrl+K).
- Accessibility: names for the preset buttons, progress semantics for the
  daily goal bar and stats bars, stronger contrast for faint text, the task
  delete button is visible on touch screens, and the layout fits mobile
  browser toolbars.
- Importing a backup keeps your presets if the backup has none, resets any
  Flow or overtime run in progress, and no longer rejects a whole file over
  one unknown breathing-technique or routine id.
- "Factory reset" after a crash now clears every PomoZen store, not just three.
- The "data will not be saved" warning is shown when browser storage is
  unavailable (it used to fire before the app was listening).
- A corrupt-data copy is only reported as kept when it was actually saved.
- Desktop: settings and the Do Not Disturb restore file are written
  atomically; the mini timer window is opened off the UI thread (avoids a
  known Windows hang); the desktop build no longer carries the website's CSP.
- Releases are now created as drafts and published only after every
  installer and the update file are uploaded, so a failed build can no longer
  leave installed apps pointing at an incomplete release. CI runs the Rust
  unit tests.

## [1.8.1] - 2026-11-30

### Fixed
- The break card no longer offers breathing on ideas that aren't about
  breathing. After switching category (for example from Breathwork to
  Mindfulness), the buttons now follow the idea shown: "Guide me" starts its
  guided routine, and "Start guided breathing" only appears on breathing ideas.

## [1.8.0] - 2026-11-30

### Added
- Recorded voices (Kristen and Brian) for 31 guided break routines: squats,
  push-ups, sit-ups, plank, lunges, glute bridges, calf raises, wall sit,
  chair dips, jumping jacks and a mini circuit; desk stretches for the neck,
  chin, shoulders, chest, spine, hips, wrists and hamstrings, plus cat-cow;
  eye care (20-20-20, palming, blinking, near-far focus, eye circles); and
  mindfulness (5-4-3-2-1 grounding, body scan, a mindful minute, kind wishes,
  mindful tea or coffee, three good things). Choose "Guide me" on a break idea.
- Every count, hold and stretch is timed with the circle and a ring, and a
  pace or length choice is saved for each routine. Routines that start on the
  floor or in a stance give you a few seconds to get into position.

### Changed
- Holds the voice announces (like "two holds of thirty seconds") always last
  that long; the pace changes the rests instead.
- Pace steps are finer, so each pace option feels different.

## [1.7.0] - 2026-11-30

### Added
- Every breathing technique now has the recorded voices (Kristen and Brian):
  4-7-8, physiological sigh, coherent, longer exhale, energizing, alternate
  nostril, triangle and humming bee, alongside box breathing.
- Pace for each breathing technique, from Fastest to Slowest. The whole round
  stretches evenly, the timing of one round is shown, and a step never gets so
  short that the voice is cut off. Saved per technique.

### Changed
- The circle now follows the audio clock itself, including the delay of your
  speakers or Bluetooth headphones, so it moves exactly when you hear the cue.
- Physiological sigh fills the circle in two steps; energizing breaths stay
  quick at any pace with a calm rest in between.
- Length and pace choices work with the arrow keys like standard radio buttons.
- The setup screen shows exactly the round lengths and total time that will
  play, and the circle eases more naturally between breaths.
- If something else takes over the audio mid-session (a call, another app),
  the circle keeps going and the system voice reads the remaining cues.

## [1.6.3] - 2026-11-30

### Changed
- On wide screens the break idea card is now its own movable block, separate
  from the timer. By default it sits under the daily goal, or above the tasks
  when the goal is docked under the timer. Like the other blocks, it snaps into
  place, remembers where you put it, and follows the layout lock. It only
  appears during breaks.

### Fixed
- Moved blocks now keep their positions after the app restarts. Before this
  fix, the layout reset unless every block had been moved.

## [1.6.2] - 2026-11-30

### Added
- Every break idea now has its own icon on the break card, from squats and
  box breathing to watering the plants. All 60 are drawn in the same style as
  the category icons.

## [1.6.1] - 2026-11-30

### Added
- Snap-to alignment when you move layout blocks. While you drag, a block snaps
  to the centre of the window, to the edges and centres of the other blocks,
  and to equal spacing between its neighbours. Guide lines show what it lined
  up with, and spacing markers show the matching gaps in pixels.
- Hold Alt while dragging to move a block freely without snapping.

## [1.6.0] - 2026-11-30

### Added
- A much bigger break idea library: more than 60 ideas in 8 categories
  (Calisthenics, Desk stretches, Breathwork, Mindfulness, Eye care, Walk &
  fresh air, Water & posture and Home chores). Exercises come with a dose that
  fits a break and form tips.
- Pick the kind of ideas you want from a dropdown with icons on the break
  card, or choose "Mix it up". Your choice is saved and also in Settings.
- "Another idea" shows a different suggestion. Longer ideas only appear during
  long breaks.
- Guided breathing for 1 to 5 minutes with nine techniques: box, 4-7-8,
  physiological sigh, coherent, longer exhale, energizing, alternate nostril,
  triangle and humming bee breath. A voice guides every breath (female or
  male), and an optional soft background pad swells and settles with your
  breath, or one of the ambient sounds plays softly underneath.
- Box breathing is voiced by two natural ElevenLabs voices (female and male),
  bundled with the app so it works offline. The other techniques use your
  system voice for now and get their recorded voices in coming updates.

## [1.5.1] - 2026-11-30

### Changed
- On wide screens (1280 px and up) the main window uses three columns: daily
  goal on the left, the timer in the middle and tasks on the right. Everything
  fits on one screen, and a long task list scrolls inside its own card.
- The bottom bar with the old "v1.1" label is gone.

### Added
- Movable layout on wide screens. Click the lock button in the header to
  unlock, then drag the header, timer, daily goal or tasks by their handles (or
  use the arrow keys on a handle). Click the lock again to freeze the layout.
  "Reset layout" puts everything back.
- The daily goal card can dock under the timer for a two-column layout. Drop it
  on the timer, or use "Dock under timer" while the layout is unlocked.
- A "Your data" section in Settings with Export all data, Import data and the
  real app version. This replaces the Export and Import buttons from the bottom
  bar.

## [1.5.0] - 2026-11-30

### Added
- A "Check for updates" item in the tray menu, and a badge on the tray icon when
  an update is ready.
- Flow mode and overflow time are now shown in the tray and in the mini timer.
- Your session intention is shown in the tray.
- Action buttons on notifications, so you can act on them without opening the
  window.
- The timer can pause by itself when you step away from your computer.
- Optional Do Not Disturb during focus on GNOME (Fedora): other apps' notification
  banners are hidden while you focus and come back afterwards.
- A limit on how much time is counted when your computer sleeps during a
  session, so a closed laptop does not add hours of "focus".
- Daily automatic backups of your tasks, settings and statistics, with
  "Restore from backup" in Settings.
- The version number and a "Check for updates" button in Settings, and a short
  "Updated to" note after an update.
- A small dot on the Windows taskbar icon showing the current mode.
- Packaging for a Fedora COPR repository, so Fedora users can soon get updates with
  `dnf upgrade`.
- Groundwork for a Flathub release.
- Release notes like these are shown in the app before an update installs.

### Changed
- Your data is now saved in the app's own data folder, so it survives browser
  storage clean-ups.
- The Windows installer can be code-signed, which removes the "Windows protected
  your PC" warning once signing is switched on.
- The website loads much faster: sounds, analytics and rarely used dialogs now
  load only when they are needed.
- Better app icons on Android and other systems that crop icons into shapes.

### Fixed
- PomoZen recovers safely if its saved data is damaged, instead of losing
  everything or failing to start.

## [1.4.0] - 2026-11-30

### Added
- A session log and insights that show when and how well you focus.
- Tags for tasks.
- A planner that estimates when you will finish your task list.
- An intention prompt to set what you want to get done before each session.
- A command palette for quick keyboard access to every action.
- Flow mode, which lets you keep going when you are in the zone, and overflow
  time that counts how far past the timer you went.
- Commitment mode, which asks you to confirm before you give up on a session.
- Break coaching with guided breathing during breaks.
- A sound mixer to blend several ambient sounds, each with its own volume.
- A short welcome tour the first time you open the desktop app.
- A goal plant that grows as you reach your daily goal.

## [1.3.0] - 2026-11-30

### Added
- A tray icon with the time remaining and quick controls.
- Closing the window keeps PomoZen running in the tray, so your timer keeps
  going.
- The alarm now plays even when the window is hidden.
- Global keyboard shortcuts to start, pause and show the timer from any app.
- A small always-on-top mini timer.
- An option to start PomoZen when you log in.

### Changed
- A much smaller installer.

### Fixed
- The timer stays accurate when the window is hidden or the computer is busy.
- Accessibility fixes for keyboard and screen reader users.

## [1.2.0] - 2026-11-30

### Added
- Automatic updates for the desktop app. Updates are signed, so the app only
  installs updates that really come from PomoZen.

[1.5.0]: https://github.com/Tquillity/PomoZen/compare/v1.4.0...HEAD
[1.4.0]: https://github.com/Tquillity/PomoZen/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/Tquillity/PomoZen/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/Tquillity/PomoZen/releases/tag/v1.2.0
