// What a screen shows instead of closing the app when it throws: the error itself
// (so a screenshot says what broke) and a button to try again. expo-router uses
// it for any route file that exports it as ErrorBoundary.
import { ScrollView, Text, View } from "react-native";
import type { ErrorBoundaryProps } from "expo-router";
import { Button, C } from "@/ui";

export function ScreenError({ error, retry }: ErrorBoundaryProps) {
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, padding: 24, paddingTop: 80 }}>
      <Text style={{ color: C.navy, fontSize: 24, fontWeight: "800", marginBottom: 8 }}>This screen hit a problem</Text>
      <Text style={{ color: C.muted, marginBottom: 16 }}>Take a screenshot of this and send it over.</Text>
      <ScrollView style={{ maxHeight: 260, marginBottom: 16 }}>
        <Text selectable style={{ color: C.magenta, fontFamily: "Menlo", fontSize: 12 }}>{`${error.name}: ${error.message}\n\n${error.stack ?? ""}`.slice(0, 2000)}</Text>
      </ScrollView>
      <Button label="Try again" onPress={retry} />
    </View>
  );
}
