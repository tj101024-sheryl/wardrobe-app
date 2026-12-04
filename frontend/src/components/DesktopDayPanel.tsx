import React from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ChevronRight, Plus } from "lucide-react-native";
import { dayItems, dayPhoto, itemLabel } from "../album";
import { WEEKDAY_LABELS, shortDate, weekdayIndex } from "../date";
import { Outfit, OutfitTab, fullUrl } from "../types";
import { ItemThumb } from "./ItemThumb";
import { radius, themedStyles } from "../theme";

export function DesktopDayPanel({
  date,
  mode,
  record,
  otherRecorded,
  onEdit,
  onSwitchMode,
}: {
  date: string;
  mode: OutfitTab;
  record: Outfit | null;
  otherRecorded: boolean;
  onEdit: () => void;
  onSwitchMode: () => void;
}) {
  const items = dayItems(record, mode);
  const photo = dayPhoto(record, mode);
  const isOutfit = mode === "outfit";
  const sideLabel = isOutfit ? "穿搭" : "妝容";
  const otherLabel = isOutfit ? "妝容" : "穿搭";
  const weekday = WEEKDAY_LABELS[weekdayIndex(new Date(`${date}T00:00:00`))];
  const shown = items.slice(0, isOutfit ? 3 : 6);

  return (
    <View style={styles.card}>
      <Text style={styles.title}>
        {shortDate(date)} 週{weekday}
      </Text>

      <Text style={styles.sectionLabel}>今日{sideLabel}照片</Text>
      <Pressable
        style={styles.photoBox}
        onPress={onEdit}
        accessibilityRole="button"
        accessibilityLabel={photo ? `更換${sideLabel}照片` : `新增${sideLabel}照片`}
      >
        {photo ? (
          <Image
            source={{ uri: fullUrl(photo) }}
            style={styles.photo}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.photoEmpty}>
            <Plus size={20} color="#5f5f64" strokeWidth={2} />
            <Text style={styles.photoEmptyText}>拍照或上傳</Text>
          </View>
        )}
      </Pressable>

      <Text style={styles.sectionLabel}>
        {isOutfit ? "今天穿的單品" : "使用的化妝品"}
      </Text>
      {isOutfit ? (
        <View style={styles.itemGrid}>
          {shown.map((item) => (
            <Pressable
              key={item.id}
              style={styles.itemTile}
              onPress={onEdit}
              accessibilityRole="button"
              accessibilityLabel={itemLabel(item)}
            >
              <ItemThumb item={item} size={64} rounded={10} />
              <Text style={styles.itemName} numberOfLines={1}>
                {item.name || item.category || "單品"}
              </Text>
            </Pressable>
          ))}
          <Pressable
            style={styles.addTile}
            onPress={onEdit}
            accessibilityRole="button"
            accessibilityLabel="新增單品"
          >
            <Plus size={18} color="#5f5f64" strokeWidth={2} />
            {items.length > 3 ? (
              <Text style={styles.addCount}>+{items.length - 3}</Text>
            ) : null}
          </Pressable>
        </View>
      ) : items.length > 0 ? (
        <ScrollView
          style={styles.productList}
          contentContainerStyle={{ gap: 6 }}
          showsVerticalScrollIndicator={false}
        >
          {shown.map((item) => (
            <Pressable
              key={item.id}
              style={styles.productRow}
              onPress={onEdit}
              accessibilityRole="button"
              accessibilityLabel={itemLabel(item)}
            >
              <Text style={styles.productName} numberOfLines={1}>
                {itemLabel(item)}
              </Text>
              <ChevronRight size={13} color="#8a8a8f" />
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <Pressable style={styles.emptyProducts} onPress={onEdit}>
          <Plus size={16} color="#5f5f64" strokeWidth={2} />
          <Text style={styles.emptyProductsText}>新增化妝品</Text>
        </Pressable>
      )}

      <View style={styles.statusRow}>
        <Text style={styles.statusText}>
          {otherLabel}
          {otherRecorded ? "已記錄" : "未記錄"}
        </Text>
        {!otherRecorded ? (
          <Pressable
            onPress={onSwitchMode}
            style={styles.statusLink}
            accessibilityRole="button"
            accessibilityLabel={`去記${otherLabel}`}
          >
            <Text style={styles.statusLinkText}>去記{otherLabel}</Text>
            <ChevronRight size={14} color="#1b1b1b" />
          </Pressable>
        ) : null}
      </View>

      <Pressable
        style={styles.saveBtn}
        onPress={onEdit}
        accessibilityRole="button"
        accessibilityLabel={`編輯${sideLabel}`}
      >
        <Text style={styles.saveText}>編輯這天</Text>
      </Pressable>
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
      padding: 20,
    },
    title: {
      fontSize: 22,
      fontWeight: "900",
      color: colors.text,
      letterSpacing: -0.4,
      marginBottom: 16,
    },
    sectionLabel: {
      fontSize: 13,
      fontWeight: "800",
      color: colors.text,
      marginBottom: 8,
    },
    photoBox: {
      height: 260,
      borderRadius: 16,
      overflow: "hidden",
      backgroundColor: colors.card,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: colors.faint,
      marginBottom: 18,
    },
    photo: { width: "100%", height: "100%" },
    photoEmpty: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
    },
    photoEmptyText: { fontSize: 13, color: "#5f5f64" },
    itemGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginBottom: 18,
    },
    itemTile: { width: 64, gap: 4 },
    itemName: { fontSize: 9.5, color: colors.sub },
    addTile: {
      width: 64,
      height: 64,
      borderRadius: 10,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: colors.faint,
      alignItems: "center",
      justifyContent: "center",
    },
    addCount: { fontSize: 9, color: colors.sub, marginTop: 2 },
    productList: { maxHeight: 160, marginBottom: 18 },
    productRow: {
      minHeight: 36,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    productName: { flex: 1, fontSize: 12, color: colors.text },
    emptyProducts: {
      height: 56,
      borderRadius: 12,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: colors.faint,
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
      gap: 6,
      marginBottom: 18,
    },
    emptyProductsText: { fontSize: 12, color: "#5f5f64" },
    statusRow: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      paddingTop: 14,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    statusText: { fontSize: 12, color: colors.sub },
    statusLink: { flexDirection: "row", alignItems: "center", gap: 2 },
    statusLinkText: { fontSize: 12, fontWeight: "800", color: colors.text },
    saveBtn: {
      height: 48,
      borderRadius: radius.full,
      backgroundColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 16,
    },
    saveText: { fontSize: 13, fontWeight: "800", color: "#fff" },
  })
);
