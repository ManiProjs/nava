/** iOS and Android: real platform controls (SwiftUI / Jetpack Compose via @expo/ui). Mirrors `controls.tsx`. */
import React, { useEffect, useRef, useState } from "react";
import { Button as UIButton, Host, Picker, Slider as UISlider, Switch } from "@expo/ui";
import { ActivityIndicator, View } from "react-native";
import type { ButtonProps, SelectOption } from "./controls";
import { useTheme } from "./theme";
import { isDark } from "./tokens";

function useHost() {
  const { c, name } = useTheme();
  return { seedColor: c.lime, colorScheme: isDark(name) ? ("dark" as const) : ("light" as const) };
}

export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const host = useHost();
  return <View accessible={false} accessibilityLabel={label}><Host matchContents {...host}><Switch value={value} onValueChange={onChange} /></Host></View>;
}

/** Native buttons take a text label; `icon` only applies to the web rendering. */
export function Button({ title, onPress, variant = "filled", disabled, loading }: ButtonProps) {
  const host = useHost();
  const { c } = useTheme();
  if (loading) return <ActivityIndicator accessibilityLabel={title} color={c.lime} style={{ padding: 12 }} />;
  return <Host matchContents {...host}><UIButton label={title} variant={variant} disabled={disabled} onPress={onPress} /></Host>;
}

export function Slider({ value, max = 1, onCommit, label }: { value: number; max?: number; onCommit: (v: number) => void; label: string }) {
  const host = useHost();
  // The universal slider has no "released" event: hold the dragged value and commit once it settles.
  const [drag, setDrag] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return (
    <View accessibilityLabel={label}>
      <Host matchContents={{ vertical: true }} {...host}>
        <UISlider value={Math.min(drag ?? value, max || 1)} min={0} max={max || 1}
          onValueChange={(v) => {
            setDrag(v);
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => { onCommit(v); setDrag(null); }, 250);
          }} />
      </Host>
    </View>
  );
}

export function Select<T extends string | number>({ value, options, onChange, label }: { value: T; options: SelectOption<T>[]; onChange: (v: T) => void; label: string }) {
  const host = useHost();
  return (
    <Host matchContents {...host}>
      <Picker selectedValue={value} onValueChange={(v) => onChange(v as T)} appearance="menu" accessibilityLabel={label}>
        {options.map((o) => <Picker.Item key={o.value} label={o.label} value={o.value} />)}
      </Picker>
    </Host>
  );
}
