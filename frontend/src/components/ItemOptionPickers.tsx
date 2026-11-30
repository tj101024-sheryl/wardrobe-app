import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { BRAND_SUGGESTIONS } from "../types";
import { COLOR_FAMILIES } from "../color";
import { loadBrandOptions, saveBrandOptions } from "../brands";
import { colors, radius, shadow, themedStyles } from "../theme";

type BrandPickerProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  showInput?: boolean;
};

export function BrandPicker({
  value,
  onChange,
  placeholder = "品牌，例如：UNIQLO",
  showInput = true,
}: BrandPickerProps) {
  const [options, setOptions] = useState<string[]>([...BRAND_SUGGESTIONS]);
  const [editing, setEditing] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    void loadBrandOptions().then(setOptions);
  }, []);

  function persist(next: string[]) {
    setOptions(next);
    void saveBrandOptions(next);
  }

  function addBrand() {
    const next = draft.trim();
    if (!next) return;
    const exists = options.some(
      (option) => option.toUpperCase() === next.toUpperCase()
    );
    if (!exists) persist([...options, next]);
    onChange(next);
    setDraft("");
    setModalOpen(false);
  }

  function removeBrand(target: string) {
    const run = () => {
      persist(options.filter((option) => option !== target));
      if (value.trim().toUpperCase() === target.toUpperCase()) onChange("");
    };
    if (Platform.OS === "web") {
      if (
        typeof window !== "undefined" &&
        window.confirm(`要移除品牌「${target}」嗎？`)
      ) {
        run();
      }
      return;
    }
    Alert.alert("刪除品牌", `要移除「${target}」嗎？`, [
      { text: "取消", style: "cancel" },
      { text: "刪除", style: "destructive", onPress: run },
    ]);
  }

  const displayOptions = useMemo(() => {
    const current = value.trim();
    if (
      current &&
      !options.some(
        (option) => option.toUpperCase() === current.toUpperCase()
      )
    ) {
      return [current, ...options];
    }
    return options;
  }, [options, value]);

  return (
    <>
      {showInput ? (
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={colors.faint}
          autoCapitalize="characters"
        />
      ) : null}
      <View style={styles.brandHead}>
        <Text style={styles.fieldLabel}>品牌選項</Text>
        <TouchableOpacity
          onPress={() => setEditing((current) => !current)}
          activeOpacity={0.7}
        >
          <Text style={styles.brandEdit}>{editing ? "完成" : "編輯"}</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.brandChips}>
        {displayOptions.map((option) => {
          const active = value.trim().toUpperCase() === option.toUpperCase();
          return (
            <TouchableOpacity
              key={option}
              style={[
                styles.brandChip,
                active && styles.brandChipActive,
                editing && styles.brandChipEditing,
              ]}
              onPress={() =>
                editing ? removeBrand(option) : onChange(active ? "" : option)
              }
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.brandChipText,
                  active && styles.brandChipTextActive,
                ]}
              >
                {option}
              </Text>
              {editing ? (
                <Text
                  style={[
                    styles.brandChipRemove,
                    active && styles.brandChipRemoveActive,
                  ]}
                >
                  ×
                </Text>
              ) : null}
            </TouchableOpacity>
          );
        })}
        <TouchableOpacity
          style={styles.brandAddChip}
          onPress={() => setModalOpen(true)}
          activeOpacity={0.8}
        >
          <Text style={styles.brandAddText}>＋ 新增</Text>
        </TouchableOpacity>
      </View>

      <Modal
        visible={modalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setModalOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setModalOpen(false)}
        >
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>新增品牌</Text>
            <Text style={styles.modalHint}>
              輸入品牌名稱，之後就能直接點選。
            </Text>
            <TextInput
              style={styles.input}
              value={draft}
              onChangeText={setDraft}
              placeholder="例如：UNIQLO"
              placeholderTextColor={colors.faint}
              autoCapitalize="characters"
              autoFocus
              onSubmitEditing={addBrand}
            />
            <TouchableOpacity
              style={[styles.modalDone, !draft.trim() && { opacity: 0.45 }]}
              onPress={addBrand}
              disabled={!draft.trim()}
              activeOpacity={0.85}
            >
              <Text style={styles.modalDoneText}>新增</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

type ColorPickerProps = {
  value: string;
  family: string;
  onChange: (label: string, family: string, hex: string) => void;
};

export function ColorPicker({ value, family, onChange }: ColorPickerProps) {
  const [open, setOpen] = useState(false);
  const active = COLOR_FAMILIES.find((swatch) => swatch.key === family) ?? null;

  function pick(key: string, label: string, hex: string) {
    if (family === key) {
      onChange("", "", "");
      return;
    }
    onChange(label, key, hex);
  }

  return (
    <>
      <View style={styles.colorHead}>
        <Text style={styles.fieldLabel}>顏色</Text>
        <Text style={styles.colorHint}>從顏色牆選</Text>
      </View>
      <TouchableOpacity
        style={styles.colorSummary}
        onPress={() => setOpen((current) => !current)}
        activeOpacity={0.8}
      >
        <View style={styles.colorSummaryLeft}>
          <View
            style={[
              styles.colorPreview,
              { backgroundColor: active ? active.hex : "#e9e7e2" },
            ]}
          />
          <Text style={styles.colorSummaryText}>
            {active
              ? `${active.label}色`
              : value
              ? `目前：${value}`
              : "尚未選擇顏色"}
          </Text>
        </View>
        {open ? (
          <ChevronUp size={18} color={colors.sub} />
        ) : (
          <ChevronDown size={18} color={colors.sub} />
        )}
      </TouchableOpacity>
      {open ? (
        <View style={styles.swatchGrid}>
          {COLOR_FAMILIES.map((swatch) => {
            const isActive = family === swatch.key;
            return (
              <TouchableOpacity
                key={swatch.key}
                style={styles.swatchItem}
                onPress={() => pick(swatch.key, swatch.label, swatch.hex)}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.swatchCircle,
                    { backgroundColor: swatch.hex },
                    isActive && styles.swatchCircleActive,
                  ]}
                />
                <Text
                  style={[
                    styles.swatchLabel,
                    isActive && styles.swatchLabelActive,
                  ]}
                >
                  {swatch.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : null}
    </>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    input: {
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 15,
      color: colors.text,
    },
    brandHead: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: 10,
      marginBottom: 6,
    },
    fieldLabel: { fontSize: 12, fontWeight: "700", color: colors.sub },
    brandEdit: { fontSize: 11, fontWeight: "700", color: colors.sub },
    brandChips: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 7,
      marginBottom: 9,
    },
    brandChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      borderRadius: radius.full,
      paddingHorizontal: 14,
      paddingVertical: 8,
    },
    brandChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    brandChipEditing: {
      borderColor: colors.faint,
      borderStyle: "dashed",
    },
    brandChipText: { fontSize: 12, color: colors.text, fontWeight: "600" },
    brandChipTextActive: { color: "#fff" },
    brandChipRemove: {
      fontSize: 13,
      lineHeight: 15,
      color: colors.danger,
      fontWeight: "800",
    },
    brandChipRemoveActive: { color: "#fff" },
    brandAddChip: {
      borderWidth: 1,
      borderColor: colors.border,
      borderStyle: "dashed",
      borderRadius: radius.full,
      paddingHorizontal: 14,
      paddingVertical: 8,
    },
    brandAddText: { fontSize: 12, color: colors.sub, fontWeight: "700" },
    colorHead: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: 2,
      marginBottom: 6,
    },
    colorHint: { fontSize: 10.5, color: colors.faint },
    colorSummary: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      paddingHorizontal: 12,
      paddingVertical: 11,
      marginBottom: 8,
    },
    colorSummaryLeft: { flexDirection: "row", alignItems: "center", gap: 9 },
    colorPreview: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    colorSummaryText: { fontSize: 13, fontWeight: "600", color: colors.text },
    swatchGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
      marginBottom: 6,
    },
    swatchItem: { width: 52, alignItems: "center", gap: 5 },
    swatchCircle: {
      width: 34,
      height: 34,
      borderRadius: 17,
      borderWidth: 2,
      borderColor: "transparent",
    },
    swatchCircleActive: { borderColor: colors.primary },
    swatchLabel: { fontSize: 10.5, color: colors.sub, fontWeight: "500" },
    swatchLabelActive: { color: colors.text, fontWeight: "700" },
    modalBackdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.45)",
      justifyContent: "center",
      paddingHorizontal: 24,
    },
    modalCard: {
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      padding: 18,
      ...shadow.raised,
    },
    modalTitle: { fontSize: 17, fontWeight: "700", color: colors.text },
    modalHint: { fontSize: 11, color: colors.sub, marginTop: 4 },
    modalDone: {
      marginTop: 14,
      backgroundColor: colors.primary,
      borderRadius: radius.md,
      paddingVertical: 12,
      alignItems: "center",
    },
    modalDoneText: { color: "#fff", fontWeight: "700", fontSize: 14 },
  })
);
