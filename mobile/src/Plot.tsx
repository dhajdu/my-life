// Small line and bar charts drawn with plain Views (no native SVG package),
// for the lab trends on Medical.
import { useState } from "react";
import { Text, View } from "react-native";
import { C } from "@/ui";

export type PlotPoint = { x: string; value: number };

const H = 110;

function Axis({ points }: { points: PlotPoint[] }) {
  if (!points.length) return null;
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4 }}>
      <Text style={{ color: C.muted, fontSize: 11 }} numberOfLines={1}>{points[0].x}</Text>
      {points.length > 1 ? <Text style={{ color: C.muted, fontSize: 11 }} numberOfLines={1}>{points[points.length - 1].x}</Text> : null}
    </View>
  );
}

function Scale({ hi, lo }: { hi: string; lo: string }) {
  return (
    <View style={{ position: "absolute", right: 0, top: 0, bottom: 0, justifyContent: "space-between" }} pointerEvents="none">
      <Text style={{ color: C.muted, fontSize: 10 }}>{hi}</Text>
      <Text style={{ color: C.muted, fontSize: 10 }}>{lo}</Text>
    </View>
  );
}

const short = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: Math.abs(v) >= 100 ? 0 : 1 });

// A line through the points, with an optional dashed target and a floor at zero.
export function LinePlot({ points, target = null, zero = false, color = C.blue, height = H }: { points: PlotPoint[]; target?: number | null; zero?: boolean; color?: string; height?: number }) {
  const [w, setW] = useState(0);
  if (!points.length) return null;
  const values = points.map((p) => p.value).concat(target !== null ? [target] : []);
  let lo = zero ? Math.min(0, ...values) : Math.min(...values);
  let hi = Math.max(...values);
  if (hi === lo) {
    hi += 1;
    lo -= zero && lo === 0 ? 0 : 1;
  }
  const plotW = Math.max(0, w - 36);
  const xy = (i: number, v: number) => ({ x: points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW, y: height - ((v - lo) / (hi - lo)) * height });
  const pts = points.map((p, i) => xy(i, p.value));
  const dots = points.length <= 40;

  return (
    <View>
      <View style={{ height }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w > 0 ? (
          <>
            {target !== null ? (
              <View style={{ position: "absolute", left: 0, width: plotW, top: xy(0, target).y, borderTopWidth: 1, borderStyle: "dashed", borderColor: C.magenta }} />
            ) : null}
            {pts.slice(1).map((b, i) => {
              const a = pts[i];
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const len = Math.sqrt(dx * dx + dy * dy);
              return (
                <View
                  key={i}
                  style={{ position: "absolute", left: (a.x + b.x) / 2 - len / 2, top: (a.y + b.y) / 2 - 1, width: len, height: 2, backgroundColor: color, transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }] }}
                />
              );
            })}
            {dots || pts.length === 1
              ? pts.map((p, i) => <View key={`d${i}`} style={{ position: "absolute", left: p.x - 3, top: p.y - 3, width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />)
              : null}
            <Scale hi={short(hi)} lo={short(lo)} />
          </>
        ) : null}
      </View>
      <Axis points={points} />
    </View>
  );
}

// One bar per point, from zero.
export function BarPlot({ points, color = C.blue, height = H }: { points: PlotPoint[]; color?: string; height?: number }) {
  if (!points.length) return null;
  const hi = Math.max(1, ...points.map((p) => p.value));
  return (
    <View>
      <View style={{ height, flexDirection: "row", alignItems: "flex-end", gap: points.length > 40 ? 1 : 3, paddingRight: 36 }}>
        {points.map((p, i) => (
          <View key={i} style={{ flex: 1, height: Math.max(2, (Math.max(0, p.value) / hi) * height), backgroundColor: color, borderRadius: 2 }} />
        ))}
        <Scale hi={short(hi)} lo="0" />
      </View>
      <Axis points={points} />
    </View>
  );
}
