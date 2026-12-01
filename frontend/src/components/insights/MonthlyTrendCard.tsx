import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { InsightTimeline } from "../../types";
import { monthLabel } from "../../insights";
import { radius, colors, themedStyles } from "../../theme";

const MAX_BAR_HEIGHT = 84;

export function MonthlyTrendCard({
  timeline,
}: {
  timeline: InsightTimeline[];
}) {
  if (timeline.length === 0) return null;

  const max = Math.max(
    1,
    ...timeline.map((point) => Math.max(point.added, point.worn))
  );
  const totalWorn = timeline.reduce((sum, point) => sum + point.worn, 0);
  const topAdded = timeline.reduce(
    (best, point) => (point.added > best.added ? point : best),
    timeline[0]
  );

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title}>每月趨勢</Text>
        <Text style={styles.sub}>新增 / 穿著</Text>
      </View>

      <View style={styles.chart}>
        {timeline.map((point) => (
          <View key={point.month} style={styles.col}>
            <View style={styles.bars}>
              <View style={styles.series}>
                <Text style={styles.value}>
                  {point.added > 0 ? point.added : ""}
                </Text>
                <View
                  style={[
                    styles.bar,
                    {
                      height:
                        point.added > 0
                          ? Math.max(6, (point.added / max) * MAX_BAR_HEIGHT)
                          : 3,
                      backgroundColor:
                        point.added > 0 ? colors.accent : colors.border,
                    },
                  ]}
                />
              </View>
              <View style={styles.series}>
                <Text style={styles.value}>
                  {point.worn > 0 ? point.worn : ""}
                </Text>
                <View
                  style={[
                    styles.bar,
                    {
                      height:
                        point.worn > 0
                          ? Math.max(6, (point.worn / max) * MAX_BAR_HEIGHT)
                          : 3,
                      backgroundColor:
                        point.worn > 0 ? colors.text : colors.border,
                    },
                  ]}
                />
              </View>
            </View>
            <Text style={styles.month}>
              {monthLabel(point.month).replace(" 月", "")}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>穿著 {totalWorn} 次</Text>
        <Text style={styles.footerText}>
          {topAdded.added > 0
            ? `新增最多：${monthLabel(topAdded.month)}`
            : "這段期間還沒有新增"}
        </Text>
      </View>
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
      marginBottom: 14,
    },
    title: { fontSize: 15, fontWeight: "900", color: colors.text },
    sub: { fontSize: 9.5, color: colors.faint },
    chart: {
      flexDirection: "row",
      alignItems: "flex-end",
      height: 112,
      gap: 4,
    },
    col: { flex: 1, alignItems: "center", justifyContent: "flex-end" },
    bars: {
      flexDirection: "row",
      alignItems: "flex-end",
      justifyContent: "center",
      gap: 2,
    },
    series: { alignItems: "center", justifyContent: "flex-end" },
    value: {
      fontSize: 8,
      lineHeight: 10,
      fontWeight: "700",
      color: colors.sub,
      minHeight: 10,
    },
    bar: { width: 10, borderRadius: 3 },
    month: { fontSize: 8.5, color: colors.faint, marginTop: 6 },
    footer: {
      marginTop: 12,
      paddingTop: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      flexDirection: "row",
      justifyContent: "space-between",
      gap: 8,
    },
    footerText: { fontSize: 9.5, color: colors.sub },
  })
);
