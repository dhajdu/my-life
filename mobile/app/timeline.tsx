import { useCallback, useEffect, useState } from "react";
import { ActionSheetIOS, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from "react-native";
import { Stack, useRouter, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { formatDate } from "@shared/format";
import { TIMELINE_KIND_LABEL, timelineGroupKey, timelineGroupLabel, timelineWindow, type TimelineZoom } from "@shared/records";
import { getAreas, type AreaRow } from "@/lib/areas";
import { getTimeline, type TimelineItem } from "@/lib/timeline";
import { Button, C, Card, Err, Loading, Muted, Segmented, s } from "@/ui";

const ZOOMS: { value: TimelineZoom; label: string }[] = [
  { value: "decade", label: "Decade" },
  { value: "year", label: "Year" },
  { value: "month", label: "Month" },
];

// The timeline, as /life/timeline: everything newest first, by decade, year or
// month. Tap a decade to see its years, a year to see its months, a month to
// open its track record. Filter by area, search, page through 50 at a time.
export default function Timeline() {
  const router = useRouter();
  const [areas, setAreas] = useState<AreaRow[] | null>(null);
  const [areaSlug, setAreaSlug] = useState<string | null>(null);
  const [zoom, setZoom] = useState<TimelineZoom>("decade");
  const [at, setAt] = useState<string | undefined>(undefined);
  const [draft, setDraft] = useState("");
  const [q, setQ] = useState<string | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<TimelineItem[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const area = areas?.find((a) => a.slug === areaSlug) ?? null;
  const areaName = new Map((areas ?? []).map((a) => [a.id, a.name]));

  useEffect(() => {
    getAreas().then(setAreas, (e) => {
      setError(e instanceof Error ? e.message : String(e));
      setLoading(false);
    });
  }, []);

  const load = useCallback(async () => {
    if (!areas) return;
    setLoading(true);
    setError(null);
    try {
      const r = await getTimeline({ area: areas.find((a) => a.slug === areaSlug) ?? null, areas, zoom, at, q, page });
      setItems(r.items);
      setHasMore(r.hasMore);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [areas, areaSlug, zoom, at, q, page]);

  useEffect(() => { load(); }, [load]);

  const pickArea = () => {
    const list = areas ?? [];
    const options = ["All", ...list.map((a) => a.name), "Cancel"];
    ActionSheetIOS.showActionSheetWithOptions({ options, cancelButtonIndex: options.length - 1, title: "Area" }, (i) => {
      if (i === options.length - 1) return;
      setAreaSlug(i === 0 ? null : list[i - 1].slug);
      setPage(1);
    });
  };

  const changeZoom = (z: TimelineZoom) => {
    if (z === "decade") setAt(undefined);
    else if (z === "year") setAt(at ? `${at.slice(0, 3)}0` : undefined);
    setZoom(z);
    setPage(1);
  };

  const search = () => {
    const v = draft.trim().slice(0, 200);
    setQ(v || undefined);
    setPage(1);
  };
  const clear = () => {
    setDraft("");
    setQ(undefined);
    setPage(1);
  };

  const openGroup = (k: string) => {
    if (zoom === "decade") {
      setZoom("year");
      setAt(k);
      setPage(1);
    } else if (zoom === "year") {
      setZoom("month");
      setAt(k);
      setPage(1);
    } else router.push(`/goals/record?month=${k}` as Href);
  };

  const { from, to } = timelineWindow(zoom, at);
  const windowLabel = from && to ? (zoom === "year" ? `${from.slice(0, 4)}s` : from.slice(0, 4)) : null;

  const groups: { key: string; items: TimelineItem[] }[] = [];
  for (const it of items ?? []) {
    const k = timelineGroupKey(it.date, zoom);
    if (groups[groups.length - 1]?.key !== k) groups.push({ key: k, items: [] });
    groups[groups.length - 1].items.push(it);
  }

  return (
    <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={loading && !!items} onRefresh={load} />}>
      <Stack.Screen options={{ title: "Timeline", headerBackTitle: "Back" }} />
      <Text style={s.sub} numberOfLines={1}>{windowLabel ? `Showing ${windowLabel}` : "Everything, newest first"}</Text>
      <Text style={[s.title, { marginBottom: 12 }]}>Timeline</Text>

      <View style={{ flexDirection: "row", gap: 8, alignItems: "center", marginBottom: 10 }}>
        <TextInput
          style={[s.input, { flex: 1 }]}
          value={draft}
          onChangeText={setDraft}
          placeholder="Search your life…"
          returnKeyType="search"
          onSubmitEditing={search}
          clearButtonMode="while-editing"
          autoCorrect={false}
        />
        {q ? (
          <Pressable onPress={clear} hitSlop={8} style={{ flexShrink: 0 }}>
            <Text style={{ color: C.blue, fontWeight: "600" }}>Clear</Text>
          </Pressable>
        ) : null}
      </View>

      <Pressable onPress={pickArea} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#e6ebf3", borderRadius: 10, paddingVertical: 9, paddingHorizontal: 12, marginBottom: 10 }, pressed && { opacity: 0.6 }]}>
        <Text style={{ color: C.muted, fontWeight: "600", flexShrink: 0 }}>Area</Text>
        <Text style={{ color: C.navy, fontWeight: "700", flex: 1 }} numberOfLines={1}>{area?.name ?? "All"}</Text>
        <Ionicons name="chevron-down" size={16} color={C.muted} />
      </Pressable>

      <Segmented options={ZOOMS} value={zoom} onChange={changeZoom} />
      {at ? (
        <Pressable onPress={() => { setAt(undefined); setPage(1); }} style={{ marginTop: -4, marginBottom: 10 }}>
          <Text style={{ color: C.blue, fontSize: 13, fontWeight: "600" }}>Show all years</Text>
        </Pressable>
      ) : null}

      {error ? <Err msg={`Could not load the timeline: ${error}`} /> : null}
      {!items && loading ? <Loading /> : null}
      {items && groups.length === 0 && !error ? (
        <Card>
          <Muted>{q ? `Nothing matches "${q}".` : "Nothing on the timeline yet."}</Muted>
        </Card>
      ) : null}

      {groups.map((g) => (
        <View key={g.key} style={{ marginBottom: 6 }}>
          <Pressable onPress={() => openGroup(g.key)} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8, marginBottom: 6 }, pressed && { opacity: 0.5 }]}>
            <Text style={{ color: C.navy, fontSize: 15, fontWeight: "800" }} numberOfLines={1}>{timelineGroupLabel(g.key, zoom)}</Text>
            <Ionicons name="chevron-forward" size={14} color={C.muted} />
          </Pressable>
          <Card style={{ paddingVertical: 4 }}>
            {g.items.map((it, i) => {
              const tags = [it.areaId ? areaName.get(it.areaId) : null, TIMELINE_KIND_LABEL[it.kind] ?? it.kind].filter(Boolean).join(" · ");
              const when = `${formatDate(it.date)}${it.end && it.end !== it.date ? ` to ${formatDate(it.end, { month: "short", day: "numeric" })}` : ""}`;
              return (
                <Pressable
                  key={it.key}
                  disabled={!it.tripId}
                  onPress={() => router.push(`/travel/${it.tripId}` as Href)}
                  style={({ pressed }) => [{ paddingVertical: 9, borderBottomWidth: i < g.items.length - 1 ? 0.5 : 0, borderBottomColor: C.line }, pressed && { opacity: 0.5 }]}
                >
                  <View style={{ flexDirection: "row", gap: 10 }}>
                    <Text style={{ color: C.muted, fontSize: 12, flex: 1 }} numberOfLines={1}>{when}</Text>
                    <Text style={{ color: it.kind === "trip" ? C.mintInk : it.kind === "eo_update" ? C.blue : C.muted, fontSize: 12, fontWeight: "600", flexShrink: 0, maxWidth: "55%" }} numberOfLines={1}>{tags}</Text>
                  </View>
                  <Text style={{ color: it.tripId ? C.blue : C.navy, fontSize: 15, fontWeight: "700", marginTop: 2 }} numberOfLines={3}>{it.title}</Text>
                </Pressable>
              );
            })}
          </Card>
        </View>
      ))}

      {page > 1 || hasMore ? (
        <View style={{ flexDirection: "row", gap: 10, marginTop: 6 }}>
          <View style={{ flex: 1 }}>{page > 1 ? <Button label="Newer" kind="outline" onPress={() => setPage(page - 1)} disabled={loading} /> : null}</View>
          <View style={{ flex: 1 }}>{hasMore ? <Button label="Older" kind="outline" onPress={() => setPage(page + 1)} disabled={loading} /> : null}</View>
        </View>
      ) : null}
    </ScrollView>
  );
}
