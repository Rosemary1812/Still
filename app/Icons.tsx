import { Canvas, Path2D } from "nsh";

const paths = {
  back: new Path2D("M14.5 5.5L8 12l6.5 6.5"),
  previous: new Path2D("M14.5 5.5L8 12l6.5 6.5"),
  next: new Path2D("M9.5 5.5L16 12l-6.5 6.5"),
  plus: new Path2D("M12 5v14M5 12h14"),
  grid: new Path2D("M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"),
  cabinet: new Path2D("M4 5h16v15H4zM8 5v15M12 5v15M16 5v15"),
  reader: new Path2D("M3.5 5.5h10v13h-10zM17 8h4M17 12h4M17 16h3"),
  close: new Path2D("M6.5 6.5l11 11M17.5 6.5l-11 11"),
  more: new Path2D("M5 12h.01M12 12h.01M19 12h.01"),
  check: new Path2D("M5 12l4.5 4.5L19 7"),
};
export type IconName = keyof typeof paths;

export function Icon(p: { name: IconName; size?: number; color: string }) {
  return <Canvas style={{ width: p.size ?? 16, height: p.size ?? 16, pointerEvents: "none" }} draw={(cx, { width }) => {
    cx.scale(width / 24, width / 24);
    cx.strokeStyle = p.color;
    cx.lineWidth = p.name === "more" ? 3.5 : 1.8;
    cx.lineCap = "round";
    cx.lineJoin = "round";
    cx.stroke(paths[p.name]);
  }} />;
}
