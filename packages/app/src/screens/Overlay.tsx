import React from "react";
import { Modal, Platform, Pressable, ScrollView, View } from "react-native";
import { IconButton, Text, useTheme } from "@nava/design-system";
import { useNav } from "../nav";

/**
 * A layer above the app. iOS and Android use their native modal presentations;
 * web and desktop draw what the Flutter app drew (full page, bottom sheet, top-right panel, dialog).
 * `above` holds the next layer, nested inside so that iOS can present it.
 */
export function Overlay({ kind, onClose, children, above }: { kind: "page" | "sheet" | "panel" | "dialog"; onClose: () => void; children: React.ReactNode; above?: React.ReactNode }) {
  const { c } = useTheme();
  const { insets, compact } = useNav();
  const ios = Platform.OS === "ios";
  const native = ios || Platform.OS === "android";
  const shape = kind === "panel" && compact ? "page" : kind;

  if (ios && (shape === "page" || shape === "sheet")) {
    return (
      <Modal visible animationType="slide" presentationStyle="pageSheet" allowSwipeDismissal onRequestClose={onClose}>
        <View accessibilityViewIsModal style={{ flex: 1, backgroundColor: shape === "sheet" ? c.surface : c.bg, paddingBottom: insets.bottom }}>{children}</View>
        {above}
      </Modal>
    );
  }
  return (
    <Modal visible transparent={shape !== "page"} animationType={native ? "slide" : "fade"} onRequestClose={onClose} statusBarTranslucent supportedOrientations={["portrait", "landscape"]}>
      {shape === "page" ? (
        <View accessibilityViewIsModal style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top, paddingBottom: insets.bottom }}>{children}</View>
      ) : (
        <View style={{ flex: 1, justifyContent: shape === "sheet" ? "flex-end" : shape === "dialog" ? "center" : "flex-start", alignItems: shape === "panel" ? "flex-end" : "center", backgroundColor: "#00000099" }}>
          <Pressable accessibilityLabel="Dismiss" onPress={onClose} style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }} />
          <View accessibilityViewIsModal style={
            shape === "sheet" ? { width: "100%", maxWidth: 640, maxHeight: "80%", backgroundColor: c.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 8, paddingBottom: insets.bottom + 8 }
            : shape === "panel" ? { width: 390, maxWidth: "95%", maxHeight: "88%", marginTop: 68, marginRight: 14, backgroundColor: c.surface, borderRadius: 18, borderWidth: 1, borderColor: c.border, overflow: "hidden" }
            : { width: "90%", maxWidth: 420, maxHeight: "80%", backgroundColor: c.surface, borderRadius: 28, padding: 24 }
          }>{children}</View>
        </View>
      )}
      {above}
    </Modal>
  );
}

/** Scrollable body with the Flutter header: Syne title, optional subtitle, close button. */
export function TitledBody({ title, sub, onClose, children }: { title: string; sub?: string; onClose: () => void; children: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <ScrollView contentContainerStyle={{ padding: 18 }} keyboardShouldPersistTaps="handled">
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="display" accessibilityRole="header">{title}</Text>
          {sub ? <Text variant="caption">{sub}</Text> : null}
        </View>
        <IconButton icon="close" label={`Close ${title.toLowerCase()}`} color={c.muted} onPress={onClose} />
      </View>
      {children}
    </ScrollView>
  );
}
