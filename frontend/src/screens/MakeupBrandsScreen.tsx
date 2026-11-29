import React, { useCallback, useMemo, useState } from "react";
import {ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { http } from "../api";
import { Item } from "../types";
import { colors, radius, shadow, type , themedStyles, useThemeRefresh} from "../theme";

type BrandGroup = {
  key: string;
  label: string;
  count: number;
  items: Item[];
};

export default function MakeupBrandsScreen() {
  useThemeRefresh();
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setError("");
      const all = await http.get<Item[]>("/api/items");
      setItems(
        all.filter(
          (item) =>
            (item.item_type === "makeup" || item.item_type === "skincare") &&
            item.brand.trim()
        )
      );
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const groups = useMemo(() => {
    const map = new Map<string, BrandGroup>();
    items.forEach((item) => {
      const label = item.brand.trim();
      const key = label.toLowerCase();
      const group = map.get(key);
      if (group) {
        group.count += 1;
        group.items.push(item);
      } else {
        map.set(key, { key, label, count: 1, items: [item] });
      }
    });
    return Array.from(map.values()).sort(
      (a, b) => b.count - a.count || a.label.localeCompare(b.label)
    );
  }, [items]);

  const noBrandCount = useMemo(
    () =>
      items.filter(
        (item) => !item.brand.trim() && item.item_type === "makeup"
      ).length,
    [items]
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingBottom: 40 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            load();
          }}
          tintColor={colors.sub}
        />
      }
    >
      <View style={styles.header}>
        <Text style={styles.title}>品牌偏好</Text>
        <Text style={styles.sub}>
          依化妝品與保養品件數統計，同一品牌不分大小寫
        </Text>
      </View>

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity onPress={() => void load()}>
            <Text style={styles.retry}>重試</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.text} />
      ) : groups.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyEmoji}>🏷️</Text>
          <Text style={styles.emptyTitle}>還沒有品牌資料</Text>
          <Text style={styles.emptySub}>
            在化妝品或保養品填上品牌，這裡就會自動統計。
            {noBrandCount > 0 ? ` 目前有 ${noBrandCount} 項沒填品牌。` : ""}
          </Text>
          <TouchableOpacity
            style={styles.emptyBtn}
            onPress={() => router.push("/makeup/products")}
            activeOpacity={0.85}
          >
            <Text style={styles.emptyBtnText}>去看我的化妝品</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.list}>
          {groups.map((group, index) => {
            const makeup = group.items.filter(
              (item) => item.item_type === "makeup"
            ).length;
            const skincare = group.count - makeup;
            return (
              <TouchableOpacity
                key={group.key}
                style={styles.card}
                onPress={() =>
                  router.push(
                    `/makeup/products?brand=${encodeURIComponent(group.label)}`
                  )
                }
                activeOpacity={0.85}
              >
                <View style={styles.rank}>
                  <Text style={styles.rankText}>{index + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.brand} numberOfLines={1}>
                    {group.label}
                  </Text>
                  <Text style={styles.meta}>
                    {group.count} 項
                    {makeup ? ` · 化妝品 ${makeup}` : ""}
                    {skincare ? ` · 保養 ${skincare}` : ""}
                  </Text>
                  <View style={styles.chips}>
                    {group.items.slice(0, 4).map((item) => (
                      <View key={item.id} style={styles.chip}>
                        <Text style={styles.chipText} numberOfLines={1}>
                          {item.name || "未命名"}
                          {item.shade ? ` · ${item.shade}` : ""}
                        </Text>
                      </View>
                    ))}
                    {group.items.length > 4 ? (
                      <Text style={styles.more}>
                        +{group.items.length - 4}
                      </Text>
                    ) : null}
                  </View>
                </View>
                <Text style={styles.arrow}>›</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = themedStyles((colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 12 },
  title: { ...type.title, color: colors.text },
  sub: { fontSize: 11, color: colors.sub, marginTop: 5, lineHeight: 17 },
  list: { paddingHorizontal: 18, gap: 10 },
  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 13,
    ...shadow.soft,
  },
  rank: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  rankText: { color: "#fff", fontSize: 12, fontWeight: "800" },
  brand: { fontSize: 15, fontWeight: "800", color: colors.text },
  meta: { fontSize: 11, color: colors.sub, marginTop: 3 },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
    marginTop: 7,
    alignItems: "center",
  },
  chip: {
    backgroundColor: colors.chip,
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
    maxWidth: 150,
  },
  chipText: { fontSize: 9.5, color: colors.text, fontWeight: "600" },
  more: { fontSize: 9.5, color: colors.sub, fontWeight: "700" },
  arrow: { fontSize: 20, color: colors.faint, alignSelf: "center" },
  empty: { alignItems: "center", paddingVertical: 56, paddingHorizontal: 30 },
  emptyEmoji: { fontSize: 40 },
  emptyTitle: { ...type.heading, color: colors.text, marginTop: 10 },
  emptySub: {
    fontSize: 12,
    color: colors.sub,
    textAlign: "center",
    lineHeight: 19,
    marginTop: 6,
  },
  emptyBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    paddingHorizontal: 18,
    paddingVertical: 11,
    marginTop: 14,
  },
  emptyBtnText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  errorBox: {
    marginHorizontal: 18,
    marginTop: 8,
    padding: 14,
    backgroundColor: "#fdeeee",
    borderRadius: radius.md,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  errorText: { color: colors.danger, flex: 1, fontSize: 13 },
  retry: { color: colors.text, fontWeight: "700", fontSize: 13 },
}));
