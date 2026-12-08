// Focus: one block of 25 minutes on the One Thing. A breathing orb, a ring that
// drains as time runs. Hold the stop button to end
// early. (Blocking other apps needs Apple's Screen Time permission: later.)
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { Backdrop, glow, N, Ring } from "@/neon";

const BLOCK = 25 * 60 * 1000;
const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export default function Focus() {
  const router = useRouter();
  const { text } = useLocalSearchParams<{ text?: string }>();
  // `left` is the time left when paused; `endsAt` is set while running.
  const [left, setLeft] = useState(BLOCK);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [done, setDone] = useState(false);
  const finished = useRef(false);

  const remaining = endsAt ? Math.max(0, endsAt - now) : left;
  const running = endsAt !== null;

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (running && remaining <= 0 && !finished.current) {
      finished.current = true;
      setEndsAt(null);
      setLeft(0);
      setDone(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    }
  }, [running, remaining]);

  const breath = useSharedValue(0);
  useEffect(() => {
    breath.value = withRepeat(withTiming(1, { duration: running ? 4000 : 2600, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [running, breath]);
  const orb = useAnimatedStyle(() => ({ transform: [{ scale: 0.86 + breath.value * 0.14 }], opacity: 0.75 + breath.value * 0.25 }));

  const toggle = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    if (done) {
      finished.current = false;
      setDone(false);
      setLeft(BLOCK);
      setNow(Date.now());
      setEndsAt(Date.now() + BLOCK);
    } else if (running) {
      setLeft(remaining);
      setEndsAt(null);
    } else {
      setNow(Date.now());
      setEndsAt(Date.now() + left);
    }
  };

  const end = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
    router.back();
  };

  const color = done ? N.mint : N.magenta;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: N.bg }}>
      <Backdrop />
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 20, paddingTop: 6 }}>
        <Text style={{ color: N.muted, fontWeight: "800", letterSpacing: 1.2, fontSize: 12 }}>FOCUS · 25 MIN</Text>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Close">
          <Ionicons name="close" size={26} color={N.muted} />
        </Pressable>
      </View>

      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 28 }}>
        <Text style={{ color: N.magenta, fontWeight: "800", letterSpacing: 1, fontSize: 12, marginBottom: 8 }}>THE ONE THING</Text>
        <Text style={{ color: N.ink, fontSize: 24, fontWeight: "800", textAlign: "center", marginBottom: 36 }} numberOfLines={4}>
          {text?.trim() || "The one thing that matters most today"}
        </Text>

        <View style={{ width: 280, height: 280, alignItems: "center", justifyContent: "center" }}>
          <Animated.View style={[{ position: "absolute", width: 230, height: 230 }, orb]}>
            <Svg width={230} height={230}>
              <Defs>
                <RadialGradient id="orb" cx="50%" cy="45%" r="50%">
                  <Stop offset="0" stopColor={color} stopOpacity="0.95" />
                  <Stop offset="0.55" stopColor={color} stopOpacity="0.35" />
                  <Stop offset="1" stopColor={color} stopOpacity="0" />
                </RadialGradient>
              </Defs>
              <Circle cx={115} cy={115} r={115} fill="url(#orb)" />
            </Svg>
          </Animated.View>
          <Ring value={remaining / BLOCK} size={280} width={10} color={color} duration={400} />
          <View style={{ position: "absolute", alignItems: "center" }}>
            <Text style={{ color: N.ink, fontSize: 56, fontWeight: "800", fontVariant: ["tabular-nums"], textShadowColor: color, textShadowRadius: 18 }}>{done ? "Done" : mmss(remaining)}</Text>
            <Text style={{ color: N.text, fontWeight: "700", marginTop: 2 }}>{done ? "Nice work. Go again?" : running ? "Breathe in as it grows" : left < BLOCK ? "Paused" : "Ready when you are"}</Text>
          </View>
        </View>
      </View>

      <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 18, paddingBottom: 24 }}>
        <Pressable
          onLongPress={end}
          delayLongPress={700}
          accessibilityLabel="Hold to end the focus block"
          style={{ width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: N.line2, backgroundColor: N.raised }}
        >
          <Ionicons name="stop" size={22} color={N.text} />
          <Text style={{ color: N.muted, fontSize: 9, fontWeight: "800", marginTop: 1 }}>HOLD</Text>
        </Pressable>
        <Pressable
          onPress={toggle}
          accessibilityLabel={running ? "Pause" : "Start"}
          style={{ width: 88, height: 88, borderRadius: 44, alignItems: "center", justifyContent: "center", backgroundColor: color, ...glow(color, 22, 0.85) }}
        >
          <Ionicons name={running ? "pause" : done ? "refresh" : "play"} size={36} color={N.onAccent} />
        </Pressable>
        <View style={{ width: 64 }} />
      </View>
    </SafeAreaView>
  );
}
