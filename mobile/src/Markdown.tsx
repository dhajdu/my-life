// Just enough markdown for journal and review blocks, as the website's
// components/life/Markdown: #–#### headings, - and 1. lists, | tables |,
// ***bold italic***, **bold**, *italic*, [links](url) and bare https links.
import type { ReactNode } from "react";
import { Linking, Text, View } from "react-native";
import { C } from "@/ui";

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*\*(.+?)\*\*\*|\*\*(.+?)\*\*|\*([^*\s](?:[^*]*?[^*\s])?)\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s)]+)/g;
  let last = 0;
  let k = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) out.push(<Text key={k++} style={{ fontWeight: "700", fontStyle: "italic" }}>{m[1]}</Text>);
    else if (m[2] !== undefined) out.push(<Text key={k++} style={{ fontWeight: "700", color: C.navy }}>{m[2]}</Text>);
    else if (m[3] !== undefined) out.push(<Text key={k++} style={{ fontStyle: "italic" }}>{m[3]}</Text>);
    else {
      const url = m[5] ?? m[6];
      out.push(<Text key={k++} style={{ color: C.blue }} onPress={() => Linking.openURL(url)}>{m[4] ?? m[6]}</Text>);
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const body = { color: C.text, fontSize: 15, lineHeight: 22 } as const;

export function Markdown({ md }: { md: string }) {
  const blocks: ReactNode[] = [];
  let n = 0;
  for (const raw of md.split("\n")) {
    const line = raw.trim();
    if (!line || /^\|\s*-{2,}/.test(line)) continue;
    const key = blocks.length;
    if (line.startsWith("|")) {
      const cells = line.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      blocks.push(
        <View key={key} style={{ flexDirection: "row", gap: 10, paddingVertical: 3, borderBottomWidth: 1, borderBottomColor: C.line }}>
          {cells.map((c, i) => <Text key={i} style={[body, { flex: i === 0 ? 0 : 1, minWidth: i === 0 ? 70 : undefined }]}>{inline(c)}</Text>)}
        </View>,
      );
      continue;
    }
    const h = line.match(/^#{1,4}\s+(.*)$/);
    if (h) {
      n = 0;
      blocks.push(<Text key={key} style={{ color: C.navy, fontSize: 16, fontWeight: "800", marginTop: 10, marginBottom: 2 }}>{inline(h[1].replace(/[✅❌🟡]/gu, "").trim())}</Text>);
      continue;
    }
    const item = line.match(/^([-*]|\d+\.)\s+(.*)$/);
    if (item) {
      const ordered = /^\d+\./.test(item[1]);
      n = ordered ? n + 1 : 0;
      blocks.push(
        <View key={key} style={{ flexDirection: "row", gap: 8, marginVertical: 2 }}>
          <Text style={[body, { color: C.muted, width: 18, textAlign: "right" }]}>{ordered ? `${n}.` : "•"}</Text>
          <Text style={[body, { flex: 1 }]}>{inline(item[2])}</Text>
        </View>,
      );
      continue;
    }
    n = 0;
    blocks.push(<Text key={key} style={[body, { marginVertical: 3 }]}>{inline(line)}</Text>);
  }
  return <View>{blocks}</View>;
}
