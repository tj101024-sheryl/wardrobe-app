import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { X } from "lucide-react-native";
import { DETAIL_GROUPS, groupsForDomain } from "../taxonomy";
import {
  EMPTY_FEED_FILTERS,
  FeedDomain,
  FeedFilterState,
  FeedFormat,
  FeedSort,
} from "./FeedFilterSheet";
import { colors, radius, themedStyles } from "../theme";

export function FeedFilterPanel({
  domain,
  value,
  format,
  sort,
  onChange,
  onFormat,
  onSort,
  onClose,
}: {
  domain: FeedDomain;
  value: FeedFilterState;
  format: FeedFormat;
  sort: FeedSort;
  onChange: (next: FeedFilterState) => void;
  onFormat: (next: FeedFormat) => void;
  onSort: (next: FeedSort) => void;
  onClose: () => void;
}) {
  const groups = groupsForDomain(domain).map((id) => DETAIL_GROUPS[id]);

  function toggle(group: string, id: string, single?: boolean) {
    const current = value.details[group] ?? [];
    const active = current.includes(id);
    const nextValues = single
      ? active
        ? []
        : [id]
      : active
      ? current.filter((item) => item !== id)
      : [...current, id];
    const details = { ...value.details };
    if (nextValues.length) details[group] = nextValues;
    else delete details[group];
    onChange({ details });
  }

  return (
    <View style={styles.panel}>
      <View style={styles.head}>
        <Text style={styles.title}>篩選</Text>
        <View style={styles.headActions}>
          <Pressable
            onPress={() => {
              onChange(EMPTY_FEED_FILTERS);
              onFormat("all");
              onSort("latest");
            }}
          >
            <Text style={styles.reset}>重設</Text>
          </Pressable>
          <Pressable
            style={styles.close}
            onPress={onClose}
            accessibilityLabel="關閉篩選"
          >
            <X size={16} color={colors.sub} strokeWidth={2.2} />
          </Pressable>
        </View>
      </View>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.body}
      >
        {groups.map((group) => {
          const selected = value.details[group.id] ?? [];
          return (
            <View key={group.id} style={styles.section}>
              <Text style={styles.sectionTitle}>{group.label}</Text>
              <View style={styles.chips}>
                {group.options.map((option) => {
                  const active = selected.includes(option.id);
                  return (
                    <Pressable
                      key={option.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() =>
                        toggle(group.id, option.id, group.single)
                      }
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );
        })}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>類型</Text>
          <View style={styles.chips}>
            {(
              [
                { id: "all", label: "全部" },
                { id: "photo", label: "圖文" },
                { id: "video", label: "影片" },
              ] as const
            ).map((option) => {
              const active = format === option.id;
              return (
                <Pressable
                  key={option.id}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => onFormat(option.id)}
                >
                  <Text
                    style={[styles.chipText, active && styles.chipTextActive]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>排序</Text>
          <View style={styles.chips}>
            {(
              [
                { id: "latest", label: "最新" },
                { id: "popular", label: "最熱" },
              ] as const
            ).map((option) => {
              const active = sort === option.id;
              return (
                <Pressable
                  key={option.id}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => onSort(option.id)}
                >
                  <Text
                    style={[styles.chipText, active && styles.chipTextActive]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = themedStyles((themeColors) =>
  StyleSheet.create({
    panel: {
      width: 276,
      maxHeight: 720,
      backgroundColor: themeColors.card,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: themeColors.border,
      padding: 16,
    },
    head: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 6,
    },
    title: { fontSize: 16, fontWeight: "900", color: themeColors.text },
    headActions: { flexDirection: "row", alignItems: "center", gap: 10 },
    reset: { fontSize: 11, fontWeight: "700", color: themeColors.sub },
    close: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: themeColors.chip,
      alignItems: "center",
      justifyContent: "center",
    },
    body: { gap: 16, paddingBottom: 4 },
    section: { gap: 8 },
    sectionTitle: {
      fontSize: 12,
      fontWeight: "800",
      color: themeColors.text,
    },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    chip: {
      minHeight: 32,
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: themeColors.border,
      backgroundColor: themeColors.card,
      alignItems: "center",
      justifyContent: "center",
    },
    chipActive: {
      backgroundColor: themeColors.chip,
      borderColor: themeColors.border,
    },
    chipText: { fontSize: 11, fontWeight: "500", color: themeColors.sub },
    chipTextActive: { color: themeColors.text, fontWeight: "800" },
  })
);
