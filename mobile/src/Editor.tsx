// Text you read first and edit on purpose: an outlined box showing what's
// saved; tap it and a full-screen editor opens with the keyboard up and a Save
// button. Saving closes it and shows "Saved".
import { useEffect, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useToast } from "@/toast";
import { C } from "@/ui";

type EditorProps = {
  visible: boolean;
  title: string;
  value: string;
  placeholder?: string;
  maxLength?: number;
  multiline?: boolean;
  saveLabel?: string;
  onCancel: () => void;
  onSave: (v: string) => Promise<void> | void;
  children?: ReactNode; // extra actions under the text (e.g. a to-do's move and drop)
};

export function Editor({ visible, title, value, placeholder, maxLength, multiline = true, saveLabel = "Save", onCancel, onSave, children }: EditorProps) {
  const [v, setV] = useState(value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (visible) {
      setV(value);
      setError(null);
    }
  }, [visible, value]);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSave(v);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onCancel}>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={["bottom"]}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 0.5, borderBottomColor: C.line, backgroundColor: C.raised }}>
            <Pressable onPress={onCancel} hitSlop={10}><Text style={{ color: C.blue, fontSize: 17 }}>Cancel</Text></Pressable>
            <Text style={{ color: C.navy, fontSize: 17, fontWeight: "700", flex: 1, textAlign: "center", marginHorizontal: 8 }} numberOfLines={1}>{title}</Text>
            <Pressable onPress={save} disabled={busy} hitSlop={10}><Text style={{ color: busy ? C.muted : C.blue, fontSize: 17, fontWeight: "700" }}>{busy ? "Saving…" : saveLabel}</Text></Pressable>
          </View>
          <TextInput
            value={v}
            onChangeText={setV}
            autoFocus
            multiline={multiline}
            maxLength={maxLength}
            placeholder={placeholder}
            placeholderTextColor={C.muted}
            returnKeyType={multiline ? "default" : "done"}
            onSubmitEditing={multiline ? undefined : save}
            style={{ flex: children ? undefined : 1, minHeight: 120, padding: 18, fontSize: 19, lineHeight: 27, color: C.text, textAlignVertical: "top" }}
          />
          {maxLength ? <Text style={{ color: C.muted, fontSize: 12, textAlign: "right", paddingHorizontal: 18 }}>{v.length} / {maxLength}</Text> : null}
          {error ? <Text style={{ color: C.magenta, paddingHorizontal: 18, paddingTop: 6 }}>{error}</Text> : null}
          {children ? <View style={{ padding: 16, gap: 10 }}>{children}</View> : null}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

// The read-first box. Shows the saved text (or the placeholder in grey) with a
// pencil; tapping opens the Editor. `onSave` gets the new text; it's not called
// if nothing changed.
export function EditField({ label, value, placeholder, maxLength, multiline = true, minLines = 1, onSave, savedText = "Saved" }: { label?: string; value: string; placeholder: string; maxLength?: number; multiline?: boolean; minLines?: number; onSave: (v: string) => Promise<void>; savedText?: string }) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const empty = !value.trim();
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Edit ${label ?? placeholder}`}
        style={({ pressed }) => [{ flexDirection: "row", alignItems: "flex-start", gap: 8, borderWidth: 1.5, borderColor: empty ? C.line : C.line2, borderStyle: empty ? "dashed" : "solid", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, backgroundColor: C.raised, minHeight: 22 * minLines + 22, marginVertical: 4 }, pressed && { backgroundColor: C.raised }]}
      >
        <Text style={{ flex: 1, color: empty ? C.muted : C.text, fontSize: 16, lineHeight: 22 }}>{empty ? placeholder : value}</Text>
        <Ionicons name={empty ? "add" : "create-outline"} size={18} color={empty ? C.blue : C.muted} style={{ marginTop: 2 }} />
      </Pressable>
      <Editor
        visible={open}
        title={label ?? placeholder}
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
