import React, { useState } from "react";
import { Platform, View } from "react-native";
import { Artwork, Button, Card, Field, Text, fonts, useTheme } from "@nava/design-system";
import { CredentialsSchema } from "@nava/shared";
import { useApp, useAppActions } from "../runtime";

/** Flutter `_loginCard`. */
export function LoginCard() {
  const { c } = useTheme();
  const a = useAppActions();
  const [url, setUrl] = useState(""); const [user, setUser] = useState(""); const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const connErr = useApp((s) => s.connectionError);
  const submit = async () => {
    const withScheme = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
    const parsed = CredentialsSchema.safeParse({ baseUrl: withScheme, username: user.trim(), password: pw });
    if (!parsed.success) { setErr("Enter a server address, username and password."); return; }
    setBusy(true); setErr(null);
    try { await a.signIn(parsed.data); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 13, marginBottom: 20 }}>
        <Artwork size={48} seed="Navidrome" />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 20 }}>Navidrome</Text>
          <Text style={{ fontSize: 12, color: c.muted }}>Connect to your music server</Text>
        </View>
      </View>
      <View style={{ gap: 14 }}>
        <Field label="Server URL" value={url} onChangeText={setUrl} placeholder="https://music.example.com" keyboardType="url" textContentType="URL" />
        <Field label="Username" value={user} onChangeText={setUser} placeholder="Your Navidrome username" textContentType="username" />
        <Field label="Password" value={pw} onChangeText={setPw} placeholder="Your password" secureTextEntry textContentType="password" onSubmitEditing={submit} />
        {Platform.OS === "web" ? <Text variant="caption">Credentials are kept by this app on this device.</Text> : null}
        {err || connErr ? <Text style={{ fontSize: 12, color: c.danger }} accessibilityLiveRegion="polite">{err ?? connErr}</Text> : null}
        <Button title="Connect to Navidrome" loading={busy} onPress={submit} />
      </View>
    </Card>
  );
}
