import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Stack, router, useFocusEffect } from "expo-router";
import {
  BODY_SHAPES,
  BodyProfile,
  CategorySizePreference,
  DEFAULT_BODY_PROFILE,
  FIT_PREFERENCES,
  SIZE_CATEGORIES,
  SIZE_SYSTEMS,
  SizeCategory,
  defaultSizePreference,
  loadBodyProfile,
  resolvePreference,
  saveBodyProfile,
  systemSuggestion,
} from "../../size";
import { colors, radius, shadow, themedStyles, useThemeRefresh } from "../../theme";
import { DETAIL_GROUPS } from "../../taxonomy";

function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.segmented}>
      {options.map((option) => {
        const active = option.key === value;
        return (
          <TouchableOpacity
            key={option.key}
            style={[styles.segmentItem, active && styles.segmentItemActive]}
            onPress={() => onChange(option.key)}
            activeOpacity={0.8}
          >
            <Text
              style={[styles.segmentText, active && styles.segmentTextActive]}
            >
              {option.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function numberFrom(value: string): number | undefined {
  const cleaned = value.replace(/[^0-9.]/g, "");
  if (!cleaned) return undefined;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export default function BodyProfileScreen() {
  useThemeRefresh();
  const [profile, setProfile] = useState<BodyProfile>(DEFAULT_BODY_PROFILE);
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  const apply = useCallback((next: BodyProfile) => {
    setProfile({ ...DEFAULT_BODY_PROFILE, ...next });
    setHeight(next.height_cm ? String(next.height_cm) : "");
    setWeight(next.weight_kg ? String(next.weight_kg) : "");
  }, []);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      (async () => {
        try {
          const loaded = await loadBodyProfile();
          if (alive) apply(loaded);
        } catch {
          if (alive) setNotice("目前無法讀取身形資料，仍可先填寫後儲存");
        } finally {
          if (alive) setLoading(false);
        }
      })();
      return () => {
        alive = false;
      };
    }, [apply])
  );

  const preview: BodyProfile = {
    ...profile,
    height_cm: Number(height) || 0,
    weight_kg: numberFrom(weight) ?? null,
  };

  function updateSize(
    category: SizeCategory,
    patch: Partial<CategorySizePreference>
  ) {
    setProfile((current) => ({
      ...current,
      sizes: {
        ...current.sizes,
        [category]: {
          ...defaultSizePreference(),
          ...current.sizes[category],
          ...patch,
        },
      },
    }));
  }

  function setMode(category: SizeCategory, mode: "auto" | "manual") {
    const current = profile.sizes[category];
    if (mode === "manual" && !current?.preferred_length_cm) {
      const suggestion = systemSuggestion(preview, category);
      updateSize(category, {
        mode,
        preferred_length_cm: suggestion
          ? Math.round((suggestion.min + suggestion.max) / 2)
          : undefined,
      });
      return;
    }
    updateSize(category, { mode });
  }

  async function save() {
    setSaving(true);
    setNotice("");
    try {
      const next: BodyProfile = {
        ...profile,
        height_cm: Number(height) || 0,
        weight_kg: numberFrom(weight) ?? null,
        sizes: profile.sizes,
      };
      const saved = await saveBodyProfile(next);
      apply(saved);
      setNotice("已儲存，尺寸指南與單品適合度會使用這份資料");
    } catch (e: any) {
      setNotice(e?.message || "儲存失敗，請稍後再試");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ title: "我的身形" }} />
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title: "我的身形" }} />

      <View style={styles.card}>
        <Text style={styles.cardTitle}>基本資料</Text>
        <Text style={styles.cardSub}>
          只用來計算尺寸與穿搭建議，不會出現在公開檔案。
        </Text>

        <Text style={styles.label}>身高（cm）</Text>
        <TextInput
          style={styles.input}
          value={height}
          onChangeText={setHeight}
          placeholder="例如：165"
          placeholderTextColor={colors.faint}
          keyboardType="numeric"
          maxLength={3}
        />
        <View style={styles.presetRow}>
          {[150, 155, 160, 165, 170, 175, 180].map((value) => (
            <TouchableOpacity
              key={value}
              style={[
                styles.preset,
                Number(height) === value && styles.presetActive,
              ]}
              onPress={() => setHeight(String(value))}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.presetText,
                  Number(height) === value && styles.presetTextActive,
                ]}
              >
                {value}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>體重（選填，kg）</Text>
        <TextInput
          style={styles.input}
          value={weight}
          onChangeText={setWeight}
          placeholder="例如：52"
          placeholderTextColor={colors.faint}
          keyboardType="numeric"
          maxLength={5}
        />

        <Text style={styles.label}>尺寸系統</Text>
        <Segmented
          options={SIZE_SYSTEMS}
          value={profile.size_system}
          onChange={(value) =>
            setProfile((current) => ({ ...current, size_system: value }))
          }
        />

        <Text style={styles.label}>版型偏好</Text>
        <Segmented
          options={FIT_PREFERENCES}
          value={profile.fit_preference}
          onChange={(value) =>
            setProfile((current) => ({ ...current, fit_preference: value }))
          }
        />

        <Text style={styles.label}>體型（選填）</Text>
        <View style={styles.chipRow}>
          {BODY_SHAPES.map((shape) => {
            const active = profile.body_shape === shape;
            return (
              <TouchableOpacity
                key={shape || "none"}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() =>
                  setProfile((current) => ({ ...current, body_shape: shape }))
                }
                activeOpacity={0.8}
              >
                <Text
                  style={[styles.chipText, active && styles.chipTextActive]}
                >
                  {shape || "不設定"}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>身型（選填，發文時自動帶入）</Text>
        <View style={styles.chipRow}>
          {DETAIL_GROUPS.body.options.map((option) => {
            const active = profile.body_type === option.id;
            return (
              <TouchableOpacity
                key={option.id}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() =>
                  setProfile((current) => ({
                    ...current,
                    body_type: active ? "" : option.id,
                  }))
                }
                activeOpacity={0.8}
              >
                <Text
                  style={[styles.chipText, active && styles.chipTextActive]}
                >
                  {option.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>適合對象（選填，發文時自動帶入）</Text>
        <View style={styles.chipRow}>
          {DETAIL_GROUPS.audience.options.map((option) => {
            const active = profile.audiences.includes(option.id);
            return (
              <TouchableOpacity
                key={option.id}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() =>
                  setProfile((current) => ({
                    ...current,
                    audiences: active
                      ? current.audiences.filter((id) => id !== option.id)
                      : [...current.audiences, option.id],
                  }))
                }
                activeOpacity={0.8}
              >
                <Text
                  style={[styles.chipText, active && styles.chipTextActive]}
                >
                  {option.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.cardHead}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>尺寸偏好</Text>
            <Text style={styles.cardSub}>
              預設會自動依身高計算；知道自己固定穿幾公分時，再改成「我的習慣」。
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => router.push("/size-guide")}
            activeOpacity={0.7}
          >
            <Text style={styles.guideLink}>尺寸指南 ›</Text>
          </TouchableOpacity>
        </View>

        {SIZE_CATEGORIES.map((meta) => {
          const pref = profile.sizes[meta.key] ?? defaultSizePreference();
          const suggestion = systemSuggestion(preview, meta.key);
          const resolved = resolvePreference(preview, meta.key);
          return (
            <View key={meta.key} style={styles.sizeCard}>
              <View style={styles.sizeHead}>
                <View>
                  <Text style={styles.sizeTitle}>{meta.label}</Text>
                  <Text style={styles.sizeSub}>
                    {meta.lengthLabel} · {meta.hint}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => updateSize(meta.key, defaultSizePreference())}
                  activeOpacity={0.7}
                >
                  <Text style={styles.resetText}>恢復預設</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.modeRow}>
                <TouchableOpacity
                  style={[
                    styles.modeBtn,
                    pref.mode === "auto" && styles.modeBtnActive,
                  ]}
                  onPress={() => setMode(meta.key, "auto")}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.modeText,
                      pref.mode === "auto" && styles.modeTextActive,
                    ]}
                  >
                    系統建議
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.modeBtn,
                    pref.mode === "manual" && styles.modeBtnActive,
                  ]}
                  onPress={() => setMode(meta.key, "manual")}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.modeText,
                      pref.mode === "manual" && styles.modeTextActive,
                    ]}
                  >
                    我的習慣
                  </Text>
                </TouchableOpacity>
              </View>

              {pref.mode === "auto" ? (
                <Text style={styles.autoText}>
                  {suggestion
                    ? `系統建議 ${suggestion.min}–${suggestion.max}cm（${suggestion.label}）`
                    : "填寫身高後會自動計算"}
                </Text>
              ) : (
                <View style={styles.manualRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.smallLabel}>
                      我的{meta.lengthLabel}（cm）
                    </Text>
                    <TextInput
                      style={styles.smallInput}
                      value={
                        pref.preferred_length_cm
                          ? String(pref.preferred_length_cm)
                          : ""
                      }
                      onChangeText={(value) =>
                        updateSize(meta.key, {
                          preferred_length_cm: numberFrom(value),
                        })
                      }
                      placeholder="例如：58"
                      placeholderTextColor={colors.faint}
                      keyboardType="numeric"
                      maxLength={5}
                    />
                  </View>
                  <View style={{ width: 88 }}>
                    <Text style={styles.smallLabel}>容許 ± cm</Text>
                    <TextInput
                      style={styles.smallInput}
                      value={String(pref.tolerance_cm ?? 3)}
                      onChangeText={(value) =>
                        updateSize(meta.key, {
                          tolerance_cm: numberFrom(value) ?? 3,
                        })
                      }
                      keyboardType="numeric"
                      maxLength={2}
                    />
                  </View>
                </View>
              )}

              {resolved ? (
                <Text style={styles.resolved}>
                  目前採用：{resolved.label} {resolved.min}–{resolved.max}cm
                </Text>
              ) : null}

              <Text style={styles.smallLabel}>尺碼標示（選填）</Text>
              <TextInput
                style={styles.smallInput}
                value={pref.preferred_size_label}
                onChangeText={(value) =>
                  updateSize(meta.key, {
                    preferred_size_label: value.slice(0, 20),
                  })
                }
                placeholder="例如：M、S、36"
                placeholderTextColor={colors.faint}
                autoCapitalize="characters"
              />
            </View>
          );
        })}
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
          <Text style={styles.saveText}>儲存我的身形</Text>
        )}
      </TouchableOpacity>

      <Text style={styles.footerNote}>
        尺寸是參考值，不同品牌版型仍可能不同。之後可以在這裡改成自己的習慣尺寸。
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
    card: {
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      padding: 16,
      marginBottom: 14,
      ...shadow.soft,
    },
    cardHead: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
    cardTitle: { fontSize: 17, fontWeight: "800", color: colors.text },
    cardSub: {
      fontSize: 11,
      lineHeight: 17,
      color: colors.sub,
      marginTop: 5,
      marginBottom: 10,
    },
    guideLink: { fontSize: 11, fontWeight: "700", color: colors.text },
    label: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.sub,
      marginTop: 12,
      marginBottom: 7,
    },
    input: {
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 15,
      color: colors.text,
    },
    presetRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
    preset: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: radius.full,
      backgroundColor: colors.chip,
    },
    presetActive: { backgroundColor: colors.primary },
    presetText: { fontSize: 11, color: colors.sub, fontWeight: "600" },
    presetTextActive: { color: "#fff" },
    segmented: {
      flexDirection: "row",
      backgroundColor: colors.chip,
      borderRadius: radius.full,
      padding: 3,
    },
    segmentItem: {
      flex: 1,
      paddingVertical: 8,
      alignItems: "center",
      borderRadius: radius.full,
    },
    segmentItemActive: { backgroundColor: colors.primary },
    segmentText: { fontSize: 12, color: colors.sub, fontWeight: "600" },
    segmentTextActive: { color: "#fff", fontWeight: "700" },
    chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
    chip: {
      backgroundColor: colors.chip,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: radius.full,
    },
    chipActive: { backgroundColor: colors.primary },
    chipText: { fontSize: 12, color: colors.sub, fontWeight: "600" },
    chipTextActive: { color: "#fff" },
    sizeCard: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      paddingTop: 12,
      marginTop: 12,
    },
    sizeHead: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: 8,
    },
    sizeTitle: { fontSize: 14, fontWeight: "800", color: colors.text },
    sizeSub: { fontSize: 10, color: colors.faint, marginTop: 3 },
    resetText: { fontSize: 10, color: colors.sub, fontWeight: "600" },
    modeRow: { flexDirection: "row", gap: 7, marginTop: 10 },
    modeBtn: {
      flex: 1,
      alignItems: "center",
      paddingVertical: 8,
      borderRadius: radius.full,
      backgroundColor: colors.chip,
    },
    modeBtnActive: { backgroundColor: colors.primary },
    modeText: { fontSize: 11, color: colors.sub, fontWeight: "600" },
    modeTextActive: { color: "#fff", fontWeight: "700" },
    autoText: { fontSize: 12, color: colors.text, marginTop: 9 },
    manualRow: { flexDirection: "row", gap: 8, marginTop: 9 },
    smallLabel: {
      fontSize: 10,
      color: colors.sub,
      fontWeight: "600",
      marginTop: 9,
      marginBottom: 4,
    },
    smallInput: {
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.sm,
      paddingHorizontal: 10,
      paddingVertical: 9,
      fontSize: 13,
      color: colors.text,
    },
    resolved: { fontSize: 10, color: colors.faint, marginTop: 8 },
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
    footerNote: {
      fontSize: 10,
      color: colors.faint,
      lineHeight: 16,
      textAlign: "center",
      marginTop: 14,
    },
  })
);
