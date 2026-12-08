import { useCallback, useState } from "react";
import { Alert, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { Stack, useFocusEffect } from "expo-router";
import { useToast } from "@/toast";
import { supabase } from "@/auth/supabase";
import { api } from "@/lib/api";
import { Button, C, Card, Err, Loading, Muted, s } from "@/ui";

type Item = {
  id: string;
  kind: string;
  reason: string;
  confidence: number | null;
  proposed: { action?: string; table?: string; values?: Record<string, unknown> } | null;
  created_at: string;
  areas: { name: string; sort_order: number } | null;
  source_items: { payload: Record<string, unknown> | null } | null;
};

function show(v: unknown): string {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

// The inbox, as /life/inbox: what Claude was unsure about, by area, waiting on
// approve or reject. Approving goes through the website (/api/life/inbox/[id])
// because some proposals rebuild trips on the server.
export default function Inbox() {
  const toast = useToast();
  const [items, setItems] = useState<Item[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setError(null);
    const { data, error } = await supabase()
      .from("review_queue")
      .select("id, kind, reason, confidence, proposed, created_at, areas(name, sort_order), source_items(payload)")
      .eq("status", "pending")
      .order("created_at", { ascending: false });
    if (error) setError(error.message);
    setItems((data ?? []) as unknown as Item[]);
    setLoading(false);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const decide = async (id: string, decision: "approve" | "reject") => {
    setBusy(id);
    setError(null);
    try {
      await api(`/api/life/inbox/${id}`, { decision });
      toast(decision === "approve" ? "Approved" : { text: "Rejected", icon: "close-circle" });
      setItems((cur) => cur?.filter((x) => x.id !== id) ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  // A reject can't be taken back, so it asks first.
  const reject = (item: Item) =>
    Alert.alert("Reject this?", item.reason, [
      { text: "Cancel", style: "cancel" },
      { text: "Reject", style: "destructive", onPress: () => decide(item.id, "reject") },
    ]);

  const groups = new Map<string, { order: number; items: Item[] }>();
  for (const item of items ?? []) {
    const name = item.areas?.name ?? "Unsorted";
    const g = groups.get(name) ?? { order: item.areas?.sort_order ?? 999, items: [] };
    g.items.push(item);
    groups.set(name, g);
  }
  const sorted = [...groups.entries()].sort((a, b) => a[1].order - b[1].order);

  return (
    <ScrollView contentContainerStyle={s.scroll} refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <Stack.Screen options={{ title: "Inbox" }} />
      <Muted>{items ? `${items.length} waiting on a decision` : " "}</Muted>
      {error ? <Err msg={error} /> : null}
      {!items ? <Loading /> : null}
      {items && !items.length ? <Card style={{ marginTop: 12 }}><Muted>Nothing waiting. Claude will ask here when it is unsure.</Muted></Card> : null}

      {sorted.map(([area, g]) => (
        <View key={area} style={{ marginTop: 16 }}>
          <Text style={{ color: C.muted, fontSize: 12, fontWeight: "700", letterSpacing: 0.5, marginBottom: 8 }}>{area.toUpperCase()}</Text>
          {g.items.map((item) => {
            const payload = item.source_items?.payload;
            const subject = show(payload?.subject);
            const from = show(payload?.from);
            const values = Object.entries(item.proposed?.values ?? {}).filter(([k, v]) => k !== "owner_id" && show(v) !== "");
            return (
              <Card key={item.id}>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 4 }}>
                  <Text style={{ backgroundColor: C.blueSoft, color: C.blue, fontSize: 12, fontWeight: "700", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden" }}>{item.kind}</Text>
                  {item.confidence !== null ? <Muted>{Math.round(Number(item.confidence) * 100)}% confident</Muted> : null}
                  {item.proposed?.table ? <Muted>{item.proposed.action} {item.proposed.table}</Muted> : null}
                </View>
                <Text style={{ color: C.navy, fontSize: 15, fontWeight: "700" }}>{item.reason}</Text>
                {values.map(([k, v]) => (
                  <View key={k} style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
                    <Text style={{ color: C.muted, fontSize: 14, width: 110, flexShrink: 0 }} numberOfLines={2}>{k.replace(/_/g, " ")}</Text>
                    <Text style={{ color: C.navy, fontSize: 14, flex: 1 }}>{show(v)}</Text>
                  </View>
                ))}
                {subject || from ? (
                  <Pressable onPress={() => setOpen((o) => { const n = new Set(o); if (n.has(item.id)) n.delete(item.id); else n.add(item.id); return n; })} style={{ marginTop: 4, minHeight: 44, justifyContent: "center" }}>
                    <Text style={{ color: C.blue, fontSize: 13, fontWeight: "700" }}>{open.has(item.id) ? "Hide source" : "View source"}</Text>
                  </Pressable>
                ) : null}
                {open.has(item.id) ? (
                  <View style={{ backgroundColor: C.bg, borderRadius: 8, padding: 10, marginTop: 6, gap: 4 }}>
                    {subject ? <Text style={{ color: C.navy }}><Text style={{ color: C.muted }}>Subject </Text>{subject}</Text> : null}
                    {from ? <Text style={{ color: C.navy }}><Text style={{ color: C.muted }}>From </Text>{from}</Text> : null}
                  </View>
                ) : null}
                <View style={{ flexDirection: "row", gap: 10, marginTop: 6 }}>
                  <View style={{ flex: 1 }}><Button label="Reject" kind="outline" disabled={busy === item.id} onPress={() => reject(item)} /></View>
                  <View style={{ flex: 1 }}><Button label={busy === item.id ? "Saving…" : "Approve"} disabled={busy === item.id} onPress={() => decide(item.id, "approve")} /></View>
                </View>
              </Card>
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}
