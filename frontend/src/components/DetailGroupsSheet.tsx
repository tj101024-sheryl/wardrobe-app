import React, { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ChevronDown, ChevronUp, X } from "lucide-react-native";
import { PickerGroup } from "../taxonomy";
import { PHONE_MAX_WIDTH } from "./PhoneFrame";
import {
  colors,
  radius,
  shadow,
  type,
  themedStyles,
  useThemeRefresh,
} from "../theme";

export type PickerValues = Record<string, string[]>;

function toggle(
  current: string[],
  value: string,
  single?: boolean
): string[] {
  const active = current.includes(value);
  if (single) return active ? [] : [value];
  return active
    ? current.filter((item) => item !== value)
    : [...current, value];
}

export function DetailGroupsSheet({
  visible,
  title,
  subtitle,
  groups,
  value,
  mode,
  recent = [],
  onClose,
  onChange,
  onApply,
  applyLabel = "查看結果",
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  groups: PickerGroup[];
  value: PickerValues;
  mode: "post" | "filter";
  recent?: { group: string; value: string }[];
  onClose: () => void;
  onChange?: (next: PickerValues) => void;
  onApply?: (next: PickerValues) => void;
  applyLabel?: string;
}) {
  useThemeRefresh();
  const [draft, setDraft] = useState<PickerValues>(value);
  const [expanded, setExpanded] = useState<string | null>(
    groups[0]?.id ?? null
  );

  useEffect(() => {
    if (!visible) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDraft(value);
    setExpanded(groups[0]?.id ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const groupMap = useMemo(
    () => new Map(groups.map((group) => [group.id, group])),
    [groups]
  );

  const labelFor = (groupId: string, id: string) =>
    groupMap
      .get(groupId)
      ?.options.find((option) => option.id === id)?.label ?? id;

  const recentItems = useMemo(() => {
    const seen = new Set<string>();
    const result: { group: string; value: string; label: string }[] = [];
    recent.forEach((item) => {
      const group = groupMap.get(item.group);
      if (!group) return;
      const option = group.options.find(
        (row) => row.id === item.value
      );
      if (!option) return;
      const key = `${item.group}:${item.value}`;
      if (seen.has(key)) return;
      seen.add(key);
      result.push({ ...item, label: option.label });
    });
    return result.slice(0, 6);
  }, [recent, groupMap]);

  function update(groupId: string, values: string[], single?: boolean) {
    const next = { ...draft, [groupId]: values };
    setDraft(next);
    if (mode === "post") onChange?.(next);
    // single 參數留給 toggle 使用
    void single;
  }

  function toggleValue(group: PickerGroup, id: string) {
    const current = draft[group.id] ?? [];
    update(group.id, toggle(current, id, group.single));
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.title}>{title}</Text>
              {subtitle ? (
                <Text style={styles.subtitle}>{subtitle}</Text>
              ) : null}
            </View>
            <Pressable
              style={styles.closeBtn}
              onPress={onClose}
              accessibilityLabel="關閉"
            >
              <X size={18} color={colors.text} strokeWidth={2.2} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.scroll}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.body}
          >
            {mode === "post" && recentItems.length > 0 ? (
              <View style={styles.recentBlock}>
                <Text style={styles.recentTitle}>最近用過</Text>
                <View style={styles.chips}>
                  {recentItems.map((item) => {
                    const active = (draft[item.group] ?? []).includes(
                      item.value
                    );
                    return (
                      <Pressable
                        key={`${item.group}:${item.value}`}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() =>
                          toggleValue(
                            groupMap.get(item.group) as PickerGroup,
                            item.value
                          )
                        }
                      >
                        <Text
                          style={[
                            styles.chipText,
                            active && styles.chipTextActive,
                          ]}
                        >
                          {item.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {groups.map((group) => {
              const open = expanded === group.id;
              const selected = draft[group.id] ?? [];
              return (
                <View key={group.id} style={styles.group}>
                  <Pressable
                    style={styles.groupRow}
                    onPress={() => setExpanded(open ? null : group.id)}
                    accessibilityRole="button"
                  >
                    <Text style={styles.groupTitle}>{group.label}</Text>
                    <Text
                      style={[
                        styles.groupValue,
                        selected.length === 0 && styles.groupValueMuted,
                      ]}
                      numberOfLines={1}
                    >
                      {selected.length
                        ? selected
                            .map((id) => labelFor(group.id, id))
                            .join("・")
                        : "未選"}
                    </Text>
                    {open ? (
                      <ChevronUp
                        size={15}
                        color={colors.faint}
                        strokeWidth={2}
                      />
                    ) : (
                      <ChevronDown
                        size={15}
                        color={colors.faint}
                        strokeWidth={2}
                      />
                    )}
                  </Pressable>

                  {open ? (
                    <View style={styles.groupBody}>
                      <View style={styles.chips}>
                        {group.options.map((option) => {
                          const active = selected.includes(option.id);
                          return (
                            <Pressable
                              key={option.id}
                              style={[
                                styles.chip,
                                active && styles.chipActive,
                              ]}
                              onPress={() => toggleValue(group, option.id)}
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
                      {group.single ? (
                        <Text style={styles.singleHint}>單選</Text>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </ScrollView>

          <View style={styles.footer}>
            {mode === "filter" ? (
              <Pressable
                style={styles.resetBtn}
                onPress={() => setDraft({})}
              >
                <Text style={styles.resetText}>重設</Text>
              </Pressable>
            ) : null}
            <Pressable
              style={styles.applyBtn}
              onPress={() => {
                if (mode === "post") {
                  onChange?.(draft);
                  onClose();
                } else {
                  onApply?.(draft);
                }
              }}
            >
              <Text style={styles.applyText}>
                {mode === "post" ? "完成" : applyLabel}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = themedStyles((themeColors) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: themeColors.overlay,
      justifyContent: "flex-end",
      alignItems: "center",
    },
    sheet: {
      width: "100%",
      maxHeight: "90%",
      backgroundColor: themeColors.bg,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      paddingTop: 8,
      ...(Platform.OS === "web"
        ? {
            maxWidth: PHONE_MAX_WIDTH,
            alignSelf: "center" as const,
          }
        : {}),
    },
    handle: {
      width: 38,
      height: 4,
      borderRadius: 2,
      backgroundColor: themeColors.faint,
      alignSelf: "center",
      opacity: 0.5,
    },
    header: {
      flexDirection: "row",
      alignItems: "flex-start",
      paddingHorizontal: 20,
      paddingTop: 14,
      paddingBottom: 6,
      gap: 10,
    },
    headerText: { flex: 1 },
    title: { ...type.title, color: themeColors.text },
    subtitle: { ...type.caption, color: themeColors.sub, marginTop: 4 },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: 17,
      borderWidth: 1,
      borderColor: themeColors.border,
      backgroundColor: themeColors.card,
      alignItems: "center",
      justifyContent: "center",
    },
    scroll: { flexGrow: 0 },
    body: { paddingBottom: 18 },
    recentBlock: {
      paddingHorizontal: 20,
      paddingTop: 8,
      paddingBottom: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: themeColors.border,
      gap: 8,
    },
    recentTitle: {
      fontSize: 10.5,
      fontWeight: "800",
      color: themeColors.faint,
    },
    group: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: themeColors.border,
      paddingHorizontal: 20,
    },
    groupRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingVertical: 15,
    },
    groupTitle: {
      fontSize: 13,
      fontWeight: "800",
      color: themeColors.text,
    },
    groupValue: {
      flex: 1,
      textAlign: "right",
      fontSize: 11,
      fontWeight: "600",
      color: themeColors.text,
    },
    groupValueMuted: { color: themeColors.faint, fontWeight: "500" },
    groupBody: { paddingBottom: 14, gap: 8 },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    chip: {
      minHeight: 34,
      paddingHorizontal: 14,
      paddingVertical: 6,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: themeColors.border,
      backgroundColor: themeColors.card,
      alignItems: "center",
      justifyContent: "center",
    },
    chipActive: {
      backgroundColor: themeColors.primary,
      borderColor: themeColors.primary,
    },
    chipText: { fontSize: 12, fontWeight: "600", color: themeColors.text },
    chipTextActive: { color: "#fff", fontWeight: "800" },
    singleHint: { fontSize: 9.5, color: themeColors.faint },
    footer: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      paddingHorizontal: 20,
      paddingTop: 14,
      paddingBottom: Platform.OS === "ios" ? 28 : 18,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: themeColors.border,
      backgroundColor: themeColors.bg,
    },
    resetBtn: { paddingHorizontal: 10, paddingVertical: 10 },
    resetText: { fontSize: 13, fontWeight: "700", color: themeColors.sub },
    applyBtn: {
      flex: 1,
      backgroundColor: themeColors.primary,
      borderRadius: radius.full,
      paddingVertical: 14,
      alignItems: "center",
      ...shadow.card,
    },
    applyText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  })
);
