import React from "react";
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ChevronUp } from "lucide-react-native";
import {
  brandsFor,
  dayItems,
  dayPhoto,
  dayRecorded,
  itemLabel,
} from "../album";
import { WEEKDAY_LABELS, shortDate, weekdayIndex } from "../date";
import { Outfit, OutfitTab, fullUrl } from "../types";
import { colors, themedStyles } from "../theme";

type Props = {
  date: string;
  mode: OutfitTab;
  record: Outfit | null;
  expanded: boolean;
  otherRecorded: boolean;
  onCollapse: () => void;
  onEdit: () => void;
  onSwitchMode: () => void;
};

function Chips({ names }: { names: string[] }) {
  return (
    <View style={styles.chips}>
      {names.map((name, index) => (
        <View key={`${name}-${index}`} style={styles.chip}>
          <Text style={styles.chipText} numberOfLines={1}>
            {name}
          </Text>
        </View>
      ))}
    </View>
  );
}

export default function DayDetailCard({
  date,
  mode,
  record,
  expanded,
  otherRecorded,
  onCollapse,
  onEdit,
  onSwitchMode,
}: Props) {
  const items = dayItems(record, mode);
  const photo = dayPhoto(record, mode);
  const recorded = dayRecorded(record, mode);
  const names = items.map(itemLabel);
  const brands = mode === "outfit" ? brandsFor(items) : [];
  const sideLabel = mode === "outfit" ? "穿搭" : "妝容";
  const otherLabel = mode === "outfit" ? "妝容" : "穿搭";
  const weekday = WEEKDAY_LABELS[weekdayIndex(new Date(`${date}T00:00:00`))];

  if (expanded) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="收起相簿，查看完整詳情"
        onPress={onCollapse}
        style={[styles.card, styles.compactCard]}
      >
        <View style={styles.thumbSmall}>
          {photo ? (
            <Image
              source={{ uri: fullUrl(photo) }}
              style={styles.thumbSmallImage}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.thumbSmallEmpty} />
          )}
        </View>
        <View style={styles.compactBody}>
          <Text style={styles.compactDate}>
            {shortDate(date)} {weekday}
          </Text>
          {names.length > 0 ? (
            <View style={styles.compactChips}>
              {names.map((name, index) => (
                <View
                  key={`${name}-${index}`}
                  style={[styles.chip, styles.compactChip]}
                >
                  <Text
                    style={[styles.chipText, styles.compactChipText]}
                    numberOfLines={1}
                  >
                    {name}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.compactHint} numberOfLines={1}>
              {recorded ? "只有照片，尚未選單品" : "還沒有紀錄，點一下開始記錄"}
            </Text>
          )}
        </View>
        <ChevronUp size={18} color={colors.sub} strokeWidth={2.2} />
      </Pressable>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.fullHeader}>
        <Text style={styles.fullTitle}>
          {shortDate(date)} 週{weekday}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`編輯${sideLabel}`}
          hitSlop={8}
          onPress={onEdit}
        >
          <Text style={styles.editText}>編輯</Text>
        </Pressable>
      </View>

      <View style={styles.fullBody}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={photo ? "更換照片" : "加照片"}
          onPress={onEdit}
          style={styles.photoColumn}
        >
          {photo ? (
            <Image
              source={{ uri: fullUrl(photo) }}
              style={styles.photo}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.photoEmpty}>
              <Text style={styles.photoEmptyPlus}>＋</Text>
              <Text style={styles.photoEmptyText}>加照片</Text>
            </View>
          )}
        </Pressable>

        <View style={styles.itemsColumn}>
          {names.length > 0 ? (
            <>
              {mode === "outfit" ? (
                <Text style={styles.sectionLabel}>穿的單品</Text>
              ) : null}
              <Chips names={names} />
              {brands.length > 0 ? (
                <>
                  <Text style={styles.brandLabel}>品牌</Text>
                  <Text style={styles.brandValue} numberOfLines={2}>
                    {brands.join(" · ")}
                  </Text>
                </>
              ) : null}
            </>
          ) : (
            <View style={styles.noItems}>
              <Text style={styles.noItemsTitle}>還沒選單品</Text>
              <Pressable
                accessibilityRole="button"
                onPress={onEdit}
                hitSlop={6}
              >
                <Text style={styles.pickLink}>
                  {mode === "outfit" ? "從衣櫥挑" : "從化妝品挑"}
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          otherRecorded ? `${otherLabel}已記錄` : `切換到${otherLabel}`
        }
        onPress={onSwitchMode}
        style={styles.otherRow}
      >
        <Text style={styles.otherText}>
          {otherLabel}
          {otherRecorded ? "已記錄" : "未記錄"}
        </Text>
        {!otherRecorded ? (
          <Text style={styles.switchText}>切換到{otherLabel}</Text>
        ) : null}
      </Pressable>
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
    compactCard: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      minHeight: 56,
      paddingHorizontal: 10,
      paddingVertical: 8,
    },
    thumbSmall: {
      width: 36,
      height: 36,
      borderRadius: 6,
      overflow: "hidden",
      backgroundColor: colors.chip,
    },
    thumbSmallImage: { width: "100%", height: "100%" },
    thumbSmallEmpty: {
      flex: 1,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: colors.faint,
      borderRadius: 6,
    },
    compactBody: { flex: 1, minWidth: 0, gap: 4 },
    compactDate: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.text,
    },
    compactChips: {
      flexDirection: "row",
      gap: 5,
      overflow: "hidden",
    },
    compactChip: {
      flexShrink: 0,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    compactChipText: { fontSize: 10 },
    compactHint: {
      fontSize: 10.5,
      color: colors.faint,
    },
    chips: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
    },
    chip: {
      backgroundColor: colors.chip,
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 4,
      maxWidth: 170,
    },
    chipText: {
      fontSize: 11,
      color: colors.text,
      fontWeight: "600",
    },
    fullHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 9,
    },
    fullTitle: {
      fontSize: 14,
      fontWeight: "800",
      color: colors.text,
      letterSpacing: -0.2,
    },
    editText: {
      fontSize: 11,
      fontWeight: "700",
      color: colors.sub,
    },
    fullBody: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 12,
    },
    photoColumn: {
      width: 100,
      height: 134,
      borderRadius: 8,
      overflow: "hidden",
    },
    photo: { width: "100%", height: "100%" },
    photoEmpty: {
      flex: 1,
      borderRadius: 8,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: colors.faint,
      alignItems: "center",
      justifyContent: "center",
      gap: 3,
      backgroundColor: colors.card,
    },
    photoEmptyPlus: { fontSize: 20, color: colors.faint, lineHeight: 22 },
    photoEmptyText: { fontSize: 10, color: colors.faint },
    itemsColumn: {
      flex: 1,
      minWidth: 0,
      gap: 6,
      paddingTop: 2,
    },
    sectionLabel: {
      fontSize: 10,
      color: colors.faint,
      fontWeight: "600",
    },
    brandLabel: {
      fontSize: 10,
      color: colors.faint,
      fontWeight: "600",
      marginTop: 2,
    },
    brandValue: {
      fontSize: 12,
      color: colors.text,
      fontWeight: "600",
      lineHeight: 17,
    },
    noItems: { gap: 5, paddingTop: 2 },
    noItemsTitle: { fontSize: 11, color: colors.sub },
    pickLink: {
      fontSize: 11,
      fontWeight: "700",
      color: colors.text,
      textDecorationLine: "underline",
    },
    otherRow: {
      marginTop: 10,
      paddingTop: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      minHeight: 30,
    },
    otherText: { fontSize: 11, color: colors.sub },
    switchText: {
      fontSize: 11,
      fontWeight: "700",
      color: colors.text,
    },
  })
);
