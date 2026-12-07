---
name: verify-still
description: Verify Still's macOS NSH app through its actual user interface; use when validating desktop album, media, reader, or display behavior.
---

# Verify Still on macOS

This is a desktop verification recipe. Read `features/README.md` and the relevant feature file. The map describes routes to exercise, not evidence that a particular run passed. iOS, Windows, live photos, and playback require their own platform/device checks.

## Launch

Use a dedicated checkout and a new scratch directory. First check the running-app inventory: do not start this if another `StillVerify` process or the same temporary bundle ID is in use. It creates two processes with separate disposable libraries: the ordinary NSH development host and a copy of that exact host in a temporary `.app` bundle. The latter makes the actual NSH user interface visible to macOS accessibility tools. Do not interact with the ordinary host. It is retained to keep the development server running.

```sh
export STILL_VERIFY_RUN="$(mktemp -d "${TMPDIR:-/tmp}/still-verify.XXXXXX")"
.agents/skills/verify-still/bin/run-macos
```

Leave the command running during the check. It prints the PIDs and port when the window process starts. The first build can take several minutes. The script initializes the pinned NSH submodule and needs Rust stable and full Xcode. If Rust is not in PATH or Xcode is not selected, use the local toolchain installation and set `DEVELOPER_DIR` explicitly; never commit machine-specific paths. If launch fails, retain the log and report BLOCKED. The ephemeral port is checked by the operating system when selected but cannot be reserved across process startup; if another process wins that race, stop and retry with a new run directory.

## Doctor

Check both PIDs printed by the helper with `kill -0`, and inspect `$STILL_VERIFY_RUN/evidence/server.log` and `window.log`. Select the exact app path `$STILL_VERIFY_RUN/StillVerify.app` in the computer-use tool; selecting by bundle ID may be ambiguous. Confirm a responsive Still window and the expected empty library. If identity or readiness is ambiguous, stop instead of testing a different instance.

## Drive

Use the native macOS computer-use tool, not test-only state setters. Start with the fresh accessibility tree and find controls by labels in the feature map; indices are transient. After each action obtain a fresh tree. If a control is absent from the tree, inspect a screenshot and use visible coordinates, then observe the resulting UI. Do not claim success on a click alone. System pickers and external libraries may require permissions; use disposable fixture files and report missing access.

## Evidence

Record the source commit, test library path, steps, expected and observed UI states, and exact blocker when a step fails. Capture before/after screenshots or accessibility snapshots through the available desktop tool, and save evidence outside the disposable library. Verify persistent side effects in the library as well as visible results; reopen the UI where relevant. A unit test or build cannot substitute for the user flow. Keep private library content out of artifacts and PRs.

## Cleanup

Quit the `StillVerify` window or interrupt the helper. The helper stops the two processes it started and deletes its disposable libraries and temporary app. Confirm those PIDs have exited and `$STILL_VERIFY_RUN/evidence/` still exists. Never kill another Still session. Save database observations and UI evidence to `evidence/` before quitting, since the test library is removed on cleanup.

## Helpers

Run `.agents/skills/verify-still/bin/run-macos` as described above. It uses `scripts/still` for the development server and a temporary bundle to expose the same host to macOS computer use. Use the computer-use tool for native interactions. `scripts/still test macos` provides complementary NSH tests but is not a substitute for live UI verification.
