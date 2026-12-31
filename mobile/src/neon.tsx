// Neon Night: the app's look (docs/plans/my-life-ui/neon.html). Dark glass,
// the brand's mint, magenta and blue as light, rings that fill and glow,
// numbers that count up, and split-flap letters for travel.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { StyleSheet, Text, View, type TextStyle, type ViewStyle } from "react-native";
import Svg, { Circle, Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import Animated, { Easing, useAnimatedProps, useSharedValue, withDelay, withTiming } from "react-native-reanimated";

export const N = {
  bg: "#070A1C",
  deep: "#0B0F2A",
  ink: "#F3F5FF",
  text: "#DCE1FF",
  muted: "#8E97CE",
  mint: "#6FF2C1",
  magenta: "#FF4FA3",
  blue: "#3D8BFF",
  yellow: "#FFE45C",
  violet: "#B57BFF",
  onAccent: "#04102D",
  glass: "rgba(255,255,255,0.06)",
  raised: "rgba(255,255,255,0.08)",
  line: "rgba(255,255,255,0.10)",
  line2: "rgba(255,255,255,0.18)",
  mintSoft: "rgba(111,242,193,0.14)",
  blueSoft: "rgba(61,139,255,0.18)",
  magentaSoft: "rgba(255,79,163,0.16)",
  yellowSoft: "rgba(255,228,92,0.16)",
};

// One colour per tab, as in the mockup.
export const TAB_COLOR: Record<string, string> = { index: N.mint, "one-thing": N.magenta, travel: N.blue, food: N.yellow, more: N.violet };

// A coloured light around a view (iOS draws it from the view's shape).
export const glow = (color: string, radius = 14, opacity = 0.55): ViewStyle => ({ shadowColor: color, shadowOpacity: opacity, shadowRadius: radius, shadowOffset: { width: 0, height: 0 } });

// The deep violet, teal and plum light behind every screen.
export function Backdrop() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="g1" cx="0%" cy="0%" r="75%">
            <Stop offset="0" stopColor="#2A1470" stopOpacity="1" />
            <Stop offset="1" stopColor="#2A1470" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="g2" cx="100%" cy="100%" r="70%">
            <Stop offset="0" stopColor="#00405A" stopOpacity="1" />
            <Stop offset="1" stopColor="#00405A" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="g3" cx="100%" cy="30%" r="55%">
            <Stop offset="0" stopColor="#4A0E3A" stopOpacity="0.9" />
            <Stop offset="1" stopColor="#4A0E3A" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={N.bg} />
        <Rect width="100%" height="100%" fill="url(#g1)" />
        <Rect width="100%" height="100%" fill="url(#g3)" />
        <Rect width="100%" height="100%" fill="url(#g2)" />
      </Svg>
    </View>
  );
}

const ACircle = Animated.createAnimatedComponent(Circle);

// A ring that fills from empty to `value` (0 to 1) when it appears or changes.
export function Ring({ value, size = 56, width = 7, color = N.mint, delay = 0, duration = 1400, children }: { value: number; size?: number; width?: number; color?: string; delay?: number; duration?: number; children?: ReactNode }) {
  const r = (size - width) / 2;
  const c = 2 * Math.PI * r;
  const p = useSharedValue(0);
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  useEffect(() => {
    p.value = withDelay(delay, withTiming(v, { duration, easing: Easing.out(Easing.cubic) }));
  }, [v, delay, duration, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - p.value) }));
  return (
    <View style={[{ width: size, height: size, alignItems: "center", justifyContent: "center" }, glow(color, 8, 0.7)]}>
      <Svg width={size} height={size} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.09)" strokeWidth={width} fill="none" />
        <ACircle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={width} fill="none" strokeLinecap="round" strokeDasharray={`${c} ${c}`} animatedProps={props} />
      </Svg>
      {children}
    </View>
  );
}

// A number that counts up to its value.
export function CountUp({ to, style, format = (n) => Math.round(n).toLocaleString("en-US"), duration = 1100 }: { to: number; style?: TextStyle | TextStyle[]; format?: (n: number) => string; duration?: number }) {
  const [n, setN] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = Date.now();
    const a = from.current;
    let raf = 0;
    const step = () => {
      const k = Math.min(1, (Date.now() - start) / duration);
      const val = a + (to - a) * (1 - Math.pow(1 - k, 3));
      setN(val);
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = to;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, duration]);
  return <Text style={style}>{format(n)}</Text>;
}

const AB = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

// Letters that flap into place, like a departure board.
export function FlapText({ text, size = 22, color = N.yellow, tile = "#1B2150" }: { text: string; size?: number; color?: string; tile?: string }) {
  const target = text.toUpperCase();
  const [shown, setShown] = useState(target);
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => {
      n += 1;
      setShown([...target].map((ch, i) => (ch === " " || n > 4 + i * 2 ? ch : AB[(Math.random() * AB.length) | 0])).join(""));
      if (n > 6 + target.length * 2) clearInterval(id);
    }, 55);
    return () => clearInterval(id);
  }, [target]);
  const w = Math.round(size * 0.82);
  return (
    <View style={{ flexDirection: "row", gap: 2 }}>
      {[...shown].map((ch, i) => (
        <View key={i} style={{ minWidth: w, height: Math.round(size * 1.45), borderRadius: 4, backgroundColor: ch === " " ? "transparent" : tile, alignItems: "center", justifyContent: "center", paddingHorizontal: 1 }}>
          <Text style={{ color, fontSize: size, fontWeight: "800", fontFamily: "Menlo", lineHeight: Math.round(size * 1.3) }}>{ch}</Text>
          {ch === " " ? null : <View style={{ position: "absolute", left: 0, right: 0, top: "50%", height: 1, backgroundColor: "rgba(0,0,0,0.6)" }} />}
        </View>
      ))}
    </View>
  );
}
