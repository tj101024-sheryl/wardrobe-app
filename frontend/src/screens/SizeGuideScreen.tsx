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
import { http } from "../api";
import {
  DEFAULT_BODY_PROFILE,
  LENGTH_STYLES,
  SIZE_CATEGORIES,
  BodyProfile,
  SizeCategory,
  categoryForItem,
  categoryMeta,
  fitLabel,
  loadBodyProfile,
  resolvePreference,
  sizeLabel,
  styleRange,
  systemSuggestion,
} from "../size";
import { Item } from "../types";
import { colors, radius, shadow, themedStyles, useThemeRefresh } from "../theme";

function numberFrom(value: string): number {
  const cleaned = value.replace(/[^0-9]/g, "");
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

export default function SizeGuideScreen() {
  useThemeRefresh();
  const [profile, setProfile] = useState<BodyProfile>(DEFAULT_BODY_PROFILE);
  const [height, setHeight] = useState(165);
  const [category, setCategory] = useState<SizeCategory>("top");
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      (async () => {
        try {
          const [loaded, allItems] = await Promise.all([
            loadBodyProfile().catch(() => DEFAULT_BODY_PROFILE),
            http.get<Item[]>("/api/items").catch(() => [] as Item[]),
          ]);
          if (!alive) return;
          setProfile({ ...DEFAULT_BODY_PROFILE, ...loaded });
          setHeight(loaded.height_cm || 165);
          setItems(allItems);
        } finally {
          if (alive) setLoading(false);
        }
      })();
      return () => {
        alive = false;
      };
    }, [])
  );

  const preview: BodyProfile = {
    ...profile,
    height_cm: height,
  };
  const meta = categoryMeta(category);
  const stylesForCategory = LENGTH_STYLES[category];
  const resolved = resolvePreference(preview, category);
  const suggestion = systemSuggestion(preview, category);
  const manual = profile.sizes[category];
  const hasManual =
    manual?.mode === "manual" && typeof manual.preferred_length_cm === "number";

  const matchingItems = resolved
    ? items.filter((item) => {
        const itemCategory = categoryForItem(item.category);
        if (itemCategory !== category) return false;
        if (!item.length_cm) return false;
        return item.length_cm >= resolved.min && item.length_cm <= resolved.max;
      })
    : [];

  if (loading) {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ title: "尺寸指南" }} />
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
      <Stack.Screen options={{ title: "尺寸指南" }} />

      <View style={styles.hero}>
        <Text style={styles.heroTitle}>找到適合自己的長度</Text>
        <Text style={styles.heroSub}>
          先看身高與版型抓大致範圍，再依自己習慣微調。沒有絕對標準，穿著舒服最重要。
        </Text>
      </View>

      <View style={styles.card}>
        <View style={styles.heightRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>身高</Text>
            <View style={styles.heightInputWrap}>
              <TextInput
                style={styles.heightInput}
                value={height ? String(height) : ""}
                onChangeText={(value) => setHeight(numberFrom(value))}
                placeholder="165"
                placeholderTextColor={colors.faint}
                keyboardType="numeric"
                maxLength={3}
              />
              <Text style={styles.unit}>cm</Text>
            </View>
          </View>
          <View style={styles.profilePill}>
            <Text style={styles.profilePillText}>
              {profile.height_cm ? "已套用我的身形" : "通用參考"}
            </Text>
            <TouchableOpacity
              onPress={() => router.push("/settings/body")}
              activeOpacity={0.7}
            >
              <Text style={styles.profileLink}>設定 ›</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.presetRow}>
          {[150, 155, 160, 165, 170, 175, 180].map((value) => (
            <TouchableOpacity
              key={value}
              style={[styles.preset, height === value && styles.presetActive]}
              onPress={() => setHeight(value)}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.presetText,
                  height === value && styles.presetTextActive,
                ]}
              >
                {value}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.metaRow}>
          <Text style={styles.metaText}>
            {sizeLabel(profile.size_system)} · {fitLabel(profile.fit_preference)}
          </Text>
          <TouchableOpacity
            onPress={() => router.push("/settings/body")}
            activeOpacity={0.7}
          >
            <Text style={styles.metaLink}>調整版型偏好</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabs}
        contentContainerStyle={styles.tabsContent}
      >
        {SIZE_CATEGORIES.map((entry) => {
          const active = entry.key === category;
          return (
            <TouchableOpacity
              key={entry.key}
              style={[styles.tab, active && styles.tabActive]}
              onPress={() => setCategory(entry.key)}
              activeOpacity={0.8}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {entry.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View style={styles.summaryCard}>
        <View style={styles.summaryHead}>
          <Text style={styles.summaryTitle}>
            {meta.label} · {meta.lengthLabel}
          </Text>
          <Text style={styles.summaryHeight}>{height}cm</Text>
        </View>
        {resolved ? (
          <Text style={styles.summaryRange}>
            {hasManual
              ? `我的習慣 ${resolved.min}–${resolved.max}cm`
              : `系統建議 ${resolved.min}–${resolved.max}cm`}
          </Text>
        ) : (
          <Text style={styles.summaryMuted}>填寫身高後會顯示建議範圍</Text>
        )}
        {hasManual && suggestion ? (
          <Text style={styles.compareText}>
            系統標準版：{suggestion.min}–{suggestion.max}cm
          </Text>
        ) : null}
        {hasManual ? (
          <TouchableOpacity
            onPress={() => router.push("/settings/body")}
            activeOpacity={0.7}
          >
            <Text style={styles.editManual}>修改我的習慣尺寸 ›</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.styleList}>
        {stylesForCategory.map((style) => {
          const range = styleRange(
            height,
            category,
            style,
            profile.size_system,
            profile.fit_preference
          );
          const active = hasManual
            ? !!manual?.preferred_length_cm &&
              manual.preferred_length_cm >= range.min &&
              manual.preferred_length_cm <= range.max
            : style.key === meta.defaultStyle;
          return (
            <View
              key={style.key}
              style={[styles.styleCard, active && styles.styleCardActive]}
            >
              <View style={styles.styleHead}>
                <View style={styles.styleNameRow}>
                  <Text style={styles.styleName}>{style.label}</Text>
                  {active ? (
                    <View style={styles.fitBadge}>
                      <Text style={styles.fitBadgeText}>
                        {hasManual ? "符合我的習慣" : "預設"}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.styleRange}>
                  {range.min}–{range.max}
                  <Text style={styles.styleUnit}> cm</Text>
                </Text>
              </View>
              <Text style={styles.styleNote}>{style.note}</Text>
              <View style={styles.rangeBar}>
                <View
                  style={[
                    styles.rangeFill,
                    {
                      width: `${Math.min(
                        100,
                        Math.max(12, ((range.min + range.max) / 2 / 120) * 100)
                      )}%`,
                    },
                  ]}
                />
              </View>
            </View>
          );
        })}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>怎麼量？</Text>
        <Text style={styles.measureText}>
          {meta.label}的{meta.lengthLabel}：{meta.hint}。平放測量時，把衣服攤平、扣子扣好，
          從指定位置垂直量到下擺，就是平量長度。
        </Text>
        <Text style={styles.measureText}>
          身高是主要參考；肩寬、腿長與品牌版型都會影響實際穿著位置，所以範圍只能當起點。
        </Text>
      </View>

      <View style={styles.card}>
        <View style={styles.summaryHead}>
          <Text style={styles.cardTitle}>我的衣櫃</Text>
          <Text style={styles.summaryMuted}>
            {matchingItems.length} 件落在目前範圍
          </Text>
        </View>
        {matchingItems.length > 0 ? (
          matchingItems.slice(0, 3).map((item) => (
            <Text key={item.id} style={styles.itemLine} numberOfLines={1}>
              {item.name || "未命名衣物"} · {item.brand || "無品牌"} ·{" "}
              {item.length_cm}cm
            </Text>
          ))
        ) : (
          <Text style={styles.measureText}>
            還沒有符合這個長度的單品。到單品資訊填寫平量長度，就能自動比對。
          </Text>
        )}
      </View>

      <Text style={styles.footer}>
        數值為依身高比例估算的參考範圍，實際仍以品牌尺寸表與試穿為準。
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
    hero: { paddingHorizontal: 2, marginBottom: 12 },
    heroTitle: { fontSize: 24, fontWeight: "800", color: colors.text },
    heroSub: {
      fontSize: 11,
      lineHeight: 17,
      color: colors.sub,
      marginTop: 5,
    },
    card: {
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      padding: 15,
      marginBottom: 12,
      ...shadow.soft,
    },
    heightRow: { flexDirection: "row", gap: 10, alignItems: "flex-end" },
    label: { fontSize: 11, fontWeight: "700", color: colors.sub, marginBottom: 6 },
    heightInputWrap: {
      flexDirection: "row",
      alignItems: "center",
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.bg,
      borderRadius: radius.md,
      paddingHorizontal: 12,
    },
    heightInput: {
      flex: 1,
      paddingVertical: 10,
      fontSize: 18,
      fontWeight: "800",
      color: colors.text,
    },
    unit: { fontSize: 11, color: colors.faint, fontWeight: "600" },
    profilePill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingBottom: 10,
    },
    profilePillText: { fontSize: 10, color: colors.sub },
    profileLink: { fontSize: 10, fontWeight: "700", color: colors.text },
    presetRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 9 },
    preset: {
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: radius.full,
      backgroundColor: colors.chip,
    },
    presetActive: { backgroundColor: colors.primary },
    presetText: { fontSize: 10, color: colors.sub, fontWeight: "600" },
    presetTextActive: { color: "#fff" },
    metaRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 10,
    },
    metaText: { fontSize: 10, color: colors.faint },
    metaLink: { fontSize: 10, fontWeight: "700", color: colors.sub },
    tabs: { marginBottom: 10 },
    tabsContent: { gap: 6 },
    tab: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: radius.full,
      backgroundColor: colors.chip,
    },
    tabActive: { backgroundColor: colors.primary },
    tabText: { fontSize: 12, color: colors.sub, fontWeight: "600" },
    tabTextActive: { color: "#fff", fontWeight: "700" },
    summaryCard: {
      backgroundColor: colors.primarySoft,
      borderRadius: radius.lg,
      padding: 15,
      marginBottom: 12,
    },
    summaryHead: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "baseline",
      gap: 8,
    },
    summaryTitle: { fontSize: 15, fontWeight: "800", color: colors.text },
    summaryHeight: { fontSize: 11, color: colors.sub },
    summaryRange: {
      fontSize: 18,
      fontWeight: "800",
      color: colors.text,
      marginTop: 6,
    },
    summaryMuted: { fontSize: 10, color: colors.faint, marginTop: 5 },
    compareText: { fontSize: 10, color: colors.sub, marginTop: 6 },
    editManual: {
      fontSize: 10,
      fontWeight: "700",
      color: colors.text,
      marginTop: 8,
    },
    styleList: { gap: 9, marginBottom: 12 },
    styleCard: {
      backgroundColor: colors.card,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 13,
    },
    styleCardActive: { borderColor: colors.text, borderWidth: 1.5 },
    styleHead: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    styleNameRow: { flexDirection: "row", alignItems: "center", gap: 7 },
    styleName: { fontSize: 13, fontWeight: "800", color: colors.text },
    fitBadge: {
      backgroundColor: colors.primary,
      borderRadius: radius.full,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    fitBadgeText: { fontSize: 8, fontWeight: "700", color: "#fff" },
    styleRange: { fontSize: 18, fontWeight: "800", color: colors.text },
    styleUnit: { fontSize: 10, fontWeight: "500", color: colors.sub },
    styleNote: { fontSize: 10, color: colors.sub, marginTop: 5 },
    rangeBar: {
      height: 4,
      backgroundColor: colors.chip,
      borderRadius: 2,
      overflow: "hidden",
      marginTop: 9,
    },
    rangeFill: { height: 4, backgroundColor: colors.primary, borderRadius: 2 },
    cardTitle: { fontSize: 14, fontWeight: "800", color: colors.text },
    measureText: {
      fontSize: 11,
      lineHeight: 18,
      color: colors.sub,
      marginTop: 7,
    },
    itemLine: { fontSize: 11, color: colors.text, marginTop: 7 },
    footer: {
      fontSize: 9.5,
      lineHeight: 15,
      color: colors.faint,
      textAlign: "center",
      marginTop: 4,
    },
  })
);
