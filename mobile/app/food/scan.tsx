import { useRef, useState } from "react";
import { Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { foodByBarcode, offProduct, saveOffFood } from "@/lib/nutrition";
import { Button, C, Muted, s } from "@/ui";

// Scan a barcode: my library first, then Open Food Facts (saved into my
// library at once, so every scanned food builds "My foods"), else a one-time
// manual entry with the barcode filled in.
export default function Scan() {
  const router = useRouter();
  const p = useLocalSearchParams<{ meal?: string; date?: string }>();
  const [perm, ask] = useCameraPermissions();
  const [status, setStatus] = useState("Point at the barcode.");
  const busy = useRef(false);

  const onScan = async (code: string) => {
    if (busy.current) return;
    busy.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    setStatus(`Looking up ${code}…`);
    const base = { meal: p.meal ?? "", date: p.date ?? "" };
    try {
      const mine = await foodByBarcode(code);
      if (mine) return router.replace({ pathname: "/food/add", params: { ...base, foodId: mine.id } });
      const off = await offProduct(code);
      if (off) {
        setStatus(`Found ${off.name}. Saving to my foods…`);
        const saved = await saveOffFood(off);
        return router.replace({ pathname: "/food/add", params: { ...base, foodId: saved.id } });
      }
      router.replace({ pathname: "/food/add", params: { ...base, barcode: code } });
    } catch (e) {
      setStatus(e instanceof Error ? e.message : String(e));
      busy.current = false;
    }
  };

  if (!perm) return <View style={s.safe} />;
  if (!perm.granted)
    return (
      <View style={[s.safe, s.scroll]}>
        <Muted>The camera is used only to read food barcodes.</Muted>
        <Button label="Allow the camera" onPress={ask} />
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <CameraView
        style={{ flex: 1 }}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e"] }}
        onBarcodeScanned={({ data }) => onScan(data)}
      />
      <View style={{ position: "absolute", left: "12%", right: "12%", top: "38%", height: 120, borderWidth: 3, borderColor: C.mint, borderRadius: 12 }} />
      <View style={{ padding: 16, paddingBottom: 34, backgroundColor: C.deep }}>
        <Text style={{ color: "#fff", textAlign: "center", fontSize: 15 }} numberOfLines={2}>{status}</Text>
      </View>
    </View>
  );
}

export { ScreenError as ErrorBoundary } from "@/ScreenError";
