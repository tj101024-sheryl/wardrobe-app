import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { router, usePathname } from "expo-router";
import { Plus } from "lucide-react-native";
import { SIDEBAR_WIDTH } from "../responsive";
import { radius, themedStyles } from "../theme";

const NAV: { key: string; label: string; href: string }[] = [
  { key: "wardrobe", label: "衣櫥", href: "/" },
  { key: "outfits", label: "紀錄", href: "/outfits" },
  { key: "feed", label: "動態", href: "/feed" },
  { key: "profile", label: "我的", href: "/profile" },
  { key: "insights", label: "回顧", href: "/insights" },
  { key: "settings", label: "設定", href: "/settings" },
];

function isActive(pathname: string, key: string) {
  if (key === "wardrobe") {
    return (
      pathname === "/" ||
      pathname === "/(tabs)" ||
      pathname === "" ||
      pathname.startsWith("/item/") ||
      pathname.startsWith("/makeup/") ||
      pathname.startsWith("/upload") ||
      pathname.startsWith("/scrape")
    );
  }
  if (key === "outfits") {
    return pathname.startsWith("/outfits") || pathname.startsWith("/outfit");
  }
  if (key === "feed") return pathname.startsWith("/feed");
  if (key === "profile") {
    return pathname.startsWith("/profile") || pathname.startsWith("/user/");
  }
  if (key === "insights") return pathname.startsWith("/insights");
  if (key === "settings") return pathname.startsWith("/settings");
  return false;
}

export function DesktopSidebar({ onAdd }: { onAdd: () => void }) {
  const pathname = usePathname();

  return (
    <View style={styles.sidebar}>
      <Text style={styles.brand} numberOfLines={1}>
        OOTD Box
      </Text>

      <TouchableOpacity
        style={styles.addBtn}
        onPress={onAdd}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="新增"
      >
        <Plus size={17} color="#fff" strokeWidth={2.4} />
        <Text style={styles.addText}>新增</Text>
      </TouchableOpacity>

      <View style={styles.nav}>
        {NAV.map(({ key, label, href }) => {
          const active = isActive(pathname, key);
          return (
            <TouchableOpacity
              key={key}
              style={[styles.item, active && styles.itemActive]}
              onPress={() => router.navigate(href as any)}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={label}
            >
              <Text style={[styles.itemText, active && styles.itemTextActive]}>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    sidebar: {
      width: SIDEBAR_WIDTH,
      flexGrow: 0,
      flexShrink: 0,
      backgroundColor: colors.bg,
      borderRightWidth: 1,
      borderRightColor: colors.border,
      paddingHorizontal: 16,
      paddingTop: 22,
      paddingBottom: 18,
    },
    brand: {
      fontSize: 19,
      fontWeight: "900",
      color: colors.text,
      letterSpacing: -0.4,
      paddingHorizontal: 6,
      marginBottom: 18,
    },
    addBtn: {
      height: 48,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.text,
      backgroundColor: "transparent",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      marginBottom: 14,
    },
    addText: { fontSize: 13, fontWeight: "700", color: colors.text },
    nav: { gap: 4 },
    item: {
      height: 44,
      borderRadius: radius.md,
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 14,
    },
    itemActive: { backgroundColor: colors.chip },
    itemText: { fontSize: 14, fontWeight: "500", color: colors.sub },
    itemTextActive: { color: colors.text, fontWeight: "700" },
  })
);
