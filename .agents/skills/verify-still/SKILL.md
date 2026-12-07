---
name: verify-still
description: Verify Still's macOS NSH app through its actual user interface; use when validating desktop album, media, reader, or display behavior.
---

# Verify Still on macOS

This is a desktop verification recipe. Read `features/README.md` and the relevant feature file. The map describes routes to exercise, not evidence that a particular run passed. iOS, Windows, live photos, and playback require their own platform/device checks.

## Launch

Use a dedicated checkout. Do not drive a pre-existing Still process: NSH uses the same application identity for all instances and UI automation may attach to the wrong one. Check the running-app inventory first and report BLOCKED if another Still is running. From the repo root, choose a fresh, disposable directory outside the real library, and retain a separate evidence directory outside it:

```sh
export STILL_VERIFY_RUN="$(mktemp -d "${TMPDIR:-/tmp}/still-verify.XXXXXX")"
export STILL_LIBRARY_DIR="$STILL_VERIFY_RUN/library"
mkdir -p "$STILL_LIBRARY_DIR" "$STILL_VERIFY_RUN/evidence"
scripts/still run macos >"$STILL_VERIFY_RUN/evidence/launch.log" 2>&1 &
export STILL_VERIFY_PID=$!
printf '%s\n' "$STILL_VERIFY_PID" >"$STILL_VERIFY_RUN/pid"
```

The first build can take several minutes. The script initializes the pinned NSH submodule and needs Rust stable and full Xcode. If Rust is not in PATH or Xcode is not selected, use the local toolchain installation and set `DEVELOPER_DIR` explicitly; never commit machine-specific paths. If launch fails, retain the log, clean up only this run, and report BLOCKED.

## Doctor

Check `kill -0 "$STILL_VERIFY_PID"`, inspect the launch log for failures and confirm the actual Still window belongs to the launched checkout. Obtain the macOS accessibility tree and screenshot through the available computer-use tool. Confirm a responsive home screen and the expected isolated empty library before driving it. If identity or readiness is ambiguous, stop instead of testing a different instance.

## Drive

Use the native macOS computer-use tool, not test-only state setters. Start with the fresh accessibility tree and find controls by labels in the feature map; indices are transient. After each action obtain a fresh tree. If a control is absent from the tree, inspect a screenshot and use visible coordinates, then observe the resulting UI. Do not claim success on a click alone. System pickers and external libraries may require permissions; use disposable fixture files and report missing access.

## Evidence

Record the source commit, test library path, steps, expected and observed UI states, and exact blocker when a step fails. Capture before/after screenshots or accessibility snapshots through the available desktop tool, and save evidence outside the disposable library. Verify persistent side effects in the library as well as visible results; reopen the UI where relevant. A unit test or build cannot substitute for the user flow. Keep private library content out of artifacts and PRs.

## Cleanup

Stop only the process started by this run, using its recorded PID; verify it exited before removing its disposable library. Preserve `evidence/` and any screenshots or logs outside the library. Never use `pkill` or kill another Still session. Check the evidence remains after cleanup. If the app or test session cannot be identified, report the limitation and leave unrelated processes alone.

## Helpers

No helper scripts are required. Use `scripts/still` for launch; use the computer-use tool for native interactions. `scripts/still test macos` provides complementary NSH tests but is not a substitute for live UI verification.
