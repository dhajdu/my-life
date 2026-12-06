import { useState } from "react";
import { KeyboardAvoidingView, Platform, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "@/auth/supabase";
import { Button, C, Err, s } from "@/ui";

// The same owner login as the website (/life/login): email and password.
export default function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setError("Wrong email or password.");
  };

  return (
    <SafeAreaView style={[s.safe, { backgroundColor: C.navy }]}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, justifyContent: "center", padding: 24 }}>
        <Text style={{ color: C.mint, fontSize: 34, fontWeight: "800" }}>My Life</Text>
        <Text style={{ color: "#c5cfe6", fontSize: 15, marginBottom: 24 }}>Private. Sign in once.</Text>
        <View style={{ gap: 10 }}>
          <TextInput style={s.input} placeholder="Email" autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="username" value={email} onChangeText={setEmail} />
          <TextInput style={s.input} placeholder="Password" secureTextEntry autoComplete="password" textContentType="password" value={password} onChangeText={setPassword} onSubmitEditing={submit} />
        </View>
        {error ? <Err msg={error} /> : null}
        <Button label={busy ? "Signing in…" : "Sign in"} onPress={submit} disabled={busy || !email || !password} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
