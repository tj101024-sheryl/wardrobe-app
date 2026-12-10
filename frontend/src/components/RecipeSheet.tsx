import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Trash2, X } from "lucide-react-native";
import { http } from "../api";
import { MakeupRecipe } from "../types";
import { colors, radius, themedStyles, useThemeRefresh } from "../theme";

export function RecipeSheet({
  visible,
  date,
  productIds,
  onClose,
  onApplied,
}: {
  visible: boolean;
  date: string;
  productIds: number[];
  onClose: () => void;
  onApplied: () => void;
}) {
  useThemeRefresh();
  const [recipes, setRecipes] = useState<MakeupRecipe[]>([]);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setRecipes(await http.get<MakeupRecipe[]>("/api/makeup/recipes"));
    } catch (e: any) {
      setError(e?.message || "載入配方失敗");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!visible) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    setName("");
    setError("");
  }, [visible, load]);

  async function create() {
    const value = name.trim();
    if (!value || busy) return;
    if (productIds.length === 0) {
      setError("先加入至少一個產品");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await http.post("/api/makeup/recipes", {
        name: value,
        product_ids: productIds,
      });
      setName("");
      await load();
    } catch (e: any) {
      setError(e?.message || "儲存配方失敗");
    } finally {
      setBusy(false);
    }
  }

  async function apply(recipe: MakeupRecipe) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await http.post(
        `/api/makeup/recipes/${recipe.id}/apply?date=${encodeURIComponent(
          date
        )}`
      );
      onApplied();
      onClose();
    } catch (e: any) {
      setError(e?.message || "套用配方失敗");
    } finally {
      setBusy(false);
    }
  }

  async function remove(recipe: MakeupRecipe) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await http.del(`/api/makeup/recipes/${recipe.id}`);
      await load();
    } catch (e: any) {
      setError(e?.message || "刪除配方失敗");
    } finally {
      setBusy(false);
    }
  }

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
            <View>
              <Text style={styles.title}>妝容配方</Text>
              <Text style={styles.sub}>
                把目前選的產品存成一組，之後一鍵套用。
              </Text>
            </View>
            <Pressable
              style={styles.close}
              onPress={onClose}
              accessibilityLabel="關閉"
            >
              <X size={17} color={colors.sub} strokeWidth={2.2} />
            </Pressable>
          </View>

          <ScrollView style={styles.scroll}>
            {loading ? (
              <ActivityIndicator style={{ marginVertical: 20 }} color={colors.sub} />
            ) : recipes.length === 0 ? (
              <Text style={styles.empty}>還沒有配方</Text>
            ) : (
              recipes.map((recipe) => (
                <View key={recipe.id} style={styles.row}>
                  <View style={styles.rowText}>
                    <Text style={styles.recipeName}>{recipe.name}</Text>
                    <Text style={styles.recipeMeta} numberOfLines={1}>
                      {recipe.items
                        .map((item) => item.name || "未命名")
                        .join("・") || "沒有產品"}
                    </Text>
                  </View>
                  <Pressable
                    style={styles.apply}
                    onPress={() => void apply(recipe)}
                    disabled={busy}
                  >
                    <Text style={styles.applyText}>套用</Text>
                  </Pressable>
                  <Pressable
                    style={styles.delete}
                    onPress={() => void remove(recipe)}
                    disabled={busy}
                    accessibilityLabel={`刪除 ${recipe.name}`}
                  >
                    <Trash2 size={14} color="#a15b51" strokeWidth={2} />
                  </Pressable>
                </View>
              ))
            )}
          </ScrollView>

          <View style={styles.createRow}>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="新配方名稱"
              placeholderTextColor={colors.faint}
              onSubmitEditing={() => void create()}
            />
            <Pressable
              style={[styles.save, busy && { opacity: 0.6 }]}
              onPress={() => void create()}
              disabled={busy}
            >
              <Text style={styles.saveText}>儲存目前產品</Text>
            </Pressable>
          </View>
          <Text style={styles.hint}>
            目前有 {productIds.length} 個產品；套用時會合併到這天，不覆蓋原有產品。
          </Text>
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = themedStyles((themeColors) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.45)",
      alignItems: "center",
      justifyContent: "center",
      padding: 18,
    },
    card: {
      width: "100%",
      maxWidth: 520,
      maxHeight: "82%",
      backgroundColor: themeColors.card,
      borderRadius: radius.xl,
      padding: 16,
      gap: 10,
    },
    head: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: 10,
    },
    title: { fontSize: 16, fontWeight: "900", color: themeColors.text },
    sub: { fontSize: 10.5, color: themeColors.sub, marginTop: 3 },
    close: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: themeColors.chip,
      alignItems: "center",
      justifyContent: "center",
    },
    scroll: { flexGrow: 0 },
    empty: { fontSize: 11, color: themeColors.faint, paddingVertical: 14 },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingVertical: 9,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: themeColors.border,
    },
    rowText: { flex: 1, gap: 2 },
    recipeName: {
      fontSize: 12.5,
      fontWeight: "800",
      color: themeColors.text,
    },
    recipeMeta: { fontSize: 10, color: themeColors.sub },
    apply: {
      height: 32,
      paddingHorizontal: 12,
      borderRadius: radius.full,
      backgroundColor: themeColors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    applyText: { fontSize: 10.5, fontWeight: "800", color: "#fff" },
    delete: {
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: "center",
      justifyContent: "center",
    },
    createRow: { flexDirection: "row", gap: 6 },
    input: {
      flex: 1,
      height: 38,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: themeColors.border,
      backgroundColor: themeColors.bg,
      paddingHorizontal: 10,
      fontSize: 12,
      color: themeColors.text,
    },
    save: {
      height: 38,
      paddingHorizontal: 12,
      borderRadius: radius.full,
      backgroundColor: themeColors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    saveText: { fontSize: 10.5, fontWeight: "800", color: "#fff" },
    hint: { fontSize: 9.5, color: themeColors.faint },
    error: { fontSize: 10.5, color: themeColors.danger },
  })
);
