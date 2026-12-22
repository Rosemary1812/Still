import { open, test } from "nsh/test";

test("seed an isolated library for the native keyboard regression", async () => {
  const app = await open("./App.tsx", { platform: "macos" });
  await app.press("id:home-add");
  const folder = new URL("./native/tests/fixtures", import.meta.url).href.replace(/^asset:/, "file://");
  await app.dropFiles("id:album-panel", [folder]);
  await app.waitFor("id:album-name");
  await app.type("id:album-name", "宿主验收");
  await app.press("id:save-album");
  await app.waitFor("id:photo-wall");
});
