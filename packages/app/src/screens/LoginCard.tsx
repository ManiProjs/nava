import React, { useState } from "react";
import { Platform, View } from "react-native";
import { Button, Field, Text, fonts, useTheme } from "@nava/design-system";
import { CredentialsSchema } from "@nava/shared";
import { useApp, useAppActions } from "../runtime";

/** Server sign-in, shown inside Library. */
export function LoginCard() {
  const { c } = useTheme();
  const a = useAppActions();
  const [url, setUrl] = useState(""); const [user, setUser] = useState(""); const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const connErr = useApp((s) => s.connectionError);
  const adding = useApp((s) => s.addingAccount);
  const submit = async () => {
    const withScheme = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
    const parsed = CredentialsSchema.safeParse({ baseUrl: withScheme, username: user.trim(), password: pw });
    if (!parsed.success) { setErr("Enter a server address, username and password."); return; }
    setBusy(true); setErr(null);
    try { await a.signIn(parsed.data); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <View style={{ maxWidth: 420, gap: 14 }}>
      <Text accessibilityRole="header" style={{ fontFamily: fonts.bold, fontSize: 17 }}>{adding ? "Add another account" : "Navidrome server"}</Text>
      <View style={{ gap: 14 }}>
        <Field label="Server URL" value={url} onChangeText={setUrl} placeholder="https://music.example.com" keyboardType="url" textContentType="URL" />
        <Field label="Username" value={user} onChangeText={setUser} placeholder="Your Navidrome username" textContentType="username" />
        <Field label="Password" value={pw} onChangeText={setPw} placeholder="Your password" secureTextEntry textContentType="password" onSubmitEditing={submit} />
        {Platform.OS === "web" ? <Text variant="caption">Credentials are kept by this app on this device.</Text> : null}
        {err || connErr ? <Text style={{ fontSize: 12, color: c.danger }} accessibilityLiveRegion="polite">{err ?? connErr}</Text> : null}
        <Button title={adding ? "Add account" : "Connect"} loading={busy} onPress={submit} />
        {adding ? <Button title="Cancel" variant="text" onPress={() => a.setAddingAccount(false)} /> : null}
      </View>
    </View>
  );
}
