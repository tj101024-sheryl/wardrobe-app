import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { ChevronLeft, Settings, X } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  InsightCategory,
  MONTH_OPTIONS,
  PERIOD_CATEGORIES,
  QUARTER_OPTIONS,
  SEASON_OPTIONS,
  currentSelection,
  loadInsights,
  periodFor,
} from "../insights";
import { InsightsData, InsightCount, InsightItem } from "../types";
import { shortDate } from "../date";
import { ItemThumb } from "../components/ItemThumb";
import { SummaryCard } from "../components/insights/SummaryCard";
import { UnwornShelf } from "../components/insights/UnwornShelf";
import {
  DistributionCard,
  DistributionTab,
} from "../components/insights/DistributionCard";
import { MonthlyTrendCard } from "../components/insights/MonthlyTrendCard";
import { useResponsive } from "../responsive";
import { colors, radius, themedStyles, useThemeRefresh } from "../theme";

function Section({
  title,
  sub,
  children,
}: {
  title: string;
  sub?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {sub ? <Text style={styles.sectionSub}>{sub}</Text> : null}
      </View>
      {children}
    </View>
  );
}

function Bars({
  rows,
  empty = "這個期間還沒有資料",
  limit = 6,
}: {
  rows: InsightCount[];
  empty?: string;
  limit?: number;
}) {
  const visible = rows.slice(0, limit);
  const max = Math.max(1, ...visible.map((row) => row.count));
  if (visible.length === 0) {
    return <Text style={styles.emptyLine}>{empty}</Text>;
  }
  return (
    <View style={styles.bars}>
      {visible.map((row) => (
        <View key={row.key} style={styles.barRow}>
          <View style={styles.barLabelRow}>
            <View style={styles.barLabelLeft}>
              {row.hex ? (
                <View
                  style={[styles.colorDot, { backgroundColor: row.hex }]}
                />
              ) : null}
              <Text style={styles.barLabel} numberOfLines={1}>
                {row.label}
              </Text>
            </View>
            <Text style={styles.barCount}>{row.count}</Text>
          </View>
          <View style={styles.barTrack}>
            <View
              style={[
                styles.barFill,
                {
                  width: `${Math.max(6, (row.count / max) * 100)}%`,
                  backgroundColor: row.hex || colors.primary,
                },
              ]}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

function TopItemRow({
  row,
  size = 46,
  showCount = true,
  onPress,
}: {
  row: InsightItem;
  size?: number;
  showCount?: boolean;
  onPress?: () => void;
}) {
  const handlePress = onPress ?? (() => router.push(`/item/${row.item.id}`));
  return (
    <TouchableOpacity
      style={styles.itemRow}
      onPress={handlePress}
      activeOpacity={0.8}
    >
      <ItemThumb item={row.item} size={size} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.itemName} numberOfLines={1}>
          {row.item.name || "未命名單品"}
        </Text>
        <Text style={styles.itemMeta} numberOfLines={1}>
          {row.item.brand || "未填品牌"}
          {row.item.category ? " · " : ""}
          {row.item.category}
        </Text>
      </View>
      {showCount ? <Text style={styles.itemCount}>×{row.count}</Text> : null}
    </TouchableOpacity>
  );
}

function Highlight({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <View style={styles.highlight}>
      <Text style={styles.highlightLabel}>{label}</Text>
      <Text
        style={[styles.highlightValue, tone ? { color: tone } : null]}
        numberOfLines={2}
      >
        {value}
      </Text>
    </View>
  );
}

export default function InsightsScreen() {
  useThemeRefresh();
  const insets = useSafeAreaInsets();
  const { isDesktop } = useResponsive();
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [category, setCategory] = useState<InsightCategory>("year");
  const [selection, setSelection] = useState(() => currentSelection());
  const [data, setData] = useState<InsightsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [unwornOpen, setUnwornOpen] = useState(false);

  const period = periodFor(year, category, selection);
  const periodKey = `${period.from}|${period.to}`;
  const lastPeriodRef = useRef(periodKey);
  const firstLoadRef = useRef(true);

  const load = useCallback(async (showSpinner: boolean) => {
    if (showSpinner) {
      setLoading(true);
    }
    setError("");
    try {
      const result = await loadInsights(period.from, period.to);
      setData(result);
    } catch (e: any) {
      setError(e?.message || "統計載入失敗");
    } finally {
      setLoading(false);
    }
  }, [period.from, period.to]);

  // 首次載入或切換期間才顯示轉圈圈；從單品詳情返回時只做背景更新。
  useFocusEffect(
    useCallback(() => {
      const changedPeriod = lastPeriodRef.current !== periodKey;
      lastPeriodRef.current = periodKey;
      const showSpinner = firstLoadRef.current || changedPeriod;
      firstLoadRef.current = false;
      void load(showSpinner);
    }, [load, periodKey])
  );

  const goBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/(tabs)/profile");
    }
  }, []);

  function switchCategory(next: InsightCategory) {
    if (next === "season") {
      const month = new Date().getMonth();
      if ((month === 0 || month === 1) && year === currentYear) {
        setYear(currentYear - 1);
      }
    }
    setCategory(next);
  }

  useEffect(() => {
    if (!unwornOpen || Platform.OS === "web") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setUnwornOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [unwornOpen]);

  const overview = data?.overview;
  const empty =
    !overview ||
    (overview.recorded_days === 0 &&
      overview.items_added === 0 &&
      overview.wear_events === 0);

  const distributions: Record<DistributionTab, InsightCount[]> = {
    color: data?.added.by_color ?? [],
    category: data?.added.by_group ?? [],
    style: data?.added.by_style ?? [],
    brand: data?.added.by_brand ?? [],
  };
  const typeSummary = (data?.added.by_type ?? [])
    .map((row) => `${row.label} ${row.count}`)
    .join(" · ");

  return (
    <View style={styles.screen}>
      <View style={[styles.headerBar, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={goBack}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="返回"
        >
          <ChevronLeft size={18} color={colors.text} strokeWidth={2.2} />
          <Text style={styles.backText}>返回</Text>
        </TouchableOpacity>
        {!isDesktop ? (
          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={() => router.push("/settings")}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="設定"
          >
            <Settings size={19} color={colors.sub} strokeWidth={2} />
          </TouchableOpacity>
        ) : null}
      </View>

      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, isDesktop && styles.contentDesktop]}
      >
        <View style={styles.heroHead}>
        <View>
          <Text style={styles.title}>回顧與統計</Text>
          <Text style={styles.subtitle}>
            看看這段時間買了什麼、穿了什麼，以及你最常用的顏色與品牌。
          </Text>
        </View>
      </View>

      <View style={[styles.filterCard, isDesktop && styles.filterCardDesktop]}>
        <View style={styles.categoryTabs}>
          {PERIOD_CATEGORIES.map((item) => {
            const active = item.key === category;
            return (
              <TouchableOpacity
                key={item.key}
                style={[
                  styles.categoryTab,
                  active && styles.categoryTabActive,
                ]}
                onPress={() => switchCategory(item.key)}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={item.label}
              >
                <Text
                  style={[
                    styles.categoryText,
                    active && styles.categoryTextActive,
                  ]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.filterMetaRow}>
          <View style={styles.yearControl}>
            <TouchableOpacity
              style={styles.yearStep}
              onPress={() => setYear((value) => value - 1)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="上一年"
            >
              <Text style={styles.yearArrow}>‹</Text>
            </TouchableOpacity>
            <Text style={styles.yearText}>{year}</Text>
            <TouchableOpacity
              style={[
                styles.yearStep,
                year >= currentYear && styles.yearStepDisabled,
              ]}
              onPress={() =>
                setYear((value) => Math.min(currentYear, value + 1))
              }
              disabled={year >= currentYear}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="下一年"
              accessibilityState={{ disabled: year >= currentYear }}
            >
              <Text style={styles.yearArrow}>›</Text>
            </TouchableOpacity>
          </View>
        </View>

        {category === "quarter" ? (
          <View style={styles.optionRow}>
            {QUARTER_OPTIONS.map((quarter) => {
              const active = selection.quarter === quarter;
              return (
                <TouchableOpacity
                  key={quarter}
                  style={[styles.optionChip, active && styles.optionChipActive]}
                  onPress={() =>
                    setSelection((current) => ({ ...current, quarter }))
                  }
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Q${quarter}`}
                >
                  <Text
                    style={[
                      styles.optionText,
                      active && styles.optionTextActive,
                    ]}
                  >
                    Q{quarter}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : category === "season" ? (
          <View style={styles.optionRow}>
            {SEASON_OPTIONS.map((season) => {
              const active = selection.season === season.key;
              return (
                <TouchableOpacity
                  key={season.key}
                  style={[styles.optionChip, active && styles.optionChipActive]}
                  onPress={() =>
                    setSelection((current) => ({
                      ...current,
                      season: season.key,
                    }))
                  }
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={season.label}
                >
                  <Text
                    style={[
                      styles.optionText,
                      active && styles.optionTextActive,
                    ]}
                  >
                    {season.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : category === "month" ? (
          <View style={styles.monthGrid}>
            {MONTH_OPTIONS.map((month) => {
              const active = selection.month === month;
              return (
                <TouchableOpacity
                  key={month}
                  style={[styles.monthChip, active && styles.monthChipActive]}
                  onPress={() =>
                    setSelection((current) => ({ ...current, month }))
                  }
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${month} 月`}
                >
                  <Text
                    style={[
                      styles.monthText,
                      active && styles.monthTextActive,
                    ]}
                  >
                    {month} 月
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : (
          <Text style={styles.filterHint}>整年統計</Text>
        )}
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.text} />
      ) : error ? (
        <View style={styles.errorCard}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity
            onPress={() => {
              void load(true);
            }}
            activeOpacity={0.8}
          >
            <Text style={styles.retry}>重試</Text>
          </TouchableOpacity>
        </View>
      ) : data && overview ? (
        <>
          {isDesktop ? (
            <>
              <View style={styles.dHeaderRow}>
                <View>
                  <Text style={styles.dPeriod}>{data.period.label}</Text>
                  <Text style={styles.dRange}>
                    {shortDate(data.period.start)} –{" "}
                    {shortDate(data.period.end)}
                  </Text>
                </View>
              </View>
              <View style={styles.dStatRow}>
                <View style={[styles.dStatCard, styles.dStatDark]}>
                  <Text style={[styles.dStatNum, styles.dStatNumDark]}>
                    {overview.items_added}
                  </Text>
                  <Text style={[styles.dStatLabel, styles.dStatLabelDark]}>
                    件新增單品
                  </Text>
                  <Text style={styles.dStatTypes} numberOfLines={2}>
                    {typeSummary || "這個期間還沒有新增"}
                  </Text>
                </View>
                <View style={styles.dStatCard}>
                  <Text style={styles.dStatNum}>{overview.items_worn}</Text>
                  <Text style={styles.dStatLabel}>穿過單品</Text>
                </View>
                <View style={styles.dStatCard}>
                  <Text style={styles.dStatNum}>{overview.wear_events}</Text>
                  <Text style={styles.dStatLabel}>穿著次數</Text>
                </View>
                <View style={styles.dStatCard}>
                  <Text style={styles.dStatNum}>{overview.recorded_days}</Text>
                  <Text style={styles.dStatLabel}>紀錄天數</Text>
                </View>
              </View>
            </>
          ) : (
            <SummaryCard
              label={data.period.label}
              range={`${shortDate(data.period.start)} – ${shortDate(
                data.period.end
              )}`}
              addedCount={overview.items_added}
              wornItemCount={overview.items_worn}
              wearCount={overview.wear_events}
              recordDays={overview.recorded_days}
            />
          )}

          {empty ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>
                {data.period.label} 還沒有紀錄
              </Text>
              <Text style={styles.emptyText}>
                記錄穿搭或新增單品後，這裡就會出現你的回顧。
              </Text>
            </View>
          ) : (
            <>
              {isDesktop ? (
                <>
                  <View style={styles.card}>
                    <View style={styles.sectionHead}>
                      <Text style={styles.sectionTitle}>
                        買了但還沒穿 ·{" "}
                        {data.never_worn_total || data.never_worn.length} 件
                      </Text>
                      <TouchableOpacity
                        onPress={() => setUnwornOpen(true)}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.dSeeAll}>查看全部 ›</Text>
                      </TouchableOpacity>
                    </View>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.dUnwornRow}
                    >
                      {data.never_worn.slice(0, 8).map((item) => (
                        <TouchableOpacity
                          key={item.id}
                          style={styles.dUnwornItem}
                          onPress={() => router.push(`/item/${item.id}`)}
                          activeOpacity={0.85}
                        >
                          <ItemThumb item={item} size={92} />
                          <Text style={styles.dUnwornName} numberOfLines={1}>
                            {item.name || "未命名衣物"}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>

                  <View style={styles.dTwoCols}>
                    <View style={[styles.card, styles.dHalf]}>
                      <View style={styles.sectionHead}>
                        <Text style={styles.sectionTitle}>常用顏色</Text>
                        <Text style={styles.sectionSub}>新增單品</Text>
                      </View>
                      <Bars
                        rows={data.added.by_color}
                        empty="這段期間還沒有顏色資料"
                        limit={3}
                      />
                    </View>
                    <View style={[styles.card, styles.dHalf]}>
                      <View style={styles.sectionHead}>
                        <Text style={styles.sectionTitle}>品牌件數</Text>
                        <Text style={styles.sectionSub}>新增單品</Text>
                      </View>
                      <Bars
                        rows={data.added.by_brand}
                        empty="這段期間還沒有品牌資料"
                        limit={3}
                      />
                      {(data.unfilled_brand_count ?? 0) > 0 ? (
                        <Text style={styles.dBrandNotice}>
                          未填寫 {data.unfilled_brand_count} 件
                        </Text>
                      ) : null}
                    </View>
                  </View>
                </>
              ) : (
                <UnwornShelf
                  items={data.never_worn}
                  totalCount={data.never_worn_total}
                  onPressItem={(item) => router.push(`/item/${item.id}`)}
                  onSeeAll={() => setUnwornOpen(true)}
                />
              )}

              <View style={styles.card}>
                <View style={styles.sectionHead}>
                  <Text style={styles.sectionTitle}>穿著</Text>
                  <Text style={styles.sectionSub}>以確認穿過的紀錄計算</Text>
                </View>
                {data.top_items.length === 0 ? (
                  <Text style={styles.emptyLine}>
                    這個期間還沒有穿著紀錄，記錄後就能看到最常穿的單品。
                  </Text>
                ) : (
                  data.top_items
                    .slice(0, 3)
                    .map((row) => (
                      <TopItemRow key={row.item.id} row={row} />
                    ))
                )}
                <View style={styles.wearFacts}>
                  <Highlight
                    label="新增最多"
                    value={overview.top_added_group?.label || "尚無"}
                  />
                  <Highlight
                    label="代表色"
                    value={overview.top_color?.label || "尚無"}
                    tone={overview.top_color?.hex || undefined}
                  />
                </View>
                {overview.top_brand ? (
                  <Text style={styles.wearBrand}>
                    最常穿品牌：{overview.top_brand.label}
                  </Text>
                ) : null}
              </View>

              {overview.items_added > 0 ? (
                <DistributionCard
                  distributions={distributions}
                  unfilledBrandCount={data.unfilled_brand_count ?? 0}
                />
              ) : (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyTitle}>
                    這段期間還沒有新增單品
                  </Text>
                  <Text style={styles.emptyText}>
                    新增單品後，就能看到顏色、類別、風格與品牌的分布。
                  </Text>
                </View>
              )}

              <MonthlyTrendCard timeline={data.timeline} />

              {data.makeup.top_products.length > 0 ||
              data.makeup.by_group.length > 0 ? (
                <Section title="妝容與保養" sub="以有記錄的穿搭日期計算">
                  {data.makeup.top_products.length > 0 ? (
                    <View style={styles.makeupList}>
                      {data.makeup.top_products.slice(0, 4).map((row) => (
                        <TopItemRow key={row.item.id} row={row} size={38} />
                      ))}
                    </View>
                  ) : null}
                  {data.makeup.by_group.length > 0 ? (
                    <View style={styles.makeupBlock}>
                      <Text style={styles.miniTitle}>最常用類別</Text>
                      <Bars rows={data.makeup.by_group} limit={5} />
                    </View>
                  ) : null}
                  {data.makeup.by_look.length > 0 ? (
                    <View style={styles.makeupBlock}>
                      <Text style={styles.miniTitle}>妝感</Text>
                      <Bars rows={data.makeup.by_look} limit={3} />
                    </View>
                  ) : null}
                </Section>
              ) : null}
            </>
          )}
        </>
      ) : null}
      </ScrollView>

      {unwornOpen ? (
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setUnwornOpen(false)}
        >
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <View style={styles.modalHead}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.modalTitle}>買了但還沒穿</Text>
                <Text style={styles.modalSub}>
                  {data?.never_worn_total ?? 0} 件
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalClose}
                onPress={() => setUnwornOpen(false)}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="關閉"
              >
                <X size={16} color={colors.sub} strokeWidth={2} />
              </TouchableOpacity>
            </View>
            <ScrollView
              style={styles.modalList}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 4 }}
            >
              {(data?.never_worn ?? []).map((item) => (
                <TopItemRow
                  key={item.id}
                  row={{ item, count: 0 }}
                  size={38}
                  showCount={false}
                  onPress={() => {
                    setUnwornOpen(false);
                    router.push(`/item/${item.id}`);
                  }}
                />
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    screen: { flex: 1, backgroundColor: colors.bg },
    headerBar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingBottom: 8,
    },
    backBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 3,
      height: 44,
      paddingHorizontal: 14,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    backText: { fontSize: 13, fontWeight: "700", color: colors.text },
    headerIconBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      alignItems: "center",
      justifyContent: "center",
    },
    content: { padding: 16, paddingTop: 4, paddingBottom: 48 },
    contentDesktop: {
      width: "100%",
      maxWidth: 1160,
      alignSelf: "center",
      paddingHorizontal: 0,
      paddingTop: 20,
    },
    dHeaderRow: {
      flexDirection: "row",
      alignItems: "flex-end",
      justifyContent: "space-between",
      gap: 16,
      marginBottom: 14,
    },
    dPeriod: { fontSize: 14, fontWeight: "800", color: colors.text },
    dRange: { fontSize: 10.5, color: colors.sub, marginTop: 4 },
    dStatRow: { flexDirection: "row", gap: 12, marginBottom: 16 },
    dStatCard: {
      flex: 1,
      minHeight: 132,
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 18,
      justifyContent: "center",
    },
    dStatDark: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    dStatNum: { fontSize: 40, fontWeight: "900", color: colors.text },
    dStatNumDark: { color: "#fff" },
    dStatLabel: { fontSize: 11, color: colors.sub, marginTop: 2 },
    dStatLabelDark: { color: "rgba(255,255,255,0.65)" },
    dStatTypes: {
      fontSize: 9.5,
      color: "rgba(255,255,255,0.55)",
      marginTop: 10,
      lineHeight: 14,
    },
    dTwoCols: { flexDirection: "row", gap: 16 },
    dHalf: { flex: 1, minWidth: 0 },
    dSeeAll: { fontSize: 10.5, fontWeight: "700", color: colors.sub },
    dUnwornRow: { gap: 10, paddingRight: 8 },
    dUnwornItem: { width: 92 },
    dUnwornName: {
      fontSize: 9.5,
      color: colors.sub,
      marginTop: 5,
    },
    dBrandNotice: { fontSize: 9.5, color: colors.sub, marginTop: 8 },
    heroHead: { marginBottom: 10 },
    title: { fontSize: 26, fontWeight: "800", color: colors.text },
    subtitle: {
      fontSize: 11,
      lineHeight: 17,
      color: colors.sub,
      marginTop: 5,
    },
    filterCard: {
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 10,
      marginBottom: 10,
    },
    filterCardDesktop: { padding: 12, marginBottom: 12 },
    categoryTabs: {
      flexDirection: "row",
      backgroundColor: colors.chip,
      borderRadius: radius.full,
      padding: 3,
    },
    categoryTab: {
      flex: 1,
      minHeight: 40,
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 7,
      borderRadius: radius.full,
    },
    categoryTabActive: { backgroundColor: colors.primary },
    categoryText: {
      fontSize: 11,
      color: colors.sub,
      fontWeight: "600",
    },
    categoryTextActive: { color: "#fff", fontWeight: "700" },
    filterMetaRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      marginTop: 10,
    },
    yearControl: { flexDirection: "row", alignItems: "center", gap: 8 },
    yearStep: {
      width: 44,
      height: 44,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.bg,
      alignItems: "center",
      justifyContent: "center",
    },
    yearStepDisabled: { opacity: 0.3 },
    yearArrow: { fontSize: 16, color: colors.text, lineHeight: 18 },
    yearText: { fontSize: 15, fontWeight: "800", color: colors.text },
    optionRow: { flexDirection: "row", gap: 6, marginTop: 10 },
    optionChip: {
      flex: 1,
      minHeight: 40,
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 8,
      borderRadius: radius.full,
      backgroundColor: colors.chip,
    },
    optionChipActive: { backgroundColor: colors.primary },
    optionText: { fontSize: 11, color: colors.sub, fontWeight: "600" },
    optionTextActive: { color: "#fff", fontWeight: "700" },
    monthGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
      marginTop: 10,
    },
    monthChip: {
      width: "23%",
      minHeight: 40,
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 8,
      borderRadius: radius.sm,
      backgroundColor: colors.chip,
    },
    monthChipActive: { backgroundColor: colors.primary },
    monthText: { fontSize: 10.5, color: colors.sub, fontWeight: "600" },
    monthTextActive: { color: "#fff", fontWeight: "700" },
    filterHint: { fontSize: 9.5, color: colors.faint, marginTop: 8 },
    summaryCard: {
      backgroundColor: colors.primarySoft,
      borderRadius: radius.lg,
      padding: 16,
      marginBottom: 12,
    },
    summaryTop: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
      gap: 10,
    },
    periodLabel: { fontSize: 20, fontWeight: "800", color: colors.text },
    periodRange: { fontSize: 10, color: colors.sub, marginTop: 4 },
    utilization: { fontSize: 24, fontWeight: "800", color: colors.text },
    utilizationSub: { fontSize: 9, fontWeight: "500", color: colors.sub },
    statGrid: {
      flexDirection: "row",
      gap: 8,
      marginTop: 14,
    },
    statBox: {
      flex: 1,
      backgroundColor: colors.card,
      borderRadius: radius.sm,
      paddingVertical: 9,
      alignItems: "center",
    },
    statNum: { fontSize: 16, fontWeight: "800", color: colors.text },
    statLabel: { fontSize: 8.5, color: colors.faint, marginTop: 3 },
    highlightGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginBottom: 12,
    },
    highlight: {
      width: "48%",
      backgroundColor: colors.card,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 11,
    },
    highlightLabel: { fontSize: 9, color: colors.faint, fontWeight: "600" },
    highlightValue: {
      fontSize: 13,
      fontWeight: "800",
      color: colors.text,
      marginTop: 5,
      lineHeight: 17,
    },
    wearFacts: { flexDirection: "row", gap: 8, marginTop: 12 },
    wearBrand: { fontSize: 10.5, color: colors.sub, marginTop: 10 },
    card: {
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      marginBottom: 12,
    },
    sectionHead: {
      flexDirection: "row",
      alignItems: "baseline",
      justifyContent: "space-between",
      gap: 8,
      marginBottom: 10,
    },
    sectionTitle: { fontSize: 14, fontWeight: "800", color: colors.text },
    sectionSub: { fontSize: 9.5, color: colors.faint },
    brandNotice: {
      backgroundColor: colors.accentSoft,
      borderRadius: radius.sm,
      paddingHorizontal: 10,
      paddingVertical: 8,
      marginBottom: 10,
    },
    brandNoticeText: { fontSize: 10, lineHeight: 15, color: colors.sub },
    emptyLine: { fontSize: 10.5, color: colors.faint, paddingVertical: 4 },
    bars: { gap: 8 },
    barRow: { gap: 4 },
    barLabelRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 8,
    },
    barLabelLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      flex: 1,
      minWidth: 0,
    },
    colorDot: {
      width: 9,
      height: 9,
      borderRadius: 5,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: "rgba(0,0,0,0.12)",
    },
    barLabel: { fontSize: 10.5, color: colors.text, flexShrink: 1 },
    barCount: { fontSize: 10, color: colors.sub, fontWeight: "700" },
    barTrack: {
      height: 5,
      borderRadius: 3,
      backgroundColor: colors.chip,
      overflow: "hidden",
    },
    barFill: { height: 5, borderRadius: 3 },
    palette: {
      height: 14,
      borderRadius: 7,
      overflow: "hidden",
      flexDirection: "row",
      backgroundColor: colors.chip,
    },
    colorLabels: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 9,
      marginTop: 9,
    },
    colorLabelItem: { flexDirection: "row", alignItems: "center", gap: 4 },
    colorLabelText: { fontSize: 9.5, color: colors.sub },
    colorLabelCount: { fontSize: 9.5, color: colors.faint },
    itemRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 9,
      paddingVertical: 6,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    itemName: { fontSize: 11, fontWeight: "700", color: colors.text },
    itemMeta: { fontSize: 9, color: colors.faint, marginTop: 2 },
    itemCount: { fontSize: 12, fontWeight: "800", color: colors.text },
    twoColumns: { flexDirection: "row", gap: 12 },
    miniTitle: {
      fontSize: 10,
      fontWeight: "700",
      color: colors.sub,
      marginBottom: 7,
    },
    makeupList: { marginBottom: 2 },
    makeupBlock: {
      marginTop: 10,
      paddingTop: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    timeline: { gap: 7 },
    timelineRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    timelineLabel: { width: 34, fontSize: 9, color: colors.sub },
    timelineBars: {
      flex: 1,
      height: 9,
      justifyContent: "center",
      gap: 2,
    },
    timelineBar: { height: 3, borderRadius: 2 },
    timelineAdded: { backgroundColor: colors.accent },
    timelineWorn: { backgroundColor: colors.primary },
    timelineCount: { width: 62, fontSize: 8.5, color: colors.faint, textAlign: "right" },
    errorCard: {
      backgroundColor: colors.card,
      borderRadius: radius.md,
      padding: 14,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    errorText: { flex: 1, fontSize: 11, color: colors.danger },
    retry: { fontSize: 11, fontWeight: "700", color: colors.text },
    emptyCard: {
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      padding: 22,
      alignItems: "center",
      marginTop: 8,
    },
    emptyTitle: { fontSize: 14, fontWeight: "800", color: colors.text },
    emptyText: {
      fontSize: 10,
      color: colors.sub,
      marginTop: 6,
      textAlign: "center",
      lineHeight: 16,
    },
    modalBackdrop: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      zIndex: 50,
      backgroundColor: colors.overlay,
      alignItems: "center",
      justifyContent: "center",
      padding: 24,
    },
    modalCard: {
      width: "100%",
      maxWidth: 360,
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      padding: 16,
    },
    modalHead: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 10,
      marginBottom: 10,
    },
    modalTitle: { fontSize: 16, fontWeight: "900", color: colors.text },
    modalSub: { fontSize: 10, color: colors.sub, marginTop: 3 },
    modalClose: {
      width: 36,
      height: 36,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    modalList: { maxHeight: 460 },
  })
);
