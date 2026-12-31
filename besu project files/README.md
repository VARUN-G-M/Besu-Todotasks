# Besu

A calm, lightweight, always-on-top floating to-do, habit, and day-planner widget for **Windows 10/11** built with **Tauri 2**, **React**, **TypeScript**, **Tailwind CSS**, and **chrono-node**.

## Features

- **Two frameless transparent windows**
  - `72×72` floating squircle icon (`56×56` icon, pending badge capped at `99+`, `>5px` drag vs. click, multi-monitor & DPI position persistence, auto-recovery if a monitor disconnects).
  - `360px` wide (max `520px` high) floating panel that opens beside the icon and flips/clamps inside the monitor's work area.
- **Tasks**: `Today` (including overdue & undated), `Upcoming`, and `All` views; auto-focused quick-add input (`"Call plumber Friday 3pm !high"`) with removable detected date chip; animated checkbox & strikethrough; double-click inline edit; drag reorder; priority & due-today toggles; collapsible Completed section with Clear Completed.
- **Habits**: Add, edit, delete, reorder; daily or chosen weekdays; one-tap check-off; 7-day dot row & streaks where unscheduled rest days never break your streak and today isn't missed until midnight.
- **Plan**: 6 AM–11 PM 30-minute timeline (extending if tasks fall outside), `"now"` line, drag tasks onto slots, move, resize (default 30 minutes), side-by-side overlaps, and unschedule without deleting.
- **System & Privacy**: 5-second Undo for deletes and Clear Completed, `Ctrl+Alt+B` global quick-add (non-crashing if already bound), `Esc` collapse, system tray (`Show/Hide`, `Launch at Startup` off by default, `Quit`), panel header `Quit Besu` button & icon right-click menu, single-instance lock, atomic `besu-tasks.json` + `.bak` backup in AppData, local-time midnight rollover, zero telemetry or network calls.

## Repository Structure

```text
├── src/            # React + TypeScript + Tailwind frontend
├── src-tauri/      # Tauri 2 Rust backend (windows, tray, shortcuts, atomic storage)
├── tests/          # Vitest unit & component integration tests
├── website/        # Static showcase website with interactive widget demo
└── .github/        # Automated Windows NSIS/MSI release workflow
```

## Prerequisites (Building Locally on Windows)

- **Node.js** 20+ and **npm**
- **Rust** (`rustup`, `rustc`, `cargo`)
- **Visual Studio 2022 Build Tools** (Desktop development with C++ + Windows 10/11 SDK)
- **Microsoft Edge WebView2 Runtime** (pre-installed on Windows 11 and modern Windows 10)

## Development & Build Commands

```bash
npm install
npm test
npm run tauri dev
npm run tauri build
```

Rust backend unit tests:

```bash
cargo test --manifest-path src-tauri/Cargo.toml
```

## Showcase Website

Open [`website/index.html`](website/index.html) directly in a browser or publish the `website/` folder using GitHub Pages.

## Publishing Windows Installers via GitHub Actions

Push a version tag (for example `v1.0.0`) or run the **Release Windows Installers** workflow in `.github/workflows/release.yml` to build and attach the `.exe` (NSIS) and `.msi` installers to a GitHub Release automatically.
