import React, { useCallback, useMemo, useState } from "react";
import {ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Pressable,
} from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Plus } from "lucide-react-native";
import { http } from "../api";
import {
  CATEGORY_LABEL,
  Item,
  categoryIcon,
  parseEfficacy,
} from "../types";
import { ItemThumb } from "../components/ItemThumb";
import { openedReminder, reminderLabel } from "../cosmetics";
import { colors, radius, shadow, type , themedStyles, useThemeRefresh} from "../theme";

const TYPES = [
  { key: "all", label: "全部" },
  { key: "makeup", label: "化妝品" },
  { key: "skincare", label: "保養品" },
];

export default function MakeupProductsScreen() {
  useThemeRefresh();
  const params = useLocalSearchParams<{ brand?: string }>();
  const [items, setItems] = useState<Item[]>([]);
  const [typeFilter, setTypeFilter] = useState("all");
  const [brandFilter, setBrandFilter] = useState(params.brand || "");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setError("");
      const all = await http.get<Item[]>("/api/items");
      setItems(
        all.filter(
          (item) => item.item_type === "makeup" || item.item_type === "skincare"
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

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return items.filter((item) => {
      if (typeFilter !== "all" && item.item_type !== typeFilter) return false;
      if (
        brandFilter &&
        item.brand.trim().toLowerCase() !== brandFilter.trim().toLowerCase()
      ) {
        return false;
      }
      if (!term) return true;
      return [item.name, item.brand, item.shade, item.color, item.efficacy]
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [items, typeFilter, brandFilter, query]);



  const favorites = useMemo(
    () =>
      [...items]
        .filter((item) => item.wear_count > 0)
        .sort((a, b) => b.wear_count - a.wear_count)
        .slice(0, 5),
    [items]
  );

  const [nowMs] = useState(() => Date.now());
  const stale = useMemo(() => {
    return [...items]
      .map((item) => {
        const base = item.last_worn_on || item.created_at?.slice(0, 10) || "";
        const time = base ? new Date(`${base}T00:00:00`).getTime() : 0;
        const days = time ? Math.floor((nowMs - time) / 86400000) : 0;
        return { item, days };
      })
      .filter((row) => row.days >= 90)
      .sort((a, b) => b.days - a.days)
      .slice(0, 5);
  }, [items, nowMs]);

  const brandCounts = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((item) => {
      const key = item.brand.trim();
      if (!key) return;
      map.set(key, (map.get(key) ?? 0) + 1);
    });
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [items]);

  const needAttention = useMemo(
    () =>
      items
        .map((item) => ({ item, reminder: openedReminder(item, nowMs) }))
        .filter(
          (row) =>
            row.reminder &&
            (row.reminder.status === "overdue" ||
              row.reminder.status === "soon")
        )
        .sort((a, b) => (a.reminder?.daysLeft ?? 0) - (b.reminder?.daysLeft ?? 0))
        .slice(0, 5),
    [items, nowMs]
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
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>我的化妝品</Text>
          <Text style={styles.sub}>化妝品與保養品</Text>
        </View>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => router.push("/upload?type=makeup")}
          activeOpacity={0.85}
        >
          <Plus size={18} color="#fff" strokeWidth={2.4} />
        </TouchableOpacity>
      </View>

      <View style={styles.summaryRow}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>愛用榜</Text>
          {favorites.length === 0 ? (
            <Text style={styles.summaryEmpty}>還沒有使用紀錄</Text>
          ) : (
            favorites.map((item) => (
              <Pressable
                key={item.id}
                style={styles.summaryLine}
                onPress={() => router.push(`/item/${item.id}`)}
              >
                <Text style={styles.summaryName} numberOfLines={1}>
                  {item.name || "未命名"}
                </Text>
                <Text style={styles.summaryMeta}>{item.wear_count} 次</Text>
              </Pressable>
            ))
          )}
        </View>

        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>很久沒碰</Text>
          {stale.length === 0 ? (
            <Text style={styles.summaryEmpty}>目前沒有</Text>
          ) : (
            stale.map(({ item, days }) => (
              <Pressable
                key={item.id}
                style={styles.summaryLine}
                onPress={() => router.push(`/item/${item.id}`)}
              >
                <Text style={styles.summaryName} numberOfLines={1}>
                  {item.name || "未命名"}
                </Text>
                <Text style={styles.summaryMeta}>{days} 天</Text>
              </Pressable>
            ))
          )}
        </View>

        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>常用品牌</Text>
          {brandCounts.length === 0 ? (
            <Text style={styles.summaryEmpty}>還沒有品牌資料</Text>
          ) : (
            brandCounts.map(([brand, count]) => (
              <View key={brand} style={styles.summaryLine}>
                <Text style={styles.summaryName} numberOfLines={1}>
                  {brand}
                </Text>
                <Text style={styles.summaryMeta}>{count} 項</Text>
              </View>
            ))
          )}
        </View>

        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>需要留意</Text>
          {needAttention.length === 0 ? (
            <Text style={styles.summaryEmpty}>目前沒有</Text>
          ) : (
            needAttention.map(({ item, reminder }) => (
              <Pressable
                key={item.id}
                style={styles.summaryLine}
                onPress={() => router.push(`/item/${item.id}`)}
              >
                <Text style={styles.summaryName} numberOfLines={1}>
                  {item.name || "未命名"}
                </Text>
                <Text style={styles.summaryMeta}>
                  {reminder ? reminderLabel(reminder) : ""}
                </Text>
              </Pressable>
            ))
          )}
        </View>
      </View>

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity onPress={() => void load()}>
            <Text style={styles.retry}>重試</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.tabs}>
        {TYPES.map((row) => {
          const active = typeFilter === row.key;
          return (
            <TouchableOpacity
              key={row.key}
              style={[styles.tab, active && styles.tabActive]}
              onPress={() => setTypeFilter(row.key)}
              activeOpacity={0.8}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {row.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <TextInput
        style={styles.search}
        value={query}
        onChangeText={setQuery}
        placeholder="搜尋名稱、品牌、色號或功效"
        placeholderTextColor={colors.faint}
      />

      {brandFilter ? (
        <TouchableOpacity
          style={styles.brandChip}
          onPress={() => setBrandFilter("")}
          activeOpacity={0.8}
        >
          <Text style={styles.brandChipText}>品牌：{brandFilter} ×</Text>
        </TouchableOpacity>
      ) : null}

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.text} />
      ) : filtered.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyEmoji}>💄</Text>
          <Text style={styles.emptyTitle}>
            {items.length === 0 ? "還沒有化妝品或保養品" : "沒有符合的品項"}
          </Text>
          <Text style={styles.emptySub}>
            {items.length === 0
              ? "新增時把種類選成化妝品或保養品，就會出現在這裡。"
              : "換個關鍵字，或清除品牌篩選再試一次。"}
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {filtered.map((item) => {
            const efficacy = parseEfficacy(item.efficacy);
            const reminder = openedReminder(item, nowMs);
            return (
              <TouchableOpacity
                key={item.id}
                style={styles.row}
                onPress={() => router.push(`/item/${item.id}`)}
                activeOpacity={0.85}
              >
                <ItemThumb item={item} size={54} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {item.name || "未命名品項"}
                  </Text>
                  <Text style={styles.meta} numberOfLines={1}>
                    {item.item_type === "makeup" ? "化妝品" : "保養品"}
                    {item.brand ? ` · ${item.brand}` : ""}
                    {item.shade ? ` · ${item.shade}` : ""}
                  </Text>
                  <Text style={styles.meta2} numberOfLines={1}>
                    {categoryIcon(item.item_type, item.category)}{" "}
                    {CATEGORY_LABEL[item.category] || item.category}
                    {efficacy.length ? ` · ${efficacy.join("、")}` : ""}
                    {item.opened_on ? ` · 開封 ${item.opened_on}` : ""}
                    {reminder ? ` · ${reminderLabel(reminder)}` : ""}
                    {item.expiry ? ` · 到期 ${item.expiry}` : ""}
                  </Text>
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
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 10,
  },
  title: { ...type.title, color: colors.text },
  sub: { fontSize: 11, color: colors.sub, marginTop: 4 },
  summaryRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  summaryCard: {
    flex: 1,
    minWidth: 210,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 7,
  },
  summaryTitle: {
    fontSize: 12,
    fontWeight: "900",
    color: colors.text,
    marginBottom: 2,
  },
  summaryLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  summaryName: { flex: 1, fontSize: 11, color: colors.text },
  summaryMeta: { fontSize: 10, color: colors.sub },
  summaryEmpty: { fontSize: 10.5, color: colors.faint },
  addBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  tabs: {
    flexDirection: "row",
    backgroundColor: colors.chip,
    borderRadius: radius.full,
    padding: 3,
    marginHorizontal: 18,
    marginBottom: 10,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 8,
    borderRadius: radius.full,
  },
  tabActive: { backgroundColor: colors.primary },
  tabText: { fontSize: 12, fontWeight: "700", color: colors.sub },
  tabTextActive: { color: "#fff" },
  search: {
    marginHorizontal: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: colors.text,
  },
  brandChip: {
    alignSelf: "flex-start",
    marginHorizontal: 18,
    marginTop: 8,
    backgroundColor: colors.accentSoft,
    borderRadius: radius.full,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  brandChipText: { fontSize: 11, fontWeight: "700", color: "#6f5a12" },
  list: { paddingHorizontal: 18, paddingTop: 12, gap: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    ...shadow.soft,
  },
  name: { fontSize: 14, fontWeight: "700", color: colors.text },
  meta: { fontSize: 11, color: colors.sub, marginTop: 3 },
  meta2: { fontSize: 10, color: colors.faint, marginTop: 3 },
  arrow: { fontSize: 20, color: colors.faint },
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
