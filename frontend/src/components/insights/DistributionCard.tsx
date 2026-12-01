import React, { useMemo, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { ChevronDown } from "lucide-react-native";
import { InsightCount } from "../../types";
import { radius, colors, themedStyles } from "../../theme";
import { SegmentedTabs } from "./SegmentedTabs";

export type DistributionTab = "color" | "category" | "style" | "brand";

const TABS: { id: DistributionTab; label: string }[] = [
  { id: "color", label: "顏色" },
  { id: "category", label: "類別" },
  { id: "style", label: "風格" },
  { id: "brand", label: "品牌" },
];

const VISIBLE_ROWS = 4;

const SUBTITLES: Record<DistributionTab, string> = {
  color: "以期間內新增的單品統計",
  category: "以衣服與配件統計",
  style: "以有風格標籤的單品統計",
  brand: "以有填品牌的單品統計",
};

export function DistributionCard({
  distributions,
  unfilledBrandCount,
}: {
  distributions: Record<DistributionTab, InsightCount[]>;
  unfilledBrandCount: number;
}) {
  const [tab, setTab] = useState<DistributionTab>("color");
  const [open, setOpen] = useState(false);

  const rows = useMemo(
    () => distributions[tab] ?? [],
    [distributions, tab]
  );
  const { total, max } = useMemo(() => {
    const sum = rows.reduce((acc, row) => acc + row.count, 0);
    const largest = rows.reduce((acc, row) => Math.max(acc, row.count), 0);
    return { total: sum, max: Math.max(1, largest) };
  }, [rows]);

  const visible = open ? rows : rows.slice(0, VISIBLE_ROWS);
  const hidden = Math.max(0, rows.length - VISIBLE_ROWS);

  function switchTab(next: DistributionTab) {
    setTab(next);
    setOpen(false);
  }

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title}>新增分布</Text>
        <Text style={styles.sub}>{SUBTITLES[tab]}</Text>
      </View>

      <SegmentedTabs
        options={TABS}
        value={tab}
        onChange={switchTab}
        accessibilityLabel="新增分布分類"
      />

      {tab === "brand" && unfilledBrandCount > 0 ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            {unfilledBrandCount} 件還沒填品牌，補上後才看得出偏好
          </Text>
        </View>
      ) : null}

      {tab === "color" && rows.length > 0 ? (
        <View style={styles.strip}>
          {rows.map((row) => (
            <View
              key={row.key}
              style={{
                flex: Math.max(1, row.count),
                backgroundColor: row.hex || "#D8D4CC",
              }}
            />
          ))}
        </View>
      ) : null}

      {rows.length === 0 ? (
        <Text style={styles.empty}>這個分頁還沒有資料</Text>
      ) : (
        <View style={styles.rows}>
          {visible.map((row) => {
            const denominator =
              total + (tab === "brand" ? unfilledBrandCount : 0);
            const percent =
              denominator > 0 ? Math.round((row.count / denominator) * 100) : 0;
            const width = Math.max(2, (row.count / max) * 100);
            const fillColor =
              tab === "color" ? row.hex || "#D8D4CC" : colors.text;
            return (
              <View
                key={row.key}
                style={styles.row}
                accessible
                accessibilityLabel={`${row.label} ${row.count} 件，${percent}%`}
              >
                <View style={styles.rowHead}>
                  <View style={styles.labelWrap}>
                    {tab === "color" ? (
                      <View
                        style={[
                          styles.dot,
                          { backgroundColor: row.hex || "#D8D4CC" },
                        ]}
                      />
                    ) : null}
                    <Text style={styles.label} numberOfLines={1}>
                      {row.label}
                    </Text>
                  </View>
                  <Text style={styles.count}>{row.count} 件</Text>
                  <Text style={styles.percent}>{percent}%</Text>
                </View>
                <View style={styles.track}>
                  <View
                    style={[
                      styles.fill,
                      { width: `${width}%`, backgroundColor: fillColor },
                    ]}
                  />
                </View>
              </View>
            );
          })}
        </View>
      )}

      {hidden > 0 ? (
        <TouchableOpacity
          style={styles.toggle}
          onPress={() => setOpen((value) => !value)}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={open ? "收起分布列表" : `展開其餘 ${hidden} 項`}
        >
          <Text style={styles.toggleText}>
            {open ? "收起" : `展開其餘 ${hidden} 項`}
          </Text>
          <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}>
            <ChevronDown size={15} color={colors.sub} strokeWidth={2} />
          </View>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      marginBottom: 16,
    },
    head: {
      flexDirection: "row",
      alignItems: "baseline",
      justifyContent: "space-between",
      gap: 8,
      marginBottom: 12,
    },
    title: { fontSize: 15, fontWeight: "900", color: colors.text },
    sub: { fontSize: 9.5, color: colors.faint },
    notice: {
      backgroundColor: colors.accentSoft,
      borderRadius: radius.sm,
      paddingHorizontal: 10,
      paddingVertical: 8,
      marginTop: 12,
    },
    noticeText: { fontSize: 10, lineHeight: 15, color: colors.sub },
    strip: {
      flexDirection: "row",
      height: 14,
      borderRadius: 7,
      overflow: "hidden",
      marginTop: 12,
      gap: 2,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: "rgba(0,0,0,0.12)",
    },
    empty: {
      fontSize: 10.5,
      color: colors.faint,
      paddingVertical: 18,
      textAlign: "center",
    },
    rows: { gap: 12, marginTop: 14 },
    row: { gap: 5 },
    rowHead: { flexDirection: "row", alignItems: "center", gap: 8 },
    labelWrap: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      flex: 1,
      minWidth: 0,
    },
    dot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: "rgba(0,0,0,0.12)",
    },
    label: { flexShrink: 1, fontSize: 11, color: colors.text },
    count: { fontSize: 10.5, fontWeight: "800", color: colors.text },
    percent: { width: 34, fontSize: 9.5, color: colors.sub, textAlign: "right" },
    track: {
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.chip,
      overflow: "hidden",
    },
    fill: { height: 6, borderRadius: 3 },
    toggle: {
      height: 44,
      marginTop: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 5,
    },
    toggleText: { fontSize: 11, fontWeight: "700", color: colors.sub },
  })
);
