import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import {
  Bookmark,
  Lightbulb,
  LucideIcon,
  Palette,
  Shuffle,
  Tag,
} from "lucide-react-native";
import { OutfitTab } from "../types";
import { colors, themedStyles } from "../theme";

type Entry = { label: string; path: string; Icon: LucideIcon };

const ENTRIES: Record<OutfitTab, Entry[]> = {
  outfit: [
    { label: "顏色牆", path: "/explore/color", Icon: Palette },
    { label: "隨便滑", path: "/explore/swipe", Icon: Shuffle },
    { label: "靈感庫", path: "/inspiration/outfit", Icon: Lightbulb },
  ],
  makeup: [
    { label: "品牌偏好", path: "/makeup/brands", Icon: Tag },
    { label: "靈感庫", path: "/inspiration/makeup", Icon: Bookmark },
  ],
};

export default function EntryRow({ mode }: { mode: OutfitTab }) {
  return (
    <View style={styles.row}>
      {ENTRIES[mode].map(({ label, path, Icon }) => (
        <Pressable
          key={label}
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={() => router.push(path)}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        >
          <Icon size={14} color={colors.text} strokeWidth={2} />
          <Text style={styles.label} numberOfLines={1}>
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      gap: 8,
      paddingHorizontal: 12,
      marginTop: 8,
    },
    button: {
      flex: 1,
      height: 40,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 5,
      paddingHorizontal: 6,
    },
    pressed: { opacity: 0.65 },
    label: {
      fontSize: 11.5,
      fontWeight: "700",
      color: colors.text,
    },
  })
);
