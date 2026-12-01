import { Text, View, type ViewRef, type ViewStyle } from "nsh";
import { Button } from "nsh/base";
import { Hint, glassInk, glassSelection, toolbarGlass } from "./Controls";
import { Icon, type IconName } from "./Icons";

// Inside an album every control sits on photographs, so one ink serves both pages.
export const onPhoto = "#ffffff";
export const onPhotoMuted = "rgba(255,255,255,0.62)";
export const onPhotoFaint = "rgba(255,255,255,0.36)";
export const stage = "#161514";
export const serif = "Georgia";

export const pill: ViewStyle = toolbarGlass;
export const fade: ViewStyle = { transitionProperty: "opacity", transitionDuration: 260, transitionTimingFunction: "ease-in-out" };

// Where a menu opens for the button that asked: under its left edge, as a toolbar's menus do.
export type Anchor = () => Promise<{ x: number; y: number } | undefined>;
export function IconButton(p: { id: string; label: string; icon: IconName; onPress: (anchor: Anchor) => void; selected?: boolean; disabled?: boolean; size?: number; color?: string }) {
  const size = p.size ?? 30;
  let frame: ViewRef | undefined;
  const anchor: Anchor = async () => {
    const at = await frame?.measure();
    return at ? { x: at.pagePosition.x, y: at.pagePosition.y + size + 8 } : undefined;
  };
  return <View ref={r => (frame = r)}><Button testID={p.id} accessibilityLabel={p.label} selected={p.selected} disabled={p.disabled} tooltip={<Hint label={p.label} />} onPress={() => p.onPress(anchor)}
    style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: p.selected ? glassSelection() : "transparent" }}
    hoverStyle={{ backgroundColor: p.selected ? glassSelection() : "rgba(128,128,128,0.12)" }}
    activeStyle={{ opacity: 0.7 }} disabledStyle={{ opacity: 0.35 }}
    focusVisibleStyle={{ borderColor: "#9cc4fb", borderWidth: 2 }}>
    <Icon name={p.icon} color={p.color ?? glassInk()} />
  </Button></View>;
}

export function Quiet(p: { id?: string; label: string; onPress: () => void; disabled?: boolean; filled?: boolean }) {
  return <Button testID={p.id} accessibilityLabel={p.label} disabled={p.disabled} onPress={p.onPress}
    style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 14, backgroundColor: p.filled ? "rgba(255,255,255,0.92)" : "transparent", alignItems: "center", justifyContent: "center" }}
    hoverStyle={{ backgroundColor: p.filled ? "#ffffff" : "rgba(255,255,255,0.18)" }} activeStyle={{ opacity: 0.7 }} disabledStyle={{ opacity: 0.45 }}
    focusVisibleStyle={{ borderColor: "#9cc4fb", borderWidth: 2 }}>
    <Text style={{ color: p.filled ? "#1d1c1a" : onPhoto, fontSize: 12.5 }}>{p.label}</Text>
  </Button>;
}
