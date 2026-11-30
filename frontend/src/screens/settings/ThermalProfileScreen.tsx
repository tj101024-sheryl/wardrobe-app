import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Stack, useFocusEffect } from "expo-router";
import {
  DEFAULT_THERMAL_PROFILE,
  OFFSET_OPTIONS,
  THERMAL_PRESETS,
  ThermalPreset,
  ThermalProfile,
  combinedThermalOffset,
  loadThermalProfile,
  offsetText,
  saveThermalProfile,
  thermalBand,
  thermalLabel,
} from "../../thermal";
import { colors, radius, shadow, themedStyles, useThemeRefresh } from "../../theme";

export default function ThermalProfileScreen() {
  useThemeRefresh();
  const [profile, setProfile] = useState<ThermalProfile>(
    DEFAULT_THERMAL_PROFILE
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      (async () => {
        try {
          const loaded = await loadThermalProfile();
          if (alive) setProfile({ ...DEFAULT_THERMAL_PROFILE, ...loaded });
        } catch {
          if (alive) setNotice("目前無法讀取體感設定，仍可先調整後儲存");
        } finally {
          if (alive) setLoading(false);
        }
      })();
      return () => {
        alive = false;
      };
    }, [])
  );

  function choosePreset(
    key: ThermalPreset,
    offset: number
  ) {
    setProfile((current) => ({
      ...current,
      preset: key,
      offset_c: offset,
    }));
  }

  async function save() {
    setSaving(true);
    setNotice("");
    try {
      const saved = await saveThermalProfile(profile);
      setProfile({ ...DEFAULT_THERMAL_PROFILE, ...saved });
      setNotice("已儲存，天氣穿搭會改用你的體感溫度");
    } catch (e: any) {
      setNotice(e?.message || "儲存失敗，請稍後再試");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ title: "體感溫度" }} />
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  const sample = 19;
  const learned = profile.learned_offset_c ?? 0;
  const sampleCount = profile.sample_count ?? 0;
  const effectiveOffset = combinedThermalOffset(
    profile.offset_c,
    learned,
    profile.learn_from_history,
    sampleCount
  );
  const effective = Math.round((sample + effectiveOffset) * 10) / 10;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <Stack.Screen options={{ title: "體感溫度" }} />

      <View style={styles.hero}>
        <Text style={styles.heroTitle}>你覺得幾度才需要加外套？</Text>
        <Text style={styles.heroSub}>
          每個人的體感不同。設定後，天氣穿搭會用「你的體感溫度」篩選單品，
          而不是只看氣象溫度。
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>選擇你的體感</Text>
        <View style={styles.presetGrid}>
          {THERMAL_PRESETS.map((preset) => {
            const active =
              profile.offset_c === preset.offset &&
              (profile.preset === preset.key ||
                profile.preset === "custom");
            return (
              <TouchableOpacity
                key={preset.key}
                style={[styles.presetCard, active && styles.presetCardActive]}
                onPress={() => choosePreset(preset.key, preset.offset)}
                activeOpacity={0.82}
              >
                <Text
                  style={[
                    styles.presetLabel,
                    active && styles.presetLabelActive,
                  ]}
                >
                  {preset.label}
                </Text>
                <Text
                  style={[
                    styles.presetOffset,
                    active && styles.presetOffsetActive,
                  ]}
                >
                  {offsetText(preset.offset)}
                </Text>
                <Text
                  style={[
                    styles.presetNote,
                    active && styles.presetNoteActive,
                  ]}
                >
                  {preset.note}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>微調</Text>
        <Text style={styles.cardSub}>
          覺得預設不夠準時，可以直接加減偏移。負值代表你比氣象感覺更冷。
        </Text>
        <View style={styles.offsetRow}>
          {OFFSET_OPTIONS.map((offset) => {
            const active = profile.offset_c === offset;
            return (
              <TouchableOpacity
                key={offset}
                style={[styles.offsetChip, active && styles.offsetChipActive]}
                onPress={() =>
                  setProfile((current) => ({
                    ...current,
                    offset_c: offset,
                    preset: "custom",
                  }))
                }
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.offsetText,
                    active && styles.offsetTextActive,
                  ]}
                >
                  {offsetText(offset)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.toggleRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.toggleTitle}>在天氣推薦中使用</Text>
            <Text style={styles.toggleSub}>
              關閉後，天氣穿搭會回到一般氣溫，但設定會保留。
            </Text>
          </View>
          <Switch
            value={profile.enabled}
            onValueChange={(enabled) =>
              setProfile((current) => ({ ...current, enabled }))
            }
            trackColor={{ false: colors.border, true: colors.accent }}
            thumbColor="#fff"
          />
        </View>
      </View>

      <View style={styles.previewCard}>
        <View style={styles.previewHead}>
          <Text style={styles.previewTitle}>你的體感預覽</Text>
          <Text style={styles.previewLabel}>
            {profile.enabled ? thermalLabel(profile) : "未套用"}
          </Text>
        </View>
        <View style={styles.previewRow}>
          <View style={styles.previewBlock}>
            <Text style={styles.previewSmall}>實際氣溫</Text>
            <Text style={styles.previewValue}>{sample}°</Text>
          </View>
          <Text style={styles.previewArrow}>→</Text>
          <View style={styles.previewBlock}>
            <Text style={styles.previewSmall}>你的體感</Text>
            <Text style={styles.previewValue}>{effective}°</Text>
          </View>
          <View style={styles.previewBlock}>
            <Text style={styles.previewSmall}>感受</Text>
            <Text style={styles.previewBand}>{thermalBand(effective)}</Text>
          </View>
        </View>
        <Text style={styles.previewHint}>
          {effectiveOffset < 0
            ? `你的體感比一般更怕冷 ${Math.abs(
                effectiveOffset
              )}°C，系統會更早幫你找長袖與外套。`
            : effectiveOffset > 0
            ? `你的體感比一般更怕熱 ${effectiveOffset}°C，系統會少加一件外套。`
            : "目前使用一般體感；覺得常穿太多或太少時，再回來微調。"}
        </Text>
      </View>

      <View style={styles.card}>
        <View style={styles.learnHead}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>從穿搭學習</Text>
            <Text style={styles.cardSub}>
              到天氣穿搭頁看過一次天氣後，之後記錄當天穿的衣服，系統會自動抓目前天氣，把天氣與穿搭厚度存成樣本。
            </Text>
          </View>
          <Switch
            value={profile.learn_from_history}
            onValueChange={(learn) =>
              setProfile((current) => ({
                ...current,
                learn_from_history: learn,
              }))
            }
            trackColor={{ false: colors.border, true: colors.accent }}
            thumbColor="#fff"
          />
        </View>

        <View style={styles.learnStats}>
          <View style={styles.learnStat}>
            <Text style={styles.learnValue}>{sampleCount}</Text>
            <Text style={styles.learnLabel}>天穿搭樣本</Text>
          </View>
          <View style={styles.learnStat}>
            <Text style={styles.learnValue}>{offsetText(learned)}</Text>
            <Text style={styles.learnLabel}>學到的偏移</Text>
          </View>
          <View style={styles.learnStat}>
            <Text style={styles.learnValue}>{offsetText(effectiveOffset)}</Text>
            <Text style={styles.learnLabel}>目前合併使用</Text>
          </View>
        </View>

        {sampleCount < (profile.minimum_samples ?? 3) ? (
          <Text style={styles.learnHint}>
            再記錄{" "}
            {Math.max(0, (profile.minimum_samples ?? 3) - sampleCount)} 天，就能開始用你的
            穿搭紀錄自動微調。目前先使用手動設定。
          </Text>
        ) : (
          <Text style={styles.learnHint}>
            系統已從 {sampleCount} 天穿搭學習。樣本越多，體感預測會越接近你的習慣。
          </Text>
        )}

        {(profile.samples ?? []).slice(0, 4).map((entry) => (
          <View key={entry.id} style={styles.sampleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sampleDate}>{entry.date}</Text>
              <Text style={styles.sampleMeta}>
                體感 {Math.round(entry.feels_like_c)}° · 保暖層級{" "}
                {entry.warmth_level}/5 · {entry.item_count} 件
              </Text>
            </View>
            <Text
              style={[
                styles.sampleOffset,
                entry.implied_offset_c < 0
                  ? styles.sampleOffsetCold
                  : entry.implied_offset_c > 0
                  ? styles.sampleOffsetHot
                  : null,
              ]}
            >
              {offsetText(entry.implied_offset_c)}
            </Text>
          </View>
        ))}
      </View>

      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      <TouchableOpacity
        style={[styles.save, saving && { opacity: 0.55 }]}
        onPress={save}
        disabled={saving}
        activeOpacity={0.85}
      >
        {saving ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.saveText}>儲存體感設定</Text>
        )}
      </TouchableOpacity>

      <Text style={styles.footer}>
        之後如果覺得推薦不準，可以回來調整；系統不會因為體感設定而完全隱藏你的單品。
      </Text>
    </ScrollView>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    content: { padding: 16, paddingBottom: 48 },
    center: {
      flex: 1,
      backgroundColor: colors.bg,
      alignItems: "center",
      justifyContent: "center",
    },
    hero: { paddingHorizontal: 2, marginBottom: 14 },
    heroTitle: { fontSize: 24, fontWeight: "800", color: colors.text },
    heroSub: {
      fontSize: 11,
      lineHeight: 18,
      color: colors.sub,
      marginTop: 6,
    },
    card: {
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      padding: 15,
      marginBottom: 12,
      ...shadow.soft,
    },
    cardTitle: { fontSize: 15, fontWeight: "800", color: colors.text },
    cardSub: {
      fontSize: 10,
      lineHeight: 16,
      color: colors.sub,
      marginTop: 5,
    },
    presetGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 10,
    },
    presetCard: {
      width: "48%",
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.bg,
      padding: 11,
    },
    presetCardActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    presetLabel: { fontSize: 13, fontWeight: "800", color: colors.text },
    presetLabelActive: { color: "#fff" },
    presetOffset: {
      fontSize: 20,
      fontWeight: "800",
      color: colors.text,
      marginTop: 5,
    },
    presetOffsetActive: { color: "#fff" },
    presetNote: {
      fontSize: 9,
      lineHeight: 13,
      color: colors.faint,
      marginTop: 3,
    },
    presetNoteActive: { color: "rgba(255,255,255,0.72)" },
    offsetRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 12 },
    offsetChip: {
      paddingHorizontal: 9,
      paddingVertical: 6,
      borderRadius: radius.full,
      backgroundColor: colors.chip,
    },
    offsetChipActive: { backgroundColor: colors.primary },
    offsetText: { fontSize: 10, fontWeight: "700", color: colors.sub },
    offsetTextActive: { color: "#fff" },
    toggleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginTop: 16,
      paddingTop: 12,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    toggleTitle: { fontSize: 12, fontWeight: "700", color: colors.text },
    toggleSub: { fontSize: 9.5, color: colors.faint, marginTop: 3 },
    previewCard: {
      backgroundColor: colors.primarySoft,
      borderRadius: radius.lg,
      padding: 15,
      marginBottom: 12,
    },
    previewHead: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    previewTitle: { fontSize: 13, fontWeight: "800", color: colors.text },
    previewLabel: { fontSize: 10, color: colors.sub, fontWeight: "600" },
    previewRow: {
      flexDirection: "row",
      alignItems: "flex-end",
      justifyContent: "space-between",
      gap: 8,
      marginTop: 12,
    },
    previewBlock: { flex: 1 },
    previewSmall: { fontSize: 9, color: colors.sub },
    previewValue: {
      fontSize: 28,
      fontWeight: "800",
      color: colors.text,
      marginTop: 2,
    },
    previewArrow: { fontSize: 20, color: colors.faint, paddingBottom: 5 },
    previewBand: {
      fontSize: 14,
      fontWeight: "800",
      color: colors.text,
      marginTop: 10,
    },
    previewHint: {
      fontSize: 10,
      lineHeight: 16,
      color: colors.sub,
      marginTop: 10,
    },
    learnHead: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 10,
    },
    learnStats: {
      flexDirection: "row",
      gap: 8,
      marginTop: 12,
    },
    learnStat: {
      flex: 1,
      backgroundColor: colors.bg,
      borderRadius: radius.sm,
      paddingVertical: 9,
      alignItems: "center",
    },
    learnValue: { fontSize: 15, fontWeight: "800", color: colors.text },
    learnLabel: { fontSize: 8.5, color: colors.faint, marginTop: 3 },
    learnHint: {
      fontSize: 10,
      lineHeight: 16,
      color: colors.sub,
      marginTop: 10,
    },
    sampleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginTop: 9,
      paddingTop: 9,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    sampleDate: { fontSize: 11, fontWeight: "700", color: colors.text },
    sampleMeta: { fontSize: 9, color: colors.faint, marginTop: 2 },
    sampleOffset: { fontSize: 12, fontWeight: "800", color: colors.text },
    sampleOffsetCold: { color: "#3f6fa8" },
    sampleOffsetHot: { color: "#b06a2c" },
    notice: {
      fontSize: 12,
      color: colors.text,
      textAlign: "center",
      marginBottom: 10,
    },
    save: {
      backgroundColor: colors.primary,
      borderRadius: radius.full,
      paddingVertical: 16,
      alignItems: "center",
      ...shadow.card,
    },
    saveText: { color: "#fff", fontWeight: "700", fontSize: 15 },
    footer: {
      fontSize: 9.5,
      lineHeight: 15,
      color: colors.faint,
      textAlign: "center",
      marginTop: 14,
    },
  })
);
