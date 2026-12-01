import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Plus } from "lucide-react-native";
import { radius, themedStyles } from "../../theme";

function Stat({
  value,
  label,
  divider,
}: {
  value: number;
  label: string;
  divider?: boolean;
}) {
  return (
    <View style={[styles.stat, divider && styles.statDivider]}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export function SummaryCard({
  label,
  range,
  addedCount,
  wornItemCount,
  wearCount,
  recordDays,
  onRecordToday,
}: {
  label: string;
  range: string;
  addedCount: number;
  wornItemCount: number;
  wearCount: number;
  recordDays: number;
  onRecordToday: () => void;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.range}>{range}</Text>
      </View>

      <View style={styles.heroRow}>
        <Text style={styles.heroNumber}>{addedCount}</Text>
        <Text style={styles.heroUnit}>件新增單品</Text>
      </View>

      <View style={styles.stats}>
        <Stat value={wornItemCount} label="穿過單品" />
        <Stat value={wearCount} label="穿著次數" divider />
        <Stat value={recordDays} label="紀錄天數" divider />
      </View>

      <TouchableOpacity
        style={styles.button}
        onPress={onRecordToday}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="記錄今天的穿搭"
      >
        <Plus size={16} color="#1a1a1a" strokeWidth={2.4} />
        <Text style={styles.buttonText}>記錄今天的穿搭</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.primary,
      borderRadius: radius.xl,
      padding: 20,
      marginBottom: 16,
    },
    head: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
    },
    label: {
      flex: 1,
      fontSize: 12,
      fontWeight: "700",
      color: "rgba(255,255,255,0.72)",
    },
    range: { fontSize: 10, color: "rgba(255,255,255,0.55)" },
    heroRow: {
      flexDirection: "row",
      alignItems: "flex-end",
      gap: 8,
      marginTop: 10,
    },
    heroNumber: {
      fontSize: 56,
      lineHeight: 60,
      fontWeight: "900",
      color: "#fff",
    },
    heroUnit: {
      fontSize: 12,
      fontWeight: "600",
      color: "rgba(255,255,255,0.7)",
      paddingBottom: 8,
    },
    stats: {
      flexDirection: "row",
      marginTop: 16,
      paddingTop: 14,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: "rgba(255,255,255,0.18)",
    },
    stat: { flex: 1, alignItems: "center" },
    statDivider: {
      borderLeftWidth: StyleSheet.hairlineWidth,
      borderLeftColor: "rgba(255,255,255,0.18)",
    },
    statValue: { fontSize: 18, fontWeight: "800", color: "#fff" },
    statLabel: {
      fontSize: 9.5,
      fontWeight: "500",
      color: "rgba(255,255,255,0.62)",
      marginTop: 4,
    },
    button: {
      marginTop: 18,
      height: 48,
      borderRadius: radius.full,
      backgroundColor: "#fff",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
    },
    buttonText: { fontSize: 13, fontWeight: "800", color: "#1a1a1a" },
  })
);
