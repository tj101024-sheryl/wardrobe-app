import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, usePathname } from "expo-router";
import { useResponsive } from "../responsive";
import { radius, themedStyles } from "../theme";

const ITEMS = [
  { key: "body", label: "我的身形", href: "/settings/body" },
  { key: "thermal", label: "體感溫度", href: "/settings/thermal" },
  { key: "appearance", label: "外觀", href: "/settings/appearance" },
  { key: "privacy", label: "隱私", href: "/settings/privacy" },
  { key: "notifications", label: "通知設定", href: "/settings/notifications" },
  { key: "data", label: "資料與儲存", href: "/settings/data" },
  { key: "account", label: "帳號與安全", href: "/settings/account" },
  { key: "social", label: "社群連結", href: "/settings/social" },
  { key: "about", label: "關於 OOTD Box", href: "/settings/about" },
];

export function SettingsDesktopShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isDesktop } = useResponsive();
  const pathname = usePathname();

  if (!isDesktop) return <>{children}</>;

  return (
    <View style={styles.root}>
      <View style={styles.nav}>
        <Text style={styles.title}>設定</Text>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.navBody}
        >
          {ITEMS.map((item) => {
            const active = pathname === item.href;
            return (
              <Pressable
                key={item.key}
                style={[styles.item, active && styles.itemActive]}
                onPress={() => router.push(item.href as any)}
              >
                <Text
                  style={[styles.itemText, active && styles.itemTextActive]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = themedStyles((themeColors) =>
  StyleSheet.create({
    root: { flex: 1, flexDirection: "row", gap: 32 },
    nav: { width: 232, flexShrink: 0, paddingTop: 24 },
    title: {
      fontSize: 26,
      fontWeight: "900",
      color: themeColors.text,
      paddingHorizontal: 14,
      marginBottom: 16,
    },
    navBody: { gap: 3 },
    item: {
      height: 42,
      borderRadius: radius.md,
      paddingHorizontal: 14,
      justifyContent: "center",
    },
    itemActive: { backgroundColor: themeColors.chip },
    itemText: { fontSize: 13, fontWeight: "500", color: themeColors.sub },
    itemTextActive: { color: themeColors.text, fontWeight: "700" },
    content: { flex: 1, minWidth: 0 },
  })
);
