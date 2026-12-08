# Import media

## Sub-features

Add images, video, or folders to an album via the file picker or drag and drop. Apple Photos and Live Photo pairing require additional platform-specific proof.

## How to get to it (user POV)

Open an album and use 添加照片 or the album toolbar plus control. Select a test file with the system picker.

## Driving it with macOS computer use

Use an isolated library and a disposable fixture such as `app/native/tests/fixtures/first.png`. Capture the picker action, select the fixture, and verify it appears in the album. Reopen the album and check persistence. Confirm the imported copy exists within the isolated library. Report an inaccessible picker or permission prompt rather than treating it as a pass.

## Gotchas

Do not select personal Photos or alter the original fixture. Photo-library access, videos and Live Photos are not proved by a PNG import.
