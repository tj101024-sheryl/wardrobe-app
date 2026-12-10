import React, { useCallback, useEffect, useMemo, useState } from "react";
import {View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { router, Stack, useFocusEffect } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { http } from "../api";
import { CATEGORY_LABEL, ColorExplore, ColorPaletteEntry, Item, Preferences } from "../types";
import {
  CATEGORY_GROUPS,
  COLOR_FAMILIES,
  colorGroupOf,
  colorLabel,
} from "../color";
import { ItemThumb } from "../components/ItemThumb";
import { OutfitPreview } from "../components/OutfitCanvas";
import ColorWheel from "../components/ColorWheel";
import { useResponsive } from "../responsive";
import { colors, radius, shadow, type , themedStyles, useThemeRefresh} from "../theme";

const EMPTY_ITEMS: Item[] = [];
const EMPTY_OUTFITS: ColorExplore["outfits"] = [];
const DEFAULT_PALETTE: ColorPaletteEntry[] = COLOR_FAMILIES.map((swatch) => ({
  hex: swatch.hex,
  family: swatch.key,
}));

export default function ColorWallScreen() {
  useThemeRefresh();
  const { contentWidth, isDesktop } = useResponsive();
  const frame = Math.min(contentWidth, 900);
  const contentW = frame - 36;
  const gap = 8;
  const swatchW = isDesktop
    ? Math.floor((236 - gap * 2) / 3)
    : Math.floor((contentW - gap * 5) / 6) - 1;
  const resultsW = isDesktop ? contentW - 260 : contentW;
  const itemW = (resultsW - gap * 2) / 3;
  const outfitW = (resultsW - gap) / 2;

  const [family, setFamily] = useState("beige");
  const [customHex, setCustomHex] = useState<string | null>(null);
  const [match, setMatch] = useState<"any" | "mono">("any");
  const [tab, setTab] = useState<"items" | "outfits">("items");
  const [group, setGroup] = useState("all");
  const [data, setData] = useState<ColorExplore | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [wheelOpen, setWheelOpen] = useState(false);
  const [palette, setPalette] = useState<ColorPaletteEntry[]>(DEFAULT_PALETTE);
  const [editPalette, setEditPalette] = useState(false);
  const [paletteTarget, setPaletteTarget] = useState<number | null>(null);
  const [wheelDragging, setWheelDragging] = useState(false);
  const wheelStart = useCallback(() => setWheelDragging(true), []);
  const wheelEnd = useCallback(() => setWheelDragging(false), []);

  const load = useCallback(async () => {
    try {
      setError("");
      setLoading(true);
      const query = customHex
        ? `color_hex=${encodeURIComponent(customHex)}`
        : `color_family=${encodeURIComponent(family)}`;
      const res = await http.get<ColorExplore>(
        `/api/explore/color?${query}&match=${match}`
      );
      setData(res);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [family, customHex, match]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const prefs = await http.get<Preferences>("/api/preferences");
        if (!alive) return;
        const saved = Array.isArray(prefs.color_palette)
          ? prefs.color_palette.filter(
              (entry) =>
                entry &&
                typeof entry.hex === "string" &&
                entry.hex.startsWith("#")
            )
          : [];
        if (saved.length) setPalette(saved);
      } catch {
        // 讀不到偏好時使用預設色盤
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const items = data?.items ?? EMPTY_ITEMS;
  const outfits = data?.outfits ?? EMPTY_OUTFITS;
  const visibleItems = useMemo(
    () => (group === "all" ? items : items.filter((i) => colorGroupOf(i) === group)),
    [items, group]
  );
  const activeLabel = customHex
    ? `自訂色 ${customHex}`
    : `${colorLabel(data?.color_family ?? family)}色`;

  function pickFamily(key: string) {
    setFamily(key);
    setCustomHex(null);
    setGroup("all");
  }

  function pickPaletteEntry(entry: ColorPaletteEntry) {
    if (entry.family) {
      pickFamily(entry.family);
      return;
    }
    setCustomHex(entry.hex);
    setFamily("");
    setGroup("all");
    setTab("items");
  }

  function savePalette(next: ColorPaletteEntry[]) {
    setPalette(next);
    void http
      .patch("/api/preferences", { color_palette: next })
      .catch(() => setError("色盤儲存失敗，請稍後再試"));
  }

  function openPaletteWheel(index: number) {
    setPaletteTarget(index);
    setWheelOpen(true);
  }

  function familyForHex(hex: string): string | null {
    return (
      COLOR_FAMILIES.find(
        (swatch) => swatch.hex.toLowerCase() === hex.toLowerCase()
      )?.key ?? null
    );
  }

  function applyColor(hex: string) {
    if (paletteTarget === null) return;
    if (paletteTarget === -1) {
      const entry = {
        hex: hex.toUpperCase(),
        family: familyForHex(hex),
      };
      savePalette([...palette, entry]);
      pickPaletteEntry(entry);
    } else {
      const entry = {
        hex: hex.toUpperCase(),
        family: familyForHex(hex),
      };
      const next = palette.map((row, index) =>
        index === paletteTarget ? entry : row
      );
      savePalette(next);
      pickPaletteEntry(entry);
    }
    setWheelOpen(false);
    setPaletteTarget(null);
    setWheelDragging(false);
  }

  function removePalette(index: number) {
    if (palette.length <= 1) return;
    const next = palette.filter((_, rowIndex) => rowIndex !== index);
    const removed = palette[index];
    const active =
      (customHex && customHex.toLowerCase() === removed.hex.toLowerCase()) ||
      (!customHex && !!removed.family && removed.family === family);
    savePalette(next);
    if (active) pickPaletteEntry(next[0]);
  }

  function resetPalette() {
    savePalette(DEFAULT_PALETTE);
    setEditPalette(false);
    pickPaletteEntry(DEFAULT_PALETTE[0]);
  }

  function renderItem(item: Item) {
    return (
      <TouchableOpacity
        key={item.id}
        style={{ width: itemW }}
        onPress={() => router.push(`/item/${item.id}`)}
        activeOpacity={0.85}
      >
        <ItemThumb item={item} size={itemW} />
        <Text style={styles.itemName} numberOfLines={1}>
          {item.name || "未命名"}
        </Text>
        <Text style={styles.itemMeta} numberOfLines={1}>
          {CATEGORY_LABEL[item.category] || item.category}
          {item.color ? ` · ${item.color}` : ""}
        </Text>
      </TouchableOpacity>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ padding: 18, paddingBottom: 44 }}
      scrollEnabled={!wheelDragging}
    >
      <Stack.Screen options={{ headerShown: !isDesktop }} />
      {isDesktop ? (
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          activeOpacity={0.7}
          accessibilityLabel="返回"
        >
          <ChevronLeft size={16} color={colors.sub} strokeWidth={2.2} />
          <Text style={styles.backText}>返回</Text>
        </TouchableOpacity>
      ) : null}
      <Text style={styles.title}>顏色牆</Text>
      <Text style={styles.sub}>先選一個顏色，再看這個顏色有哪些衣服與穿搭</Text>

      <View style={[styles.body, isDesktop && styles.bodyDesktop]}>
      <View style={[styles.paletteCol, isDesktop && styles.paletteColDesktop]}>
      <View style={styles.paletteHead}>
        <Text style={styles.paletteHint}>
          {editPalette
            ? "點色塊替換顏色，按＋新增色塊"
            : "點色塊看這個顏色有哪些衣服與穿搭"}
        </Text>
        <View style={styles.paletteActions}>
          {editPalette ? (
            <TouchableOpacity onPress={resetPalette} activeOpacity={0.7}>
              <Text style={styles.resetLink}>重設預設</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            onPress={() => {
              setEditPalette((value) => !value);
              setPaletteTarget(null);
              setWheelOpen(false);
              setWheelDragging(false);
            }}
            activeOpacity={0.7}
          >
            <Text style={styles.editLink}>
              {editPalette ? "完成" : "編輯顏色"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.swatchGrid}>
        {palette.map((entry, index) => {
          const active = customHex
            ? customHex.toLowerCase() === entry.hex.toLowerCase()
            : !!entry.family && entry.family === family;
          const label = entry.family
            ? `${colorLabel(entry.family)}色`
            : `自訂色 ${entry.hex}`;
          return (
            <View
              key={`${entry.hex}-${index}`}
              style={[styles.swatchWrap, { width: swatchW }]}
            >
              <TouchableOpacity
                style={[
                  styles.swatch,
                  {
                    width: swatchW,
                    height: swatchW,
                    backgroundColor: entry.hex,
                  },
                  active && styles.swatchActive,
                  editPalette && styles.swatchEditing,
                ]}
                onPress={() =>
                  editPalette
                    ? openPaletteWheel(index)
                    : pickPaletteEntry(entry)
                }
                activeOpacity={0.85}
                accessibilityLabel={
                  editPalette ? `替換${label}` : `查看${label}`
                }
              >
                {editPalette ? (
                  <Text style={styles.swatchEditBadge}>✎</Text>
                ) : active ? (
                  <Text style={styles.swatchCheck}>✓</Text>
                ) : null}
              </TouchableOpacity>
              {editPalette && palette.length > 1 ? (
                <TouchableOpacity
                  style={styles.swatchDelete}
                  onPress={() => removePalette(index)}
                  activeOpacity={0.8}
                  accessibilityLabel={`移除${label}`}
                >
                  <Text style={styles.swatchDeleteText}>×</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          );
        })}

        {editPalette ? (
          <TouchableOpacity
            style={[styles.addSwatch, { width: swatchW, height: swatchW }]}
            onPress={() => openPaletteWheel(-1)}
            activeOpacity={0.8}
            accessibilityLabel="新增色塊"
          >
            <Text style={styles.addSwatchPlus}>＋</Text>
            <Text style={styles.addSwatchText}>新增</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {wheelOpen ? (
        <View style={styles.wheelCard}>
          <Text style={styles.wheelTitle}>
            {paletteTarget === -1 ? "新增色塊" : "替換色塊"}
          </Text>
          <ColorWheel
            onApply={applyColor}
            onInteractStart={wheelStart}
            onInteractEnd={wheelEnd}
          />
        </View>
      ) : null}
      </View>

      <View style={[styles.resultsCol, isDesktop && styles.resultsColDesktop]}>
      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tab, tab === "items" && styles.tabActive]}
          onPress={() => setTab("items")}
          activeOpacity={0.85}
        >
          <Text
            style={[styles.tabText, tab === "items" && styles.tabTextActive]}
          >
            衣服 {items.length}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, tab === "outfits" && styles.tabActive]}
          onPress={() => setTab("outfits")}
          activeOpacity={0.85}
        >
          <Text
            style={[styles.tabText, tab === "outfits" && styles.tabTextActive]}
          >
            穿搭 {outfits.length}
          </Text>
        </TouchableOpacity>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {loading ? (
        <ActivityIndicator style={{ marginTop: 32 }} color={colors.text} />
      ) : tab === "items" ? (
        <>
          <Text style={styles.sectionSub}>
            目前顯示：{activeLabel} · 衣服與品項
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.filterScroll}
            contentContainerStyle={styles.filterRow}
          >
            {CATEGORY_GROUPS.map((option) => {
              const active = group === option.key;
              return (
                <TouchableOpacity
                  key={option.key}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setGroup(option.key)}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[styles.chipText, active && styles.chipTextActive]}
                  >
                    {option.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {visibleItems.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>這個顏色還沒有衣服</Text>
              <Text style={styles.emptySub}>
                換一個顏色，或到衣櫃新增這個顏色的單品
              </Text>
            </View>
          ) : (
            <View style={styles.grid}>
              {visibleItems.map(renderItem)}
            </View>
          )}
        </>
      ) : (
        <>
          <Text style={styles.sectionSub}>目前顯示：{activeLabel} · 你的穿搭</Text>
          <View style={styles.matchRow}>
            <TouchableOpacity
              style={[styles.matchBtn, match === "any" && styles.matchActive]}
              onPress={() => setMatch("any")}
              activeOpacity={0.85}
            >
              <Text
                style={[
                  styles.matchText,
                  match === "any" && styles.matchTextActive,
                ]}
              >
                一整套（含此色）
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.matchBtn, match === "mono" && styles.matchActive]}
              onPress={() => setMatch("mono")}
              activeOpacity={0.85}
            >
              <Text
                style={[
                  styles.matchText,
                  match === "mono" && styles.matchTextActive,
                ]}
              >
                單色穿搭
              </Text>
            </TouchableOpacity>
          </View>

          {outfits.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>這個顏色還沒有穿搭</Text>
              <Text style={styles.emptySub}>
                {match === "mono"
                  ? "試試「一整套」，或先記錄一套以這個顏色為主的穿搭"
                  : "先記錄一套包含這個顏色的穿搭"}
              </Text>
            </View>
          ) : (
            <View style={styles.grid}>
              {outfits.map((outfit) => (
                <TouchableOpacity
                  key={outfit.id}
                  style={{ width: outfitW }}
                  onPress={() => router.push(`/outfit/${outfit.id}`)}
                  activeOpacity={0.88}
                >
                  <OutfitPreview outfit={outfit} size={outfitW} />
                  <Text style={styles.itemName} numberOfLines={1}>
                    {outfit.title || relativeLabel(outfit.date)}
                  </Text>
                  <Text style={styles.itemMeta} numberOfLines={1}>
                    {relativeLabel(outfit.date)} · {outfit.items.length} 件
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </>
      )}
      </View>
      </View>
    </ScrollView>
  );
}

function relativeLabel(value: string): string {
  const today = new Date();
  const ymdToday = `${today.getFullYear()}-${String(
    today.getMonth() + 1
  ).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  if (value === ymdToday) return "今天";
  const [, m, d] = value.split("-");
  return `${Number(m)}/${Number(d)}`;
}

const styles = themedStyles((colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  backBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    alignSelf: "flex-start",
    paddingVertical: 4,
    marginBottom: 6,
  },
  backText: { fontSize: 11, fontWeight: "700", color: colors.sub },
  title: { ...type.display, color: colors.text },
  sub: { ...type.caption, color: colors.sub, marginTop: 5, lineHeight: 18 },
  body: {},
  bodyDesktop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 24,
    marginTop: 18,
  },
  paletteCol: {},
  paletteColDesktop: { width: 236, flexShrink: 0 },
  resultsCol: {},
  resultsColDesktop: { flex: 1, minWidth: 0 },
  paletteHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginTop: 16,
  },
  paletteHint: { flex: 1, fontSize: 10.5, color: colors.faint },
  paletteActions: { flexDirection: "row", alignItems: "center", gap: 12 },
  resetLink: { fontSize: 11, fontWeight: "600", color: colors.sub },
  editLink: { fontSize: 11, fontWeight: "700", color: colors.text },
  swatchGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10,
  },
  swatchWrap: { position: "relative" },
  swatch: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  swatchActive: {
    borderWidth: 2.5,
    borderColor: colors.primary,
  },
  swatchEditing: {
    borderStyle: "dashed",
    borderWidth: 1.5,
    borderColor: "rgba(0,0,0,0.35)",
  },
  swatchCheck: { color: "#fff", fontSize: 14, fontWeight: "800" },
  swatchEditBadge: {
    color: "rgba(255,255,255,0.92)",
    fontSize: 13,
    fontWeight: "800",
  },
  swatchDelete: {
    position: "absolute",
    top: -6,
    right: -6,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  swatchDeleteText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "800",
    lineHeight: 14,
  },
  addSwatch: {
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.faint,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#faf9f7",
    gap: 1,
  },
  addSwatchPlus: { fontSize: 18, color: colors.sub, lineHeight: 20 },
  addSwatchText: { fontSize: 9, color: colors.sub, fontWeight: "700" },
  tabs: {
    flexDirection: "row",
    backgroundColor: colors.chip,
    borderRadius: radius.full,
    padding: 3,
    marginTop: 20,
  },
  tab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radius.full,
    alignItems: "center",
  },
  tabActive: { backgroundColor: colors.primary },
  tabText: { fontSize: 12, color: colors.sub, fontWeight: "700" },
  tabTextActive: { color: "#fff" },
  sectionSub: { fontSize: 10, color: colors.faint, marginTop: 12 },
  filterScroll: { marginTop: 10, flexGrow: 0 },
  filterRow: { gap: 7, paddingRight: 8 },
  chip: {
    backgroundColor: colors.chip,
    borderRadius: radius.full,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipActive: { backgroundColor: colors.primary },
  chipText: { fontSize: 11, color: colors.sub, fontWeight: "600" },
  chipTextActive: { color: "#fff" },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 14,
  },
  itemName: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.text,
    marginTop: 6,
  },
  itemMeta: { fontSize: 10, color: colors.sub, marginTop: 2 },
  matchRow: { flexDirection: "row", gap: 8, marginTop: 10 },
  matchBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    borderRadius: radius.full,
    paddingVertical: 9,
    alignItems: "center",
  },
  matchActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  matchText: { fontSize: 11, color: colors.sub, fontWeight: "600" },
  matchTextActive: { color: "#fff" },
  empty: { alignItems: "center", paddingVertical: 42, paddingHorizontal: 20 },
  emptyTitle: { ...type.heading, color: colors.text, fontSize: 15 },
  emptySub: {
    ...type.caption,
    color: colors.sub,
    textAlign: "center",
    marginTop: 7,
    lineHeight: 18,
  },
  error: { color: colors.danger, marginTop: 12, fontSize: 12 },
  wheelCard: {
    marginTop: 12,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 18,
    paddingHorizontal: 12,
    alignItems: "center",
    ...shadow.soft,
  },
  wheelTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.text,
    marginBottom: 6,
  },
}));
