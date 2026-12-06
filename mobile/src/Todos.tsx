// The to-do list as a phone list: Today, Upcoming and Done side by side; swipe
// or tap the switch to move between them. Tap the box to tick an item off (it
// checks, then leaves for Done, with Undo); tap the words to edit, move, add a
// sub-item or drop it. Same rows and rules as the web journal's list.
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View, type LayoutChangeEvent } from "react-native";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { addTodo, dropTodo, getTodos, planTodo, renameTodo, setTodoDone, undropTodo, type Todo, type TodoNode } from "@/lib/journal";
import { Editor } from "@/Editor";
import { useToast } from "@/toast";
import { Button, C, Muted, Segmented } from "@/ui";

type Pane = "today" | "upcoming" | "done";
const PANES: Pane[] = ["today", "upcoming", "done"];

export function Todos({ date, isToday = true, onChange }: { date: string; isToday?: boolean; onChange?: () => void }) {
  const toast = useToast();
  const [todos, setTodos] = useState<{ open: TodoNode[]; done: TodoNode[] } | null>(null);
  const [pane, setPane] = useState<Pane>("today");
  const [width, setWidth] = useState(0);
  const [ticking, setTicking] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<{ t: Todo; isRoot: boolean } | null>(null);
  const [adding, setAdding] = useState<{ pane: Pane; parent: Todo | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pager = useRef<{ scrollTo: (o: { x: number; animated: boolean }) => void } | null>(null);

  const load = useCallback(async () => {
    try {
      setTodos(await getTodos(date));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [date]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => { load(); }, [load]);

  const after = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    await load();
    onChange?.();
  };

  const go = (p: Pane) => {
    setPane(p);
    pager.current?.scrollTo({ x: PANES.indexOf(p) * width, animated: true });
  };

  // Tick: the box fills at once, the row leaves a moment later.
  const tick = (t: Todo, done: boolean) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    setTicking((s) => new Set(s).add(t.id));
    setTimeout(() => {
      after(() => setTodoDone(t.id, date, done)).then(() => setTicking((s) => { const n = new Set(s); n.delete(t.id); return n; }));
      toast({ text: done ? "Done" : "Back on the list", icon: done ? "checkmark-done-circle" : "arrow-undo-circle", undo: () => after(() => setTodoDone(t.id, date, !done)) });
    }, done ? 380 : 0);
  };

  const open = todos?.open ?? [];
  const lists: Record<Pane, TodoNode[]> = {
    today: open.filter((t) => t.planned_on === date),
    upcoming: open.filter((t) => t.planned_on !== date),
    done: todos?.done ?? [],
  };
  const label: Record<Pane, string> = { today: isToday ? "Today" : "That day", upcoming: "Upcoming", done: "Done" };

  const row = (x: Todo, isRoot: boolean, inDone: boolean) => {
    const ticked = inDone ? x.done_on === date : ticking.has(x.id);
    const parentOnly = inDone && x.done_on !== date;
    return (
      <View key={x.id} style={{ flexDirection: "row", alignItems: "flex-start", paddingLeft: isRoot ? 0 : 30, borderBottomWidth: 0.5, borderBottomColor: C.line }}>
        {parentOnly ? (
          <View style={{ width: 44 }} />
        ) : (
          <Pressable onPress={() => tick(x, !ticked)} hitSlop={6} accessibilityRole="checkbox" accessibilityState={{ checked: ticked }} style={{ width: 44, paddingVertical: 11, alignItems: "flex-start" }}>
            <Ionicons name={ticked ? "checkmark-circle" : "ellipse-outline"} size={26} color={ticked ? C.mintInk : "#9fb0cc"} />
          </Pressable>
        )}
        <Pressable onPress={() => setEditing({ t: x, isRoot })} style={({ pressed }) => [{ flex: 1, paddingVertical: 13, paddingRight: 4 }, pressed && { opacity: 0.5 }]}>
          <Text style={{ color: parentOnly ? C.muted : C.text, fontSize: 16, lineHeight: 21, textDecorationLine: ticked ? "line-through" : "none", opacity: ticked && !inDone ? 0.5 : 1 }}>{x.title}</Text>
        </Pressable>
      </View>
    );
  };

  const paneView = (p: Pane) => (
    <View key={p} style={{ width: width || undefined, paddingHorizontal: 2 }}>
      {todos === null ? null : lists[p].length ? (
        lists[p].map((t) => (
          <View key={t.id}>
            {row(t, true, p === "done")}
            {t.children.map((c) => row(c, false, p === "done"))}
          </View>
        ))
      ) : (
        <View style={{ alignItems: "center", paddingVertical: 22 }}>
          <Ionicons name={p === "done" ? "sparkles-outline" : "checkmark-done-outline"} size={28} color={C.line} />
          <Muted>{p === "today" ? "Nothing planned. Add one below." : p === "upcoming" ? "Nothing waiting." : "Nothing ticked off yet."}</Muted>
        </View>
      )}
      {p !== "done" ? (
        <Pressable onPress={() => setAdding({ pane: p, parent: null })} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 13 }, pressed && { opacity: 0.5 }]}>
          <Ionicons name="add-circle" size={26} color={C.blue} />
          <Text style={{ color: C.blue, fontSize: 16, fontWeight: "600" }}>Add a to-do</Text>
        </Pressable>
      ) : null}
    </View>
  );

  const e = editing?.t;
  const planned = e?.planned_on === date;
  return (
    <View onLayout={(ev: LayoutChangeEvent) => setWidth(ev.nativeEvent.layout.width)}>
      <Segmented options={PANES.map((p) => ({ value: p, label: `${label[p]}${todos ? ` ${lists[p].length}` : ""}` }))} value={pane} onChange={go} />
      {error ? <Text style={{ color: C.magenta, marginBottom: 6 }}>{error}</Text> : null}
      {width ? (
        <ScrollView
          ref={pager as never}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(ev) => setPane(PANES[Math.round(ev.nativeEvent.contentOffset.x / width)] ?? "today")}
          keyboardShouldPersistTaps="handled"
        >
          {PANES.map(paneView)}
        </ScrollView>
      ) : null}

      <Editor
        visible={!!editing}
        title="To-do"
        value={e?.title ?? ""}
        multiline={false}
        maxLength={300}
        onCancel={() => setEditing(null)}
        onSave={async (v) => {
          if (e && v.trim() && v.trim() !== e.title) {
            await renameTodo(e.id, v);
            toast("Saved");
            after(async () => undefined);
          }
          setEditing(null);
        }}
      >
        {e && !e.done_on && editing?.isRoot ? (
          <Button
            kind="outline"
            label={planned ? "Move to Upcoming" : `Move to ${isToday ? "Today" : "that day"}`}
            onPress={() => {
              setEditing(null);
              after(() => planTodo(e.id, planned ? null : date));
              toast({ text: planned ? "Moved to Upcoming" : "Moved to Today", icon: "arrow-forward-circle", undo: () => after(() => planTodo(e.id, planned ? date : null)) });
            }}
          />
        ) : null}
        {e && editing?.isRoot ? <Button kind="outline" label="Add a sub-item" onPress={() => { setEditing(null); setAdding({ pane, parent: e }); }} /> : null}
        {e ? (
          <Pressable
            onPress={() =>
              Alert.alert("Drop this to-do?", e.title, [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Drop",
                  style: "destructive",
                  onPress: () => {
                    setEditing(null);
                    after(() => dropTodo(e.id, date));
                    toast({ text: "Dropped", icon: "trash", undo: () => after(() => undropTodo(e.id)) });
                  },
                },
              ])
            }
            style={{ alignItems: "center", paddingVertical: 12 }}
          >
            <Text style={{ color: C.magenta, fontWeight: "600", fontSize: 16 }}>Drop</Text>
          </Pressable>
        ) : null}
      </Editor>

      <Editor
        visible={!!adding}
        title={adding?.parent ? "Sub-item" : adding?.pane === "upcoming" ? "Add to Upcoming" : `Add to ${label.today}`}
        value=""
        placeholder={adding?.parent ? `Under "${adding.parent.title}"` : "What needs doing?"}
        multiline={false}
        maxLength={300}
        saveLabel="Add"
        onCancel={() => setAdding(null)}
        onSave={async (v) => {
          const a = adding;
          if (!a || !v.trim()) return setAdding(null);
          const id = await addTodo(date, v, a.parent?.id ?? null);
          if (id && !a.parent && a.pane === "upcoming") await planTodo(id, null);
          setAdding(null);
          toast(a.parent ? "Sub-item added" : "Added");
          after(async () => undefined);
        }}
      />
    </View>
  );
}
