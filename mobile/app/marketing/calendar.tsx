import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { formatDate } from "@shared/format";
import { ictDate, loadPostList, POST_STATUSES, STATUS_LABEL, type PostListRow } from "@/lib/marketing";
import { MarketingTabs, PostItem } from "@/business/marketing";
import { b, Page, useLoad } from "@/business/ui";
import { C, Card, Err, Loading, Muted, Segmented } from "@/ui";

type View_ = "board" | "month";

function shiftMonth(month: string, by: number) {
  const d = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + by, 1));
  return d.toISOString().slice(0, 7);
}

const localToday = () => ictDate(new Date().toISOString());

// /marketing/calendar: the board (every post by stage) or a month of what is
// scheduled and published, day by day. Scheduled posts go live at 8am Vietnam time.
export default function MarketingCalendar() {
  const { data, error, refreshing, refresh } = useLoad(useCallback(() => loadPostList(), []));
  const [view, setView] = useState<View_>("board");
  const [month, setMonth] = useState(localToday().slice(0, 7));

  return (
    <Page title="Calendar" sub="Scheduled posts go live at 8am Vietnam time." refreshing={refreshing} onRefresh={refresh}>
      <MarketingTabs active="calendar" />
      <Segmented<View_> value={view} onChange={setView} options={[{ value: "board", label: "Board" }, { value: "month", label: "Month" }]} />
      {error ? <Err msg={error} /> : null}
      {!data && !error ? <Loading /> : null}
      {data ? (view === "board" ? <Board posts={data} /> : <Month posts={data} month={month} setMonth={setMonth} />) : null}
    </Page>
  );
}

function Board({ posts }: { posts: PostListRow[] }) {
  return (
    <>
      {POST_STATUSES.map((s) => {
        const rows = posts.filter((p) => p.status === s);
        return (
          <Card key={s} title={STATUS_LABEL[s]} right={<Text style={b.rowMeta}>{rows.length}</Text>}>
            {rows.length === 0 ? <Muted>None.</Muted> : rows.map((p) => <PostItem key={p.id} p={p} showStatus={false} />)}
          </Card>
        );
      })}
    </>
  );
}

function Month({ posts, month, setMonth }: { posts: PostListRow[]; month: string; setMonth: (m: string) => void }) {
  const today = localToday();
  const days = new Map<string, PostListRow[]>();
  for (const p of posts) {
    const when = p.scheduled_for ?? p.published_at;
    if (!when) continue;
    const day = ictDate(when);
    if (!day.startsWith(month)) continue;
    days.set(day, [...(days.get(day) ?? []), p]);
  }
  const sorted = [...days.entries()].sort(([a], [b]) => a.localeCompare(b));
  const nav = (label: string, by: number) => (
    <Pressable onPress={() => setMonth(shiftMonth(month, by))} style={{ flexShrink: 0, minHeight: 44, justifyContent: "center" }}>
      <Text style={b.link}>{label}</Text>
    </Pressable>
  );

  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 6 }}>
        {nav("‹ Previous", -1)}
        <Text style={{ flex: 1, textAlign: "center", color: C.navy, fontWeight: "700", fontSize: 16 }} numberOfLines={1}>{formatDate(`${month}-01`, { month: "long", year: "numeric" })}</Text>
        {nav("Next ›", 1)}
      </View>
      {sorted.length === 0 ? <Muted>Nothing scheduled or published this month.</Muted> : null}
      {sorted.map(([day, rows]) => (
        <View key={day} style={{ marginTop: 10 }}>
          <Text style={{ color: day === today ? C.blue : C.muted, fontSize: 12, fontWeight: "700", letterSpacing: 0.4 }}>
            {formatDate(day, { weekday: "short", month: "short", day: "numeric" }).toUpperCase()}{day === today ? " · TODAY" : ""}
          </Text>
          {rows.map((p) => <PostItem key={p.id} p={p} />)}
        </View>
      ))}
    </Card>
  );
}
