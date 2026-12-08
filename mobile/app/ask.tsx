import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Linking, Pressable, ScrollView, Text, TextInput, View, type ScrollViewInstance } from "react-native";
import { Stack, useLocalSearchParams, useRouter, type Href } from "expo-router";
import { api, ApiError } from "@/lib/api";
import { appRoute, isSiteLink } from "@/sections";
import { Button, C, Muted, s } from "@/ui";

type Source = { table: string; id: string; label: string; href: string };
type Message = { role: "user"; content: string } | { role: "assistant"; content: string; sources: Source[]; error?: boolean };

const STARTERS = ["When was my last blood test?", "How many trips did I take this year?", "What word described last month?", "Do I sleep worse in months I travel more?"];


// Ask, as /life/ask: plain-English questions answered from my own records by
// the website's /api/life/ask (Claude with read-only queries), sources linked.
export default function Ask() {
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  // A question typed in More's box arrives as ?q= and is asked once.
  const { q: first } = useLocalSearchParams<{ q?: string }>();
  const asked = useRef(false);

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q || busy) return;
    // Only successful turns go back as history.
    const history = messages.filter((m) => !(m.role === "assistant" && m.error)).map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, { role: "user", content: q }]);
    setInput("");
    setBusy(true);
    try {
      const data = await api<{ answer?: string; sources?: Source[] }>("/api/life/ask", { question: q, history });
      setMessages((prev) => [...prev, { role: "assistant", content: data.answer ?? "", sources: data.sources ?? [] }]);
    } catch (e) {
      // A rejected Anthropic key comes back as 503 "Ask is misconfigured…": say so plainly.
      const msg = e instanceof ApiError && e.status === 503 ? `${e.message} The Anthropic API key on the website needs replacing; nothing on the phone can fix it.` : e instanceof Error ? e.message : String(e);
      setMessages((prev) => [...prev, { role: "assistant", content: msg, sources: [], error: true }]);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (asked.current || !first?.trim()) return;
    asked.current = true;
    ask(first);
  }, [first]);

  const openSource = (href: string) => {
    if (/^https?:\/\//.test(href) && !(isSiteLink(href) && href.includes("/life"))) Linking.openURL(href).catch(() => undefined);
    else router.push(appRoute(href) as Href);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior="padding" keyboardVerticalOffset={100}>
      <Stack.Screen options={{ title: "Ask" }} />
      <ScrollView ref={scroll} contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
        <Muted>Plain-English questions, answered from your own records with the sources linked.</Muted>
        {messages.length === 0 ? (
          <View style={{ gap: 8, marginTop: 14 }}>
            <Muted>Try one of these:</Muted>
            {STARTERS.map((q) => (
              <Pressable key={q} onPress={() => ask(q)} style={({ pressed }) => [{ borderWidth: 1, borderColor: C.line, backgroundColor: C.card, borderRadius: 12, padding: 12 }, pressed && { opacity: 0.6 }]}>
                <Text style={{ color: C.navy, fontWeight: "600" }}>{q}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <View style={{ gap: 10, marginTop: 14 }}>
          {messages.map((m, i) =>
            m.role === "user" ? (
              <View key={i} style={{ alignSelf: "flex-end", maxWidth: "85%", backgroundColor: C.blue, borderRadius: 16, padding: 12 }}>
                <Text style={{ color: "#fff", fontSize: 15 }}>{m.content}</Text>
              </View>
            ) : (
              <View key={i} style={{ alignSelf: "flex-start", maxWidth: "95%", backgroundColor: m.error ? C.magentaSoft : C.card, borderWidth: 1, borderColor: m.error ? C.magenta : C.line, borderRadius: 16, padding: 12 }}>
                <Text selectable style={{ color: m.error ? C.magenta : C.text, fontSize: 15, lineHeight: 21 }}>{m.content}</Text>
                {m.sources.length ? (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
                    {m.sources.map((src) => (
                      <Pressable key={`${src.table}:${src.id}`} onPress={() => openSource(src.href)} style={{ backgroundColor: C.blueSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, maxWidth: "100%" }}>
                        <Text numberOfLines={1} style={{ color: C.blue, fontSize: 13, fontWeight: "600" }}>{src.label}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>
            ),
          )}
          {busy ? <View style={{ alignSelf: "flex-start", backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 12 }}><Muted>Looking through your records…</Muted></View> : null}
        </View>
      </ScrollView>
      <View style={{ flexDirection: "row", gap: 8, padding: 12, paddingBottom: 28, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.card, alignItems: "center" }}>
        <TextInput style={[s.input, { flex: 1 }]} value={input} onChangeText={setInput} placeholder="Ask anything…" maxLength={2000} onSubmitEditing={() => ask(input)} returnKeyType="send" />
        <View style={{ width: 72, marginTop: -8 }}><Button label="Ask" onPress={() => ask(input)} disabled={busy || !input.trim()} /></View>
      </View>
    </KeyboardAvoidingView>
  );
}
