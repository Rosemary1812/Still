import { expect, open, test } from "nsh/test";
test("mobile shelf browses continuously and reverses extraction", async () => {
  const app = await open("./MobileMotionPreview.tsx", { platform: "ios", width: 390, height: 844 });
  await app.wait(1800);
  await app.press("下一本");
  await app.wait(600);
  expect(app.shows("label:打开相册：湖岸")).toBe(true);
  await app.press("打开");
  await app.wait(180);
  await app.press("放回相册");
  await app.wait(1000);
  expect(app.shows("id:opened-album")).toBe(false);
  await app.press("打开");
  await app.waitFor("id:opened-album");
  await app.press("返回");
  await app.wait(1000);
  expect(app.shows("label:打开相册：湖岸")).toBe(true);
  await app.press("下一本");
  await app.press("下一本");
  await app.wait(600);
  expect(app.enabled("下一本")).toBe(false);
  await app.drag("id:mobile-album-stack", { y: 180 });
  await app.wait(1200);
  expect(app.shows("label:打开相册：夜色")).toBe(true);
});


test("reduced motion keeps album navigation available", async () => {
  const app = await open("./MobileMotionPreview.tsx", { platform: "ios", width: 390, height: 844, reducedMotion: true });
  await app.press("下一本");
  await app.press("打开");
  await app.waitFor("id:opened-album");
  await app.press("返回");
  await app.waitFor("label:打开相册：湖岸");
  await app.press("上一本");
  await app.waitFor("label:打开相册：日光");
});
