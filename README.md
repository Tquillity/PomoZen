# PomoZen

[![CI](https://github.com/Tquillity/PomoZen/actions/workflows/ci.yml/badge.svg)](https://github.com/Tquillity/PomoZen/actions/workflows/ci.yml)

A privacy-first, offline-capable Pomodoro timer with ambient soundscapes. Built with React 19, TypeScript 6, and Tailwind CSS v4.

## Features

- **Offline-First**: Works entirely in your browser with no backend required
- **Privacy-First**: All data stored locally in your browser (localStorage)
- **Accurate Timing**: Web Worker-based timer prevents UI thread blocking and drift
- **Zen Mode**: Ambient nature sounds (rain, forest, white noise) for enhanced focus
- **Task Tracking**: Track your pomodoro sessions per task
- **Statistics**: Visual progress tracking with daily, weekly, monthly, and yearly views
- **Customizable**: Adjustable timer durations, theme colors, and presets
- **PWA Ready**: Installable as a Progressive Web App
- **Accessible**: Designed for WCAG 2.2 AA compliance with keyboard navigation, screen reader support, and proper ARIA attributes

## Tech Stack

- **Runtime/Build**: Node.js 22+, Vite 7
- **Framework**: React 19
- **Language**: TypeScript 6.0 (Strict Mode)
- **Styling**: Tailwind CSS v4 (CSS-first configuration)
- **State Management**: Zustand with persist middleware
- **Async Logic**: Web Workers via Comlink
- **Validation**: Zod for data integrity
- **Testing**: Vitest with Testing Library

## Architecture

**The Golden Rule**: *The UI is a reflection of the Store. The Store is updated by the Worker.*

- **Timer Engine**: Runs in a Web Worker (`src/workers/timer.worker.ts`) to prevent UI blocking
- **State Management**: Zustand stores with localStorage persistence
- **Data Flow**: Worker → Store → UI (unidirectional)
- **No Backend**: 100% client-side application

## Development

```bash
# Enable pnpm via Corepack (once per machine)
corepack enable

# Install dependencies
pnpm install

# Start development server
pnpm dev

# Run tests
pnpm test

# Build for production
pnpm build

# Preview production build
pnpm preview

# Lint code
pnpm lint
```

## Desktop App (Windows & Linux)

PomoZen also ships as a native desktop app built with [Tauri 2](https://tauri.app). It wraps the same React code in the system webview (WebView2 on Windows, WebKitGTK on Linux). The desktop build is fully offline and private: no analytics, no ads, no service worker. All data stays in the app's local storage.

### Download

Grab the installer for your system from the [Releases](https://github.com/Tquillity/PomoZen/releases) page:

| System | File | Install |
|--------|------|---------|
| Windows 10/11 | `PomoZen_x.y.z_x64-setup.exe` (or `.msi`) | Run the installer. The builds are not code-signed yet, so SmartScreen may ask you to click "More info → Run anyway". |
| Fedora / RHEL | `PomoZen-x.y.z-1.x86_64.rpm` | `sudo dnf install ./PomoZen-x.y.z-1.x86_64.rpm` |
| Other Linux | `.AppImage` or `.deb` | `chmod +x PomoZen*.AppImage && ./PomoZen*.AppImage` |

See [docs/desktop.md](docs/desktop.md) for SmartScreen, GNOME tray, Wayland shortcut, NVIDIA and AppImage notes.

### Building locally

Requires [Rust](https://rustup.rs) and the [Tauri system dependencies](https://tauri.app/start/prerequisites/) (on Fedora: `sudo dnf install webkit2gtk4.1-devel openssl-devel curl wget file libappindicator-gtk3-devel librsvg2-devel rpm-build`).

```bash
pnpm desktop:dev     # Run the desktop app with hot reload
pnpm desktop:build   # Build installers into src-tauri/target/release/bundle/
```

### Releasing

Bump `version` in `package.json` (and `src-tauri/Cargo.toml`), then push a tag:

```bash
git tag v1.2.0 && git push origin v1.2.0
```

The **Desktop Release** workflow builds Windows (`.exe`, `.msi`) and Linux (`.rpm`, `.deb`, `.AppImage`) installers and attaches them to a draft GitHub Release. Review it and click **Publish**. You can also run the workflow manually from the Actions tab to get the installers as artifacts without making a release.

## Project Structure

```
src/
├── components/     # React components
├── hooks/          # Custom React hooks
├── services/       # Business logic (workers, storage, events)
├── store/          # Zustand state management
├── types/          # TypeScript type definitions
├── utils/          # Utility functions
└── workers/        # Web Worker scripts
```

## License

See [LICENSE](LICENSE) file for details.

## Contributing

See [CLAUDE.md](CLAUDE.md) for project guidelines and architecture details.
