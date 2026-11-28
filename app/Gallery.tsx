import jewelShell from "./assets/jewel-shell.png";
import { mediaName } from "./MediaLabels";
import { MediaBadge } from "./MotionMedia";
import { cleanup, computed, createAnimatedValue, effect, Image, keymap, platform, reduceMotion, Scroll, signal, Text, untracked, View, type MouseEvent, type TransformStep, type ViewRef, type ViewStyle } from "nsh";
import { Menu } from "nsh/desktop";
import { Button } from "nsh/base";
import { calmMs, camera, closeUp, dropMs, inQuart, introMs, lean, liftMs, out, outQuart, pull, pullMs, putBackCase, putBackMs, recline, rise, scaledMs, settle, spine, spineSpring, staggerMs, takeMs, takeOutCase, thickness } from "./AlbumMotion";
import { Action, centered, GlassButton, Hint, toolbarGlass, ink, muted, row } from "./Controls";
import type { Album, Library, Photo } from "./DesktopState";

type Rect = { x: number; y: number; width: number; height: number };
/** An album taken from its place into the detail view. `place` is where it stands, and stands again once put back. */
type Flight = { album: Album; spine: boolean; from: Rect; tilt: number; lipTop?: number; place: () => Promise<Rect | undefined>; landed: () => void };
type FlightEntry = { flight: Flight; closing: ReturnType<typeof signal<boolean>>; reopen?: () => void; dismiss?: () => void };
type Stage = { entering: () => boolean; ready: () => boolean; held: (id?: string) => boolean; inspect: (flight: Flight) => void | Promise<void> };

export function Artwork(p: { photo?: Photo; fit?: "contain" | "cover"; light?: boolean; compactBadge?: boolean }) {
  const failed = signal("");
  return <View style={{ width: "100%", height: "100%", alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: p.light ? "#e6e2da" : "#343332" }}>
    <If when={p.photo?.url && p.photo.url !== failed()} else={<Text style={{ color: p.light ? muted : "#c6c2bb", fontSize: 12 }}>{p.photo ? (p.photo.kind === "video" ? "视频封面不可用" : `${mediaName(p.photo)}不可用`) : "Still"}</Text>}><Image src={p.photo?.url ?? ""} style={{ width: "100%", height: "100%", objectFit: p.fit ?? "cover" }} onError={() => failed.set(p.photo?.url ?? "")} /></If>
    <MediaBadge photo={p.photo} compact={p.compactBadge} />
  </View>;
}
export function Switcher(p: { app: Library; prefix: string }) {
  return <View style={{ ...row, ...toolbarGlass, padding: 2, gap: 1 }}>
    <GlassButton label="相册墙" icon="grid" id={`${p.prefix}-wall`} segment darkInk selected={p.app.library().viewMode === "wall"} onPress={() => p.app.changeView("wall")} />
    <GlassButton label="唱片柜" icon="cabinet" id={`${p.prefix}-cabinet`} segment darkInk selected={p.app.library().viewMode === "cabinet"} onPress={() => p.app.changeView("cabinet")} />
  </View>;
}
const pill: ViewStyle = { height: 30, paddingHorizontal: 15, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(246,246,245,0.92)" };
const wall: ViewStyle = { flex: 1, backgroundColor: "#e0dfdc", backgroundImage: "radial-gradient(circle at 50% 38%, rgba(255,255,255,0.86) 0%, rgba(255,255,255,0) 74%)" };
// A picture ledge seen from the front: what stands on it sits `sunk` behind its lip, so the lip is drawn over it.
const lip = 13, sunk = 5;
function LedgeLip(p: { bottom: number }) {
  return <View style={{ position: "absolute", left: 0, right: 0, bottom: p.bottom, height: lip, zIndex: 3, pointerEvents: "none", borderRadius: 2, backgroundColor: "#f4f3f0",
    backgroundImage: "linear-gradient(180deg, #ffffff 0%, #f8f7f5 16%, #e7e6e2 100%)", boxShadow: "0 1px 0 rgba(0,0,0,0.12), 0 4px 5px rgba(0,0,0,0.08), 0 18px 24px rgba(0,0,0,0.16)" }} />;
}
function albumMenu(app: Library, album: Album, inspect: () => void, at?: { x: number; y: number }) {
  return Menu.popup([
    { label: "打开相册", onSelect: () => app.openAlbum(album.id) },
    { label: "查看详情", onSelect: inspect }
  ], at);
}
async function frameOf(view: ViewRef | undefined, width: number, height: number, up = 0): Promise<Rect | undefined> {
  const m = await view?.measure();
  return m ? { x: m.pagePosition.x, y: m.pagePosition.y + up, width, height } : undefined;
}
/** The cover with the album's name, the same on the shelf and in the detail view. */
function Sleeve(p: { app: Library; album: Album; side: number; plain?: boolean }) {
  return <View style={{ width: "100%", height: "100%", overflow: "hidden", backgroundColor: "#343332" }}>
    <Artwork photo={p.app.cover(p.album)} compactBadge={p.side < 96} />
    <View style={{ position: "absolute", bottom: 0, left: 0, right: 0, opacity: p.plain ? 0 : 1, transitionProperty: "opacity", transitionDuration: 200, paddingHorizontal: p.side * 0.06, paddingBottom: p.side * 0.055, paddingTop: p.side * 0.16, backgroundImage: "linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.62) 100%)" }}><Text style={{ color: "#fff", fontFamily: "Georgia", fontSize: p.side * 0.075, numberOfLines: 1 }}>{p.album.name}</Text></View>
  </View>;
}
/** `away` is where the cover's middle is from the middle of the shelves. */
function Cover(p: { app: Library; album: Album; index: number; side: number; away: { x: number; y: number }; stage: Stage }) {
  const entering = untracked(p.stage.entering) && !reduceMotion();
  const wait = Math.min(p.index, 9) * staggerMs;
  const lift = createAnimatedValue(entering ? -p.side * rise : 0), tilt = createAnimatedValue(entering ? 0 : recline);
  const rx = createAnimatedValue(0), ry = createAnimatedValue(0), shown = createAnimatedValue(entering ? 0 : 1), actions = createAnimatedValue(0);
  const up = signal(entering), over = signal(false), front = signal(false);
  let frame: ViewRef | undefined, leaning = 0, intro = 0;
  cleanup(() => { clearTimeout(leaning); clearTimeout(intro); });
  // Editions: a cover appears held above the shelf, then falls and leans back; each later cover waits longer for both.
  if (entering) {
    shown.timing(1, { duration: 16, easing: "linear", delay: introMs + wait });
    intro = setTimeout(fall, introMs + wait * 2);
  }
  function raise() {
    clearTimeout(leaning);
    up.set(true); front.set(true);
    if (reduceMotion()) return;
    lift.timing(-p.side * rise, { duration: liftMs, easing: outQuart });
    tilt.timing(0, { duration: liftMs, easing: outQuart });
  }
  function fall() {
    up.set(false);
    settle(rx, ry);
    if (reduceMotion()) { front.set(false); return; }
    lift.timing(0, { duration: dropMs, easing: inQuart });
    clearTimeout(leaning);
    leaning = setTimeout(() => tilt.timing(recline, { duration: dropMs, easing: inQuart }).then(end => { if (end.finished) front.set(false); }), dropMs * 0.6);
  }
  function enter() { if (p.stage.ready() && !p.stage.held() && !over()) { over.set(true); actions.timing(1, { duration: 200 }); raise(); } }
  function leave() { if (over()) { over.set(false); actions.set(0); fall(); } }
  function move(e: MouseEvent) { enter(); if (over()) lean(rx, ry, e.position, p.side, [4, 5.14]); }
  async function inspect() {
    if (!p.stage.ready()) return;
    const [raised, tilted] = await Promise.all([lift.getValue(), tilt.getValue()]);
    const from = await frameOf(frame, p.side, p.side, raised);
    if (!from) return;
    over.set(false); up.set(false);
    p.stage.inspect({ album: p.album, spine: false, from, tilt: tilted, landed,
      place: () => frameOf(frame, p.side, p.side, reduceMotion() ? 0 : -p.side * rise * 0.75) });
  }
  // The cover comes back held above the shelf, as it left, and falls again.
  function landed() {
    rx.set(0); ry.set(0);
    if (reduceMotion()) return;
    lift.set(-p.side * rise * 0.75); tilt.set(0); front.set(true);
    fall();
  }
  const hidden = () => p.stage.held(p.album.id);
  // One camera faces the middle of the shelves, as in Editions, so covers to its sides lean towards it. The pointer
  // turns a cover about its middle; it leans back about the edge it stands on.
  const pose = (): TransformStep[] => [{ perspective: p.side * camera }, { translateX: p.away.x }, { translateY: p.away.y }, { rotateX: rx }, { rotateY: ry },
    { translateY: lift }, { translateY: p.side / 2 }, { rotateX: tilt }, { translateY: -p.side / 2 }, { translateX: -p.away.x }, { translateY: -p.away.y }];
  return <View ref={r => { frame = r; }} onMouseEnter={enter} onMouseMove={move} onMouseLeave={leave} onContextMenu={e => albumMenu(p.app, p.album, inspect, e.pagePosition)}
    style={{ width: p.side, height: p.side, zIndex: front() ? 2 : 1, opacity: hidden() ? 0 : 1, pointerEvents: hidden() ? "none" : "auto" }}>
    <View style={{ width: "100%", height: "100%", opacity: shown, transformOrigin: [p.side / 2 - p.away.x, p.side / 2 - p.away.y], transform: pose() }}>
      <Button testID={`album-${p.album.id}`} accessibilityLabel={`${p.album.name}，${p.app.count(p.album)}，查看相册详情`} onPress={inspect}
        style={{ width: "100%", height: "100%", boxShadow: up() ? "0 4px 6px rgba(0,0,0,0.08), 4px 26px 28px rgba(0,0,0,0.18)" : "0 2px 3px rgba(0,0,0,0.16), 3px 10px 16px rgba(0,0,0,0.20)", transitionProperty: "box-shadow", transitionDuration: up() ? liftMs : dropMs }}
        focusVisibleStyle={{ borderColor: "#81aff0", borderWidth: 2 }}>
        <Sleeve app={p.app} album={p.album} side={p.side} plain={over()} />
      </Button>
      <If when={over()}><View style={{ ...row, position: "absolute", left: 0, right: 0, bottom: p.side * 0.07, justifyContent: "center", opacity: actions, pointerEvents: "box-none" }}>
        <Button accessibilityLabel={`打开${p.album.name}`} style={pill} hoverStyle={{ backgroundColor: "#ffffff" }} onPress={() => p.app.openAlbum(p.album.id)}><Text style={{ color: ink, fontSize: 12 }}>打开</Text></Button>
        <Button accessibilityLabel={`${p.album.name}详情`} style={pill} hoverStyle={{ backgroundColor: "#ffffff" }} onPress={inspect}><Text style={{ color: ink, fontSize: 12 }}>详情</Text></Button>
      </View></If>
    </View>
  </View>;
}
function Wall(p: { app: Library; width: number; height: number; stage: Stage }) {
  const albums = () => p.app.library().albums;
  const span = () => Math.max(200, Math.min(1100, p.width - 100));
  const columns = () => Math.max(1, Math.min(albums().length, 5, Math.floor(span() / 185)));
  // Editions spaces covers 14% of their side apart, and shelves 27% of it.
  const side = () => Math.floor(Math.min(240, (span() - 64) / (columns() + (columns() - 1) * 0.14)));
  const pitch = () => side() * 1.27 + 12, foot = () => side() * 0.27 - 5;
  const shelves = computed(() => {
    const count = Math.ceil(albums().length / columns());
    return Array.from({ length: count }, (_, i) => albums().slice(i * columns(), (i + 1) * columns()).map((album, at, shelf) => ({
      album, index: i * columns() + at,
      away: { x: (at - (shelf.length - 1) / 2) * side() * 1.14, y: Math.max(-1, Math.min(1, i - (count - 1) / 2)) * pitch() },
    })));
  });
  const light = createAnimatedValue(untracked(p.stage.entering) && !reduceMotion() ? 0 : 1);
  light.timing(1, { duration: 1000, easing: "linear" });
  return <View style={wall}>
    <Scroll testID="gallery-wall" style={{ flex: 1, opacity: light }} contentStyle={{ alignItems: "center", paddingTop: Math.max(86, (p.height - shelves().length * pitch()) / 2), paddingBottom: 46 }}>
      <Each of={shelves()} key="index">{shelf => <View style={{ width: span(), height: pitch(), justifyContent: "flex-end", alignItems: "center" }}>
        <View style={{ flexDirection: "row", gap: side() * 0.14, marginBottom: foot() + lip - sunk }}>
          <Each of={shelf()} key={item => item.album.id}>{item => <Cover app={p.app} album={item().album} index={item().index} side={side()} away={item().away} stage={p.stage} />}</Each>
        </View>
        <LedgeLip bottom={foot()} />
      </View>}</Each>
    </Scroll>
  </View>;
}
const cjk = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]/;
/** The album's name down its spine: upright characters for Chinese, Japanese and Korean, a line turned on its side otherwise. */
function SpineTitle(p: { name: string; width: number; height: number; size: number; top: number }) {
  const room = () => p.height * 0.62;
  const upright = () => { const all = [...p.name.replace(/\s+/g, "")], fit = Math.floor(room() / (p.size * 1.2)); return all.length > fit ? [...all.slice(0, fit - 1), "︙"] : all; };
  return <If when={cjk.test(p.name)} else={<View style={{ position: "absolute", left: (p.width - room()) / 2, top: p.top + (room() - p.width) / 2, width: room(), height: p.width, justifyContent: "center", rotate: "90deg" }}>
    <Text style={{ color: "#fff", fontFamily: "Georgia", fontSize: p.size, numberOfLines: 1 }}>{p.name}</Text>
  </View>}>
    <View style={{ position: "absolute", left: 0, right: 0, top: p.top, alignItems: "center" }}><Each of={upright()} key="index">{c => <Text style={{ color: "#fff", fontFamily: "Georgia", fontSize: p.size, lineHeight: p.size * 1.2 }}>{c()}</Text>}</Each></View>
  </If>;
}
/** Clear polycarbonate jewel case edges (right, top, bottom) matching the transparent spine rails. */
function clearPlasticEdge(across: boolean): ViewStyle {
  const deg = across ? 90 : 180;
  return {
    backgroundColor: "rgba(232,234,238,0.62)",
    backgroundImage: `linear-gradient(${deg}deg, rgba(255,255,255,0.92) 0%, rgba(196,200,206,0.52) 15%, rgba(40,42,48,0.34) 24%, rgba(226,229,234,0.46) 50%, rgba(36,38,44,0.30) 78%, rgba(255,255,255,0.86) 100%)`,
    borderWidth: 0.5,
    borderColor: "rgba(255,255,255,0.58)",
  };
}
/** Front face of the transparent CD jewel case: clear acrylic rim, left hinge strip, cover inlay, and angle-responsive sheen. */
function JewelCover(p: { app: Library; album: Album; side: number; turn: ReturnType<typeof createAnimatedValue> }) {
  const hinge = () => Math.max(12, Math.round(p.side * 0.064));
  const rim = () => Math.max(2, Math.round(p.side * 0.008));
  const sheenOpacity = p.turn.interpolate({ inputRange: [0, 30, 68, 90], outputRange: [0.18, 0.74, 0.50, 0.06] });
  const sheenShift = p.turn.interpolate({ inputRange: [0, 90], outputRange: [-p.side * 0.16, p.side * 0.24] });
  return <View style={{ width: "100%", height: "100%", borderRadius: Math.max(3, p.side * 0.012), overflow: "hidden", backgroundColor: "rgba(242,243,246,0.38)", borderWidth: 1, borderColor: "rgba(255,255,255,0.72)" }}>
    <View style={{ position: "absolute", top: rim(), left: hinge(), right: rim(), bottom: rim(), overflow: "hidden", backgroundColor: "#28282b" }}>
      <Sleeve app={p.app} album={p.album} side={p.side} />
    </View>
    {/* Clear plastic hinge strip along the left edge, continuous with the spine's acrylic rails. */}
    <View style={{ position: "absolute", top: 0, left: 0, bottom: 0, width: hinge(), backgroundColor: "rgba(235,237,242,0.42)", backgroundImage: "linear-gradient(90deg, rgba(255,255,255,0.68) 0%, rgba(210,214,220,0.34) 24%, rgba(30,32,38,0.22) 52%, rgba(255,255,255,0.52) 82%, rgba(22,24,28,0.34) 100%)", pointerEvents: "none" }}>
      <View style={{ position: "absolute", top: p.side * 0.04, left: 2, right: 2, height: Math.max(6, p.side * 0.028), borderRadius: 1, backgroundColor: "rgba(255,255,255,0.52)", borderWidth: 0.5, borderColor: "rgba(40,42,48,0.24)" }} />
      <View style={{ position: "absolute", bottom: p.side * 0.04, left: 2, right: 2, height: Math.max(6, p.side * 0.028), borderRadius: 1, backgroundColor: "rgba(255,255,255,0.52)", borderWidth: 0.5, borderColor: "rgba(40,42,48,0.24)" }} />
    </View>
    {/* Inner acrylic bevel & subtle top/right/bottom specular rim. */}
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderRadius: Math.max(3, p.side * 0.012), borderWidth: rim(), borderColor: "rgba(255,255,255,0.34)", pointerEvents: "none" }} />
    {/* Dynamic specular light sweep driven by rotation angle. */}
    <View style={{ position: "absolute", top: -p.side * 0.1, left: -p.side * 0.3, width: p.side * 1.6, height: p.side * 1.2, opacity: sheenOpacity, translate: [sheenShift, 0], backgroundImage: "linear-gradient(112deg, rgba(255,255,255,0) 24%, rgba(255,255,255,0.28) 46%, rgba(255,255,255,0.08) 56%, rgba(255,255,255,0) 74%)", pointerEvents: "none" }} />
  </View>;
}
// Frame extracted from stvlynn/spines, apps/web/public/art/apple.webp (80 × 720).
/** An album seen from its spine, the same in the row and on the album turning out of it: its cover printed on the inlay
 * of a jewel case, under the case's clear rails and sheen. */
function SpineFace(p: { app: Library; album: Album; width: number; height: number }) {
  const rail = () => p.width * 8 / 80;
  const tab = () => p.height * 38 / 720;
  const inlay = () => ({ width: p.width - rail() * 2, height: p.height * 655 / 720 });
  return <View style={{ width: p.width, height: p.height, borderRadius: p.width * 0.065, overflow: "hidden", backgroundColor: "#0c0c0e" }}>
    <View style={{ position: "absolute", left: rail(), top: tab(), width: inlay().width, height: inlay().height, overflow: "hidden", backgroundColor: "#343332" }}>
      <Artwork photo={p.app.cover(p.album)} compactBadge />
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundImage: "linear-gradient(180deg, rgba(0,0,0,0.5) 0%, rgba(0,0,0,0.22) 40%, rgba(0,0,0,0) 64%, rgba(0,0,0,0) 82%, rgba(0,0,0,0.34) 100%)" }} />
      <SpineTitle name={p.album.name} width={inlay().width} height={inlay().height} size={p.width * 0.38} top={p.width * 0.3} />
      <View style={{ position: "absolute", left: 0, right: 0, bottom: p.width * 0.3, alignItems: "center", opacity: 0.78 }}>
        <Text style={{ color: "#fff", fontFamily: "Menlo", fontSize: p.width * 0.2, letterSpacing: p.width * 0.02 }}>{String(p.album.photoIds.length).padStart(2, "0")}</Text>
      </View>
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundImage: "linear-gradient(90deg, rgba(255,255,255,0.3) 0%, rgba(255,255,255,0.06) 14%, rgba(0,0,0,0) 70%, rgba(0,0,0,0.28) 100%)" }} />
    </View>
    <Image src={jewelShell} style={{ position: "absolute", top: 0, left: 0, width: p.width, height: p.height, objectFit: "fill", pointerEvents: "none" }} />
  </View>;
}
function Spine(p: { app: Library; album: Album; stage: Stage }) {
  const over = signal(false), landing = signal(false), picking = signal(false);
  const lift = createAnimatedValue(0);
  let frame: ViewRef | undefined, landingTimer = 0;
  cleanup(() => clearTimeout(landingTimer));
  const raised = () => over() && !p.stage.held(), up = () => raised() || landing();
  effect(() => { if (reduceMotion()) lift.set(0); else if (!picking() && !p.stage.held(p.album.id)) lift.spring(raised() ? -spine.lift : 0, spineSpring); });
  async function inspect() {
    if (picking()) return;
    picking.set(true);
    try {
      const current = await lift.getValue();
      const from = await frameOf(frame, spine.width, spine.height, current);
      if (!from) return;
      over.set(false);
      const dropY = reduceMotion() ? 0 : -(sunk + 6);
      const lipTop = !reduceMotion() && current > -sunk ? from.y - current + spine.height - sunk : undefined;
      await p.stage.inspect({
        album: p.album, spine: true, from, tilt: 0, lipTop,
        place: () => frameOf(frame, spine.width, spine.height, dropY),
        // The spine lands just above the shelf lip and settles behind LedgeLip into its slot.
        landed: () => {
          clearTimeout(landingTimer);
          if (reduceMotion()) return;
          lift.set(dropY);
          lift.spring(0, { ...spineSpring, velocity: spine.fall });
          landing.set(true);
          landingTimer = setTimeout(() => landing.set(false), 260);
        },
      });
    } finally {
      picking.set(false);
    }
  }
  const hidden = () => p.stage.held(p.album.id);
  return <View ref={r => { frame = r; }} onMouseEnter={() => over.set(true)} onMouseLeave={() => over.set(false)} onContextMenu={e => albumMenu(p.app, p.album, inspect, e.pagePosition)} style={{ zIndex: up() ? 1 : 0, opacity: hidden() ? 0 : 1 }}>
    <Button testID={`album-${p.album.id}`} accessibilityLabel={`${p.album.name}，${p.app.count(p.album)}，查看相册详情`} tooltip={<Hint label={p.album.name} />} onPress={inspect}
      style={{ width: spine.width, height: spine.height, borderRadius: 2, translate: [0, lift],
        boxShadow: up() ? "0 3px 4px rgba(0,0,0,0.14), 5px 14px 20px rgba(0,0,0,0.24)" : "0 1px 2px rgba(0,0,0,0.18), 3px 4px 8px rgba(0,0,0,0.16)", transitionProperty: "box-shadow", transitionDuration: 320, transitionTimingFunction: "ease-out" }}
      focusVisibleStyle={{ borderColor: "#81aff0", borderWidth: 2 }}>
      <SpineFace app={p.app} album={p.album} width={spine.width} height={spine.height} />
    </Button>
  </View>;
}
function Cabinet(p: { app: Library; width: number; height: number; stage: Stage }) {
  const span = () => Math.max(200, Math.min(1100, p.width - 100));
  const gap = 5, foot = 44, pitch = spine.height + spine.lift + lip - sunk + foot + 14;
  const shelves = computed(() => { const all = p.app.library().albums; const cap = Math.max(1, Math.floor((span() - 64 + gap) / (spine.width + gap))); return Array.from({length: Math.ceil(all.length / cap)}, (_, i) => all.slice(i * cap, (i + 1) * cap)); });
  return <View style={wall}>
    <Scroll testID="gallery-cabinet" style={{ flex: 1 }} contentStyle={{ alignItems: "center", paddingTop: Math.max(60, (p.height - shelves().length * pitch) / 2), paddingBottom: 30 }}>
      <Each of={shelves()} key="index">{shelf => <View style={{ width: span(), height: pitch, justifyContent: "flex-end", alignItems: "center" }}>
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap, marginBottom: foot + lip - sunk }}>
          <Each of={shelf()} key={a => a.id}>{a => <Spine app={p.app} album={a()} stage={p.stage} />}</Each>
        </View>
        <LedgeLip bottom={foot} />
      </View>}</Each>
    </Scroll>
  </View>;
}
/** The album taken to the middle of the window over a blurred gallery, as Editions shows an album's details. */
function Detail(p: {
  app: Library;
  entry: FlightEntry;
  width: number;
  height: number;
  origin: () => { x: number; y: number };
  measureOrigin: () => Promise<{ x: number; y: number }>;
  hasOtherActive: () => boolean;
  remove: () => void;
}) {
  const f = p.entry.flight;
  const compact = () => p.width < 760;
  const short = () => p.height < 320;
  const titleAbove = () => compact() && (p.height >= 260 || p.width < 460);
  const actionGap = () => (short() ? 10 : compact() ? 18 : 22);
  const bottomReserve = () => actionGap() + 38 + (short() ? 10 : 16);
  const titleTop = () => (short() ? 38 : 48);
  const minTop = () => titleAbove() ? (short() ? 78 : 96) : (short() ? 16 : 62);
  const maxCoverHeight = () => Math.max(60, p.height - minTop() - bottomReserve());
  const side = () => Math.round(Math.min(
    maxCoverHeight(),
    compact()
      ? Math.min(f.spine ? 360 : f.from.width * closeUp, p.height * 0.48, p.width * 0.72)
      : Math.min(f.spine ? 430 : f.from.width * closeUp, p.height * 0.56, p.width * 0.44),
  ));
  const left = () => (p.width - side()) / 2;
  const top = () => {
    const ideal = compact() ? (p.height - side()) / 2 - 4 : (p.height - side()) / 2 - 18;
    const maxTop = Math.max(minTop(), p.height - side() - bottomReserve());
    return Math.min(maxTop, Math.max(minTop(), ideal));
  };
  const depth = () => side() * thickness, eye = () => side() * camera / closeUp;
  // In the row the album stands a quarter turn away: its spine is half a cover nearer the eye than its cover will be,
  // so it shows `near` times larger, and lies to the left of the line the album turns about.
  const near = () => eye() / (eye() - side() / 2);
  // Where the album shows `rect`, as an offset and a scale from its place in the middle.
  const pose = (rect: Rect, orig = p.origin()) => ({
    x: rect.x - orig.x + (f.spine ? rect.width : rect.width / 2) - left() - side() / 2,
    y: rect.y - orig.y + rect.height / 2 - top() - side() / 2,
    scale: rect.height / side() / (f.spine ? near() : 1),
  });
  const calm = reduceMotion();
  const start = pose(f.from);
  const x = createAnimatedValue(calm ? 0 : start.x);
  const y = createAnimatedValue(calm ? 0 : start.y);
  const scale = createAnimatedValue(calm ? 1 : start.scale);
  const turn = createAnimatedValue(f.spine && !calm ? 90 : 0);
  const tilt = createAnimatedValue(calm ? 0 : f.tilt);
  const progress = createAnimatedValue(0);
  const rx = createAnimatedValue(0), ry = createAnimatedValue(0);
  const veil = createAnimatedValue(0), words = createAnimatedValue(0), action = createAnimatedValue(0), edges = createAnimatedValue(f.spine ? 1 : 0);
  const active = signal(false);
  let seq = 0;

  async function stopChannels() {
    const [cx, cy, cs, ct, cp] = await Promise.all([x.stop(), y.stop(), scale.stop(), turn.stop(), progress.stop()]);
    return { x: cx.value, y: cy.value, scale: cs.value, turn: ct.value, progress: cp.value };
  }

  function playOpen(from: { x: number; y: number; scale: number; turn: number; progress: number }) {
    const run = ++seq;
    p.entry.closing.set(false);
    const remaining = Math.max(0, Math.min(1, 1 - from.progress));
    const ms = f.spine ? scaledMs(takeMs, remaining) : pullMs;
    const arrived = (end: { finished: boolean }) => {
      if (end.finished && run === seq && !p.entry.closing()) {
        active.set(true);
        edges.timing(1, { duration: calm ? 0 : 180 });
      }
    };
    if (f.spine) {
      takeOutCase({ x, y, scale, turn, progress }, from, f.from.height * out).then(arrived);
    } else if (calm) {
      x.set(0); y.set(0); scale.set(1);
      progress.timing(1, { duration: calmMs, easing: outQuart }).then(arrived);
    } else {
      progress.timing(1, { duration: ms, easing: outQuart });
      pull(x, from.x, 0); pull(y, from.y, 0);
      pull(scale, from.scale, 1).then(arrived);
    }
    if (calm) tilt.set(0); else tilt.timing(0, { duration: liftMs, easing: outQuart });
    veil.timing(1, { duration: calm ? calmMs : Math.round(ms * 0.72), easing: "easeOut" });
    words.timing(1, { duration: calm ? calmMs : 240, delay: calm ? 0 : Math.max(0, Math.round(ms * 0.64)) });
    action.timing(1, { duration: calm ? calmMs : 190, delay: calm ? 0 : Math.max(0, Math.round(ms * 0.76)) });
  }

  async function reopen() {
    if (!p.entry.closing()) return;
    const current = await stopChannels();
    playOpen(current);
  }

  async function dismiss() {
    if (p.entry.closing()) return;
    const run = ++seq;
    p.entry.closing.set(true);
    active.set(false);
    settle(rx, ry);
    words.timing(0, { duration: calm ? calmMs * 0.6 : 140 });
    action.timing(0, { duration: calm ? calmMs * 0.6 : 110 });
    const [orig, place, current] = await Promise.all([p.measureOrigin(), f.place(), stopChannels()]);
    if (run !== seq) return;
    const home = pose(place ?? f.from, orig);
    const ms = f.spine ? scaledMs(putBackMs, current.progress) : pullMs;
    veil.timing(0, { duration: p.hasOtherActive() ? 120 : (calm ? calmMs : Math.round(ms * 0.92)), easing: "easeIn" });
    let end: { finished: boolean };
    if (f.spine) {
      end = await putBackCase({ x, y, scale, turn, progress }, current, home, f.from.height * out);
    } else if (calm) {
      end = await progress.timing(0, { duration: calmMs, easing: outQuart });
    } else {
      edges.timing(0, { duration: 120 });
      progress.timing(0, { duration: ms, easing: "easeIn" });
      pull(x, current.x, home.x); pull(y, current.y, home.y);
      end = await pull(scale, current.scale, home.scale);
    }
    if (end.finished && run === seq) p.remove();
  }

  p.entry.reopen = reopen;
  p.entry.dismiss = dismiss;
  playOpen({ x: calm ? 0 : start.x, y: calm ? 0 : start.y, scale: calm ? 1 : start.scale, turn: f.spine && !calm ? 90 : 0, progress: 0 });

  effect(() => { if (!p.app.library().albums.some(a => a.id === f.album.id)) p.remove(); });
  effect(() => { if (p.hasOtherActive() && p.entry.closing()) veil.timing(0, { duration: 120, easing: "easeOut" }); });
  cleanup(keymap.bind("escape", () => { if (!p.entry.closing()) dismiss(); }));

  // The album is a box behind its cover. Each face is a view turned onto its side of the box, under the cover: a face
  // turned away from the eye lies within the cover's outline, a face turned to it beside the cover.
  const calmScale = progress.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] });
  const body: TransformStep[] = calm
    ? [{ scale: calmScale }]
    : [{ translateX: x }, { translateY: y }, { scale }, { perspective: eye() }, { rotateX: rx }, { rotateY: ry }, { rotateY: turn }, { rotateX: tilt }];
  const face = (width: number, height: number, onto: TransformStep[]): ViewStyle => ({
    position: "absolute", left: (side() - width) / 2, top: (side() - height) / 2, width, height, backfaceVisibility: "hidden", transform: [...body, ...onto],
  });
  const back: TransformStep[] = [{ translateX: -side() / 2 }, { rotateY: -90 }, { translateX: -depth() / 2 }];
  const edgeStyle = (across: boolean): ViewStyle => f.spine
    ? { opacity: edges, ...clearPlasticEdge(across) }
    : { opacity: edges, backgroundColor: "#dedad1", backgroundImage: `linear-gradient(${across ? 90 : 180}deg, rgba(0,0,0,0.10) 0%, rgba(0,0,0,0) 30%, rgba(0,0,0,0) 70%, rgba(0,0,0,0.12) 100%)` };

  const coverShadowOpacity = progress.interpolate({ inputRange: [0, 0.16, 1], outputRange: [0, 0.32, 1] });
  const spineShadowOpacity = turn.interpolate({ inputRange: [12, 90], outputRange: [0, 0.78] });
  const spineShadeOpacity = turn.interpolate({ inputRange: [0, 48, 90], outputRange: [0.34, 0.12, 0] });
  const lipMaskOpacity = progress.interpolate({ inputRange: [0, 0.04, 0.08], outputRange: [1, 1, 0] });
  const frontOpacity = f.spine && !calm ? turn.interpolate({ inputRange: [0, 84, 90], outputRange: [1, 1, 0.01] }) : 1;
  const spineFaceOpacity = f.spine && !calm ? turn.interpolate({ inputRange: [0, 6, 90], outputRange: [0.01, 1, 1] }) : edges;
  const caseOpacity = calm ? progress : 1;

  const superseded = () => p.entry.closing() && p.hasOtherActive();
  return <View testID={superseded() ? undefined : "album-detail"} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: p.entry.closing() ? 5 : 6, pointerEvents: p.entry.closing() ? "none" : "auto" }}>
    <View testID={superseded() ? undefined : "detail-backdrop"} accessibilityLabel="放回相册" onPress={dismiss} style={{
      position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: veil,
      backdropFilter: "blur(9px)", maskImage: "linear-gradient(#000, #000)",
      backgroundColor: "rgba(232,231,228,0.28)",
      backgroundImage: "radial-gradient(circle at 50% 44%, rgba(248,247,244,0.46) 0%, rgba(232,231,228,0.28) 64%, rgba(218,217,213,0.36) 100%)",
    }} />
    <If when={titleAbove()} else={<View style={{ position: "absolute", left: 32, top: 0, bottom: 36, width: Math.max(0, left() - 48), justifyContent: "center", gap: 10, opacity: words, pointerEvents: "none" }}>
      <Text style={{ color: ink, fontSize: p.width < 900 ? 22 : 30, fontFamily: "Georgia", numberOfLines: 3 }}>{f.album.name}</Text>
      <Text style={{ color: muted, fontSize: 13 }}>{p.app.count(f.album)}</Text>
    </View>}>
      <View style={{ position: "absolute", left: 24, right: 24, top: titleTop(), height: Math.max(32, top() - titleTop() - 8), alignItems: "center", justifyContent: "center", gap: short() ? 2 : 4, opacity: words, pointerEvents: "none" }}>
        <Text style={{ color: ink, fontSize: short() ? 16 : 20, fontFamily: "Georgia", numberOfLines: 1 }}>{f.album.name}</Text>
        <Text style={{ color: muted, fontSize: 12 }}>{p.app.count(f.album)}</Text>
      </View>
    </If>
    {/* Clipping flattens the turning album into this layer: left in the backdrop's space, its far half sinks behind the blur. */}
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, overflow: "hidden", pointerEvents: p.entry.closing() ? "none" : "box-none", opacity: caseOpacity }}>
      <View onMouseMove={e => { if (active()) lean(rx, ry, e.position, side(), [6.67, 8.57], 0.2); }} onMouseLeave={() => settle(rx, ry)} style={{ position: "absolute", left: left(), top: top(), width: side(), height: side() }}>
        <If when={f.spine && !calm}><View style={{ ...face(depth(), side(), back), opacity: spineShadowOpacity, boxShadow: "0 8px 18px rgba(0,0,0,0.22)" }} /></If>
        <View style={{ ...face(side(), side(), []), opacity: coverShadowOpacity, boxShadow: "0 4px 10px rgba(0,0,0,0.07), 0 18px 42px rgba(0,0,0,0.16), 0 32px 64px rgba(0,0,0,0.08)" }} />
        <If when={!calm}><View style={{ ...face(depth(), side(), [{ translateX: side() / 2 }, { rotateY: 90 }, { translateX: depth() / 2 }]), ...edgeStyle(true) }} /></If>
        <If when={!calm}><View style={{ ...face(side(), depth(), [{ translateY: -side() / 2 }, { rotateX: 90 }, { translateY: -depth() / 2 }]), ...edgeStyle(false) }} /></If>
        <If when={!calm}><View style={{ ...face(side(), depth(), [{ translateY: side() / 2 }, { rotateX: -90 }, { translateY: depth() / 2 }]), ...edgeStyle(false) }} /></If>
        <If when={!calm}><View style={{ ...face(depth(), side(), back), opacity: spineFaceOpacity }}>
          <SpineFace app={p.app} album={f.album} width={depth()} height={side()} />
          <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: spineShadeOpacity, backgroundColor: "#000", pointerEvents: "none" }} />
        </View></If>
        <View style={{ ...face(side(), side(), []), opacity: frontOpacity }}>
          <If when={f.spine} else={<Sleeve app={p.app} album={f.album} side={side()} />}>
            <JewelCover app={p.app} album={f.album} side={side()} turn={turn} />
          </If>
        </View>
      </View>
      <If when={f.lipTop !== undefined && !calm}>
        <View style={{ position: "absolute", left: Math.max(0, f.from.x - p.origin().x - 16), top: (f.lipTop ?? 0) - p.origin().y, width: f.from.width + 32, height: lip, opacity: lipMaskOpacity, pointerEvents: "none", borderRadius: 2, backgroundColor: "#f4f3f0", backgroundImage: "linear-gradient(180deg, #ffffff 0%, #f8f7f5 16%, #e7e6e2 100%)" }} />
      </If>
    </View>
    <View style={{ position: "absolute", left: 0, right: 0, top: top() + side() + actionGap(), alignItems: "center", opacity: action, pointerEvents: p.entry.closing() ? "none" : "box-none" }}>
      <Button testID={p.entry.closing() ? undefined : "detail-open"} accessibilityLabel="打开相册" onPress={() => p.app.openAlbum(f.album.id)} style={{ ...pill, height: 38, borderRadius: 19, paddingHorizontal: 22, backgroundColor: "#1f1e1c" }} hoverStyle={{ backgroundColor: "#3a3835" }} focusVisibleStyle={{ borderWidth: 2, borderColor: "#87b5f4" }}><Text style={{ color: "#fff", fontSize: 13 }}>打开相册</Text></Button>
    </View>
    <View style={{ position: "absolute", top: 6, right: 10, opacity: action }}><GlassButton darkInk icon="close" id={p.entry.closing() ? `detail-closing-${f.album.id}` : "detail-close"} label="放回" onPress={dismiss} /></View>
  </View>;
}
export function Gallery(p: { app: Library }) {
  const size = signal({ width: 920, height: 680 }), origin = signal({ x: 0, y: 0 });
  const flights = signal<FlightEntry[]>([]);
  // The shelf's entrance plays once per visit to the gallery, and nothing answers the pointer until it ends.
  const entering = signal(!reduceMotion()), ready = signal(reduceMotion());
  const albums = untracked(() => p.app.library().albums.length);
  const introEnd = setTimeout(() => { entering.set(false); ready.set(true); }, untracked(() => p.app.library().viewMode) === "wall" && albums ? introMs + Math.min(albums - 1, 9) * staggerMs * 2 + dropMs * 1.6 : 0);
  cleanup(() => clearTimeout(introEnd));
  let root: ViewRef | undefined;
  async function measureOrigin() {
    const m = await root?.measure();
    if (m) origin.set(m.pagePosition);
    return origin();
  }
  function removeFlight(id: string) {
    const current = flights();
    const target = current.find(e => e.flight.album.id === id);
    if (!target) return;
    flights.set(current.filter(e => e.flight.album.id !== id));
    target.flight.landed();
  }
  const stage: Stage = {
    entering,
    ready,
    held: id => id ? flights().some(e => e.flight.album.id === id) : flights().some(e => !e.closing()),
    inspect: async next => {
      const current = flights();
      const existing = current.find(e => e.flight.album.id === next.album.id);
      if (existing) { existing.reopen?.(); return; }
      for (const other of current) {
        if (!other.closing()) other.dismiss?.();
      }
      await measureOrigin();
      if (flights().some(e => e.flight.album.id === next.album.id)) return;
      flights.set([...flights(), { flight: next, closing: signal(false) }]);
    },
  };
  return <View ref={r => { root = r; }} style={{ flex: 1, backgroundColor: "#f8f8f7" }} onLayout={e => size.set({ width: Math.max(200, e.bounds.size.width), height: Math.max(200, e.bounds.size.height) })}>
    <If when={p.app.library().albums.length > 0} else={<View style={centered}><Text style={{ color: ink, fontSize: 24, fontFamily: "Georgia" }}>创建第一本相册</Text><Text style={{ color: muted, fontSize: 14 }}>把照片和旁边的故事收在一起。</Text><Action label="新建相册" onPress={() => p.app.panel.set("create")} /></View>}>
      <If when={p.app.library().viewMode === "wall"} else={<Cabinet app={p.app} width={size().width} height={size().height} stage={stage} />}><Wall app={p.app} width={size().width} height={size().height} stage={stage} /></If>
    </If>
    <View style={{ ...row, position: "absolute", top: 6, left: 10, right: 10, justifyContent: "space-between", pointerEvents: "box-none" }}>
      <View desktop={{ windowDrag: true }} style={{ flex: 1, height: 34, justifyContent: "center" }}>
        <Text style={{ marginLeft: platform.os === "macos" ? 70 : 8, fontSize: 19, fontWeight: "700", fontFamily: "Georgia", color: ink }}>Still</Text>
      </View>
      <Switcher app={p.app} prefix="home" />
      <View style={{ ...row, flex: 1, justifyContent: "flex-end", pointerEvents: "box-none" }}><GlassButton darkInk icon="plus" id="home-add" label="添加相册" onPress={() => p.app.panel.set("create")} /></View>
    </View>
    <Each of={flights()} key={entry => entry.flight.album.id}>
      {entry => <Detail app={p.app} entry={entry()} width={size().width} height={size().height} origin={origin} measureOrigin={measureOrigin} hasOtherActive={() => flights().some(o => o !== entry() && !o.closing())} remove={() => removeFlight(entry().flight.album.id)} />}
    </Each>
  </View>;
}
