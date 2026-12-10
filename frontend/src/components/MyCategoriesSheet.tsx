import React, { useMemo, useState } from "react";
import {
  Animated,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  GripVertical,
  Lock,
  Pencil,
  Plus,
  Thermometer,
  Trash2,
  X,
} from "lucide-react-native";
import { http } from "../api";
import { ContentCategory, Preferences } from "../types";
import { useClassification } from "../classification";
import { colors, radius, themedStyles, useThemeRefresh } from "../theme";

const TABS: { key: ContentCategory["kind"]; label: string }[] = [
  { key: "style", label: "風格" },
  { key: "occasion", label: "場合" },
  { key: "season", label: "季節" },
  { key: "weather", label: "天氣" },
];

const ROW_HEIGHT = 46;

function DraggableRow({
  children,
  onMove,
}: {
  children: React.ReactNode;
  onMove: (delta: number) => void;
}) {
  const offset = useMemo(() => new Animated.Value(0), []);
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dy) > 3,
        onPanResponderMove: (_, gesture) => {
          offset.setValue(gesture.dy);
        },
        onPanResponderRelease: (_, gesture) => {
          const delta = Math.round(gesture.dy / ROW_HEIGHT);
          offset.setValue(0);
          if (delta !== 0) onMove(delta);
        },
        onPanResponderTerminate: () => offset.setValue(0),
      }),
    [offset, onMove]
  );

  return (
    <Animated.View style={{ transform: [{ translateY: offset }] }}>
      <View style={styles.row}>
        <View {...responder.panHandlers} style={styles.grip}>
          <GripVertical size={14} color={colors.faint} strokeWidth={2} />
        </View>
        {children}
      </View>
    </Animated.View>
  );
}

export function MyCategoriesSheet({
  visible,
  categories,
  onClose,
  onReload,
}: {
  visible: boolean;
  categories: ContentCategory[];
  onClose: () => void;
  onReload: () => void;
}) {
  useThemeRefresh();
  const { preferences, reloadPreferences } = useClassification();
  const [kind, setKind] = useState<ContentCategory["kind"]>("style");
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmRow, setConfirmRow] = useState<ContentCategory | null>(null);
  const [undo, setUndo] = useState<{
    kind: ContentCategory["kind"];
    name: string;
  } | null>(null);
  const [thresholdOpen, setThresholdOpen] = useState(false);
  const [coldInput, setColdInput] = useState(
    String(preferences?.cold_max_c ?? 15)
  );
  const [hotInput, setHotInput] = useState(
    String(preferences?.hot_min_c ?? 28)
  );
  const [thresholdError, setThresholdError] = useState("");

  const tab = TABS.find((item) => item.key === kind) ?? TABS[0];

  const rows = useMemo(
    () =>
      categories
        .filter((row) => row.kind === kind)
        .sort((a, b) => a.position - b.position || a.id - b.id),
    [categories, kind]
  );
  const systemRows = rows.filter((row) => row.is_system);
  const customRows = rows.filter((row) => !row.is_system);
  const listRows = kind === "weather" ? customRows : rows;

  function switchTab(next: ContentCategory["kind"]) {
    setKind(next);
    setAdding(false);
    setEditing(null);
    setError("");
    setUndo(null);
    setThresholdOpen(false);
    setColdInput(String(preferences?.cold_max_c ?? 15));
    setHotInput(String(preferences?.hot_min_c ?? 28));
    setThresholdError("");
  }

  async function add() {
    const name = draft.trim();
    if (!name || busy) return;
    if (rows.some((row) => row.name === name)) {
      setError("這個名稱已經有了");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await http.post("/api/content-categories", { kind, name });
      setDraft("");
      setAdding(false);
      onReload();
    } catch (e: any) {
      setError(e?.message || "新增失敗");
    } finally {
      setBusy(false);
    }
  }

  async function rename(row: ContentCategory) {
    const name = editName.trim();
    if (!name || busy) return;
    if (name === row.name) {
      setEditing(null);
      setError("");
      return;
    }
    if (
      rows.some((item) => item.id !== row.id && item.name === name)
    ) {
      setError("這個名稱已經有了");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await http.patch(`/api/content-categories/${row.id}`, { name });
      setEditing(null);
      onReload();
    } catch (e: any) {
      setError(e?.message || "改名失敗");
    } finally {
      setBusy(false);
    }
  }

  async function remove(row: ContentCategory) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await http.del(`/api/content-categories/${row.id}`);
      setUndo({ kind: row.kind, name: row.name });
      setConfirmRow(null);
      onReload();
    } catch (e: any) {
      setError(e?.message || "刪除失敗");
    } finally {
      setBusy(false);
    }
  }

  async function undoDelete() {
    if (!undo || busy) return;
    setBusy(true);
    try {
      await http.post("/api/content-categories", undo);
      setUndo(null);
      onReload();
    } catch (e: any) {
      setError(e?.message || "復原失敗");
    } finally {
      setBusy(false);
    }
  }

  function requestDelete(row: ContentCategory) {
    if (row.used_days > 0) {
      setConfirmRow(row);
      return;
    }
    void remove(row);
  }

  async function move(id: number, delta: number) {
    const index = listRows.findIndex((row) => row.id === id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= listRows.length) return;
    const next = [...listRows];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    try {
      await http.post("/api/content-categories/reorder", {
        kind,
        ids: next.map((row) => row.id),
      });
      onReload();
    } catch (e: any) {
      setError(e?.message || "排序失敗");
    }
  }

  async function saveThresholds() {
    const cold = Number(coldInput);
    const hot = Number(hotInput);
    if (!Number.isFinite(cold) || !Number.isFinite(hot)) {
      setThresholdError("請輸入數字");
      return;
    }
    if (cold >= hot) {
      setThresholdError("冷的界線要比熱低");
      return;
    }
    if (busy) return;
    setBusy(true);
    setThresholdError("");
    try {
      const saved = await http.patch<Preferences>("/api/preferences", {
        cold_max_c: Math.round(cold),
        hot_min_c: Math.round(hot),
      });
      setColdInput(String(saved.cold_max_c));
      setHotInput(String(saved.hot_min_c));
      setThresholdOpen(false);
      await reloadPreferences();
      onReload();
    } catch (e: any) {
      setThresholdError(e?.message || "儲存失敗");
    } finally {
      setBusy(false);
    }
  }

  function renderRow(row: ContentCategory, draggable: boolean) {
    if (editing === row.id) {
      return (
        <View key={row.id} style={styles.editBlock}>
          <View style={styles.editRow}>
            <TextInput
              style={styles.input}
              value={editName}
              onChangeText={(value) => {
                setEditName(value);
                setError("");
              }}
              autoFocus
              onSubmitEditing={() => void rename(row)}
            />
            <Pressable
              style={styles.smallPrimary}
              onPress={() => void rename(row)}
              disabled={busy}
            >
              <Text style={styles.smallPrimaryText}>儲存</Text>
            </Pressable>
            <Pressable
              style={styles.smallGhost}
              onPress={() => {
                setEditing(null);
                setError("");
              }}
            >
              <Text style={styles.smallGhostText}>取消</Text>
            </Pressable>
          </View>
          {error ? <Text style={styles.rowError}>{error}</Text> : null}
        </View>
      );
    }
    const content = (
      <>
        <Text style={styles.rowName} numberOfLines={1}>
          {row.name}
        </Text>
        <Text style={styles.usedDays}>{row.used_days} 天</Text>
        <Pressable
          style={styles.iconBtn}
          onPress={() => {
            setEditing(row.id);
            setEditName(row.name);
            setError("");
          }}
          accessibilityLabel={`改名 ${row.name}`}
        >
          <Pencil size={13} color={colors.faint} strokeWidth={2} />
        </Pressable>
        {row.is_system ? null : (
          <Pressable
            style={styles.iconBtn}
            onPress={() => requestDelete(row)}
            accessibilityLabel={`刪除 ${row.name}`}
          >
            <Trash2 size={13} color="#a15b51" strokeWidth={2} />
          </Pressable>
        )}
      </>
    );
    if (!draggable) {
      return (
        <View key={row.id} style={styles.row}>
          <View style={styles.grip}>
            {row.is_system ? (
              <Lock size={13} color={colors.faint} strokeWidth={2} />
            ) : null}
          </View>
          {content}
        </View>
      );
    }
    return (
      <DraggableRow key={row.id} onMove={(delta) => void move(row.id, delta)}>
        {content}
      </DraggableRow>
    );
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
            <Text style={styles.title}>我的分類</Text>
            <Pressable
              style={styles.close}
              onPress={onClose}
              accessibilityLabel="關閉"
            >
              <X size={17} color={colors.faint} strokeWidth={2.2} />
            </Pressable>
          </View>
          <Text style={styles.hint}>
            只給你自己用，會出現在篩選與日曆。貼文標籤仍用動態分類。
          </Text>

          <View style={styles.tabs}>
            {TABS.map((item) => {
              const active = kind === item.key;
              return (
                <Pressable
                  key={item.key}
                  style={[styles.tab, active && styles.tabActive]}
                  onPress={() => switchTab(item.key)}
                >
                  <Text
                    style={[styles.tabText, active && styles.tabTextActive]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollInner}
          >
            {kind === "weather" ? (
              <>
                <View style={styles.systemHead}>
                  <Text style={styles.sectionTitle}>系統內建</Text>
                  <Text style={styles.systemHint}>依當天天氣自動帶入</Text>
                </View>
                <View style={styles.rows}>
                  {systemRows.map((row) => renderRow(row, false))}
                </View>
                <Pressable
                  style={styles.thresholdRow}
                  onPress={() => {
                    setColdInput(String(preferences?.cold_max_c ?? 15));
                    setHotInput(String(preferences?.hot_min_c ?? 28));
                    setThresholdError("");
                    setThresholdOpen((prev) => !prev);
                  }}
                >
                  <Thermometer
                    size={14}
                    color={colors.sub}
                    strokeWidth={2}
                  />
                  <Text style={styles.thresholdLabel}>冷熱界線</Text>
                  <Text style={styles.thresholdValue}>
                    {preferences?.cold_max_c ?? 15}° 以下冷 ·{" "}
                    {preferences?.hot_min_c ?? 28}° 以上熱
                  </Text>
                </Pressable>
                {thresholdOpen ? (
                  <View style={styles.thresholdBody}>
                    <View style={styles.thresholdInputs}>
                      <TextInput
                        style={styles.numberInput}
                        value={coldInput}
                        onChangeText={(value) => {
                          setColdInput(value);
                          setThresholdError("");
                        }}
                        keyboardType="number-pad"
                        placeholder="15"
                        placeholderTextColor={colors.faint}
                      />
                      <Text style={styles.thresholdText}>° 以下冷</Text>
                      <TextInput
                        style={styles.numberInput}
                        value={hotInput}
                        onChangeText={(value) => {
                          setHotInput(value);
                          setThresholdError("");
                        }}
                        keyboardType="number-pad"
                        placeholder="28"
                        placeholderTextColor={colors.faint}
                      />
                      <Text style={styles.thresholdText}>° 以上熱</Text>
                      <Pressable
                        style={styles.smallPrimary}
                        onPress={() => void saveThresholds()}
                        disabled={busy}
                      >
                        <Text style={styles.smallPrimaryText}>儲存</Text>
                      </Pressable>
                    </View>
                    {thresholdError ? (
                      <Text style={styles.rowError}>{thresholdError}</Text>
                    ) : null}
                  </View>
                ) : null}
                <Text style={[styles.sectionTitle, styles.customTitle]}>
                  我自己加的
                </Text>
              </>
            ) : null}

            {rows.length === 0 && kind !== "weather" ? (
              <Text style={styles.empty}>還沒有分類</Text>
            ) : (
              <View style={styles.rows}>
                {(kind === "weather" ? customRows : rows).map((row) =>
                  renderRow(row, true)
                )}
              </View>
            )}

            {kind === "weather" && customRows.length === 0 ? (
              <Text style={styles.empty}>還沒有自己加的天氣</Text>
            ) : null}

            {adding ? (
              <View style={styles.addRow}>
                <TextInput
                  style={styles.input}
                  value={draft}
                  onChangeText={(value) => {
                    setDraft(value);
                    setError("");
                  }}
                  placeholder={`新增${tab.label}分類`}
                  placeholderTextColor={colors.faint}
                  autoFocus
                  onSubmitEditing={() => void add()}
                />
                <Pressable
                  style={styles.smallPrimary}
                  onPress={() => void add()}
                  disabled={busy}
                >
                  <Text style={styles.smallPrimaryText}>新增</Text>
                </Pressable>
                <Pressable
                  style={styles.smallGhost}
                  onPress={() => {
                    setAdding(false);
                    setDraft("");
                    setError("");
                  }}
                >
                  <Text style={styles.smallGhostText}>取消</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable
                style={styles.addBtn}
                onPress={() => {
                  setAdding(true);
                  setDraft("");
                  setError("");
                }}
              >
                <Plus size={13} color={colors.text} strokeWidth={2.2} />
                <Text style={styles.addText}>新增{tab.label}</Text>
              </Pressable>
            )}

            {error && editing === null ? (
              <Text style={styles.error}>{error}</Text>
            ) : null}
            {undo ? (
              <View style={styles.undoRow}>
                <Text style={styles.undoText}>已刪除「{undo.name}」</Text>
                <Pressable onPress={() => void undoDelete()}>
                  <Text style={styles.undoLink}>復原</Text>
                </Pressable>
              </View>
            ) : null}
          </ScrollView>
        </View>
      </View>

      <Modal
        visible={!!confirmRow}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmRow(null)}
      >
        <View style={styles.backdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setConfirmRow(null)}
          />
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>
              刪除「{confirmRow?.name}」？
            </Text>
            <Text style={styles.confirmText}>
              {confirmRow?.used_days} 天的紀錄會保留，只是不再帶這個分類。
            </Text>
            <View style={styles.confirmActions}>
              <Pressable
                style={styles.smallGhost}
                onPress={() => setConfirmRow(null)}
              >
                <Text style={styles.smallGhostText}>取消</Text>
              </Pressable>
              <Pressable
                style={styles.dangerBtn}
                onPress={() => confirmRow && void remove(confirmRow)}
                disabled={busy}
              >
                <Text style={styles.dangerText}>刪除</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
      maxHeight: "86%",
      backgroundColor: themeColors.card,
      borderRadius: radius.xl,
      padding: 16,
      gap: 8,
    },
    head: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    title: { fontSize: 16, fontWeight: "900", color: themeColors.text },
    close: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: themeColors.chip,
      alignItems: "center",
      justifyContent: "center",
    },
    hint: { fontSize: 10, lineHeight: 15, color: themeColors.sub },
    tabs: {
      flexDirection: "row",
      gap: 4,
      backgroundColor: themeColors.bg,
      borderRadius: radius.full,
      padding: 3,
    },
    tab: {
      flex: 1,
      height: 32,
      borderRadius: radius.full,
      alignItems: "center",
      justifyContent: "center",
    },
    tabActive: { backgroundColor: themeColors.primary },
    tabText: { fontSize: 11, fontWeight: "700", color: themeColors.sub },
    tabTextActive: { color: "#fff", fontWeight: "800" },
    scroll: { flexGrow: 0 },
    scrollInner: { gap: 8, paddingVertical: 4 },
    rows: { gap: 4 },
    row: {
      height: ROW_HEIGHT,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingRight: 8,
      borderRadius: radius.md,
      backgroundColor: themeColors.bg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: themeColors.border,
    },
    grip: {
      width: 28,
      height: "100%",
      alignItems: "center",
      justifyContent: "center",
    },
    rowName: {
      flex: 1,
      fontSize: 12,
      fontWeight: "600",
      color: themeColors.text,
    },
    usedDays: { fontSize: 9.5, color: themeColors.faint },
    iconBtn: {
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: "center",
      justifyContent: "center",
    },
    editBlock: { gap: 3 },
    editRow: { flexDirection: "row", alignItems: "center", gap: 6 },
    rowError: { fontSize: 10, color: themeColors.danger, paddingLeft: 2 },
    sectionTitle: {
      fontSize: 12.5,
      fontWeight: "900",
      color: themeColors.text,
    },
    systemHead: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: 4,
    },
    systemHint: { fontSize: 9.5, color: themeColors.faint },
    customTitle: { marginTop: 10 },
    thresholdRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
      paddingHorizontal: 10,
      paddingVertical: 11,
      borderRadius: radius.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: themeColors.border,
    },
    thresholdLabel: {
      fontSize: 11,
      fontWeight: "700",
      color: themeColors.text,
    },
    thresholdValue: {
      flex: 1,
      textAlign: "right",
      fontSize: 10,
      color: themeColors.sub,
    },
    thresholdBody: { gap: 5, paddingHorizontal: 4 },
    thresholdInputs: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
    },
    numberInput: {
      width: 48,
      height: 32,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: themeColors.border,
      backgroundColor: themeColors.bg,
      paddingHorizontal: 8,
      fontSize: 12,
      color: themeColors.text,
      textAlign: "center",
    },
    thresholdText: { fontSize: 10, color: themeColors.sub },
    empty: { fontSize: 10, color: themeColors.faint, paddingVertical: 8 },
    addBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 5,
      height: 40,
      borderRadius: radius.full,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: themeColors.border,
      marginTop: 4,
    },
    addText: { fontSize: 11, fontWeight: "800", color: themeColors.text },
    addRow: { flexDirection: "row", alignItems: "center", gap: 6 },
    input: {
      flex: 1,
      height: 36,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: themeColors.border,
      backgroundColor: themeColors.bg,
      paddingHorizontal: 10,
      fontSize: 12,
      color: themeColors.text,
    },
    smallPrimary: {
      height: 34,
      paddingHorizontal: 11,
      borderRadius: radius.full,
      backgroundColor: themeColors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    smallPrimaryText: { fontSize: 10.5, fontWeight: "800", color: "#fff" },
    smallGhost: {
      height: 34,
      paddingHorizontal: 10,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: themeColors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    smallGhostText: { fontSize: 10.5, fontWeight: "700", color: themeColors.sub },
    error: { fontSize: 10.5, color: themeColors.danger },
    undoRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: radius.md,
      backgroundColor: themeColors.bg,
    },
    undoText: { fontSize: 10.5, color: themeColors.sub },
    undoLink: {
      fontSize: 10.5,
      fontWeight: "800",
      color: themeColors.text,
      textDecorationLine: "underline",
    },
    confirmCard: {
      width: "100%",
      maxWidth: 360,
      backgroundColor: themeColors.card,
      borderRadius: radius.xl,
      padding: 18,
      gap: 10,
    },
    confirmTitle: {
      fontSize: 15,
      fontWeight: "900",
      color: themeColors.text,
    },
    confirmText: {
      fontSize: 11,
      lineHeight: 17,
      color: themeColors.sub,
    },
    confirmActions: {
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: 8,
      marginTop: 4,
    },
    dangerBtn: {
      height: 34,
      paddingHorizontal: 14,
      borderRadius: radius.full,
      backgroundColor: themeColors.danger,
      alignItems: "center",
      justifyContent: "center",
    },
    dangerText: { fontSize: 10.5, fontWeight: "800", color: "#fff" },
  })
);
