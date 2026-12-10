import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, Stack, useFocusEffect } from "expo-router";
import { Brush, ChevronLeft } from "lucide-react-native";
import { http } from "../api";
import { COLOR_FAMILIES } from "../color";
import { MAKEUP_PARTS, MakeupPart, MakeupPartEntry, fullUrl } from "../types";
import { useResponsive } from "../responsive";
import { colors, radius, themedStyles, useThemeRefresh } from "../theme";

function CropThumb({
  entry,
  width,
  height,
}: {
  entry: MakeupPartEntry;
  width: number;
  height: number;
}) {
  const crop = entry.crop;
  const imageW = width / Math.max(crop.w, 0.02);
  const imageH = height / Math.max(crop.h, 0.02);
  return (
    <View
      style={{
        width,
        height,
        borderRadius: radius.md,
        overflow: "hidden",
        backgroundColor: colors.chip,
      }}
    >
      {entry.photo_url ? (
        <Image
          source={{ uri: fullUrl(entry.photo_url) }}
          style={{
            position: "absolute",
            width: imageW,
            height: imageH,
            left: -crop.x * imageW,
            top: -crop.y * imageH,
          }}
          resizeMode="cover"
        />
      ) : null}
    </View>
  );
}

export default function MakeupPartWallScreen() {
  useThemeRefresh();
  const { isDesktop } = useResponsive();
  const [part, setPart] = useState<MakeupPart>("eye");
  const [family, setFamily] = useState("");
  const [rows, setRows] = useState<MakeupPartEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const query = new URLSearchParams({ part });
      if (family) query.set("color_family", family);
      setRows(
        await http.get<MakeupPartEntry[]>(
          `/api/explore/makeup-parts?${query.toString()}`
        )
      );
    } catch (e: any) {
      setError(e?.message || "載入部位牆失敗");
    } finally {
      setLoading(false);
    }
  }, [part, family]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const columns = isDesktop ? 4 : 2;
  const gap = 10;
  const cardW = useMemo(() => {
    const width = isDesktop ? 960 : 360;
    return (width - gap * (columns - 1)) / columns;
  }, [columns, isDesktop]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        isDesktop && styles.contentDesktop,
      ]}
    >
      <Stack.Screen options={{ headerShown: !isDesktop, title: "部位牆" }} />
      {isDesktop ? (
        <Pressable
          style={styles.backBtn}
          onPress={() => router.back()}
          accessibilityLabel="返回"
        >
          <ChevronLeft size={16} color={colors.sub} strokeWidth={2.2} />
          <Text style={styles.backText}>返回</Text>
        </Pressable>
      ) : null}
      <Text style={styles.title}>部位牆</Text>
      <Text style={styles.sub}>
        從框選過的妝容照，依部位與色系找回喜歡的妝感。
      </Text>

      <View style={styles.tabs}>
        {MAKEUP_PARTS.map((item) => {
          const active = part === item.key;
          return (
            <Pressable
              key={item.key}
              style={[styles.tab, active && styles.tabActive]}
              onPress={() => setPart(item.key)}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.colors}
      >
        <Pressable
          style={[styles.colorChip, !family && styles.colorChipActive]}
          onPress={() => setFamily("")}
        >
          <Text
            style={[styles.colorText, !family && styles.colorTextActive]}
          >
            全部色系
          </Text>
        </Pressable>
        {COLOR_FAMILIES.map((swatch) => {
          const active = family === swatch.key;
          return (
            <Pressable
              key={swatch.key}
              style={[styles.colorChip, active && styles.colorChipActive]}
              onPress={() => setFamily(active ? "" : swatch.key)}
            >
              <View
                style={[styles.colorDot, { backgroundColor: swatch.hex }]}
              />
              <Text
                style={[styles.colorText, active && styles.colorTextActive]}
              >
                {swatch.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.sub} />
      ) : rows.length === 0 ? (
        <View style={styles.empty}>
          <Brush size={36} color={colors.faint} strokeWidth={1.5} />
          <Text style={styles.emptyTitle}>這個部位還沒有框選紀錄</Text>
          <Text style={styles.emptyText}>
            記錄今天時上傳妝容照，按「框選部位」就能建立。
          </Text>
        </View>
      ) : (
        <View style={[styles.grid, { gap }]}>
          {rows.map((entry) => (
            <Pressable
              key={`${entry.outfit_id}-${entry.part}`}
              style={{ width: cardW }}
              onPress={() => router.push(`/outfit/${entry.outfit_id}`)}
            >
              <CropThumb
                entry={entry}
                width={cardW}
                height={(cardW * 4) / 3}
              />
              <Text style={styles.date}>
                {Number(entry.date.slice(5, 7))}/
                {Number(entry.date.slice(8, 10))}
              </Text>
              <Text style={styles.meta} numberOfLines={1}>
                {entry.products
                  .map((item) => item.name || "未命名")
                  .join("・") || "沒有產品"}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = themedStyles((themeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: themeColors.bg },
    content: { padding: 18, paddingBottom: 48 },
    contentDesktop: {
      width: "100%",
      maxWidth: 1120,
      alignSelf: "center",
      padding: 32,
      paddingBottom: 60,
    },
    backBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 2,
      alignSelf: "flex-start",
      paddingVertical: 4,
      marginBottom: 6,
    },
    backText: { fontSize: 11, fontWeight: "700", color: themeColors.sub },
    title: { fontSize: 24, fontWeight: "900", color: themeColors.text },
    sub: {
      fontSize: 11,
      lineHeight: 17,
      color: themeColors.sub,
      marginTop: 5,
      marginBottom: 16,
    },
    tabs: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
      marginBottom: 10,
    },
    tab: {
      height: 32,
      paddingHorizontal: 14,
      borderRadius: radius.full,
      backgroundColor: themeColors.chip,
      alignItems: "center",
      justifyContent: "center",
    },
    tabActive: { backgroundColor: themeColors.primary },
    tabText: { fontSize: 11, fontWeight: "700", color: themeColors.sub },
    tabTextActive: { color: "#fff", fontWeight: "800" },
    colors: { gap: 6, paddingBottom: 14 },
    colorChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      height: 30,
      paddingHorizontal: 10,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: themeColors.border,
      backgroundColor: themeColors.card,
    },
    colorChipActive: { backgroundColor: themeColors.chip },
    colorDot: {
      width: 12,
      height: 12,
      borderRadius: 6,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: "rgba(0,0,0,0.15)",
    },
    colorText: { fontSize: 10, fontWeight: "600", color: themeColors.sub },
    colorTextActive: { color: themeColors.text, fontWeight: "800" },
    error: { fontSize: 11, color: themeColors.danger, marginBottom: 10 },
    grid: { flexDirection: "row", flexWrap: "wrap" },
    date: {
      fontSize: 10,
      fontWeight: "700",
      color: themeColors.sub,
      marginTop: 5,
    },
    meta: { fontSize: 9.5, color: themeColors.faint, marginTop: 2 },
    empty: {
      alignItems: "center",
      paddingVertical: 70,
      gap: 8,
    },
    emptyTitle: { fontSize: 14, fontWeight: "900", color: themeColors.text },
    emptyText: {
      fontSize: 10.5,
      color: themeColors.sub,
      textAlign: "center",
    },
  })
);
