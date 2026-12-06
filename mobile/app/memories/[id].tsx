import { useCallback, useState } from "react";
import { Image, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { dayLabel, getMemory, type MemoryDetail } from "@/lib/memories";
import { C, Card, Err, Loading, Muted, Row, s } from "@/ui";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// One memory at full size (1600px), as /api/life/memories/[id] opens it on the
// web: a short signed URL for the private copy.
export default function MemoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const [memory, setMemory] = useState<MemoryDetail | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    if (!id || !UUID.test(id)) {
      setLoaded(true);
      return;
    }
    try {
      const r = await getMemory(id);
      setMemory(r.memory);
      setUrl(r.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoaded(true);
    }
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const w = width - 32;
  const ratio = memory?.width && memory?.height ? memory.width / memory.height : 1;

  return (
    <ScrollView contentContainerStyle={s.scroll}>
      <Stack.Screen options={{ title: memory ? dayLabel(memory.taken_at) : "Memory", headerBackTitle: "Memories" }} />
      {error ? <Err msg={error} /> : null}
      {!loaded ? <Loading /> : null}
      {loaded && !memory && !error ? <Muted>This photo isn't here any more.</Muted> : null}
      {memory ? (
        <>
          <View style={{ width: w, height: w / ratio, borderRadius: 12, overflow: "hidden", backgroundColor: "#e6ebf3", marginBottom: 12 }}>
            {url ? <Image source={{ uri: url }} style={{ width: w, height: w / ratio }} resizeMode="contain" /> : null}
          </View>
          {memory.caption ? <Text style={{ color: C.text, fontSize: 16, marginBottom: 12 }}>{memory.caption}</Text> : null}
          <Card>
            <Row label="Taken" value={new Date(memory.taken_at).toLocaleString("en-US", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })} />
            {memory.camera ? <Row label="Camera" value={memory.camera} /> : null}
            {memory.filename ? <Row label="File" value={memory.filename} /> : null}
          </Card>
        </>
      ) : null}
    </ScrollView>
  );
}
