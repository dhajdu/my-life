import { useCallback, useMemo, useRef, useState } from "react";
import { FlatList, Image, Linking, Pressable, RefreshControl, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { Stack, useFocusEffect, useRouter } from "expo-router";
import { ApiError } from "@/lib/api";
import { importBatch, listMemories, monthDay, monthLabel, startPicker, type Memory } from "@/lib/memories";
import { today } from "@/lib/dates";
import { Button, C, Card, Err, Loading, Muted, s } from "@/ui";

type Phase = "idle" | "picking" | "importing" | "done" | "error";
type Line = { key: string; month?: string; photos?: Memory[] };

const COLS = 3;
const GAP = 4;

// Memories, as /life/memories: on this day, then every photo by month, newest
// first. Tap a photo for the full-size copy. Import a batch from Google Photos.
export default function Memories() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [memories, setMemories] = useState<Memory[] | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await listMemories();
      setMemories(r.memories);
      setThumbs(r.thumbs);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const md = today().slice(5);
  const onThisDay = useMemo(() => (memories ?? []).filter((m) => monthDay(m.taken_at) === md), [memories, md]);
  const lines = useMemo(() => {
    const out: Line[] = [];
    let month = "";
    for (const m of memories ?? []) {
      const k = monthLabel(m.taken_at);
      if (k !== month) {
        month = k;
        out.push({ key: `h-${k}`, month: k });
      }
      const last = out[out.length - 1];
      if (last.photos && last.photos.length < COLS) last.photos.push(m);
      else out.push({ key: `r-${m.id}`, photos: [m] });
    }
    return out;
  }, [memories]);

  const tile = (width - 32 - GAP * (COLS - 1)) / COLS;
  const open = (m: Memory) => router.push(`/memories/${m.id}`);

  const header = (
    <View>
      <Text style={s.sub}>Photos worth keeping</Text>
      <Text style={[s.title, { marginBottom: 12 }]}>Memories</Text>
      <Import onImported={load} />
      {error ? <Err msg={error} /> : null}
      {loading && !memories ? <Loading /> : null}
      {onThisDay.length ? (
        <Card title="On this day">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: GAP }}>
            {onThisDay.map((m) => (
              <Photo key={m.id} uri={thumbs[m.id]} size={110} onPress={() => open(m)} />
            ))}
          </ScrollView>
        </Card>
      ) : null}
      {memories && !memories.length ? (
        <Card>
          <Muted>Nothing imported yet. Pick a batch from Google Photos to start.</Muted>
        </Card>
      ) : null}
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ title: "Memories", headerBackTitle: "Back" }} />
      <FlatList
        data={lines}
        keyExtractor={(l) => l.key}
        contentContainerStyle={s.scroll}
        ListHeaderComponent={header}
        refreshControl={<RefreshControl refreshing={loading && !!memories} onRefresh={load} />}
        initialNumToRender={12}
        windowSize={7}
        renderItem={({ item }) =>
          item.month ? (
            <Text style={{ color: C.navy, fontWeight: "800", fontSize: 15, marginTop: 14, marginBottom: 6 }} numberOfLines={1}>{item.month}</Text>
          ) : (
            <View style={{ flexDirection: "row", gap: GAP, marginBottom: GAP }}>
              {item.photos!.map((m) => (
                <Photo key={m.id} uri={thumbs[m.id]} size={tile} onPress={() => open(m)} />
              ))}
            </View>
          )
        }
      />
    </>
  );
}

function Photo({ uri, size, onPress }: { uri?: string; size: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ width: size, height: size, borderRadius: 8, overflow: "hidden", backgroundColor: "#e6ebf3" }, pressed && { opacity: 0.7 }]}>
      {uri ? <Image source={{ uri }} style={{ width: size, height: size }} resizeMode="cover" /> : null}
    </Pressable>
  );
}

// Import from Google Photos, as the web's ImportButton: open a picking session,
// pick in the Google Photos app (or Safari), then pull the photos in batches.
function Import({ onImported }: { onImported: () => void }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [note, setNote] = useState("");
  const [disconnected, setDisconnected] = useState(false);
  const stop = useRef(false);

  const start = async () => {
    stop.current = false;
    setDisconnected(false);
    try {
      setPhase("picking");
      setNote("Opening Google Photos…");
      const { sessionId, pickerUri, deadline } = await startPicker();
      await Linking.openURL(pickerUri);
      const by = deadline ? new Date(deadline).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : null;
      setNote(`Pick photos in Google Photos, then press Done there${by ? ` before ${by}. After that Google discards the selection` : ""}. Come back here when you're done.`);

      let imported = 0;
      let skipped = 0;
      while (!stop.current) {
        if (deadline && Date.now() > deadline) throw new Error("Google closed the picking session before Done was pressed. Start again and pick a smaller batch.");
        const r = await importBatch(sessionId);
        if (!r.ready) {
          await new Promise((f) => setTimeout(f, 3000));
          continue;
        }
        setPhase("importing");
        imported += r.imported ?? 0;
        skipped = r.skipped ?? 0;
        setNote(`Imported ${imported} of ${r.total ?? imported}…`);
        if (!r.remaining) break;
      }
      if (stop.current) {
        setPhase("idle");
        setNote("");
        return;
      }
      setPhase("done");
      setNote(`Imported ${imported} photo${imported === 1 ? "" : "s"}${skipped ? `, skipped ${skipped} video${skipped === 1 ? "" : "s"}` : ""}.`);
      onImported();
    } catch (e) {
      setPhase("error");
      if (e instanceof ApiError && e.status === 409) setDisconnected(true);
      setNote(e instanceof Error ? e.message : "Import failed.");
    }
  };

  const busy = phase === "picking" || phase === "importing";
  return (
    <View style={{ marginBottom: 12 }}>
      {busy ? (
        <Button label="Cancel" kind="outline" onPress={() => (stop.current = true)} />
      ) : (
        <Button label="Import from Google Photos" onPress={start} />
      )}
      {note ? <Text style={{ color: phase === "error" ? C.magenta : C.muted, fontSize: 14, marginTop: 6 }}>{note}</Text> : null}
    </View>
  );
}
