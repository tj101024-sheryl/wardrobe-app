import React, { useEffect, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Stack } from "expo-router";
import { http } from "../../api";
import {
  SettingsNote,
  SettingsSection,
  SettingsSwitchRow,
} from "../../components/SettingsUI";
import {
  ACCENT_OPTIONS,
  themedStyles,
  useTheme,
  type AccentKey,
  type ThemeMode,
} from "../../theme";

const MODES: { key: ThemeMode; label: string; sub: string }[] = [
  { key: "light", label: "淺色", sub: "永遠使用亮色介面" },
  { key: "dark", label: "深色", sub: "永遠使用深色介面" },
  { key: "system", label: "跟隨系統", sub: "跟著手機的外觀設定" },
];

export default function AppearanceSettingsScreen() {
  const { mode, accent, setMode, setAccent, colors } = useTheme();
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const prefs = await http.get<{ reduce_motion?: boolean }>(
          "/api/preferences"
        );
        setReduceMotion(!!prefs.reduce_motion);
      } catch {
        // 讀不到偏好時保留預設
      }
    })();
  }, []);

  function toggleReduceMotion(value: boolean) {
    setReduceMotion(value);
    void http
      .patch("/api/preferences", { reduce_motion: value })
      .catch(() => {});
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 44 }}>
      <Stack.Screen options={{ title: "外觀" }} />

      <View style={styles.hero}>
        <Text style={styles.heroTitle}>調整你的版面</Text>
        <Text style={styles.heroSub}>
          主題色與深色模式會立即套用到主要介面，並存到你的帳號。
        </Text>
      </View>

      <SettingsSection title="外觀模式">
        {MODES.map((item) => {
          const active = mode === item.key;
          return (
            <TouchableOpacity
              key={item.key}
              style={[styles.modeRow, active && styles.modeRowActive]}
              onPress={() => setMode(item.key)}
              activeOpacity={0.8}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.modeLabel}>{item.label}</Text>
                <Text style={styles.modeSub}>{item.sub}</Text>
              </View>
              <View style={[styles.radio, active && styles.radioActive]}>
                {active ? <View style={styles.radioDot} /> : null}
              </View>
            </TouchableOpacity>
          );
        })}
      </SettingsSection>

      <SettingsSection title="主題色">
        <View style={styles.accentGrid}>
          {ACCENT_OPTIONS.map((item) => {
            const active = accent === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                style={styles.accentItem}
                onPress={() => setAccent(item.key as AccentKey)}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.accentSwatch,
                    { backgroundColor: item.hex },
                    active && styles.accentSwatchActive,
                  ]}
                />
                <Text
                  style={[
                    styles.accentLabel,
                    active && styles.accentLabelActive,
                  ]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </SettingsSection>

      <SettingsSection>
        <SettingsSwitchRow
          label="減少動態效果"
          sub="關閉多餘的轉場與動畫（部分頁面）"
          value={reduceMotion}
          onValueChange={toggleReduceMotion}
        />
      </SettingsSection>

      <SettingsSection title="預覽">
        <View style={styles.preview}>
          <Text style={styles.previewTitle}>今天的穿搭</Text>
          <Text style={styles.previewSub}>主題色會用在按鈕與選中狀態</Text>
          <View style={styles.previewRow}>
            <View style={[styles.previewPrimary, { backgroundColor: colors.primary }]}>
              <Text style={styles.previewPrimaryText}>主要按鈕</Text>
            </View>
            <View style={[styles.previewChip, { backgroundColor: colors.chip }]}>
              <Text style={styles.previewChipText}>標籤</Text>
            </View>
          </View>
        </View>
      </SettingsSection>

      <SettingsNote>
        深色模式已套用到主要頁面。若某個舊頁面出現顏色不一致，回報給我們會再補強。
      </SettingsNote>
    </ScrollView>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    hero: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 6 },
    heroTitle: { fontSize: 24, fontWeight: "800", color: colors.text },
    heroSub: { fontSize: 11, color: colors.sub, marginTop: 6, lineHeight: 17 },
    modeRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.divider,
    },
    modeRowActive: { backgroundColor: colors.primarySoft },
    modeLabel: { fontSize: 14, fontWeight: "700", color: colors.text },
    modeSub: { fontSize: 10.5, color: colors.sub, marginTop: 3 },
    radio: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 1.5,
      borderColor: colors.faint,
      alignItems: "center",
      justifyContent: "center",
    },
    radioActive: { borderColor: colors.primary },
    radioDot: {
      width: 12,
      height: 12,
      borderRadius: 6,
      backgroundColor: colors.primary,
    },
    accentGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 14,
      padding: 16,
    },
    accentItem: { alignItems: "center", gap: 6, width: 54 },
    accentSwatch: {
      width: 40,
      height: 40,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: "rgba(0,0,0,0.12)",
    },
    accentSwatchActive: {
      borderWidth: 3,
      borderColor: colors.text,
    },
    accentLabel: { fontSize: 10, color: colors.sub, fontWeight: "600" },
    accentLabelActive: { color: colors.text, fontWeight: "800" },
    preview: { padding: 16 },
    previewTitle: { fontSize: 16, fontWeight: "800", color: colors.text },
    previewSub: { fontSize: 10.5, color: colors.sub, marginTop: 4 },
    previewRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginTop: 14,
    },
    previewPrimary: {
      borderRadius: 999,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    previewPrimaryText: { color: "#fff", fontSize: 12, fontWeight: "700" },
    previewChip: {
      borderRadius: 999,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    previewChipText: { fontSize: 11, color: colors.text, fontWeight: "600" },
  })
);
