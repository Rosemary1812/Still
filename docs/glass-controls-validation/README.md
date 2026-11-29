# Native glass controls

The desktop toolbar, album controls and reader arrows share the native `regular` glass material. Extra painted fills, borders and shadows have been removed. Outline icons and control sizes are consistent across the gallery and album pages.

The album title remains an inline rename action. The current cover is shown as a status label, and photo removal is available from the more menu with the existing system confirmation.

## Screenshots

Captured from native macOS windows using a separate copy of the sample library. The after images use the fully rebuilt native host and the compiled application bundle. The photo wall moves continuously, so its image positions differ between captures.

| Page | Before | After |
| --- | --- | --- |
| Photo wall | ![Photo wall before](before-album-wall.png) | ![Photo wall after](after-album-wall.png) |
| Reader | ![Reader before](before-reader.png) | ![Reader after](after-reader.png) |

## Validation

- Full macOS development host build and `nsh build app/App.tsx --release` bundle build passed; the rebuilt native host was launched with that bundle.
- `scripts/still check` passed; the final TypeScript check and `git diff --check` also passed.
- `cargo test --locked --manifest-path app/native/Cargo.toml`: 19 passed.
- `nsh test App.test.tsx`: 2 passed, including removing a photo through the more menu.
- `nsh test Windows.test.tsx --target macos`: 1 passed on the native macOS host.
- `nsh test KeyboardSeed.test.tsx`: 1 passed, followed by `nsh test Keyboard.test.tsx --target macos`: 1 passed.
- `nsh test Display.test.tsx --target macos`: 2 passed for playback-window lifecycle and video/annotation keyboard behavior.
- Manual native-window checks covered navigation, title editing, opening the more menu and cancelling the system remove confirmation.

NSH test commands above run from `app/` with isolated `STILL_LIBRARY_DIR` directories. The keyboard seed and keyboard test share one isolated directory.

The material uses NSH's existing `NSGlassEffectView` support on macOS 26 and its native blur fallback on older macOS versions. This change does not add a native bridge. Older macOS and Windows rendering have not been visually checked in this run.
