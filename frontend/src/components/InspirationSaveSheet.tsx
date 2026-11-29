import React, { useState } from "react";
import {ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { X } from "lucide-react-native";
import { http } from "../api";
import {
  INSPIRATION_CONTENT_LABEL,
  INSPIRATION_KIND_LABEL,
  INSPIRATION_SOURCE_LABEL,
  INSPIRATION_SUBCATEGORIES,
  InspirationContentType,
  InspirationItem,
  InspirationKind,
  InspirationSource,
} from "../inspiration";
import { PHONE_MAX_WIDTH } from "./PhoneFrame";
import { colors, radius, shadow, type , themedStyles, useThemeRefresh} from "../theme";

export type SaveEntry = {
  title: string;
  coverUrl?: string | null;
  coverToken?: string | null;
  previewUri?: string | null;
  sourceType: InspirationSource;
  sourceUrl?: string | null;
  contentType: InspirationContentType;
  creatorName?: string;
};

const KINDS: InspirationKind[] = ["outfit", "makeup"];

type Props = {
  visible: boolean;
  fallbackKind: InspirationKind;
  entries: SaveEntry[];
  initialKinds: InspirationKind[];
  initialSubcategory?: string | null;
  onClose: () => void;
  onSaved: (item: InspirationItem, created: boolean) => void;
};

export default function InspirationSaveSheet({
  visible,
  fallbackKind,
  entries,
  initialKinds,
  initialSubcategory,
  onClose,
  onSaved,
}: Props) {
  useThemeRefresh();
  const initial = initialKinds;
  const [title, setTitle] = useState(entries[0]?.title ?? "");
  const [kinds, setKinds] = useState<InspirationKind[]>(() =>
    Array.from(new Set(initial))
  );
  const [subcats, setSubcats] = useState<
    Partial<Record<InspirationKind, string | null>>
  >(() => {
    const next: Partial<Record<InspirationKind, string | null>> = {};
    initial.forEach((kind, index) => {
      next[kind] = index === 0 ? initialSubcategory ?? null : null;
    });
    return next;
  });
  const [more, setMore] = useState(false);
  const [saving, setSaving] = useState<"saved" | "inbox" | null>(null);
  const [error, setError] = useState("");

  const first = entries[0];
  const preview = first?.previewUri || first?.coverUrl || "";
  const sourceLabel = first
    ? INSPIRATION_SOURCE_LABEL[first.sourceType]
    : "";
  const otherKind: InspirationKind =
    fallbackKind === "outfit" ? "makeup" : "outfit";
  const otherSelected = kinds.includes(otherKind);

  function toggleKind(kind: InspirationKind) {
    setKinds((prev) => {
      if (prev.includes(kind)) {
        if (prev.length === 1) return prev;
        return prev.filter((row) => row !== kind);
      }
      return [...prev, kind];
    });
    setSubcats((prev) => ({ ...prev, [kind]: prev[kind] ?? null }));
  }

  function toggleOther() {
    const kind = otherKind;
    setKinds((prev) =>
      prev.includes(kind)
        ? prev.length === 1
          ? prev
          : prev.filter((row) => row !== kind)
        : [...prev, kind]
    );
    setSubcats((prev) => ({ ...prev, [kind]: prev[kind] ?? null }));
  }

  async function submit(status: "saved" | "inbox") {
    if (!entries.length || saving) return;
    if (!kinds.length) {
      setError("請先選擇要存到穿搭或妝容");
      return;
    }
    setSaving(status);
    setError("");
    try {
      let last: InspirationItem | null = null;
      let lastCreated = true;
      for (let index = 0; index < entries.length; index += 1) {
        const entry = entries[index];
        const entryTitle =
          (title.trim() || entry.title || "未命名靈感").slice(0, 500) +
          (entries.length > 1 && !title.trim() ? ` ${index + 1}` : "");
        const res = await http.post<{
          item: InspirationItem;
          created: boolean;
        }>("/api/inspiration", {
          source_type: entry.sourceType,
          source_url: entry.sourceUrl || null,
          title: entryTitle,
          cover_url: entry.coverUrl || null,
          cover_token: entry.coverToken || null,
          content_type: entry.contentType,
          status,
          tags: kinds.map((kind) => ({
            kind,
            subcategory: status === "inbox" ? null : subcats[kind] || null,
          })),
        });
        last = res.item;
        lastCreated = res.created;
      }
      if (last) onSaved(last, lastCreated);
      onClose();
    } catch (e: any) {
      setError(e.message || "儲存失敗");
    } finally {
      setSaving(null);
    }
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, Platform.OS === "web" && styles.sheetWeb]}>
          <View style={styles.head}>
            <View>
              <Text style={styles.headTitle}>存到 OOTD Box</Text>
              <Text style={styles.headSub}>
                {entries.length > 1
                  ? `一次儲存 ${entries.length} 張，套用同一組分類`
                  : "已自動判斷，點一下可更改"}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} activeOpacity={0.7}>
              <X size={20} color={colors.sub} />
            </TouchableOpacity>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.previewRow}>
              {preview ? (
                <Image
                  source={{ uri: preview }}
                  style={styles.preview}
                  resizeMode="cover"
                />
              ) : (
                <View style={[styles.preview, styles.previewEmpty]}>
                  <Text style={styles.previewEmoji}>🔖</Text>
                </View>
              )}
              <View style={{ flex: 1 }}>
                <TextInput
                  style={styles.titleInput}
                  value={title}
                  onChangeText={setTitle}
                  placeholder="標題（選填）"
                  placeholderTextColor={colors.faint}
                />
                <Text style={styles.previewMeta}>
                  {sourceLabel}
                  {first ? ` · ${INSPIRATION_CONTENT_LABEL[first.contentType]}` : ""}
                  {entries.length > 1 ? ` · ${entries.length} 張` : ""}
                </Text>
              </View>
            </View>

            <Text style={styles.label}>存到哪一邊</Text>
            <View style={styles.kindRow}>
              {KINDS.map((kind) => {
                const active = kinds.includes(kind);
                return (
                  <TouchableOpacity
                    key={kind}
                    style={[styles.kindBtn, active && styles.kindBtnActive]}
                    onPress={() => toggleKind(kind)}
                    activeOpacity={0.85}
                  >
                    <Text
                      style={[
                        styles.kindText,
                        active && styles.kindTextActive,
                      ]}
                    >
                      {INSPIRATION_KIND_LABEL[kind]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              style={styles.alsoRow}
              onPress={toggleOther}
              activeOpacity={0.7}
            >
              <View
                style={[
                  styles.checkbox,
                  otherSelected && styles.checkboxOn,
                ]}
              >
                {otherSelected ? (
                  <Text style={styles.checkText}>✓</Text>
                ) : null}
              </View>
              <Text style={styles.alsoText}>
                同時加入{INSPIRATION_KIND_LABEL[otherKind]}
              </Text>
            </TouchableOpacity>

            {kinds.map((kind) => {
              const list = INSPIRATION_SUBCATEGORIES[kind];
              const visibleList = more ? list : list.slice(0, 4);
              return (
                <View key={kind} style={styles.group}>
                  <Text style={styles.groupTitle}>
                    {INSPIRATION_KIND_LABEL[kind]}子分類
                  </Text>
                  <View style={styles.chips}>
                    {visibleList.map((row) => {
                      const active = subcats[kind] === row.key;
                      return (
                        <TouchableOpacity
                          key={row.key}
                          style={[styles.chip, active && styles.chipActive]}
                          onPress={() =>
                            setSubcats((prev) => ({
                              ...prev,
                              [kind]: active ? null : row.key,
                            }))
                          }
                          activeOpacity={0.8}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              active && styles.chipTextActive,
                            ]}
                          >
                            {row.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                    {list.length > 4 ? (
                      <TouchableOpacity
                        style={styles.moreChip}
                        onPress={() => setMore((value) => !value)}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.moreChipText}>
                          {more ? "收起" : "更多"}
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              );
            })}

            {error ? <Text style={styles.error}>{error}</Text> : null}
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity
              style={[styles.ghostBtn, saving !== null && { opacity: 0.5 }]}
              onPress={() => void submit("inbox")}
              disabled={saving !== null}
              activeOpacity={0.85}
            >
              <Text style={styles.ghostText}>先存著</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.primaryBtn, saving !== null && { opacity: 0.6 }]}
              onPress={() => void submit("saved")}
              disabled={saving !== null || kinds.length === 0}
              activeOpacity={0.85}
            >
              {saving === "saved" ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryText}>儲存</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = themedStyles((colors) => StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.42)" },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: Platform.OS === "ios" ? 30 : 18,
    maxHeight: "88%",
    ...shadow.raised,
  },
  sheetWeb: { maxWidth: PHONE_MAX_WIDTH, width: "100%", alignSelf: "center" },
  head: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  headTitle: { ...type.title, color: colors.text, fontSize: 20 },
  headSub: { fontSize: 11, color: colors.sub, marginTop: 4 },
  previewRow: { flexDirection: "row", gap: 12, alignItems: "center" },
  preview: {
    width: 84,
    height: 104,
    borderRadius: radius.md,
    backgroundColor: colors.chip,
  },
  previewEmpty: { alignItems: "center", justifyContent: "center" },
  previewEmoji: { fontSize: 28 },
  titleInput: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13,
    color: colors.text,
  },
  previewMeta: { fontSize: 11, color: colors.sub, marginTop: 8 },
  label: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.sub,
    marginTop: 18,
    marginBottom: 8,
  },
  kindRow: { flexDirection: "row", gap: 10 },
  kindBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    paddingVertical: 13,
    alignItems: "center",
  },
  kindBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  kindText: { fontSize: 14, fontWeight: "700", color: colors.text },
  kindTextActive: { color: "#fff" },
  alsoRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
  checkbox: {
    width: 16,
    height: 16,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: colors.faint,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkText: { color: "#fff", fontSize: 10, fontWeight: "800" },
  alsoText: { fontSize: 12, color: colors.sub, fontWeight: "600" },
  group: { marginTop: 14 },
  groupTitle: { fontSize: 11, fontWeight: "700", color: colors.sub, marginBottom: 7 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    borderRadius: radius.full,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 12, fontWeight: "600", color: colors.text },
  chipTextActive: { color: "#fff" },
  moreChip: { paddingHorizontal: 10, paddingVertical: 7 },
  moreChipText: { fontSize: 12, fontWeight: "700", color: colors.sub },
  error: { color: colors.danger, fontSize: 12, marginTop: 12 },
  footer: { flexDirection: "row", gap: 10, marginTop: 16 },
  ghostBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    borderRadius: radius.full,
    paddingVertical: 13,
    alignItems: "center",
  },
  ghostText: { fontSize: 13, fontWeight: "700", color: colors.text },
  primaryBtn: {
    flex: 1.4,
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    paddingVertical: 13,
    alignItems: "center",
  },
  primaryText: { fontSize: 13, fontWeight: "700", color: "#fff" },
}));
