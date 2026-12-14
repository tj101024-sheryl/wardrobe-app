import React, { useCallback, useMemo, useState } from "react";
import {View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  Platform,
  ScrollView,
  Modal,
  Pressable,
  Alert,
  Image,
} from "react-native";
import { useFocusEffect, router } from "expo-router";
import { BarChart3, Search, Shirt } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { http } from "../api";
import {
  ITEM_TYPES,
  categoryIcon,
  usageLabel,
  efficaciesOf,
  hasEfficacyFields,
  Item,
  ServerCategory,
  fullUrl,
} from "../types";
import { useCategoryTree } from "../useCategories";
import { colorLabel } from "../color";
import { useResponsive } from "../responsive";
import { colors, radius, shadow, type , themedStyles, useThemeRefresh} from "../theme";

export default function WardrobeScreen() {
  useThemeRefresh();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<Item[]>([]);
  const [itemType, setItemType] = useState<string>("clothes");
  // 左側選中的第二層分類；null＝全部
  const [rootId, setRootId] = useState<number | null>(null);
  // 右側選中的第三層分類 key；null＝整個第二層
  const [leafKey, setLeafKey] = useState<string | null>(null);
  const [efficacyFilter, setEfficacyFilter] = useState("");
  const [brandFilter, setBrandFilter] = useState("");
  const [brandOpen, setBrandOpen] = useState(false);
  const [colorFilter, setColorFilter] = useState("");
  const [colorOpen, setColorOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [manage, setManage] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const { isDesktop, contentWidth } = useResponsive();
  const gridGap = isDesktop ? 16 : 12;
  const gridWidth = isDesktop ? Math.max(contentWidth - 180, 520) : contentWidth;
  const numColumns = isDesktop
    ? Math.max(2, Math.floor((gridWidth + gridGap) / (170 + gridGap)))
    : 2;
  const cardMaxWidth = isDesktop
    ? (gridWidth - gridGap * (numColumns - 1)) / numColumns
    : (contentWidth - 128 - gridGap * (numColumns - 1)) / numColumns;
  const tileWidth = Math.max(70, (contentWidth - 100 - 44) / 3);

  const { cats, tree, labelOf, fullLabelOf, keysOfBranch, reload: reloadCats } =
    useCategoryTree(itemType);

  const root = useMemo(
    () => tree.find((b) => b.root.id === rootId) ?? null,
    [tree, rootId]
  );
  const selectedRoot = root?.root ?? null;

  // 分類長按選單 / 對話框 / 併入
  const [catMenu, setCatMenu] = useState<ServerCategory | null>(null);
  const [inputModal, setInputModal] = useState<{
    mode: "add" | "rename";
    parentId?: number | null;
    catId?: number;
    text: string;
  } | null>(null);
  const [mergeSource, setMergeSource] = useState<ServerCategory | null>(null);

  function chooseType(key: string) {
    setItemType(key);
    setRootId(null);
    setLeafKey(null);
    setEfficacyFilter("");
    setBrandFilter("");
    setManage(false);
    // 舊大分類的物品不要留在畫面上，等新分類的資料回來。
    setItems([]);
    setLoading(true);
  }

  function chooseRoot(id: number | null) {
    setRootId(id);
    setLeafKey(null);
  }

  function openMenu(cat: ServerCategory) {
    setCatMenu(cat);
  }

  function notifyError(title: string, message: string) {
    if (Platform.OS === "web") {
      window.alert(`${title}\n${message}`);
    } else {
      Alert.alert(title, message);
    }
  }

  function submitInput() {
    if (!inputModal) return;
    const text = inputModal.text.trim();
    if (!text) return;
    const run = async () => {
      if (inputModal.mode === "add") {
        await http.post("/api/categories", {
          item_type: itemType,
          label: text,
          parent_id: inputModal.parentId ?? null,
        });
      } else if (inputModal.catId != null) {
        await http.patch(`/api/categories/${inputModal.catId}`, { label: text });
      }
      setInputModal(null);
      await reloadCats();
    };
    run().catch((e: any) => notifyError("失敗", e.message));
  }

  function deleteCat() {
    const cat = catMenu;
    setCatMenu(null);
    if (!cat) return;
    const n = catCount(cat);
    const unit = itemType === "clothes" ? "衣物" : "物品";
    const message =
      n > 0
        ? `確定要刪除「${cat.label}」嗎？\n${n} 件${unit}會移到「其他」。`
        : `確定要刪除「${cat.label}」嗎？`;
    const run = async () => {
      try {
        await http.del(`/api/categories/${cat.id}`);
        if (rootId === cat.id) chooseRoot(null);
        if (leafKey === cat.key) setLeafKey(null);
        await reloadCats();
      } catch (e: any) {
        notifyError("無法刪除", e.message);
      }
    };
    if (Platform.OS === "web") {
      if (window.confirm(message)) void run();
      return;
    }
    Alert.alert("刪除分類", message, [
      { text: "取消", style: "cancel" },
      { text: "刪除", style: "destructive", onPress: () => void run() },
    ]);
  }

  function pickMergeTarget(target: ServerCategory) {
    const source = mergeSource;
    setMergeSource(null);
    if (!source || source.id === target.id) return;
    (async () => {
      await http.post(`/api/categories/${source.id}/merge`, {
        target_id: target.id,
      });
      if (rootId === source.id) setRootId(target.id);
      if (leafKey === source.key) setLeafKey(target.key);
      await reloadCats();
    })().catch((e: any) => notifyError("失敗", e.message));
  }

  const load = useCallback(async () => {
    try {
      setError("");
      const params = new URLSearchParams();
      params.set("item_type", itemType);
      if (efficacyFilter) params.set("efficacy", efficacyFilter);
      const data = await http.get<Item[]>(`/api/items?${params.toString()}`);
      setItems(data);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [itemType, efficacyFilter]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // 後端只做 item_type / 功效篩選；分類、品牌與搜尋在前端組出來
  const visibleItems = useMemo(() => {
    const brandItems = brandFilter
      ? items.filter(
          (item) =>
            (item.brand || "").trim().toUpperCase() ===
            brandFilter.trim().toUpperCase()
        )
      : items;
    const keyword = search.trim().toLowerCase();
    const searched = keyword
      ? brandItems.filter(
          (item) =>
            (item.name || "").toLowerCase().includes(keyword) ||
            (item.brand || "").toLowerCase().includes(keyword)
        )
      : brandItems;
    const colored = colorFilter
      ? searched.filter(
          (item) => (item.color_family || item.color || "") === colorFilter
        )
      : searched;
    if (!rootId) return colored;
    const keys = keysOfBranch(rootId);
    if (leafKey) return colored.filter((i) => i.category === leafKey);
    return colored.filter((i) => keys.includes(i.category));
  }, [items, rootId, leafKey, keysOfBranch, brandFilter, search, colorFilter]);

  const brandCounts = useMemo(() => {
    const map = new Map<string, { brand: string; count: number }>();
    items.forEach((item) => {
      const label = (item.brand || "").trim();
      if (!label) return;
      const key = label.toUpperCase();
      const current = map.get(key);
      if (current) current.count += 1;
      else map.set(key, { brand: label, count: 1 });
    });
    return Array.from(map.values()).sort(
      (a, b) => b.count - a.count || a.brand.localeCompare(b.brand)
    );
  }, [items]);

  const colorOptions = useMemo(() => {
    const map = new Map<string, { key: string; label: string; count: number }>();
    items.forEach((item) => {
      const key = (item.color_family || item.color || "").trim();
      if (!key) return;
      const label = item.color_family ? colorLabel(item.color_family) : key;
      const current = map.get(key);
      if (current) current.count += 1;
      else map.set(key, { key, label, count: 1 });
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [items]);

  // 分類底下有幾件物品（第二層含所有子分類）
  const catCount = useCallback(
    (cat: ServerCategory) => {
      if (cat.parent_id == null) {
        const keys = keysOfBranch(cat.id);
        return items.filter((i) => keys.includes(i.category)).length;
      }
      return items.filter((i) => i.category === cat.key).length;
    },
    [items, keysOfBranch]
  );

  const mergeTargets = useMemo(() => {
    if (!mergeSource) return [];
    return cats.filter(
      (c) =>
        c.id !== mergeSource.id &&
        c.parent_id === mergeSource.parent_id &&
        c.item_type === mergeSource.item_type
    );
  }, [cats, mergeSource]);

  const efficacyOptions = efficaciesOf(itemType);
  const showFilter = hasEfficacyFields(itemType);

  function desktopItemTitle(item: Item) {
    const unnamed =
      !item.name || item.name === "未命名衣物" || item.name === "未命名";
    if (!unnamed) return item.name;
    const color =
      item.color || (item.color_family ? colorLabel(item.color_family) : "");
    const category = item.category ? fullLabelOf(item.category) : "";
    return [color, category].filter(Boolean).join("・") || "未命名衣物";
  }

  function renderMenuButton(cat: ServerCategory) {
    if (!manage) return null;
    return (
      <TouchableOpacity
        style={styles.moreBtn}
        onPress={() => openMenu(cat)}
        hitSlop={8}
        activeOpacity={0.7}
      >
        <Text style={styles.moreText}>⋯</Text>
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.header,
          isDesktop && styles.headerDesktop,
          !isDesktop && {
            paddingTop:
              Platform.OS === "web"
                ? Math.max(insets.top, 12) + 10
                : Math.max(insets.top, 32) + 22,
          },
        ]}
      >
        <View
          style={[styles.headerTop, isDesktop && styles.headerTopDesktop]}
        >
          {isDesktop ? (
            <View style={styles.dHeaderTitle}>
              <Text style={styles.dTitle}>我的衣櫥</Text>
              <Text style={styles.dCount}>{items.length} 件</Text>
            </View>
          ) : (
            <View>
              <Text style={styles.greeting} numberOfLines={1}>
                我的物品
              </Text>
              <Text style={styles.sub} numberOfLines={1}>
                {`${items.length} 件 · 隨手記錄每一天`}
              </Text>
            </View>
          )}
          <View style={styles.headerActions}>
            {isDesktop ? (
              <>
                <View style={[styles.searchBox, styles.searchBoxDesktop]}>
                  <Search size={16} color={colors.faint} strokeWidth={2} />
                  <TextInput
                    style={styles.searchInput}
                    value={search}
                    onChangeText={setSearch}
                    placeholder="搜尋名稱、品牌"
                    placeholderTextColor={colors.faint}
                  />
                </View>
                <TouchableOpacity
                  style={styles.insightBtn}
                  onPress={() => router.push("/insights")}
                  activeOpacity={0.8}
                  accessibilityLabel="衣櫃統計"
                >
                  <BarChart3 size={17} color={colors.sub} strokeWidth={2} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.dManageBtn}
                  onPress={() => setManage((m) => !m)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.dManageText}>
                    {manage ? "完成" : "管理"}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.dAddBtn}
                  onPress={() => router.push("/upload")}
                  activeOpacity={0.85}
                >
                  <Text style={styles.dAddText}>＋ 新增單品</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <TouchableOpacity
                  style={styles.guideBtn}
                  onPress={() => router.push("/size-guide")}
                  activeOpacity={0.8}
                >
                  <Text style={styles.guideText}>尺寸指南</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.manageBtn,
                    manage && styles.manageBtnActive,
                  ]}
                  onPress={() => setManage((m) => !m)}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.manageText,
                      manage && styles.manageTextActive,
                    ]}
                  >
                    {manage ? "完成" : "管理模式"}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </View>

      <View
        style={[styles.typeTabsDesktop, !isDesktop && styles.typeTabsMobile]}
      >
        {ITEM_TYPES.map((t) => {
          const active = itemType === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              style={styles.typeTabDesktop}
              onPress={() => chooseType(t.key)}
              activeOpacity={0.85}
            >
              <Text
                style={[
                  styles.typeTabDesktopText,
                  active && styles.typeTabDesktopTextActive,
                ]}
              >
                {t.label}
              </Text>
              <View
                style={[
                  styles.typeTabUnderline,
                  active && styles.typeTabUnderlineActive,
                ]}
              />
            </TouchableOpacity>
          );
        })}
      </View>

      {isDesktop ? (
        <View style={styles.chipsBlock}>
          <View style={styles.chipsToolbar}>
            <View
              style={[styles.chipsRow, isDesktop && styles.chipsRowHidden]}
            >
            <TouchableOpacity
              style={[styles.catChip, !rootId && styles.catChipActive]}
              onPress={() => chooseRoot(null)}
              activeOpacity={0.85}
            >
              <Text
                style={[
                  styles.catChipText,
                  !rootId && styles.catChipTextActive,
                ]}
              >
                全部
              </Text>
            </TouchableOpacity>
            {tree.map(({ root: c }) => {
              const active = rootId === c.id;
              return (
                <TouchableOpacity
                  key={c.id}
                  style={[styles.catChip, active && styles.catChipActive]}
                  onPress={() => chooseRoot(c.id)}
                  onLongPress={manage ? () => openMenu(c) : undefined}
                  delayLongPress={350}
                  activeOpacity={0.85}
                >
                  <Text
                    style={[
                      styles.catChipText,
                      active && styles.catChipTextActive,
                    ]}
                  >
                    {c.label}
                  </Text>
                  {active && manage ? (
                    <TouchableOpacity
                      onPress={() => openMenu(c)}
                      hitSlop={6}
                      style={styles.catChipMore}
                      accessibilityRole="button"
                      accessibilityLabel={`${c.label} 分類選項`}
                    >
                      <Text
                        style={[
                          styles.catChipMoreText,
                          active && styles.catChipTextActive,
                        ]}
                      >
                        ⋯
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity
              style={[styles.catChip, styles.catChipAdd]}
              onPress={() =>
                setInputModal({ mode: "add", parentId: null, text: "" })
              }
              activeOpacity={0.85}
            >
              <Text style={styles.catChipAddText}>＋ 分類</Text>
            </TouchableOpacity>
            </View>

            <View style={styles.chipsRight}>
              <TouchableOpacity
                style={[
                  styles.filterBtn,
                  brandFilter && styles.filterBtnActive,
                ]}
                onPress={() => setBrandOpen(true)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.filterText,
                    brandFilter && styles.filterTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {brandFilter || "品牌 ▼"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.filterBtn,
                  colorFilter && styles.filterBtnActive,
                ]}
                onPress={() => setColorOpen(true)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.filterText,
                    colorFilter && styles.filterTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {colorFilter
                    ? colorOptions.find((row) => row.key === colorFilter)
                        ?.label ?? colorFilter
                    : "顏色 ▼"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.guideBtn}
                onPress={() => router.push("/size-guide")}
                activeOpacity={0.8}
              >
                <Text style={styles.guideText}>尺寸指南</Text>
              </TouchableOpacity>
            </View>
          </View>

          {!isDesktop && selectedRoot && root && root.children.length > 0 ? (
            <View style={styles.leafChipsRow}>
              <TouchableOpacity
                style={[styles.leafChip, !leafKey && styles.leafChipActive]}
                onPress={() => setLeafKey(null)}
                activeOpacity={0.85}
              >
                <Text
                  style={[
                    styles.leafChipText,
                    !leafKey && styles.leafChipTextActive,
                  ]}
                >
                  全部
                </Text>
              </TouchableOpacity>
              {root.children.map((leaf) => {
                const active = leafKey === leaf.key;
                return (
                  <TouchableOpacity
                    key={leaf.id}
                    style={[styles.leafChip, active && styles.leafChipActive]}
                    onPress={() =>
                      setLeafKey((k) => (k === leaf.key ? null : leaf.key))
                    }
                    onLongPress={manage ? () => openMenu(leaf) : undefined}
                    delayLongPress={350}
                    activeOpacity={0.85}
                  >
                    <Text
                      style={[
                        styles.leafChipText,
                        active && styles.leafChipTextActive,
                      ]}
                    >
                      {leaf.label}
                    </Text>
                    {active && manage ? (
                      <TouchableOpacity
                        onPress={() => openMenu(leaf)}
                        hitSlop={6}
                        style={styles.catChipMore}
                        accessibilityRole="button"
                        accessibilityLabel={`${leaf.label} 分類選項`}
                      >
                        <Text
                          style={[
                            styles.leafChipMoreText,
                            active && styles.leafChipTextActive,
                          ]}
                        >
                          ⋯
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity
                style={[styles.leafChip, styles.leafChipAdd]}
                onPress={() =>
                  setInputModal({
                    mode: "add",
                    parentId: root.root.id,
                    text: "",
                  })
                }
                activeOpacity={0.85}
              >
                <Text style={styles.leafChipAddText}>＋</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={[styles.body, !isDesktop && styles.bodyMobile]}>
        {/* 左側：第二層小分類（手機與電腦版） */}
        <ScrollView
          style={[styles.sidebar, isDesktop && styles.sidebarDesktop]}
          contentContainerStyle={styles.sidebarContent}
          showsVerticalScrollIndicator={false}
        >
          <TouchableOpacity
            style={[styles.sideRow, !rootId && styles.sideRowActive]}
            onPress={() => chooseRoot(null)}
            activeOpacity={0.75}
          >
            <Text
              style={[styles.sideText, !rootId && styles.sideTextActive]}
              numberOfLines={1}
            >
              全部
            </Text>
          </TouchableOpacity>
          {tree.map(({ root: c }) => {
            const active = rootId === c.id;
            return (
              <View key={c.id} style={styles.sideRowWrap}>
                <TouchableOpacity
                  style={[styles.sideRow, active && styles.sideRowActive]}
                  onPress={() => chooseRoot(c.id)}
                  onLongPress={() => openMenu(c)}
                  delayLongPress={350}
                  activeOpacity={0.75}
                >
                  <Text
                    style={[styles.sideText, active && styles.sideTextActive]}
                    numberOfLines={1}
                  >
                    {c.label}
                  </Text>
                </TouchableOpacity>
                {renderMenuButton(c)}
                {isDesktop &&
                active &&
                cats.some((row) => row.parent_id === c.id) ? (
                  <View style={styles.sideLeaves}>
                    {cats
                      .filter((row) => row.parent_id === c.id)
                      .map((leaf) => {
                      const leafActive = leafKey === leaf.key;
                      return (
                        <TouchableOpacity
                          key={leaf.id}
                          style={[
                            styles.sideLeaf,
                            leafActive && styles.sideLeafActive,
                          ]}
                          onPress={() =>
                            setLeafKey((current) =>
                              current === leaf.key ? null : leaf.key
                            )
                          }
                          onLongPress={
                            manage ? () => openMenu(leaf) : undefined
                          }
                          delayLongPress={350}
                          activeOpacity={0.75}
                        >
                          <Text
                            style={[
                              styles.sideLeafText,
                              leafActive && styles.sideLeafTextActive,
                            ]}
                            numberOfLines={1}
                          >
                            {leaf.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            );
          })}
          <TouchableOpacity
            style={styles.sideAdd}
            onPress={() => setInputModal({ mode: "add", parentId: null, text: "" })}
            activeOpacity={0.75}
          >
            <Text style={styles.sideAddText}>＋ 新增</Text>
          </TouchableOpacity>
        </ScrollView>

        {/* 右側：第三層瓷磚 + 物品網格 */}
        <View style={styles.pane}>
          <View
            style={[
              styles.paneHead,
              isDesktop && styles.paneHeadDesktop,
              isDesktop && styles.paneHeadHidden,
            ]}
          >
            {isDesktop ? (
              <Text style={styles.paneCount}>{visibleItems.length} 件</Text>
            ) : (
              <TouchableOpacity
                style={styles.crumb}
                onPress={() => setLeafKey(null)}
                disabled={!leafKey}
                activeOpacity={0.7}
              >
                <Text style={styles.crumbText} numberOfLines={1}>
                  {selectedRoot ? selectedRoot.label : "全部"}
                  {leafKey ? ` / ${labelOf(leafKey)}` : ""}
                </Text>
              </TouchableOpacity>
            )}
            <View style={styles.paneFilters}>
              {!isDesktop ? (
                <>
                  <TouchableOpacity
                    style={styles.insightBtn}
                    onPress={() => router.push("/insights")}
                    activeOpacity={0.8}
                    accessibilityLabel="衣櫃統計"
                  >
                    <BarChart3 size={15} color={colors.sub} strokeWidth={2} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.filterBtn,
                      brandFilter && styles.filterBtnActive,
                    ]}
                    onPress={() => setBrandOpen(true)}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.filterText,
                        brandFilter && styles.filterTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {brandFilter || "品牌 ▼"}
                    </Text>
                  </TouchableOpacity>
                </>
              ) : null}
              {showFilter ? (
                <TouchableOpacity
                  style={[
                    styles.filterBtn,
                    efficacyFilter && styles.filterBtnActive,
                  ]}
                  onPress={() => setFilterOpen(true)}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.filterText,
                      efficacyFilter && styles.filterTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    {efficacyFilter ? `功效 · ${efficacyFilter}` : "功效 ▼"}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          {!isDesktop && selectedRoot && root && root.children.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.tileScroll}
              contentContainerStyle={styles.tileRow}
            >
              {root.children.map((leaf) => {
                const active = leafKey === leaf.key;
                return (
                  <View key={leaf.id} style={[styles.tileWrap, { width: tileWidth }]}>
                    <TouchableOpacity
                      style={[styles.tile, active && styles.tileActive]}
                      onPress={() =>
                        setLeafKey((k) => (k === leaf.key ? null : leaf.key))
                      }
                      onLongPress={() => openMenu(leaf)}
                      delayLongPress={350}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.tileIcon}>
                        {categoryIcon(itemType, leaf.key)}
                      </Text>
                    </TouchableOpacity>
                    <Text
                      style={[
                        styles.tileLabel,
                        active && styles.tileLabelActive,
                      ]}
                      numberOfLines={1}
                    >
                      {leaf.label}
                    </Text>
                    {manage ? (
                      <TouchableOpacity
                        style={styles.tileMore}
                        onPress={() => openMenu(leaf)}
                        hitSlop={6}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.moreText}>⋯</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                );
              })}
              <View style={[styles.tileWrap, { width: tileWidth }]}>
                <TouchableOpacity
                  style={[styles.tile, styles.tileAdd]}
                  onPress={() =>
                    setInputModal({
                      mode: "add",
                      parentId: root.root.id,
                      text: "",
                    })
                  }
                  activeOpacity={0.8}
                >
                  <Text style={styles.tileAddPlus}>＋</Text>
                </TouchableOpacity>
                <Text style={styles.tileLabel}>新增</Text>
              </View>
            </ScrollView>
          ) : null}

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
              <TouchableOpacity onPress={load}>
                <Text style={styles.retry}>重試</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {loading ? (
            <ActivityIndicator style={{ marginTop: 40 }} color={colors.text} />
          ) : (
            <FlatList
              data={visibleItems}
              key={numColumns}
              numColumns={numColumns}
              keyExtractor={(i) => String(i.id)}
              contentContainerStyle={[
                styles.grid,
                isDesktop && styles.gridDesktop,
              ]}
              columnWrapperStyle={{ gap: gridGap }}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => {
                    setRefreshing(true);
                    load();
                  }}
                  tintColor={colors.sub}
                />
              }
              ListEmptyComponent={
                <View style={styles.empty}>
                  <View style={styles.emptyArt}>
                    {isDesktop ? (
                      <Shirt size={38} color={colors.faint} strokeWidth={1.5} />
                    ) : (
                      <Text style={styles.emptyEmoji}>
                        {categoryIcon(itemType, "")}
                      </Text>
                    )}
                  </View>
                  <Text style={styles.emptyTitle}>這裡還沒有物品</Text>
                  <Text style={styles.emptySub}>
                    {selectedRoot
                      ? `「${selectedRoot.label}」底下還沒有東西\n換個分類，或新增一件吧`
                      : "貼商品網址抓圖，或上傳截圖\n開始建立你的衣櫃"}
                  </Text>
                  <View style={styles.emptyCtas}>
                    <TouchableOpacity
                      style={styles.ctaPrimary}
                      onPress={() => router.push("/upload")}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.ctaPrimaryText}>上傳照片</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.ctaGhost}
                      onPress={() => router.push("/scrape")}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.ctaGhostText}>貼商品連結</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              }
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.card, { maxWidth: cardMaxWidth }]}
                  onPress={() => router.push(`/item/${item.id}`)}
                  activeOpacity={0.85}
                >
                  <View
                    style={[
                      styles.cardImg,
                      isDesktop && styles.cardImgDesktop,
                      isDesktop &&
                        !item.cutout_path &&
                        !item.image_path &&
                        styles.cardImgEmpty,
                    ]}
                    accessible
                    accessibilityLabel="項目圖片"
                  >
                    {item.cutout_path || item.image_path ? (
                      <Image
                        source={{
                          uri: fullUrl(
                            item.cutout_path || item.image_path
                          ),
                        }}
                        style={styles.cardPhoto}
                        resizeMode="contain"
                      />
                    ) : isDesktop ? (
                      <View style={styles.cardEmptyInner}>
                        <Shirt
                          size={32}
                          color={colors.faint}
                          strokeWidth={1.5}
                        />
                        <Text style={styles.cardEmptyText}>＋ 加照片</Text>
                      </View>
                    ) : (
                      <Text style={styles.cardIcon}>
                        {categoryIcon(item.item_type, item.category)}
                      </Text>
                    )}
                  </View>
                  <View style={styles.cardBody}>
                    {isDesktop ? (
                      <>
                        <Text numberOfLines={1} style={styles.cardTitle}>
                          {desktopItemTitle(item)}
                        </Text>
                        <Text numberOfLines={1} style={styles.cardMetaDesktop}>
                          {[
                            item.brand,
                            item.color ||
                              (item.color_family
                                ? colorLabel(item.color_family)
                                : ""),
                          ]
                            .filter(Boolean)
                            .join(" · ") ||
                            (item.wear_count > 0
                              ? `${usageLabel(item.item_type)} ${item.wear_count} 次`
                              : item.item_type === "clothes"
                              ? "還沒穿過"
                              : "還沒用過")}
                        </Text>
                      </>
                    ) : (
                      <>
                        <Text numberOfLines={1} style={styles.cardTitle}>
                          {item.name || "未命名"}
                        </Text>
                        {item.brand ? (
                          <Text numberOfLines={1} style={styles.cardBrand}>
                            {item.brand}
                          </Text>
                        ) : null}
                        {item.wear_count > 0 ? (
                          <Text style={styles.cardMeta} numberOfLines={1}>
                            {fullLabelOf(item.category)}
                            {` · ${usageLabel(item.item_type)} `}
                            {item.wear_count}
                            {" 次"}
                          </Text>
                        ) : (
                          <View style={styles.wornBadge}>
                            <Text style={styles.wornBadgeText}>
                              {item.item_type === "clothes"
                                ? "還沒穿過"
                                : "還沒用過"}
                            </Text>
                          </View>
                        )}
                      </>
                    )}
                  </View>
                </TouchableOpacity>
              )}
            />
          )}
        </View>
      </View>

      {/* 分類管理（底部動作面板） */}
      <Modal
        visible={!!catMenu}
        transparent
        animationType="fade"
        onRequestClose={() => setCatMenu(null)}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => setCatMenu(null)}
        >
          <Pressable style={styles.sheet} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle} numberOfLines={1}>
                {catMenu?.label}
              </Text>
              <Text style={styles.sheetCount}>
                {catMenu ? catCount(catMenu) : 0} 件
              </Text>
            </View>

            {catMenu && catMenu.parent_id == null ? (
              <TouchableOpacity
                style={styles.sheetRow}
                onPress={() => {
                  const cat = catMenu;
                  setCatMenu(null);
                  if (cat)
                    setInputModal({
                      mode: "add",
                      parentId: cat.id,
                      text: "",
                    });
                }}
                activeOpacity={0.7}
              >
                <Text style={styles.sheetIcon}>＋</Text>
                <Text style={styles.sheetRowText}>新增子分類</Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              style={styles.sheetRow}
              onPress={() => {
                const cat = catMenu;
                setCatMenu(null);
                if (cat)
                  setInputModal({
                    mode: "rename",
                    catId: cat.id,
                    text: cat.label,
                  });
              }}
              activeOpacity={0.7}
            >
              <Text style={styles.sheetIcon}>✏️</Text>
              <Text style={styles.sheetRowText}>重新命名</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sheetRow}
              onPress={() => {
                setMergeSource(catMenu);
                setCatMenu(null);
              }}
              activeOpacity={0.7}
            >
              <Text style={styles.sheetIcon}>↪</Text>
              <Text style={styles.sheetRowText}>併入其他分類</Text>
            </TouchableOpacity>

            <View style={styles.sheetDivider} />

            <TouchableOpacity
              style={styles.sheetRow}
              onPress={deleteCat}
              activeOpacity={0.7}
            >
              <Text style={styles.sheetIcon}>🗑️</Text>
              <Text style={[styles.sheetRowText, styles.sheetDanger]}>
                刪除分類
              </Text>
              <Text style={styles.sheetHint}>
                {itemType === "clothes" ? "衣物" : "物品"}移到其他
              </Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* 新增 / 重新命名 */}
      <Modal
        visible={!!inputModal}
        transparent
        animationType="fade"
        onRequestClose={() => setInputModal(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setInputModal(null)}
        >
          <Pressable style={styles.dialogCard} onPress={() => {}}>
            <Text style={styles.menuTitle}>
              {inputModal?.mode === "add"
                ? inputModal.parentId != null
                  ? "新增子分類"
                  : "新增小分類"
                : "重新命名"}
            </Text>
            <TextInput
              style={styles.dialogInput}
              value={inputModal?.text ?? ""}
              onChangeText={(t) =>
                setInputModal((m) => (m ? { ...m, text: t } : m))
              }
              placeholder="分類名稱"
              placeholderTextColor={colors.faint}
              autoFocus
            />
            <View style={styles.dialogBtns}>
              <TouchableOpacity
                style={styles.dialogBtnGhost}
                onPress={() => setInputModal(null)}
              >
                <Text style={styles.dialogBtnGhostText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.dialogBtnPrimary}
                onPress={submitInput}
              >
                <Text style={styles.dialogBtnPrimaryText}>確定</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* 併入目標選擇（同層） */}
      <Modal
        visible={!!mergeSource}
        transparent
        animationType="fade"
        onRequestClose={() => setMergeSource(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setMergeSource(null)}
        >
          <Pressable style={styles.menuCard} onPress={() => {}}>
            <Text style={styles.menuTitle}>併入哪個同層分類？</Text>
            <ScrollView style={{ maxHeight: 320 }}>
              {mergeTargets.map((c) => (
                <TouchableOpacity
                  key={c.id}
                  style={styles.menuItem}
                  onPress={() => pickMergeTarget(c)}
                >
                  <Text style={styles.menuText}>{c.label}</Text>
                </TouchableOpacity>
              ))}
              {mergeTargets.length === 0 ? (
                <Text style={styles.menuEmpty}>這一層沒有其他分類</Text>
              ) : null}
            </ScrollView>
            <TouchableOpacity
              style={[styles.menuItem, styles.menuCancelRow]}
              onPress={() => setMergeSource(null)}
            >
              <Text style={[styles.menuText, styles.menuCancel]}>取消</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* 品牌統計與篩選 */}
      <Modal
        visible={brandOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setBrandOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setBrandOpen(false)}
        >
          <Pressable style={styles.menuCard} onPress={() => {}}>
            <Text style={styles.menuTitle}>品牌統計</Text>
            <Text style={styles.brandSummary}>
              {brandCounts[0]
                ? `最常買：${brandCounts[0].brand} · ${brandCounts[0].count} 件`
                : "還沒有品牌資料"}
            </Text>
            <ScrollView style={styles.brandList}>
              <TouchableOpacity
                style={[
                  styles.brandRow,
                  !brandFilter && styles.brandRowActive,
                ]}
                onPress={() => {
                  setBrandFilter("");
                  setBrandOpen(false);
                }}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.brandName,
                    !brandFilter && styles.brandNameActive,
                  ]}
                >
                  全部品牌
                </Text>
                <Text
                  style={[
                    styles.brandCount,
                    !brandFilter && styles.brandCountActive,
                  ]}
                >
                  {items.length}
                </Text>
              </TouchableOpacity>
              {brandCounts.map((row) => {
                const active =
                  brandFilter.trim().toUpperCase() ===
                  row.brand.trim().toUpperCase();
                return (
                  <TouchableOpacity
                    key={row.brand}
                    style={[styles.brandRow, active && styles.brandRowActive]}
                    onPress={() => {
                      setBrandFilter(row.brand);
                      setBrandOpen(false);
                    }}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.brandName,
                        active && styles.brandNameActive,
                      ]}
                      numberOfLines={1}
                    >
                      {row.brand}
                    </Text>
                    <Text
                      style={[
                        styles.brandCount,
                        active && styles.brandCountActive,
                      ]}
                    >
                      {row.count}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              {brandCounts.length === 0 ? (
                <Text style={styles.menuEmpty}>
                  新增時填寫品牌，就會出現在這裡
                </Text>
              ) : null}
            </ScrollView>
            <TouchableOpacity
              style={styles.filterClear}
              onPress={() => {
                setBrandFilter("");
                setBrandOpen(false);
              }}
            >
              <Text style={styles.filterClearText}>清除品牌篩選</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* 顏色篩選 */}
      <Modal
        visible={colorOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setColorOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setColorOpen(false)}
        >
          <Pressable style={styles.menuCard} onPress={() => {}}>
            <Text style={styles.menuTitle}>顏色</Text>
            <ScrollView style={styles.brandList}>
              <TouchableOpacity
                style={[styles.brandRow, !colorFilter && styles.brandRowActive]}
                onPress={() => {
                  setColorFilter("");
                  setColorOpen(false);
                }}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.brandName,
                    !colorFilter && styles.brandNameActive,
                  ]}
                >
                  全部顏色
                </Text>
                <Text
                  style={[
                    styles.brandCount,
                    !colorFilter && styles.brandCountActive,
                  ]}
                >
                  {items.length}
                </Text>
              </TouchableOpacity>
              {colorOptions.map((row) => {
                const active = colorFilter === row.key;
                return (
                  <TouchableOpacity
                    key={row.key}
                    style={[styles.brandRow, active && styles.brandRowActive]}
                    onPress={() => {
                      setColorFilter(row.key);
                      setColorOpen(false);
                    }}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.brandName,
                        active && styles.brandNameActive,
                      ]}
                      numberOfLines={1}
                    >
                      {row.label}
                    </Text>
                    <Text
                      style={[
                        styles.brandCount,
                        active && styles.brandCountActive,
                      ]}
                    >
                      {row.count}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              {colorOptions.length === 0 ? (
                <Text style={styles.menuEmpty}>還沒有顏色資料</Text>
              ) : null}
            </ScrollView>
            <TouchableOpacity
              style={styles.filterClear}
              onPress={() => {
                setColorFilter("");
                setColorOpen(false);
              }}
            >
              <Text style={styles.filterClearText}>清除顏色篩選</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* 功效篩選 */}
      <Modal
        visible={filterOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setFilterOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setFilterOpen(false)}
        >
          <Pressable style={styles.menuCard} onPress={() => {}}>
            <Text style={styles.menuTitle}>功效篩選</Text>
            <View style={styles.filterChips}>
              {efficacyOptions.map((e) => {
                const active = efficacyFilter === e;
                return (
                  <TouchableOpacity
                    key={e}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => {
                      setEfficacyFilter((cur) => (cur === e ? "" : e));
                      setFilterOpen(false);
                    }}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[styles.chipText, active && styles.chipTextActive]}
                    >
                      {e}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TouchableOpacity
              style={styles.filterClear}
              onPress={() => {
                setEfficacyFilter("");
                setFilterOpen(false);
              }}
            >
              <Text style={styles.filterClearText}>清除篩選</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = themedStyles((colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    paddingTop: Platform.OS === "web" ? 24 : 12,
    paddingHorizontal: 18,
    paddingBottom: 2,
    backgroundColor: colors.bg,
  },
  headerDesktop: { paddingTop: 26, paddingHorizontal: 0 },
  headerTopDesktop: {
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 0,
    flexWrap: "wrap",
    gap: 10,
  },
  dHeaderTitle: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 10,
    flexShrink: 0,
  },
  dTitle: { fontSize: 30, fontWeight: "900", color: colors.text },
  dCount: { fontSize: 13, color: colors.sub },
  searchBoxDesktop: { width: 360, height: 44 },
  dManageBtn: {
    height: 44,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  dManageText: { fontSize: 13, fontWeight: "700", color: colors.text },
  dAddBtn: {
    height: 44,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  dAddText: { fontSize: 13, fontWeight: "800", color: "#fff" },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 10,
  },
  greeting: { ...type.display, color: colors.text },
  sub: { ...type.caption, color: colors.sub, marginTop: 4 },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    flexWrap: "wrap",
    justifyContent: "flex-end",
    flexShrink: 0,
  },
  searchBox: {
    width: 240,
    height: 38,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    flexShrink: 0,
  },
  searchInput: {
    flex: 1,
    fontSize: 11,
    color: colors.text,
    paddingVertical: 0,
  },
  guideBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    borderRadius: radius.full,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  guideText: { fontSize: 11, fontWeight: "700", color: colors.sub },
  manageBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    borderRadius: radius.full,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  manageBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  manageText: { fontSize: 12, fontWeight: "700", color: colors.text },
  manageTextActive: { color: "#fff" },
  typeTabsDesktop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 26,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    marginTop: 18,
    marginBottom: 12,
  },
  typeTabsMobile: {
    paddingHorizontal: 18,
    gap: 20,
    marginTop: 18,
    marginBottom: 12,
  },
  typeTabDesktop: {
    paddingBottom: 10,
    alignItems: "center",
  },
  typeTabDesktopText: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.sub,
  },
  typeTabDesktopTextActive: { color: colors.text, fontWeight: "800" },
  typeTabUnderline: {
    height: 2,
    width: "100%",
    backgroundColor: "transparent",
    marginTop: 8,
    borderRadius: 1,
  },
  typeTabUnderlineActive: { backgroundColor: colors.text },
  segmentItemDesktop: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 100,
    width: 100,
    height: 38,
    paddingVertical: 0,
  },
  segmentItemActive: { backgroundColor: colors.primary },
  segmentText: { fontSize: 14, color: colors.sub, fontWeight: "600" },
  segmentTextActive: { color: "#fff", fontWeight: "700" },
  body: { flex: 1, flexDirection: "row", marginTop: 10 },
  bodyMobile: { marginTop: 0 },
  chipsBlock: { marginTop: 12, marginBottom: 4 },
  chipsToolbar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    flexWrap: "wrap",
  },
  chipsRow: { flex: 1, flexDirection: "row", flexWrap: "wrap", gap: 4 },
  chipsRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  catChip: {
    height: 36,
    borderRadius: radius.full,
    backgroundColor: "transparent",
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  catChipActive: {
    backgroundColor: colors.primary,
  },
  catChipText: { fontSize: 13, fontWeight: "600", color: colors.sub },
  catChipTextActive: { color: "#fff", fontWeight: "800" },
  catChipMore: { paddingLeft: 2, paddingRight: 2 },
  catChipMoreText: { fontSize: 13, fontWeight: "800", color: colors.sub },
  catChipAdd: { backgroundColor: "transparent" },
  catChipAddText: { fontSize: 13, fontWeight: "700", color: colors.sub },
  leafChipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    marginTop: 6,
  },
  leafChip: {
    height: 32,
    borderRadius: radius.full,
    backgroundColor: "transparent",
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  leafChipActive: {
    backgroundColor: colors.primary,
  },
  leafChipText: { fontSize: 12, fontWeight: "600", color: colors.sub },
  leafChipTextActive: { color: "#fff", fontWeight: "700" },
  leafChipMoreText: { fontSize: 11, fontWeight: "800", color: colors.sub },
  leafChipAdd: {
    backgroundColor: "transparent",
    width: 34,
    paddingHorizontal: 0,
  },
  leafChipAddText: { fontSize: 13, color: colors.sub, fontWeight: "700" },
  sidebar: {
    width: 100,
    flexGrow: 0,
    flexShrink: 0,
    backgroundColor: "#f4f2ee",
  },
  chipsRowHidden: { display: "none" },
  sidebarDesktop: {
    width: 168,
    backgroundColor: "transparent",
    paddingRight: 18,
  },
  sidebarContent: { paddingBottom: 32, paddingTop: 4 },
  sideRowWrap: { position: "relative" },
  sideLeaves: { paddingLeft: 14, paddingBottom: 6, gap: 1 },
  sideLeaf: {
    paddingVertical: 7,
    paddingLeft: 10,
    borderRadius: radius.sm,
  },
  sideLeafActive: { backgroundColor: colors.chip },
  sideLeafText: { fontSize: 12, color: colors.faint, fontWeight: "500" },
  sideLeafTextActive: { color: colors.text, fontWeight: "700" },
  sideRow: {
    paddingVertical: 14,
    paddingLeft: 14,
    paddingRight: 20,
  },
  sideRowActive: { backgroundColor: "#e7e3dd" },
  sideText: { fontSize: 14, color: colors.sub, fontWeight: "500" },
  sideTextActive: { color: colors.text, fontWeight: "800" },
  moreBtn: {
    position: "absolute",
    right: 4,
    top: 12,
    width: 14,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  moreText: { fontSize: 14, color: colors.faint, fontWeight: "700" },
  sideAdd: { paddingVertical: 10, paddingLeft: 14 },
  sideAddText: { fontSize: 13, color: colors.sub, fontWeight: "600" },
  pane: { flex: 1 },
  paneCount: { fontSize: 11, fontWeight: "600", color: colors.sub },
  paneHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 6,
  },
  paneHeadDesktop: { paddingHorizontal: 0, paddingTop: 14, paddingBottom: 8 },
  paneHeadHidden: { display: "none" },
  crumb: { flex: 1 },
  crumbText: { ...type.heading, fontSize: 15, color: colors.text },
  paneFilters: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 0,
  },
  filterBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 6,
    maxWidth: 140,
  },
  insightBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  filterBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterText: { fontSize: 11, fontWeight: "600", color: colors.sub },
  filterTextActive: { color: "#fff" },
  tileScroll: { flexGrow: 0, flexShrink: 0 },
  tileRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 4,
    marginBottom: 16,
  },
  tileWrap: { alignItems: "center", position: "relative" },
  tile: {
    width: "100%",
    height: 62,
    borderRadius: radius.md,
    backgroundColor: "#f0efec",
    alignItems: "center",
    justifyContent: "center",
  },
  tileActive: { backgroundColor: colors.primary },
  tileIcon: { fontSize: 24 },
  tileLabel: {
    marginTop: 6,
    fontSize: 12,
    color: colors.text,
    fontWeight: "700",
  },
  tileLabelActive: { fontWeight: "800" },
  tileMore: {
    position: "absolute",
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  tileAdd: {
    backgroundColor: "transparent",
    borderWidth: 1.5,
    borderColor: colors.border,
    borderStyle: "dashed",
  },
  tileAddPlus: { fontSize: 22, color: colors.sub, lineHeight: 24 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: "center",
    paddingHorizontal: 36,
    // Web 的 Modal 會 portal 到 body，遮罩要鋪滿整個視窗。
    ...(Platform.OS === "web" ? { width: "100%" as const } : {}),
  },
  menuCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    paddingVertical: 6,
    overflow: "hidden",
    ...(Platform.OS === "web"
      ? {
          width: "100%" as const,
          maxWidth: 440,
          alignSelf: "center" as const,
        }
      : {}),
  },
  menuTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.text,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 8,
  },
  brandSummary: {
    fontSize: 11,
    color: colors.sub,
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  brandList: { maxHeight: 360 },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  brandRowActive: { backgroundColor: colors.primary },
  brandName: { flex: 1, fontSize: 13, color: colors.text, fontWeight: "600" },
  brandNameActive: { color: "#fff", fontWeight: "800" },
  brandCount: { fontSize: 12, color: colors.sub, fontWeight: "700" },
  brandCountActive: { color: "#fff" },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 18,
    paddingVertical: 13,
  },
  menuIcon: { fontSize: 15 },
  menuText: { fontSize: 15, color: colors.text },
  menuEmpty: {
    fontSize: 13,
    color: colors.faint,
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  menuCancelRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  menuCancel: { color: colors.sub, textAlign: "center", width: "100%" },
  // 分類管理底部面板
  sheetBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: 8,
    paddingBottom: Platform.OS === "ios" ? 28 : 14,
    ...shadow.raised,
    ...(Platform.OS === "web"
      ? {
          width: "100%" as const,
          maxWidth: 520,
          alignSelf: "center" as const,
        }
      : {}),
  },
  sheetHandle: {
    alignSelf: "center",
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: 8,
  },
  sheetHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 8,
  },
  sheetTitle: { ...type.heading, color: colors.text },
  sheetCount: { fontSize: 13, fontWeight: "600", color: colors.sub },
  sheetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  sheetIcon: {
    width: 22,
    fontSize: 17,
    textAlign: "center",
    color: colors.text,
  },
  sheetRowText: { fontSize: 16, color: colors.text, fontWeight: "500" },
  sheetDanger: { color: colors.danger, fontWeight: "600" },
  sheetHint: { marginLeft: "auto", fontSize: 12, color: colors.faint },
  sheetDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginHorizontal: 20,
    marginVertical: 2,
  },
  dialogCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: 18,
  },
  dialogInput: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.text,
  },
  dialogBtns: { flexDirection: "row", gap: 10, marginTop: 16 },
  dialogBtnGhost: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
  },
  dialogBtnGhostText: { color: colors.text, fontWeight: "600", fontSize: 14 },
  dialogBtnPrimary: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: "center",
  },
  dialogBtnPrimaryText: { color: "#fff", fontWeight: "700", fontSize: 14 },
  filterChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 18,
    paddingBottom: 8,
  },
  chip: {
    backgroundColor: colors.chip,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.full,
  },
  chipActive: { backgroundColor: colors.chipActive },
  chipText: { fontSize: 13, color: colors.sub, fontWeight: "500" },
  chipTextActive: { color: "#fff", fontWeight: "700" },
  filterClear: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingVertical: 13,
    alignItems: "center",
  },
  filterClearText: { fontSize: 14, color: colors.sub, fontWeight: "600" },
  errorBox: {
    marginHorizontal: 14,
    marginBottom: 8,
    padding: 14,
    backgroundColor: "#fdeeee",
    borderRadius: radius.md,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  errorText: { color: colors.danger, flex: 1, fontSize: 13 },
  retry: { color: colors.text, fontWeight: "700", fontSize: 13 },
  grid: { paddingHorizontal: 14, paddingBottom: 40, gap: 14 },
  gridDesktop: { paddingHorizontal: 0, gap: 16, paddingTop: 8 },
  card: { flex: 1, backgroundColor: "transparent" },
  cardImg: {
    width: "100%",
    aspectRatio: 1,
    backgroundColor: "#f0efec",
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  cardImgDesktop: {
    aspectRatio: 3 / 4,
    borderRadius: 16,
  },
  cardImgEmpty: {
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.faint,
    backgroundColor: "transparent",
  },
  cardEmptyInner: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  cardEmptyIcon: { fontSize: 42, opacity: 0.45 },
  cardEmptyText: { fontSize: 11, color: colors.sub },
  cardIcon: { fontSize: 40 },
  cardPhoto: { width: "100%", height: "100%" },
  cardBody: { paddingTop: 7 },
  cardTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 20,
  },
  cardBrand: {
    color: colors.sub,
    fontSize: 10,
    fontWeight: "700",
    marginTop: 2,
  },
  cardMeta: {
    color: colors.sub,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 3,
  },
  cardMetaDesktop: {
    color: colors.sub,
    fontSize: 11.5,
    lineHeight: 17,
    marginTop: 3,
  },
  wornBadge: {
    alignSelf: "flex-start",
    marginTop: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  wornBadgeText: { color: colors.text, fontSize: 11, fontWeight: "500" },
  empty: {
    alignItems: "center",
    paddingVertical: 40,
    paddingHorizontal: 18,
  },
  emptyArt: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyEmoji: { fontSize: 38 },
  emptyTitle: { ...type.title, color: colors.text, fontSize: 18 },
  emptySub: {
    ...type.body,
    color: colors.sub,
    textAlign: "center",
    marginTop: 8,
    lineHeight: 21,
    fontSize: 13,
  },
  emptyCtas: { flexDirection: "row", gap: 10, marginTop: 20 },
  ctaPrimary: {
    backgroundColor: colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: radius.full,
    ...shadow.card,
  },
  ctaPrimaryText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  ctaGhost: {
    backgroundColor: colors.card,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
  },
  ctaGhostText: { color: colors.text, fontWeight: "700", fontSize: 13 },
}));
