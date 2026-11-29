import { computed, cleanup, createAnimatedValue, effect, Image, reduceMotion, signal, Text, untracked, View } from "nsh";
import { Button } from "nsh/base";
import type { Album, Photo } from "./DesktopState";
import { activationEase, clamp, narrowFlightMs, narrowIntro, narrowPlane, narrowPose } from "./ShopifyMotion";
import { terminalHinge } from "./EndpointPull";

type Flight = { from: number; to: 0 | 1; start: number; focusFrom: number; wasFront: boolean };
export function MobileShelf(p: {
  albums: Album[]; selected: string; visible: boolean;
  photo: (id: string) => Photo | undefined;
  count: (album: Album) => string;
  select: (id: string) => void; open: (id: string) => void;
}) {
  const size = signal({ width: 362, height: 650 });
  const frame = signal(0);
  const drag = createAnimatedValue(0);
  const hinge = terminalHinge();
  let scroll = Math.max(0, p.albums.findIndex(a => a.id === p.selected)), seek = scroll;
  let progress = 0, focus = 0, front = false, flight: Flight | null = null;
  let dragging = false, dragStart = 0, dragSelection = 0, alive = true, handle = 0;
  let previous = 0, started = 0, wasVisible = untracked(() => p.visible), selected = p.selected;
  let blockedUntil = 0;
  const turns = new Map<string, number>();
  const selectedIndex = () => Math.max(0, p.albums.findIndex(a => a.id === p.selected));
  function wake() { if (alive && !handle && p.visible) handle = requestAnimationFrame(tick); }
  async function tick(now: number) {
    handle = -1;
    if (!alive || !p.visible) { handle = 0; return; }
    if (!started) started = now;
    const dt = Math.min(40, previous ? now - previous : 16); previous = now;
    const calm = reduceMotion();
    if (dragging) {
      const value = await drag.getValue();
      if (!alive || !p.visible) { handle = 0; return; }
      if (dragging) {
        const position = dragStart + value / Math.max(48, size().height / p.albums.length);
        seek = scroll = clamp(position, 0, Math.max(0, p.albums.length - 1));
        hinge.touch(Math.max(0, position - (p.albums.length - 1)), now);
        const index = Math.floor(scroll + .0005), album = p.albums[index];
        if (album && album.id !== selected) { selected = album.id; p.select(album.id); }
      }
    } else {
      scroll += (seek - scroll) * (calm ? 1 : 1 - Math.exp(-dt / 52));
      if (Math.abs(seek - scroll) < .006) scroll = seek;
    }
    if (flight) {
      const elapsed = now - flight.start;
      const t = calm ? 1 : activationEase(elapsed / narrowFlightMs);
      progress = flight.from + (flight.to - flight.from) * t;
      focus = flight.to ? clamp((elapsed - 150) / 400) : flight.focusFrom * (1 - clamp(elapsed / 400));
      front = flight.to ? elapsed >= 150 : flight.wasFront && elapsed < 500;
      if (t === 1) {
        const opening = flight.to === 1;
        flight = null;
        if (opening) { handle = 0; p.open(selected); return; }
      }
    }
    for (const [i, album] of p.albums.entries()) {
      const current = turns.get(album.id) ?? 0;
      turns.set(album.id, current + (clamp(scroll - i) - current) * (calm ? 1 : 1 - Math.exp(-dt / 65)));
    }
    frame.set(now);
    const settling = p.albums.some((a, i) => Math.abs((turns.get(a.id) ?? 0) - clamp(scroll - i)) > .0001);
    handle = 0;
    if (dragging || flight || scroll !== seek || settling || hinge.pose(now) > .00001 || (!calm && now - started < p.albums.length * 161 + 1000)) wake();
  }
  const moving = () => { frame(); return flight !== null; };
  function choose(index: number) {
    const album = p.albums[index];
    if (!album || flight || dragging) return;
    hinge.clear(); seek = index; selected = album.id; p.select(album.id); wake();
  }
  function open() {
    if (Date.now() < blockedUntil || dragging || flight) return;
    selected = p.selected;
    if (reduceMotion()) { progress = 1; p.open(selected); return; }
    hinge.clear(); flight = { from: progress, to: 1, start: performance.now(), focusFrom: focus, wasFront: front }; wake();
  }
  function putBack() {
    if (flight?.to === 0) return;
    flight = { from: progress, to: 0, start: performance.now(), focusFrom: focus, wasFront: front }; wake();
  }
  effect(() => {
    const visible = p.visible, id = p.selected;
    if (id !== selected) {
      selected = id; seek = selectedIndex();
    }
    if (visible && !wasVisible && progress > 0) putBack();
    wasVisible = visible;
    if (visible) wake();
    else { dragging = false; cancelAnimationFrame(handle); handle = 0; previous = 0; }
  });
  cleanup(() => { alive = false; cancelAnimationFrame(handle); });
  function pose(index: number, id: string) {
    const now = frame();
    const intro = reduceMotion() ? 1 : narrowIntro(index, p.albums.length, now - started);
    const chosen = id === selected;
    const pull = index === p.albums.length - 1 && !flight && !reduceMotion() ? hinge.pose(now) : 0;
    const plane = narrowPlane(narrowPose(index, scroll, chosen ? progress : 0, intro ?? 0, (turns.get(id) ?? 0) + pull), size().width, size().height);
    return { ...plane, opacity: intro === null ? 0 : 1, front: chosen && front, focus: chosen ? 0 : focus };
  }
  return <View testID="mobile-album-stack" style={{ flex: 1, display: p.visible ? "flex" : "none", overflow: "hidden" }}
    onLayout={e => { if (e.bounds.size.width > 0 && e.bounds.size.height > 0) { size.set(e.bounds.size); wake(); } }} pan={{ y: drag }}
    onPanStart={() => {
      if (flight) return;
      dragging = true; dragStart = scroll + hinge.pose(performance.now()); dragSelection = selectedIndex(); drag.set(0); wake();
    }}
    onPanEnd={e => {
      if (!dragging) return;
      dragging = false; blockedUntil = Date.now() + 200;
      hinge.release(performance.now());
      const target = e.cancelled ? dragSelection : Math.round(scroll);
      seek = clamp(target, 0, Math.max(0, p.albums.length - 1));
      const album = p.albums[seek];
      if (album) { selected = album.id; p.select(album.id); }
      drag.set(0); wake();
    }}>
    <Each of={p.albums} key={album => album.id}>{(album, index) => {
      const placement = computed(() => pose(index(), album().id));
      return <Button testID={`mobile-cover-${album().id}`} accessibilityLabel={`${album().id === p.selected ? "打开" : "选择"}相册：${album().name}`}
        onPress={() => album().id === p.selected ? open() : choose(index())}
        style={{ position: "absolute", left: size().width / 2 - 128, top: size().height / 2 - 128,
          width: 256, height: 256, opacity: placement().opacity,
          zIndex: placement().front ? p.albums.length + 2 : p.albums.length - index(),
          transform: [{ translateY: placement().y - size().height / 2 }, { perspective: placement().perspective }, { scale: placement().side / 256 }, { rotateX: placement().tilt }, { scaleY: placement().scaleY }],
          backgroundColor: "#ddd9d2", borderRadius: 2,
          boxShadow: `3px ${8 + (placement().front ? progress * 20 : 0)}px 20px rgba(0,0,0,0.22)` }}>
        <If when={!!album().coverId} else={<View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><Text>{album().name}</Text></View>}>
          <Image src={p.photo(album().coverId ?? "")?.url ?? ""} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        </If>
        <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, pointerEvents: "none", opacity: .12 + Math.abs(placement().tilt) / 500,
          backgroundImage: "linear-gradient(135deg, rgba(255,255,255,0.8), transparent 46%, rgba(255,255,255,0.3))" }} />
        <If when={placement().focus > 0}><View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, pointerEvents: "none", opacity: placement().focus, backdropFilter: "blur(3.3px)", backgroundColor: "rgba(255,255,255,0.1)" }} /></If>
      </Button>;
    }}</Each>
    <View style={{ position: "absolute", left: 0, right: 0, bottom: 12, alignItems: "center", gap: 12, zIndex: p.albums.length + 3 }}>
      <Text style={{ fontSize: 24 }}>{p.albums[selectedIndex()]?.name ?? ""}</Text>
      <Text style={{ color: "#777" }}>{(() => { const album = p.albums[selectedIndex()]; return album ? p.count(album) : ""; })()}</Text>
      <View style={{ flexDirection: "row", gap: 18 }}>
        <Button accessibilityLabel="上一本" disabled={selectedIndex() === 0 || moving()} onPress={() => choose(selectedIndex() - 1)}><Text>上一本</Text></Button>
        <Button accessibilityLabel={moving() ? "放回相册" : "打开"} onPress={() => flight ? putBack() : open()}><Text>{moving() ? "放回" : "打开"}</Text></Button>
        <Button accessibilityLabel="下一本" disabled={selectedIndex() === p.albums.length - 1 || moving()} onPress={() => choose(selectedIndex() + 1)}><Text>下一本</Text></Button>
      </View>
    </View>
  </View>;
}
