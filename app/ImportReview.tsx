import { cleanup, computed, Image, keymap, platform, Scroll, signal, Text, View } from "nsh";
import { Button, Dialog, Input } from "nsh/base";
import { Photos } from "contactsheet/native";
import { onPhoto, onPhotoMuted, Quiet, serif, stage } from "./AlbumControls";
import type { Library } from "./DesktopState";
import { Icon } from "./Icons";

type Preview = Awaited<ReturnType<typeof Photos.stageImport>>;
const row = { flexDirection: "row", alignItems: "center", gap: 10 } as const;
const muted = { color: onPhotoMuted, fontSize: 13 };

export function ImportReview(p: { app: Library }) {
  const app = p.app;
  const create = app.panel() === "create";
  const target = create ? "" : app.albumID();
  const name = signal("");
  const preview = signal<Preview>({ items: [], repeated: [], existing: 0, skipped: 0, unavailable: 0 });
  const removed = signal<string[]>([]);
  const repeats = signal(0);
  const duplicates = () => preview().existing + repeats();
  const selected = computed(() => preview().items.filter(item => !removed().includes(item.id)));
  const count = () => selected().length;
  const error = signal("");
  const dragging = signal(false);
  const busy = app.busy;

  async function stageSelection(source: "files" | "apple" | "drop" | "retry", uris: string[] = []) {
    if (busy()) return;
    busy.set(true);
    error.set("");
    try {
      const next = await Photos.stageImport(target, source, uris);
      // Selecting a removed file again restores it rather than silently skipping it.
      const repeated = next.repeated ?? [];
      const restored = removed().filter(id => repeated.includes(id));
      removed.set(removed().filter(id => !restored.includes(id)));
      repeats.set(repeats() + repeated.length - restored.length);
      preview.set(next);
    } catch (e) { error.set(String(e)); }
    finally { busy.set(false); }
  }

  function cancel() {
    if (busy()) return;
    Photos.cancelImport();
    app.panel.set("none");
  }
  const disabled = () => busy() || !count() || (create && !name().trim());
  async function confirm() {
    if (disabled()) return;
    busy.set(true);
    try {
      const result = await Photos.commitImport(target, name().trim(), selected().map(item => item.id));
      app.panel.set("none");
      app.command(() => {
        app.refresh();
        if (create) app.openAlbum(result.albumId);
        app.imported.set(`已添加 ${result.added} 项`);
      });
    } catch (e) { error.set(String(e)); }
    finally { busy.set(false); }
  }
  cleanup(keymap.bind({ escape: cancel }, { when: "always" }));
  if (app.dropped().length) void stageSelection("drop", app.dropped());

  // The transparent layer keeps Tab and Escape inside the review without
  // unmounting the viewer or resetting its position.
  return <Dialog animation="none" accessibilityLabel={create ? "新建相册" : "添加到相册"}
    closeOnEscape={false} closeOnBackdropPress={false} style={{ width: "100%", height: "100%" }}>
    <View testID={create ? "album-panel" : "import-tray"}
      onFileDragEnter={() => dragging.set(true)} onFileDragLeave={() => dragging.set(false)}
      onFileDrop={e => { dragging.set(false); void stageSelection("drop", e.uris); }}
      style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, justifyContent: create ? "center" : "flex-end", backgroundColor: create ? stage : "rgba(0,0,0,0.24)" }}>
      <If when={create && count() > 0}>
        <Image src={selected()[0]?.url ?? ""} blurRadius={64} style={{ position: "absolute", width: "100%", height: "100%", objectFit: "cover", opacity: 0.22 }} />
      </If>
      <View style={{ backgroundColor: create ? "transparent" : "rgba(23,23,23,0.94)", backdropFilter: create ? undefined : "blur(28px)", paddingHorizontal: create ? "8%" : 32, paddingVertical: 28, gap: 20 }}>
        <View style={row}>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={muted}>{create ? "新建相册" : "添加到相册"}</Text>
            <If when={create && count() > 0} else={
              <Text style={{ color: onPhoto, fontFamily: serif, fontSize: 25, numberOfLines: 1 }}>{create ? "选择照片和视频" : app.album()?.name}</Text>
            }>
              <Input testID="album-name" accessibilityLabel="相册名称" placeholder="相册名称" value={name()} onChange={e => name.set(e.value)} onSubmit={() => { void confirm(); }}
                style={{ fontSize: 25, height: 42, maxWidth: 350, fontFamily: serif, color: onPhoto, caretColor: onPhoto, placeholderColor: onPhotoMuted, backgroundColor: "transparent", borderBottomWidth: 1, borderColor: "#ffffff44" }} />
            </If>
          </View>
          <Quiet id="import-files" label="从文件选择" disabled={busy()} onPress={() => { void stageSelection("files"); }} />
          <If when={platform.os === "macos"}><Quiet id="import-apple" label="从照片图库选择" disabled={busy()} onPress={() => { void stageSelection("apple"); }} /></If>
        </View>
        <If when={count() > 0} else={
          <Button accessibilityLabel="选择文件" disabled={busy()} onPress={() => { void stageSelection("files"); }} style={{ height: 125, gap: 10, alignItems: "center", justifyContent: "center", borderStyle: "dashed", borderRadius: 12, borderWidth: 1, borderColor: dragging() ? onPhoto : "#ffffff55" }}>
            <Icon name="plus" size={24} color={onPhotoMuted} />
            <Text style={muted}>拖入照片、视频或文件夹</Text>
          </Button>
        }>
          <Scroll horizontal style={{ height: 126, flexGrow: 0 }} contentStyle={{ flexDirection: "row", gap: 10 }}>
            <Each of={selected()}>{(item, index) => <View style={{ width: 110, height: 114, flexShrink: 0, borderRadius: 8, overflow: "hidden" }}>
              <Image src={item().url} style={{ width: 110, height: 114, objectFit: "cover" }} />
              <If when={item().kind !== "photo"}><Text style={{ position: "absolute", bottom: 6, left: 5, fontSize: 11, color: onPhoto, backgroundColor: "#0009" }}>{item().kind === "live" ? "实况" : "视频"}</Text></If>
              <Button testID={`remove-import-${index()}`} accessibilityLabel={`移除第 ${index()+1} 项`} disabled={busy()} onPress={() => removed.set([...removed(), item().id])}
                style={{ position: "absolute", right: 5, top: 5, width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#0009" }}>
                <Icon name="close" color={onPhoto} size={14} />
              </Button>
            </View>}</Each>
          </Scroll>
        </If>
        <If when={duplicates() > 0 || preview().skipped > 0 || preview().unavailable > 0 || error()}>
          <View style={{ ...row, flexWrap: "wrap" }}>
            <If when={duplicates() > 0}><Text style={muted}>{`已跳过 ${duplicates()} 项重复内容`}</Text></If>
            <If when={preview().skipped > 0}>
              <Text style={muted}>{`${preview().skipped} 项无法读取`}</Text>
              <Quiet id="retry-import" label="重试" disabled={busy()} onPress={() => { void stageSelection("retry"); }} />
            </If>
            <If when={preview().unavailable > 0}><Text style={muted}>{`${preview().unavailable} 项导出失败，请从照片图库重新选择`}</Text></If>
            <If when={error()}><Text role="alert" style={{ color: "#ffb1a8", fontSize: 13 }}>{error()}</Text></If>
          </View>
        </If>
        <View style={{ ...row, borderTopWidth: 0.5, borderColor: "#ffffff33", paddingTop: 16 }}>
          <Text style={{ ...muted, flex: 1 }}>{busy() ? "正在处理…" : count() ? `已选 ${count()} 项${create ? " · 第一项将作为封面" : ""}` : ""}</Text>
          <If when={removed().length > 0}><Quiet label="撤销移除" disabled={busy()} onPress={() => removed.set(removed().slice(0,-1))} /></If>
          <Quiet id="close-panel" label="取消" onPress={cancel} disabled={busy()} />
          <Quiet id={create ? "save-album" : "confirm-import"} label={create ? "创建相册" : "加入相册"} filled disabled={disabled()} onPress={() => { void confirm(); }} />
        </View>
      </View>
    </View>
  </Dialog>;
}
