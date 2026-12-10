import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { X } from "lucide-react-native";
import { http } from "../api";
import { MAKEUP_PARTS, MakeupCrop, MakeupPart } from "../types";
import { COLOR_FAMILIES } from "../color";
import { colors, radius, themedStyles, useThemeRefresh } from "../theme";

type Box = { x: number; y: number; w: number; h: number; color: string };

const DEFAULTS: Record<MakeupPart, Box> = {
  eye: { x: 0.18, y: 0.28, w: 0.64, h: 0.18, color: "" },
  lip: { x: 0.3, y: 0.6, w: 0.4, h: 0.14, color: "" },
  blush: { x: 0.12, y: 0.48, w: 0.3, h: 0.15, color: "" },
  base: { x: 0.14, y: 0.14, w: 0.72, h: 0.72, color: "" },
};

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export function CropEditor({
  visible,
  outfitId,
  imageUri,
  onClose,
  onSaved,
}: {
  visible: boolean;
  outfitId: number;
  imageUri: string;
  onClose: () => void;
  onSaved: (crops: MakeupCrop[]) => void;
}) {
  useThemeRefresh();
  const [part, setPart] = useState<MakeupPart>("eye");
  const [boxes, setBoxes] = useState<Record<MakeupPart, Box>>(DEFAULTS);
  const [enabled, setEnabled] = useState<Record<MakeupPart, boolean>>({
    eye: false,
    lip: false,
    blush: false,
    base: false,
  });
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const start = useRef<Box>(DEFAULTS.eye);

  useEffect(() => {
    if (!visible) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPart("eye");
    setError("");
    setBoxes(DEFAULTS);
    setEnabled({ eye: false, lip: false, blush: false, base: false });
    setLoading(true);
    http
      .get<MakeupCrop[]>(`/api/outfits/${outfitId}/crops`)
      .then((rows) => {
        const next = { ...DEFAULTS };
        const on = { eye: false, lip: false, blush: false, base: false };
        rows.forEach((row) => {
          next[row.part] = {
            x: row.x,
            y: row.y,
            w: row.w,
            h: row.h,
            color: row.color_family,
          };
          on[row.part] = true;
        });
        setBoxes(next);
        setEnabled(on);
      })
      .catch(() => {
        // 尚未框選過
      })
      .finally(() => setLoading(false));
  }, [visible, outfitId]);

  const box = boxes[part];

  const drag = useMemo(
    () =>
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          start.current = box;
          setEnabled((prev) => ({ ...prev, [part]: true }));
        },
        onPanResponderMove: (_, gesture) => {
          if (size.width <= 0 || size.height <= 0) return;
          setBoxes((prev) => {
            const current = prev[part];
            return {
              ...prev,
              [part]: {
                ...current,
                x: clamp(
                  start.current.x + gesture.dx / size.width,
                  0,
                  1 - current.w
                ),
                y: clamp(
                  start.current.y + gesture.dy / size.height,
                  0,
                  1 - current.h
                ),
              },
            };
          });
        },
      }),
    [box, part, size.height, size.width]
  );

  const resize = useMemo(
    () =>
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          start.current = box;
          setEnabled((prev) => ({ ...prev, [part]: true }));
        },
        onPanResponderMove: (_, gesture) => {
          if (size.width <= 0 || size.height <= 0) return;
          setBoxes((prev) => {
            const current = prev[part];
            return {
              ...prev,
              [part]: {
                ...current,
                w: clamp(
                  start.current.w + gesture.dx / size.width,
                  0.08,
                  1 - current.x
                ),
                h: clamp(
                  start.current.h + gesture.dy / size.height,
                  0.06,
                  1 - current.y
                ),
              },
            };
          });
        },
      }),
    [box, part, size.height, size.width]
  );

  async function save() {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const payload = MAKEUP_PARTS.filter((item) => enabled[item.key]).map(
        (item) => {
          const value = boxes[item.key];
          return {
            part: item.key,
            x: value.x,
            y: value.y,
            w: value.w,
            h: value.h,
            color_family: value.color,
          };
        }
      );
      const rows = await http.put<MakeupCrop[]>(
        `/api/outfits/${outfitId}/crops`,
        { crops: payload }
      );
      onSaved(rows);
      onClose();
    } catch (e: any) {
      setError(e?.message || "儲存框選失敗");
    } finally {
      setSaving(false);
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
              <Text style={styles.title}>框選部位</Text>
              <Text style={styles.sub}>
                拖曳框移動，右下角調整大小；可略過不框。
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

          <View style={styles.parts}>
            {MAKEUP_PARTS.map((item) => {
              const active = part === item.key;
              return (
                <Pressable
                  key={item.key}
                  style={[styles.partChip, active && styles.partChipActive]}
                  onPress={() => setPart(item.key)}
                >
                  <Text
                    style={[
                      styles.partText,
                      active && styles.partTextActive,
                    ]}
                  >
                    {item.label}
                    {enabled[item.key] ? " ✓" : ""}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View
            style={styles.canvas}
            onLayout={(event) =>
              setSize({
                width: event.nativeEvent.layout.width,
                height: event.nativeEvent.layout.height,
              })
            }
          >
            <Image source={{ uri: imageUri }} style={styles.image} resizeMode="cover" />
            {MAKEUP_PARTS.map((item) => {
              const value = boxes[item.key];
              const active = part === item.key;
              return (
                <View
                  key={item.key}
                  pointerEvents={active ? "auto" : "none"}
                  style={[
                    styles.box,
                    {
                      left: value.x * size.width,
                      top: value.y * size.height,
                      width: value.w * size.width,
                      height: value.h * size.height,
                      borderColor: active
                        ? "#fff"
                        : "rgba(255,255,255,0.35)",
                      backgroundColor: active
                        ? "rgba(255,255,255,0.08)"
                        : "transparent",
                    },
                  ]}
                  {...(active ? drag.panHandlers : {})}
                >
                  <View
                    style={[styles.boxLabel, active && styles.boxLabelActive]}
                  >
                    <Text style={styles.boxLabelText}>
                      {item.label}
                    </Text>
                  </View>
                  {active ? (
                    <View
                      style={styles.handle}
                      {...resize.panHandlers}
                    />
                  ) : null}
                </View>
              );
            })}
            {loading ? (
              <View style={styles.loading}>
                <ActivityIndicator color="#fff" />
              </View>
            ) : null}
          </View>

          <Text style={styles.colorLabel}>這個部位的色系</Text>
          <View style={styles.colors}>
            {COLOR_FAMILIES.map((swatch) => {
              const active = box.color === swatch.key;
              return (
                <Pressable
                  key={swatch.key}
                  style={[styles.colorChip, active && styles.colorChipActive]}
                  onPress={() => {
                    setBoxes((prev) => ({
                      ...prev,
                      [part]: { ...prev[part], color: swatch.key },
                    }));
                    setEnabled((prev) => ({ ...prev, [part]: true }));
                  }}
                >
                  <View
                    style={[
                      styles.colorDot,
                      { backgroundColor: swatch.hex },
                    ]}
                  />
                  <Text
                    style={[
                      styles.colorText,
                      active && styles.colorTextActive,
                    ]}
                  >
                    {swatch.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <View style={styles.footer}>
            <Pressable style={styles.ghost} onPress={onClose}>
              <Text style={styles.ghostText}>略過</Text>
            </Pressable>
            <Pressable
              style={[styles.save, saving && { opacity: 0.6 }]}
              onPress={() => void save()}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.saveText}>儲存框選</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = themedStyles((themeColors) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.55)",
      alignItems: "center",
      justifyContent: "center",
      padding: 18,
    },
    card: {
      width: "100%",
      maxWidth: 520,
      maxHeight: "92%",
      backgroundColor: themeColors.card,
      borderRadius: radius.xl,
      padding: 16,
      gap: 9,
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
    parts: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    partChip: {
      height: 30,
      paddingHorizontal: 12,
      borderRadius: radius.full,
      backgroundColor: themeColors.chip,
      alignItems: "center",
      justifyContent: "center",
    },
    partChipActive: { backgroundColor: themeColors.primary },
    partText: { fontSize: 10.5, fontWeight: "700", color: themeColors.sub },
    partTextActive: { color: "#fff", fontWeight: "800" },
    canvas: {
      width: "100%",
      aspectRatio: 3 / 4,
      borderRadius: radius.lg,
      overflow: "hidden",
      backgroundColor: "#111",
    },
    image: { width: "100%", height: "100%" },
    box: {
      position: "absolute",
      borderWidth: 2,
      borderRadius: 4,
    },
    boxLabel: {
      position: "absolute",
      left: 3,
      top: 3,
      paddingHorizontal: 5,
      paddingVertical: 2,
      borderRadius: 4,
      backgroundColor: "rgba(0,0,0,0.5)",
    },
    boxLabelActive: { backgroundColor: "rgba(0,0,0,0.7)" },
    boxLabelText: { fontSize: 9, fontWeight: "700", color: "#fff" },
    handle: {
      position: "absolute",
      right: -7,
      bottom: -7,
      width: 16,
      height: 16,
      borderRadius: 8,
      borderWidth: 2,
      borderColor: "#fff",
      backgroundColor: "rgba(0,0,0,0.5)",
    },
    loading: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: "rgba(0,0,0,0.25)",
    },
    colorLabel: {
      fontSize: 10.5,
      fontWeight: "800",
      color: themeColors.text,
      marginTop: 2,
    },
    colors: { flexDirection: "row", flexWrap: "wrap", gap: 5 },
    colorChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      height: 28,
      paddingHorizontal: 8,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: themeColors.border,
      backgroundColor: themeColors.card,
    },
    colorChipActive: { backgroundColor: themeColors.chip },
    colorDot: {
      width: 12,
      height: 12,
      borderRadius: 6,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: "rgba(0,0,0,0.15)",
    },
    colorText: { fontSize: 9.5, fontWeight: "600", color: themeColors.sub },
    colorTextActive: { color: themeColors.text, fontWeight: "800" },
    error: { fontSize: 10.5, color: themeColors.danger },
    footer: { flexDirection: "row", gap: 8, marginTop: 2 },
    ghost: {
      flex: 1,
      height: 42,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: themeColors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    ghostText: { fontSize: 11.5, fontWeight: "800", color: themeColors.text },
    save: {
      flex: 1,
      height: 42,
      borderRadius: radius.full,
      backgroundColor: themeColors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    saveText: { fontSize: 11.5, fontWeight: "800", color: "#fff" },
  })
);
