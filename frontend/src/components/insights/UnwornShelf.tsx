import React from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Item } from "../../types";
import { ItemThumb } from "../ItemThumb";
import { themedStyles } from "../../theme";

const CARD_WIDTH = 118;
const VISIBLE_ITEMS = 8;

export function UnwornShelf({
  items,
  totalCount,
  onPressItem,
  onSeeAll,
}: {
  items: Item[];
  totalCount?: number;
  onPressItem: (item: Item) => void;
  onSeeAll?: () => void;
}) {
  if (items.length === 0) return null;
  const shown = items.slice(0, VISIBLE_ITEMS);
  const total = totalCount ?? items.length;

  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <Text style={styles.title}>買了但還沒穿</Text>
        <View style={styles.headRight}>
          <Text style={styles.count}>{total} 件</Text>
          {total > shown.length && onSeeAll ? (
            <TouchableOpacity
              onPress={onSeeAll}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`查看全部 ${total} 件未穿單品`}
            >
              <Text style={styles.seeAll}>查看全部</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {shown.map((item) => {
          const unnamed = !item.name;
          const noPhoto = !item.image_path && !item.cutout_path;
          const hint =
            unnamed || noPhoto
              ? "補上名稱與照片"
              : item.brand || item.category || "尚未穿著";
          return (
            <TouchableOpacity
              key={item.id}
              style={styles.card}
              onPress={() => onPressItem(item)}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={`${item.name || "未命名衣物"}，${hint}`}
            >
              <ItemThumb item={item} size={CARD_WIDTH} />
              <Text style={styles.name} numberOfLines={1}>
                {item.name || "未命名衣物"}
              </Text>
              <Text style={styles.hint} numberOfLines={1}>
                {hint}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    section: { marginBottom: 16 },
    head: {
      flexDirection: "row",
      alignItems: "baseline",
      justifyContent: "space-between",
      gap: 8,
      marginBottom: 10,
    },
    headRight: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    title: { fontSize: 15, fontWeight: "900", color: colors.text },
    count: { fontSize: 10, fontWeight: "600", color: colors.sub },
    seeAll: {
      fontSize: 10,
      fontWeight: "700",
      color: colors.text,
      textDecorationLine: "underline",
    },
    row: { gap: 12, paddingRight: 8 },
    card: { width: CARD_WIDTH },
    name: {
      fontSize: 11,
      fontWeight: "700",
      color: colors.text,
      marginTop: 7,
    },
    hint: { fontSize: 9.5, color: colors.faint, marginTop: 3 },
  })
);
