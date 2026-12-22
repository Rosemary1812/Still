import { expect, open, test } from "nsh/test";

test("create an album, switch the gallery view, read and annotate", async () => {
  const app = await open("./App.tsx", { platform: "macos", width: 920, height: 680 });
  async function pullOut() {
    await app.press("远方，3 张照片，查看相册详情");
    await app.waitFor("id:detail-open");
    await app.press("id:detail-close");
    await app.waitUntil(() => !app.shows("id:album-detail"));
  }
  const selection = new URL("./native/tests/picker-fixtures", import.meta.url).href.replace(/^asset:/, "file://");
  await app.press("id:home-add");
  await app.waitFor("id:album-panel");
  expect(app.shows("id:album-name")).toBe(false);
  await app.dropFiles("id:album-panel", [selection]);
  await app.waitFor("id:album-name");
  await app.type("id:album-name", "不要了");
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:album-panel"));
  expect(app.shows("不要了，2 张照片，查看相册详情")).toBe(false);

  await app.press("id:home-add");
  expect(app.shows("id:album-name")).toBe(false);
  await app.dropFiles("id:album-panel", [selection]);
  // One unreadable file does not cost the rest of the selection.
  await app.waitFor("1 项无法读取");
  await app.type("id:album-name", "旅行相册");
  await app.press("id:save-album");
  await app.waitFor("id:photo-wall");
  expect(app.shows("id:album-panel")).toBe(false);
  await app.press("id:album-add");
  await app.waitFor("id:import-tray");
  await app.press("id:close-panel");
  await app.waitUntil(() => !app.shows("id:import-tray"));

  await app.press("id:album-read");
  await app.waitFor("01 / 2");
  await app.press("id:album-add");
  await app.waitFor("id:import-tray");
  await app.press("id:close-panel");
  await app.waitUntil(() => !app.shows("id:import-tray"));
  await app.keyboard.press("right");
  await app.waitFor("02 / 2");
  // No empty fields until the reader chooses to write.
  expect(app.shows("id:reader-title")).toBe(false);
  await app.press("id:note-edit");
  await app.type("id:reader-title", "湖边的早晨");
  await app.press("id:photo-cover");
  await app.waitFor("相册封面");
  await app.press("id:note-done");
  await app.waitFor("label:编辑旁注");
  expect(app.shows("id:photo-reader")).toBe(true);
  await app.keyboard.press("left");
  await app.waitFor("01 / 2");
  await app.waitFor("label:写旁注");
  expect(app.shows("id:reader-title")).toBe(false);
  await app.keyboard.press("right");
  await app.waitFor("02 / 2");
  await app.waitFor("label:编辑旁注");
  expect(app.shows("id:reader-title")).toBe(false);

  // The album name is edited where it is shown.
  await app.press("id:album-title");
  await app.clear("id:album-rename");
  await app.type("id:album-rename", "远方");
  await app.keyboard.press("enter");
  await app.waitFor("远方");
  expect(app.shows("id:album-rename")).toBe(false);

  // Dropped files and folders are imported; photos the album holds are not added twice.
  const folder = new URL("./native/tests/fixtures", import.meta.url).href.replace(/^asset:/, "file://");
  await app.dropFiles("id:photo-reader", [folder]);
  await app.waitFor("id:remove-import-0");
  await app.press("id:remove-import-0");
  await app.press("id:close-panel");
  await app.waitUntil(() => !app.shows("id:import-tray"));
  await app.waitFor("02 / 2");
  await app.dropFiles("id:photo-reader", [folder]);
  await app.waitFor("id:remove-import-0");
  await app.press("id:confirm-import");
  await app.waitFor("02 / 4");
  await app.dropFiles("id:photo-reader", [folder]);
  await app.waitFor("已跳过 2 项重复内容");
  await app.press("id:close-panel");
  await app.waitUntil(() => !app.shows("id:import-tray"));

  // Removing a photo asks with the system's alert.
  let asked = "";
  app.onDialog(dialog => { asked = dialog.title ?? ""; return "移除"; });
  await app.press("id:photo-more");
  await app.chooseMenuItem("从相册移除…");
  await app.waitFor("02 / 3");
  expect(asked).toBe("从相册移除这张照片？");

  await app.press("id:album-back");
  await app.press("id:home-wall");
  await app.waitFor("id:gallery-wall");
  await pullOut();
  // The view is chosen where it is seen: the toolbar's switcher is the only control for it.
  expect(app.shows("id:home-settings")).toBe(false);
  await app.press("id:home-cabinet");
  await app.waitFor("id:gallery-cabinet");
  expect(app.shows("id:gallery-wall")).toBe(false);
  await pullOut();
  await app.press("远方，3 张照片，查看相册详情");
  await app.press("id:detail-open");
  await app.waitFor("id:photo-wall");
}, 60000);

test("the wall's photo menu", async () => {
  const app = await open("./App.tsx", { platform: "macos", width: 920, height: 680 });
  await app.press("id:home-add");
  const selection = new URL("./native/tests/fixtures/first.png", import.meta.url).href.replace(/^asset:/, "file://");
  await app.dropFiles("id:album-panel", [selection]);
  await app.waitFor("id:remove-import-0");
  await app.press("id:remove-import-0");
  await app.waitUntil(() => !app.shows("id:album-name"));
  await app.dropFiles("id:album-panel", [selection]);
  await app.waitFor("id:album-name");
  await app.type("id:album-name", "一页");
  await app.submit("id:album-name");
  await app.waitFor("id:photo-wall");
  await app.rightClick("label:查看照片 1 >> nth=0");
  expect(app.menu()?.map(item => item.label)).toEqual(["查看照片", "已是相册封面", "从相册移除…"]);
  await app.chooseMenuItem("查看照片");
  await app.waitFor("01 / 1");
  await app.keyboard.press("escape");
  await app.waitFor("id:photo-wall");

});

test("cabinet detail handles mid-animation close, rapid switching, and compact windows", async () => {
  const app = await open("./App.tsx", { platform: "macos", width: 620, height: 540 });
  async function createAlbum(name: string) {
    await app.press("id:home-add");
    const photo = new URL("./native/tests/fixtures/first.png", import.meta.url).href.replace(/^asset:/, "file://");
    await app.dropFiles("id:album-panel", [photo]);
    await app.waitFor("id:album-name");
    await app.type("id:album-name", name);
    await app.press("id:save-album");
    await app.waitFor("id:photo-wall");
    await app.press("id:album-back");
  }
  await createAlbum("第一张");
  await createAlbum("第二张");
  await app.press("id:home-cabinet");
  await app.waitFor("id:gallery-cabinet");

  // Mid-animation close via Escape settles cleanly.
  await app.press("第一张，1 张照片，查看相册详情");
  await app.waitFor("id:album-detail");
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:album-detail"));

  // Rapid switching: dismiss first album and immediately open second album.
  await app.press("第一张，1 张照片，查看相册详情");
  await app.waitFor("id:detail-close");
  await app.press("id:detail-close");
  await app.press("第二张，1 张照片，查看相册详情");
  await app.waitFor("id:detail-open");
  await app.press("id:detail-open");
  await app.waitFor("id:photo-wall");
});
