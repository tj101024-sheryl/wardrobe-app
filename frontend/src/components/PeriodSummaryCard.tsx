import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { PhotoDay } from "../album";
import { OutfitTab } from "../types";
import { themedStyles } from "../theme";

type Props = {
  title: string;
  rightText: string;
  recordedDays: number;
  photoDays: PhotoDay[];
  photoColors: Record<string, string>;
  topItem: { name: string; count: number } | null;
  topBrand: { name: string; count: number } | null;
  emptyText: string;
  mode: OutfitTab;
};

export default function PeriodSummaryCard({
  title,
  rightText,
  recordedDays,
  photoDays,
  photoColors,
  topItem,
  topBrand,
  emptyText,
  mode,
}: Props) {
  if (recordedDays === 0) {
    return (
      <View style={[styles.card, styles.emptyCard]}>
        <Text style={styles.emptyText}>{emptyText}</Text>
      </View>
    );
  }

  const label = mode === "outfit" ? "最常穿" : "最常用";

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.rightText}>{rightText}</Text>
      </View>

      {photoDays.length > 0 ? (
        <View style={styles.strip}>
          {photoDays.map((day, index) => (
            <View
              key={`${day.date}-${index}`}
              style={[
                styles.segment,
                {
                  backgroundColor:
                    photoColors[day.photo] || "#d9d6cf",
                },
              ]}
            />
          ))}
        </View>
      ) : null}

      {topItem || topBrand ? (
        <View style={styles.statsRow}>
          <Text style={styles.statText} numberOfLines={1}>
            {topItem ? (
              <>
                <Text style={styles.statLabel}>{label}　</Text>
                <Text style={styles.statValue}>
                  {topItem.name} ×{topItem.count}
                </Text>
              </>
            ) : null}
          </Text>
          <Text style={styles.statText} numberOfLines={1}>
            {topBrand ? (
              <Text style={styles.statValue}>
                {topBrand.name} ×{topBrand.count}
              </Text>
            ) : null}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    card: {
      marginHorizontal: 12,
      marginTop: 8,
      backgroundColor: colors.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    emptyCard: {
      paddingVertical: 13,
    },
    emptyText: {
      fontSize: 11,
      color: colors.faint,
    },
    header: {
      flexDirection: "row",
      alignItems: "baseline",
      justifyContent: "space-between",
      gap: 8,
    },
    title: {
      fontSize: 14,
      fontWeight: "800",
      color: colors.text,
      letterSpacing: -0.2,
    },
    rightText: {
      fontSize: 10,
      color: colors.sub,
      fontWeight: "500",
    },
    strip: {
      height: 14,
      borderRadius: 7,
      overflow: "hidden",
      flexDirection: "row",
      marginTop: 8,
    },
    segment: {
      flex: 1,
    },
    statsRow: {
      marginTop: 8,
      flexDirection: "row",
      alignItems: "baseline",
      justifyContent: "space-between",
      gap: 12,
    },
    statText: {
      flexShrink: 1,
      fontSize: 12,
      color: colors.text,
    },
    statLabel: {
      fontSize: 10,
      color: colors.sub,
      fontWeight: "500",
    },
    statValue: {
      fontSize: 12,
      color: colors.text,
      fontWeight: "600",
    },
  })
);
