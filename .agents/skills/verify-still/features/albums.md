# Create and browse albums

## Sub-features

Create a named album, open it, return to the home screen, and switch between album wall and cabinet.

## How to get to it (user POV)

On an empty home screen choose 新建相册; on a populated home screen choose 添加相册. Drop two sample photos into the review, remove one, enter 相册名称 and choose 创建相册. The new album opens with the retained photo as its cover. Repeat with 取消 and verify that no empty album was created. Return using 全部相册, select the album, and choose 打开相册.

## Driving it with macOS computer use

Start with a fresh isolated library. Capture the empty state, create an album with a unique name, and capture the resulting screen. Confirm the named album is visible, open it, and return home. While the helper is running, check `sqlite3 "$STILL_VERIFY_RUN/library/library.sqlite3" "SELECT name FROM albums;"` and save the output in `evidence/`. Reopening the entire helper creates a fresh library, so a restart-persistence check needs a separate explicitly retained disposable library. For view mode, use 相册墙 and 唱片柜 and observe each rendered view. Capture evidence of the route and final state.

## Gotchas

The home screen has different add controls when empty and populated. Album selection opens a detail view before 打开相册. Never delete a real album to prepare a test.
