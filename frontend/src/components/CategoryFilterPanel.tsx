import React, { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ChevronDown, ChevronRight, ChevronUp, X } from "lucide-react-native";
import {
  EMPTY_SELECTION,
  FILTER_GROUPS,
  GROUP_LABEL,
  GroupKey,
  RECORD_GROUPS,
  Selection,
  categoryKey,
  categoryLabel,
  selectionCount,
} from "../classification";
import { ContentCategory, ServerCategory } from "../types";
import { colors, radius, themedStyles, useThemeRefresh } from "../theme";

const GROUP_KIND: Record<GroupKey, ContentCategory["kind"]> = {
  category: "custom",
  season: "season",
  occasion: "occasion",
  weather: "weather",
  style: "style",
};

const PREVIEW_CHIPS = 6;

function Chip({
  label,
  active,
  auto,
  onPress,
}: {
  label: string;
  active: boolean;
  auto?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.chip, active && styles.chipOn]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.chipText, active && styles.chipTextOn]}>
        {label}
      </Text>
      {auto ? <Text style={styles.autoText}>自動</Text> : null}
    </Pressable>
  );
}

export function CategoryFilterPanel({
  visible,
  mode,
  title,
  categories,
  wardrobeCategories = [],
  showCategory = true,
  selection,
  onClose,
  onApply,
  onManage,
  onPickCity,
  resultCount,
  tempC,
  autoWeather = [],
  cityLabel = "",
}: {
  visible: boolean;
  mode: "filter" | "record";
  title: string;
  categories: ContentCategory[];
  wardrobeCategories?: ServerCategory[];
  showCategory?: boolean;
  selection: Selection;
  onClose: () => void;
  onApply: (next: Selection) => void;
  onManage?: () => void;
  onPickCity?: () => void;
  resultCount?: (next: Selection) => number;
  tempC?: number | null;
  autoWeather?: string[];
  cityLabel?: string;
}) {
  useThemeRefresh();
  const [draft, setDraft] = useState<Selection>(selection);
  const [expanded, setExpanded] = useState<GroupKey | null>(null);
  const [showMore, setShowMore] = useState<GroupKey | null>(null);

  useEffect(() => {
    if (visible) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDraft(selection);
      setExpanded(null);
      setShowMore(null);
    }
    // 只在面板打開時重置草稿
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const groups = (mode === "filter" ? FILTER_GROUPS : RECORD_GROUPS).filter(
    (group) => showCategory || group !== "category"
  );
  const activeCount = selectionCount(draft);

  const labelFor = (group: GroupKey, key: string) =>
    group === "category"
      ? wardrobeCategories.find((row) => row.key === key)?.label ?? key
      : categoryLabel(categories, key);

  const optionsFor = (group: GroupKey) => {
    if (group === "category") {
      const roots = wardrobeCategories.filter(
        (row) => row.parent_id === null
      );
      return (roots.length > 0 ? roots : wardrobeCategories).map((row) => ({
        key: row.key,
        label: row.label,
        system: false,
      }));
    }
    return categories
      .filter((row) => row.kind === GROUP_KIND[group])
      .sort((a, b) =>
        a.is_system === b.is_system
          ? a.position - b.position || a.id - b.id
          : a.is_system
          ? -1
          : 1
      )
      .map((row) => ({
        key: categoryKey(row),
        label: row.name,
        system: bool(row.is_system),
      }));
  };

  function toggle(group: GroupKey, key: string) {
    setDraft((current) => {
      const active = current[group].includes(key);
      if (mode === "filter") {
        return { ...current, [group]: active ? [] : [key] };
      }
      return {
        ...current,
        [group]: active
          ? current[group].filter((value) => value !== key)
          : [...current[group], key],
      };
    });
  }

  function remove(group: GroupKey, key: string) {
    setDraft((current) => ({
      ...current,
      [group]: current[group].filter((value) => value !== key),
    }));
  }

  const count = useMemo(
    () => (resultCount ? resultCount(draft) : 0),
    [draft, resultCount]
  );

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
          <View style={styles.head}>
            <Text style={styles.title}>{title}</Text>
            {onManage ? (
              <Pressable style={styles.manage} onPress={onManage}>
                <Text style={styles.manageText}>管理分類 ›</Text>
              </Pressable>
            ) : null}
            <Pressable
              style={styles.close}
              onPress={onClose}
              accessibilityLabel="關閉"
            >
              <X size={18} color={colors.sub} strokeWidth={2.2} />
            </Pressable>
          </View>

          {mode === "filter" && activeCount > 0 ? (
            <View style={styles.selected}>
              <Text style={styles.selectedCount}>已選 {activeCount}</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.selectedRow}
              >
                {FILTER_GROUPS.flatMap((group) =>
                  draft[group].map((key) => (
                    <Pressable
                      key={`${group}:${key}`}
                      style={styles.selectedChip}
                      onPress={() => remove(group, key)}
                    >
                      <Text style={styles.selectedChipText}>
                        {GROUP_LABEL[group]}：{labelFor(group, key)}
                      </Text>
                      <X size={10} color={colors.sub} strokeWidth={2.4} />
                    </Pressable>
                  ))
                )}
              </ScrollView>
            </View>
          ) : null}

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollInner}
          >
            {groups.map((group) => {
              const open = expanded === group;
              const options = optionsFor(group);
              const activeValues = draft[group];
              const summary = activeValues.length
                ? activeValues
                    .map((key) => labelFor(group, key))
                    .join("・")
                : mode === "filter"
                ? "不設"
                : "";
              const overflow = options.length > PREVIEW_CHIPS;
              const visibleOptions =
                open && showMore === group
                  ? options
                  : options.slice(0, PREVIEW_CHIPS);
              return (
                <View key={group} style={styles.group}>
                  <Pressable
                    style={styles.groupRow}
                    onPress={() => {
                      setExpanded(open ? null : group);
                      setShowMore(null);
                    }}
                    accessibilityRole="button"
                  >
                    <Text style={styles.groupTitle}>{GROUP_LABEL[group]}</Text>
                    <Text
                      style={[
                        styles.groupValue,
                        !summary && styles.groupValueMuted,
                      ]}
                      numberOfLines={1}
                    >
                      {group === "weather" && cityLabel && !summary
                        ? "選擇城市"
                        : summary}
                    </Text>
                    {open ? (
                      <ChevronUp
                        size={15}
                        color={colors.faint}
                        strokeWidth={2}
                      />
                    ) : (
                      <ChevronRight
                        size={15}
                        color={colors.faint}
                        strokeWidth={2}
                      />
                    )}
                  </Pressable>

                  {open ? (
                    <View style={styles.groupBody}>
                      {group === "weather" && onPickCity ? (
                        <Pressable
                          style={styles.cityRow}
                          onPress={onPickCity}
                        >
                          <Text style={styles.cityText}>
                            天氣城市：{cityLabel || "未設定"}
                          </Text>
                          <Text style={styles.cityLink}>
                            {cityLabel ? "更改 ›" : "選擇 ›"}
                          </Text>
                        </Pressable>
                      ) : null}
                      {group === "weather" && tempC != null ? (
                        <Text style={styles.tempText}>
                          這天氣溫 {Math.round(tempC)}°
                        </Text>
                      ) : null}
                      <View style={styles.chips}>
                        {options.length === 0 ? (
                          <Text style={styles.empty}>還沒有分類</Text>
                        ) : null}
                        {visibleOptions.map((option) => {
                          const active = activeValues.includes(option.key);
                          const auto = autoWeather.includes(option.key);
                          return (
                            <Chip
                              key={option.key}
                              label={option.label}
                              active={active}
                              auto={mode === "record" && active && auto}
                              onPress={() => toggle(group, option.key)}
                            />
                          );
                        })}
                        {overflow ? (
                          <Pressable
                            style={styles.moreChip}
                            onPress={() =>
                              setShowMore(showMore === group ? null : group)
                            }
                          >
                            <Text style={styles.moreText}>
                              {showMore === group
                                ? "收起"
                                : `更多 ${options.length - PREVIEW_CHIPS}`}
                            </Text>
                            <ChevronDown
                              size={12}
                              color={colors.sub}
                              strokeWidth={2.2}
                            />
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </ScrollView>

          <View style={styles.footer}>
            {mode === "filter" ? (
              <Pressable
                style={styles.reset}
                onPress={() => setDraft(EMPTY_SELECTION)}
              >
                <Text style={styles.resetText}>重設</Text>
              </Pressable>
            ) : null}
            <Pressable
              style={styles.apply}
              onPress={() => onApply(draft)}
            >
              <Text style={styles.applyText}>
                {mode === "filter"
                  ? count === 0
                    ? "沒有符合的紀錄"
                    : `查看 ${count} 筆結果`
                  : "完成"}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function bool(value: boolean | undefined) {
  return !!value;
}

const styles = themedStyles((themeColors) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.4)",
      justifyContent: "flex-end",
      alignItems: "center",
    },
    sheet: {
      width: "100%",
      maxWidth: 560,
      maxHeight: "88%",
      backgroundColor: themeColors.card,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      padding: 18,
      gap: 8,
    },
    head: { flexDirection: "row", alignItems: "center", gap: 10 },
    title: {
      flex: 1,
      fontSize: 17,
      fontWeight: "900",
      color: themeColors.text,
    },
    manage: { paddingVertical: 4 },
    manageText: {
      fontSize: 10.5,
      fontWeight: "700",
      color: themeColors.sub,
      textDecorationLine: "underline",
    },
    close: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: themeColors.chip,
      alignItems: "center",
      justifyContent: "center",
    },
    selected: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingBottom: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: themeColors.border,
    },
    selectedCount: {
      fontSize: 11,
      fontWeight: "800",
      color: themeColors.text,
    },
    selectedRow: { gap: 6, paddingRight: 8 },
    selectedChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      height: 28,
      paddingHorizontal: 10,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: themeColors.border,
      backgroundColor: themeColors.bg,
    },
    selectedChipText: {
      fontSize: 10,
      fontWeight: "700",
      color: themeColors.sub,
    },
    scroll: { flexGrow: 0 },
    scrollInner: { paddingVertical: 2 },
    group: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: themeColors.border,
    },
    groupRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingVertical: 13,
    },
    groupTitle: {
      fontSize: 12.5,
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
    groupBody: { paddingBottom: 12, gap: 8 },
    cityRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: radius.md,
      backgroundColor: themeColors.bg,
    },
    cityText: { fontSize: 10.5, color: themeColors.sub },
    cityLink: {
      fontSize: 10.5,
      fontWeight: "800",
      color: themeColors.text,
    },
    tempText: { fontSize: 10, color: themeColors.faint },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    chip: {
      minHeight: 32,
      paddingHorizontal: 12,
      paddingVertical: 4,
      borderRadius: radius.full,
      backgroundColor: themeColors.chip,
      alignItems: "center",
      justifyContent: "center",
    },
    chipOn: { backgroundColor: themeColors.primary },
    chipText: {
      fontSize: 10.5,
      fontWeight: "600",
      color: themeColors.sub,
    },
    chipTextOn: { color: "#fff", fontWeight: "800" },
    autoText: {
      fontSize: 8,
      fontWeight: "700",
      color: "rgba(255,255,255,0.8)",
      marginTop: 1,
    },
    moreChip: {
      height: 32,
      paddingHorizontal: 12,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: themeColors.border,
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    moreText: { fontSize: 10.5, fontWeight: "700", color: themeColors.sub },
    empty: { fontSize: 10.5, color: themeColors.faint },
    footer: { flexDirection: "row", gap: 8, paddingTop: 4 },
    reset: {
      flex: 0.4,
      height: 46,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: themeColors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    resetText: { fontSize: 12, fontWeight: "800", color: themeColors.text },
    apply: {
      flex: 1,
      height: 46,
      borderRadius: radius.full,
      backgroundColor: themeColors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    applyText: { fontSize: 12, fontWeight: "800", color: "#fff" },
  })
);
