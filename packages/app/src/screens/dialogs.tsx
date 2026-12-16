import React, { useState } from "react";
import { Alert, Platform, View } from "react-native";
import { Button, Field, Text } from "@nava/design-system";
import { Overlay } from "./Overlay";

/** Name entry (new / rename playlist, save queue). */
export function NameDialog({ title, initial = "", action, validate, onSubmit, onClose }: {
  title: string; initial?: string; action: string; validate?: (name: string) => string | null; onSubmit: (name: string) => void; onClose: () => void;
}) {
  const [name, setName] = useState(initial);
  const trimmed = name.trim();
  const error = trimmed ? validate?.(trimmed) ?? null : null;
  const submit = () => { if (!trimmed || error) return; onSubmit(trimmed); onClose(); };
  return (
    <Overlay kind="dialog" onClose={onClose}>
      <View style={{ gap: 16 }}>
        <Text variant="display">{title}</Text>
        <Field label="Playlist name" value={name} onChangeText={setName} onSubmitEditing={submit} autoFocus error={error} />
        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
          <Button title="Cancel" variant="text" onPress={onClose} />
          <Button title={action} onPress={submit} disabled={!trimmed || !!error} />
        </View>
      </View>
    </Overlay>
  );
}

const native = Platform.OS === "ios" || Platform.OS === "android";

/**
 * Destructive confirmation: the system alert on phones, an in-app dialog elsewhere.
 * `ask` shows it; render `dialog` somewhere in the screen.
 */
export function useConfirm() {
  const [pending, setPending] = useState<{ title: string; body: string; action: string; run: () => void } | null>(null);
  const ask = (title: string, body: string, action: string, run: () => void) => {
    if (native) Alert.alert(title, body, [{ text: "Cancel", style: "cancel" }, { text: action, style: "destructive", onPress: run }]);
    else setPending({ title, body, action, run });
  };
  const dialog = pending ? (
    <Overlay kind="dialog" onClose={() => setPending(null)}>
      <View style={{ gap: 16 }}>
        <Text variant="display">{pending.title}</Text>
        <Text variant="muted">{pending.body}</Text>
        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
          <Button title="Cancel" variant="text" onPress={() => setPending(null)} />
          <Button title={pending.action} onPress={() => { pending.run(); setPending(null); }} />
        </View>
      </View>
    </Overlay>
  ) : null;
  return { ask, dialog };
}
