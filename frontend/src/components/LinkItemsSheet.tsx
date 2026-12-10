import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { X } from "lucide-react-native";
import { Item } from "../types";
import { radius, themedStyles, useThemeRefresh } from "../theme";
import { ItemThumb } from "./ItemThumb";

type Tab = "items" | "products";

const TABS: { key: Tab; label: string }[] = [
  { key: "items", label: "衣櫥單品" },
  { key: "products", label: "化妝／保養" },
];

export function LinkItemsSheet({
  visible,
  items,
  selectedIds,
  loading,
  onToggle,
  onClose,
}: {
  visible: boolean;
  items: Item[];
  selectedIds: number[];
  loading?: boolean;
  onToggle: (item: Item) => void;
  onClose: () => void;
}) {
  useThemeRefresh();
  const [tab, setTab] = useState<Tab>("items");

  const options = useMemo(
    () =>
      items.filter((item) =>
        tab === "items"
          ? item.item_type === "clothes" || item.item_type === "accessories"
          : item.item_type === "makeup" || item.item_type === "skincare"
      ),
    [items, tab]
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.card}>
          <View style={styles.head}>
            <Text style={styles.title}>連結單品或產品</Text>
            <Pressable
              style={styles.close}
              onPress={onClose}
              accessibilityLabel="關閉"
            >
              <X size={18} color="#8a8780" strokeWidth={2.2} />
            </Pressable>
          </View>

          <View style={styles.tabs}>
            {TABS.map((entry) => {
              const active = entry.key === tab;
              return (
                <Pressable
                  key={entry.key}
                  style={[styles.tab, active && styles.tabActive]}
                  onPress={() => setTab(entry.key)}
                >
                  <Text
                    style={[styles.tabText, active && styles.tabTextActive]}
                  >
                    {entry.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView style={styles.list} contentContainerStyle={styles.listInner}>
            {loading ? (
              <View style={styles.state}>
                <ActivityIndicator color="#8a8780" />
              </View>
            ) : options.length === 0 ? (
              <Text style={styles.stateText}>
                {tab === "items" ? "衣櫥還沒有單品" : "還沒有化妝或保養品"}
              </Text>
            ) : (
              options.map((item) => {
                const picked = selectedIds.includes(item.id);
                return (
                  <Pressable
                    key={item.id}
                    style={styles.row}
                    onPress={() => onToggle(item)}
                  >
                    <ItemThumb item={item} size={42} rounded={10} />
                    <View style={styles.rowText}>
                      <Text style={styles.name} numberOfLines={1}>
                        {item.name || "未命名"}
                      </Text>
                      <Text style={styles.meta} numberOfLines={1}>
                        {[item.brand, item.category].filter(Boolean).join(" · ")}
                      </Text>
                    </View>
                    <View style={[styles.check, picked && styles.checkOn]}>
                      <Text
                        style={[styles.checkText, picked && styles.checkTextOn]}
                      >
                        {picked ? "✓" : "+"}
                      </Text>
                    </View>
                  </Pressable>
                );
              })
            )}
          </ScrollView>

          <Pressable style={styles.done} onPress={onClose}>
            <Text style={styles.doneText}>
              完成（已選 {selectedIds.length} 項）
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.45)",
      alignItems: "center",
      justifyContent: "center",
      padding: 20,
    },
    card: {
      width: "100%",
      maxWidth: 440,
      maxHeight: "76%",
      backgroundColor: colors.card,
      borderRadius: radius.xl,
      padding: 16,
      gap: 12,
    },
    head: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    title: { fontSize: 16, fontWeight: "900", color: colors.text },
    close: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: colors.chip,
      alignItems: "center",
      justifyContent: "center",
    },
    tabs: {
      flexDirection: "row",
      backgroundColor: colors.chip,
      borderRadius: radius.full,
      padding: 3,
    },
    tab: {
      flex: 1,
      alignItems: "center",
      paddingVertical: 8,
      borderRadius: radius.full,
    },
    tabActive: { backgroundColor: colors.card },
    tabText: { fontSize: 12, fontWeight: "700", color: colors.sub },
    tabTextActive: { color: colors.text, fontWeight: "900" },
    list: { flexGrow: 0 },
    listInner: { gap: 4, paddingBottom: 4 },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      padding: 8,
      borderRadius: radius.lg,
    },
    rowText: { flex: 1, gap: 2 },
    name: { fontSize: 13, fontWeight: "700", color: colors.text },
    meta: { fontSize: 10.5, color: colors.sub },
    check: {
      width: 24,
      height: 24,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    checkOn: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    checkText: { fontSize: 13, fontWeight: "800", color: colors.sub },
    checkTextOn: { color: "#fff" },
    state: { paddingVertical: 28, alignItems: "center" },
    stateText: {
      paddingVertical: 28,
      textAlign: "center",
      fontSize: 12,
      color: colors.sub,
    },
    done: {
      height: 44,
      borderRadius: radius.full,
      backgroundColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    doneText: { fontSize: 13, fontWeight: "800", color: "#fff" },
  })
);
