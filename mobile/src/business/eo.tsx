// An EO update or presentation as cards, one per section, as the web's EoDoc:
// MERPS scores, feeling chips, the headline and the struggle and success
// callouts get their own look. With an entryId each card has Edit, which
// opens that section's lines full screen and rewrites just them on Save, as
// the web's EoEditable.
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Editor } from "@/Editor";
import { Markdown } from "@/Markdown";
import { useToast } from "@/toast";
import { eoLine, saveEoSection, splitEo } from "@/lib/eo";
import { C, Card } from "@/ui";
import { b, Chip } from "./ui";

function Body({ lines }: { lines: string[] }) {
  const blocks: ReactNode[] = [];
  let md: string[] = [];
  let merps: [string, string][] = [];
  const flushMd = () => {
    if (md.length) blocks.push(<Markdown key={`m${blocks.length}`} md={md.join("\n")} />);
    md = [];
  };
  const flushMerps = () => {
    if (merps.length)
      blocks.push(
        <View key={`p${blocks.length}`} style={{ gap: 6, marginVertical: 4 }}>
          {merps.map(([k, v]) => (
            <View key={k} style={{ backgroundColor: C.bg, borderRadius: 10, padding: 10 }}>
              <Text style={b.label}>{k.toUpperCase()}</Text>
              <Text style={{ color: C.text, fontSize: 15, lineHeight: 21 }}>{v}</Text>
            </View>
          ))}
        </View>
      );
    merps = [];
  };
  const push = (node: ReactNode) => {
    flushMd();
    flushMerps();
    blocks.push(<View key={`b${blocks.length}`}>{node}</View>);
  };

  for (const line of lines) {
    const l = eoLine(line);
    if (l.kind === "merp") {
      flushMd();
      merps.push([l.key, l.value]);
    } else if (l.kind === "chips") {
      // Feelings: one line of chips that scrolls sideways rather than wraps.
      push(
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} style={{ marginVertical: 4 }}>
          {l.items.map((c) => <Chip key={c} label={c} tone="magenta" />)}
        </ScrollView>
      );
    } else if (l.kind === "headline") {
      push(<Text style={{ color: C.navy, fontSize: 18, fontWeight: "800", marginVertical: 4 }}>{l.text}</Text>);
    } else if (l.kind === "callout") {
      const good = l.tone === "Success";
      push(
        <View style={{ backgroundColor: good ? C.mintSoft : C.magentaSoft, borderRadius: 10, padding: 10, marginVertical: 4 }}>
          <Text style={{ color: good ? C.mintInk : C.magenta, fontWeight: "800", fontSize: 13 }}>{l.tone}</Text>
          <Text style={{ color: C.text, fontSize: 15, lineHeight: 21 }}>{l.text}</Text>
        </View>
      );
    } else if (l.kind === "label") {
      push(<Text style={l.strong ? { color: C.magenta, fontWeight: "800", fontSize: 13, marginTop: 8, letterSpacing: 0.3 } : { color: C.navy, fontWeight: "700", fontSize: 15, marginTop: 6 }}>{l.text}</Text>);
    } else {
      md.push(line);
    }
  }
  flushMd();
  flushMerps();
  return <View>{blocks}</View>;
}

function Section({ entryId, start, end, prev, icon, title, lines, onSaved }: { entryId?: string; start: number; end: number; prev: string; icon: string | null; title: string | null; lines: string[]; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const toast = useToast();

  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 }}>
        {icon ? <Text style={{ fontSize: 18, flexShrink: 0 }}>{icon}</Text> : null}
        <Text style={{ flex: 1, color: C.navy, fontSize: 17, fontWeight: "700" }} numberOfLines={2}>{title ?? ""}</Text>
        {entryId ? (
          <Pressable onPress={() => setEditing(true)} style={{ flexShrink: 0, minHeight: 44, minWidth: 44, alignItems: "flex-end", justifyContent: "center" }} accessibilityLabel={`Edit ${title ?? "this section"}`}>
            <Text style={b.link}>Edit</Text>
          </Pressable>
        ) : null}
      </View>
      <Body lines={lines} />
      {entryId ? (
        <Editor
          visible={editing}
          title={title ?? "Section"}
          value={prev}
          onCancel={() => setEditing(false)}
          onSave={async (v) => {
            if (v !== prev) {
              await saveEoSection(entryId, start, end, prev, v);
              toast("Saved");
              onSaved();
            }
            setEditing(false);
          }}
        >
          <Text style={[b.muted, { fontSize: 12 }]}>Markdown: **bold**, - lists, **Feelings:**, **Headline:**</Text>
        </Editor>
      ) : null}
    </Card>
  );
}

export function EoDoc({ body, entryId, skipScores = false, skipTitle = false, onSaved }: { body: string; entryId?: string; skipScores?: boolean; skipTitle?: boolean; onSaved: () => void }) {
  const raw = body.split("\n");
  return (
    <View>
      {splitEo(body, skipScores, skipTitle).map((s, i) => {
        if (!s.lines.length) {
          if (!s.title) return null;
          return (
            <Text key={i} style={{ color: C.muted, fontSize: 13, fontWeight: "800", letterSpacing: 0.5, marginTop: 8, marginBottom: 8 }} numberOfLines={2}>
              {s.icon ? `${s.icon} ` : ""}{s.title.toUpperCase()}
            </Text>
          );
        }
        // Keyed by the text it covers, so a save that shifts the lines starts fresh.
        const prev = raw.slice(s.start, s.end).join("\n");
        return <Section key={`${i}:${s.start}:${prev.length}`} entryId={entryId} start={s.start} end={s.end} prev={prev} icon={s.icon} title={s.title} lines={s.lines} onSaved={onSaved} />;
      })}
    </View>
  );
}
