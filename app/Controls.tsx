import { colorScheme, Text, View, type ViewStyle } from "nsh";
import { Button, Tooltip } from "nsh/base";
import { Icon, type IconName } from "./Icons";

export const ink = "#262421";
export const muted = "#68635d";
export const paper = "#f6f5f2";
export const glassInk = () => colorScheme() === "dark" ? "#f5f5f5" : ink;
export const glassSelection = () => colorScheme() === "dark" ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.50)";
export const row: ViewStyle = { flexDirection: "row", alignItems: "center", gap: 8 };
export const centered: ViewStyle = { flex: 1, alignItems: "center", justifyContent: "center", gap: 14 };
export function Hint(p: { label: string }) {
  return <Tooltip placement="bottom" style={{ backgroundColor: "#343331", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 }}><Text style={{ color: "#fff", fontSize: 12 }}>{p.label}</Text></Tooltip>;
}
// NSH uses NSGlassEffectView on macOS 26+, with native blur on older systems.
export const toolbarGlass: ViewStyle = {
  glassEffect: "regular", backdropFilter: "blur(18px)", borderRadius: 18,
};
export function GlassButton(p: { id: string; label: string; icon: IconName; onPress: () => void; segment?: boolean; selected?: boolean }) {
  return <Button testID={p.id} accessibilityLabel={p.label} selected={p.selected} onPress={p.onPress} tooltip={<Hint label={p.label} />}
    style={{
      ...(p.segment ? {} : toolbarGlass),
      width: p.segment ? 30 : 34, height: p.segment ? 30 : 34, borderRadius: 17,
      alignItems: "center", justifyContent: "center",
      backgroundColor: p.segment && p.selected ? glassSelection() : "transparent",
    }}
    hoverStyle={{ backgroundColor: "rgba(128,128,128,0.12)" }}
    activeStyle={{ opacity: 0.75 }}
    focusVisibleStyle={{ borderColor: "#87b5f4", borderWidth: 2 }}>
    <Icon name={p.icon} color={glassInk()} />
  </Button>;
}
export function Action(p: { label: string; onPress: () => void; id?: string; disabled?: boolean; primary?: boolean; danger?: boolean }) {
  return <Button testID={p.id} accessibilityLabel={p.label} disabled={p.disabled} onPress={p.onPress} style={{ paddingVertical: 7, paddingHorizontal: 12, backgroundColor: p.primary ? "#363430" : "#eceae5", borderRadius: 9, alignItems: "center", justifyContent: "center" }} hoverStyle={{ opacity: 0.82 }} disabledStyle={{ opacity: 0.4 }} focusVisibleStyle={{ borderWidth: 1, borderColor: "#698fc0" }}><Text style={{ color: p.primary ? "#fff" : p.danger ? "#963a39" : ink, fontSize: 13 }}>{p.label}</Text></Button>;
}
