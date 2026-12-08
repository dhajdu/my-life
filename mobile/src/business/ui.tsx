// Small pieces shared by the Marketing, EO, Settings and Sources screens: the
// page shell, a labelled field, a read-first text box that edits full screen,
// an "add" box, a picker for long option lists (an action sheet, never a
// wrapping row of chips), a chip, and a masked value that shows a sensitive
// number only while tapped.
import { useEffect, useState, type ReactNode } from "react";
import { ActionSheetIOS, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { Stack } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { Ionicons } from "@expo/vector-icons";
import { Editor } from "@/Editor";
import { useToast } from "@/toast";
import { C, s } from "@/ui";

export { useLoad } from "@/travel/views";

export function Page({ title, eyebrow, sub, refreshing, onRefresh, children }: { title: string; eyebrow?: string; sub?: string; refreshing?: boolean; onRefresh?: () => void; children: ReactNode }) {
  return (
    <>
      <Stack.Screen options={{ title, headerBackTitle: "Back" }} />
      <ScrollView
        contentContainerStyle={s.scroll}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}
      >
        {eyebrow ? <Text style={s.sub} numberOfLines={1}>{eyebrow}</Text> : null}
        <Text style={[s.title, { marginBottom: sub ? 2 : 12 }]} numberOfLines={3}>{title}</Text>
        {sub ? <Text style={[b.muted, { marginBottom: 12 }]}>{sub}</Text> : null}
        {children}
      </ScrollView>
    </>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ marginBottom: 10 }}>
      <Text style={b.label} numberOfLines={1}>{label}</Text>
      {children}
    </View>
  );
}

export function Input({ multiline, minHeight, style, ...rest }: TextInputProps & { minHeight?: number }) {
  return (
    <TextInput
      {...rest}
      multiline={multiline}
      style={[s.input, multiline && { minHeight: minHeight ?? 80, textAlignVertical: "top" }, rest.editable === false && { backgroundColor: C.bg, color: C.muted }, style]}
      placeholderTextColor="#98a2b3"
    />
  );
}

// EditField's read-first box with two extras the business screens need: long
// text (a post body) shows its first `lines` lines, and a `locked` value reads
// but doesn't open. Tap opens the full-screen editor; Save calls onSave (only
// when the text changed) and shows the toast.
export function TextField({ label, value, placeholder, onSave, maxLength, multiline = true, lines, locked, mono, savedText = "Saved", minLines = 1 }: {
  label: string; value: string; placeholder?: string; onSave: (v: string) => Promise<void>; maxLength?: number; multiline?: boolean; lines?: number; locked?: boolean; mono?: boolean; savedText?: string; minLines?: number;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const empty = !value.trim();
  const text = <Text style={{ flex: 1, color: empty ? C.muted : locked ? C.muted : C.text, fontSize: mono ? 13 : 16, lineHeight: mono ? 19 : 22, fontFamily: mono ? "Menlo" : undefined }} numberOfLines={lines}>{empty ? placeholder ?? label : value}</Text>;
  if (locked) return <View style={[b.box, { backgroundColor: C.bg }]}>{text}<Ionicons name="lock-closed-outline" size={16} color={C.muted} style={{ marginTop: 2 }} /></View>;
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Edit ${label}`}
        style={({ pressed }) => [b.box, { minHeight: 22 * minLines + 22 }, empty && { borderColor: C.line, borderStyle: "dashed" }, pressed && { backgroundColor: C.raised }]}
      >
        {text}
        <Ionicons name={empty ? "add" : "create-outline"} size={18} color={empty ? C.blue : C.muted} style={{ marginTop: 2 }} />
      </Pressable>
      <Editor
        visible={open}
        title={label}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        multiline={multiline}
        onCancel={() => setOpen(false)}
        onSave={async (v) => {
          if (v.trim() !== value.trim()) {
            await onSave(v.trim());
            toast(savedText);
          }
          setOpen(false);
        }}
      />
    </>
  );
}

// "+ Add …": a row that opens the full-screen editor with an Add button.
// onAdd gets the text; the toast says "Added" unless onAdd navigates away
// and asks for something else.
export function AddBox({ label, placeholder, onAdd, maxLength = 200, addedText = "Added" }: { label: string; placeholder?: string; onAdd: (v: string) => Promise<void>; maxLength?: number; addedText?: string }) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }, pressed && { opacity: 0.5 }]}>
        <Ionicons name="add-circle" size={26} color={C.blue} />
        <Text style={{ color: C.blue, fontSize: 16, fontWeight: "600", flex: 1 }} numberOfLines={1}>{label}</Text>
      </Pressable>
      <Editor
        visible={open}
        title={label}
        value=""
        placeholder={placeholder}
        maxLength={maxLength}
        multiline={false}
        saveLabel="Add"
        onCancel={() => setOpen(false)}
        onSave={async (v) => {
          if (!v.trim()) return setOpen(false);
          await onAdd(v.trim());
          setOpen(false);
          toast(addedText);
        }}
      />
    </>
  );
}

// A value picked from a list: shows the current label, opens an action sheet.
export function Select<T extends string>({ value, options, onChange, title, disabled }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; title?: string; disabled?: boolean }) {
  const current = options.find((o) => o.value === value)?.label ?? "Choose…";
  const open = () =>
    ActionSheetIOS.showActionSheetWithOptions({ title, options: [...options.map((o) => o.label), "Cancel"], cancelButtonIndex: options.length }, (i) => {
      if (i < options.length) onChange(options[i].value);
    });
  return (
    <Pressable onPress={open} disabled={disabled} style={({ pressed }) => [s.input, b.select, (pressed || disabled) && { opacity: 0.6 }]}>
      <Text style={{ color: C.text, fontSize: 16, flex: 1 }} numberOfLines={1}>{current}</Text>
      <Ionicons name="chevron-down" size={16} color={C.muted} style={{ flexShrink: 0 }} />
    </Pressable>
  );
}

export type Tone = "gray" | "navy" | "blue" | "mint" | "magenta";
const TONES: Record<Tone, [string, string]> = {
  gray: [C.raised, C.muted],
  navy: [C.raised, C.navy],
  blue: [C.blueSoft, C.blue],
  mint: [C.mintSoft, C.mintInk],
  magenta: [C.magentaSoft, C.magenta],
};

export function Chip({ label, tone = "gray" }: { label: string; tone?: Tone }) {
  const [bg, ink] = TONES[tone];
  return (
    <View style={[b.chip, { backgroundColor: bg }]}>
      <Text style={[b.chipText, { color: ink }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

// "••••1234" until tapped; tapped, the whole value and a copy button for 30
// seconds. Nothing is logged or stored; the value lives only in this screen.
export function Masked({ value, label }: { value: string; label?: string }) {
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => setShown(false), 30_000);
    return () => clearTimeout(t);
  }, [shown]);
  const tail = value.length > 6 ? value.slice(-4) : "";
  const copy = async () => {
    await Clipboard.setStringAsync(value).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <Pressable onPress={() => setShown((v) => !v)} accessibilityLabel={shown ? `Hide ${label ?? "number"}` : `Show ${label ?? "number"}`} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44 }}>
        <Text style={b.masked} numberOfLines={1} selectable={false}>{shown ? value : `••••${tail}`}</Text>
        <Ionicons name={shown ? "eye-off-outline" : "eye-outline"} size={16} color={C.blue} style={{ flexShrink: 0 }} />
      </Pressable>
      {shown ? (
        <Pressable onPress={copy} style={{ flexShrink: 0, minHeight: 44, justifyContent: "center", paddingHorizontal: 4 }}>
          <Text style={b.link}>{copied ? "Copied" : "Copy"}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// One label: value line in a detail list.
export function Line({ k, children }: { k: string; children: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", gap: 10, paddingVertical: 4 }}>
      <Text style={[b.muted, { width: 100, flexShrink: 0 }]} numberOfLines={1}>{k}</Text>
      <View style={{ flex: 1 }}>{typeof children === "string" ? <Text style={{ color: C.text, fontSize: 15 }}>{children}</Text> : children}</View>
    </View>
  );
}

export const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export const b = StyleSheet.create({
  muted: { color: C.muted, fontSize: 14 },
  label: { color: C.muted, fontSize: 12, fontWeight: "700", marginBottom: 4, letterSpacing: 0.3 },
  select: { flexDirection: "row", alignItems: "center", gap: 8 },
  chip: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, flexShrink: 0 },
  chipText: { fontSize: 12, fontWeight: "700" },
  masked: { color: C.navy, fontSize: 16, fontWeight: "700", fontVariant: ["tabular-nums"], flexShrink: 1 },
  link: { color: C.blue, fontSize: 14, fontWeight: "700" },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, minHeight: 44, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  box: { flexDirection: "row", alignItems: "flex-start", gap: 8, borderWidth: 1.5, borderColor: C.line2, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, backgroundColor: C.raised, minHeight: 44, marginVertical: 4 },
  rowTitle: { flex: 1, color: C.navy, fontSize: 15, fontWeight: "600" },
  rowMeta: { color: C.muted, fontSize: 12, flexShrink: 0 },
});
