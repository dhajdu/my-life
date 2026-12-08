// A small note that slides down from the top after an action: "Saved", "Done",
// with an Undo where the action can be taken back. One at a time.
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { Animated, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { C } from "@/ui";
import { glow } from "@/neon";

type Toast = { text: string; icon?: keyof typeof Ionicons.glyphMap; undo?: () => void; tone?: "ok" | "error" };
const Ctx = createContext<(t: Toast | string) => void>(() => undefined);
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<Toast | null>(null);
  const y = useRef(new Animated.Value(-120)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hide = useCallback(() => {
    Animated.timing(y, { toValue: -120, duration: 200, useNativeDriver: true }).start(() => setToast(null));
  }, [y]);

  const show = useCallback(
    (t: Toast | string) => {
      const next = typeof t === "string" ? { text: t } : t;
      if (timer.current) clearTimeout(timer.current);
      setToast(next);
      Haptics.notificationAsync(next.tone === "error" ? Haptics.NotificationFeedbackType.Error : Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      y.setValue(-120);
      Animated.spring(y, { toValue: 0, useNativeDriver: true, friction: 7, tension: 80 }).start();
      timer.current = setTimeout(hide, next.undo ? 4000 : 1800);
    },
    [hide, y],
  );

  return (
    <Ctx.Provider value={show}>
      {children}
      {toast ? (
        <Animated.View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 6, left: 16, right: 16, alignItems: "center", transform: [{ translateY: y }] }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.deep, borderWidth: 1, borderColor: toast.tone === "error" ? C.magenta : C.mint, borderRadius: 999, paddingVertical: 10, paddingLeft: 14, paddingRight: toast.undo ? 8 : 18, ...glow(toast.tone === "error" ? C.magenta : C.mint, 16, 0.6), maxWidth: "100%" }}>
            <Ionicons name={toast.icon ?? (toast.tone === "error" ? "alert-circle" : "checkmark-circle")} size={20} color={toast.tone === "error" ? C.magenta : C.mint} />
            <Text style={{ color: "#fff", fontWeight: "600", fontSize: 15, flexShrink: 1 }} numberOfLines={2}>{toast.text}</Text>
            {toast.undo ? (
              <Pressable
                hitSlop={8}
                onPress={() => {
                  toast.undo?.();
                  if (timer.current) clearTimeout(timer.current);
                  hide();
                }}
                style={{ backgroundColor: "rgba(255,255,255,0.14)", borderRadius: 999, paddingVertical: 5, paddingHorizontal: 12 }}
              >
                <Text style={{ color: C.mint, fontWeight: "700" }}>Undo</Text>
              </Pressable>
            ) : null}
          </View>
        </Animated.View>
      ) : null}
    </Ctx.Provider>
  );
}
