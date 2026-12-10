import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  LayoutAnimation,
  Image,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, useFocusEffect } from "expo-router";
import {
  Bell,
  Camera,
  Settings,
  Shirt,
  SlidersHorizontal,
  X,
} from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getWithCache } from "../cache";
import { http } from "../api";
import {
  Outfit,
  OutfitTab,
  Preferences,
  ServerCategory,
  itemColorHex,
} from "../types";
import { MyCategoriesSheet } from "../components/MyCategoriesSheet";
import { CategoryFilterPanel } from "../components/CategoryFilterPanel";
import {
  FILTER_GROUPS,
  GROUP_LABEL,
  GroupKey,
  categoryKey,
  categoryLabel,
  filterRecords,
  hasSelection,
  selectionCount,
  useClassification,
} from "../classification";
import { mediaUri } from "../components/PostGrid";
import { addDays, parseYmd, startOfWeek, ymd } from "../date";
import {
  buildIndex,
  countRecorded,
  datesFor,
  dayRecorded,
  nearestSelectable,
  periodSummary,
  rangeFor,
  recordFor,
  startOfSelectedWeek,
  streakCount,
  weekDatesFrom,
} from "../album";
import { usePhotoColors } from "../photoColors";import { syncOutfitReminders } from "../notifications";
import AlbumCard from "../components/AlbumCard";
import DayDetailCard from "../components/DayDetailCard";
import EntryRow from "../components/EntryRow";
import PeriodSummaryCard from "../components/PeriodSummaryCard";
import { DesktopDayPanel } from "../components/DesktopDayPanel";
import { useResponsive } from "../responsive";
import { colors, radius, themedStyles } from "../theme";

const MODES: { key: OutfitTab; label: string }[] = [
  { key: "outfit", label: "穿搭" },
  { key: "makeup", label: "妝容" },
];

const EXPANDED_KEY = "outfits:album:expanded";

export default function OutfitsScreen() {
  const insets = useSafeAreaInsets();
  const { isDesktop, contentWidth } = useResponsive();
  const twoColumn = isDesktop && contentWidth >= 860;
  const today = ymd(new Date());

  const [mode, setMode] = useState<OutfitTab>("outfit");
  const [expanded, setExpanded] = useState(true);
  const [monthCursor, setMonthCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [weekCursor, setWeekCursor] = useState(() => startOfWeek(new Date()));
  const [selectedDate, setSelectedDate] = useState(today);

  const {
    categories: contentCategories,
    reloadCategories,
    filter,
    applyFilter,
    removeFilterValue,
    clearFilter,
    lastTouched,
    preferences,
  } = useClassification();
  const coldMax = preferences?.cold_max_c ?? 15;
  const hotMin = preferences?.hot_min_c ?? 28;

  const [records, setRecords] = useState<Outfit[]>([]);
  const [history, setHistory] = useState<Outfit[]>([]);
  const [allRecords, setAllRecords] = useState<Outfit[]>([]);
  const [categories, setCategories] = useState<ServerCategory[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);
  const [catManagerOpen, setCatManagerOpen] = useState(false);
  const [managerFromFilter, setManagerFromFilter] = useState(false);
  const [resultTab, setResultTab] = useState<"all" | OutfitTab>("all");
  const [resultLimits, setResultLimits] = useState({
    outfit: 30,
    makeup: 30,
  });
  const [loadedKey, setLoadedKey] = useState("");
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const scrollRef = useRef<any>(null);
  const groupsY = useRef(0);

  const modeTouchedRef = useRef(false);
  const expandedTouchedRef = useRef(false);

  const range = useMemo(
    () => rangeFor(expanded, monthCursor, weekCursor),
    [expanded, monthCursor, weekCursor]
  );
  const requestRef = useRef(0);

  const dates = useMemo(
    () => datesFor(expanded, monthCursor, weekCursor),
    [expanded, monthCursor, weekCursor]
  );

  const historyFrom = useMemo(
    () => ymd(addDays(new Date(), -120)),
    []
  );

  const load = useCallback(async () => {
    const key = `${range.from}:${range.to}`;
    const request = ++requestRef.current;
    try {
      const [rangeRes, historyRes] = await Promise.all([
        getWithCache<Outfit[]>(
          `outfits:album:${key}`,
          `/api/outfits?from=${range.from}&to=${range.to}&limit=300`
        ),
        getWithCache<Outfit[]>(
          `outfits:album:history:${historyFrom}`,
          `/api/outfits?from=${historyFrom}&to=${today}&limit=300`
        ).catch(() => ({ data: [] as Outfit[], stale: false, at: null })),
      ]);
      if (request !== requestRef.current) return;
      setRecords(rangeRes.data);
      setHistory(historyRes.data);
      setOffline(rangeRes.stale || historyRes.stale);
      setError("");
    } catch (e: any) {
      if (request !== requestRef.current) return;
      setError(e?.message || "載入失敗，請稍後再試");
    } finally {
      if (request === requestRef.current) setLoadedKey(key);
      setRefreshing(false);
    }
  }, [range.from, range.to, historyFrom, today]);

  const loadCategories = useCallback(async () => {
    const types =
      mode === "outfit"
        ? ["clothes", "accessories"]
        : ["makeup", "skincare"];
    try {
      const lists = await Promise.all(
        types.map((type) =>
          http.get<ServerCategory[]>(`/api/categories?item_type=${type}`)
        )
      );
      setCategories(lists.flat());
      await reloadCategories();
    } catch {
      // 分類讀取失敗時只顯示不篩選
    }
  }, [mode, reloadCategories]);

  const loadAllRecords = useCallback(async () => {
    try {
      const rows = await http.get<Outfit[]>("/api/outfits?limit=2000");
      const byDate = new Map<string, Outfit>();
      rows
        .filter((row) => row.kind === "record" || row.source === "record")
        .forEach((row) => {
          const existing = byDate.get(row.date);
          if (!existing || (existing.kind !== "record" && row.kind === "record")) {
            byDate.set(row.date, row);
          }
        });
      setAllRecords(Array.from(byDate.values()));
    } catch {
      // 篩選結果讀取失敗時沿用上一次資料
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
      void loadCategories();
      void loadAllRecords();
      void syncOutfitReminders().catch(() => {
        // 沒有通知權限或 Web 版時忽略
      });
    }, [load, loadCategories, loadAllRecords])
  );

  // 分類被刪除後，已選條件自動拿掉
  useEffect(() => {
    if (contentCategories.length === 0) return;
    const known = new Set(contentCategories.map(categoryKey));
    const wardrobeKeys = new Set(categories.map((row) => row.key));
    let changed = false;
    const next = { ...filter } as typeof filter;
    (Object.keys(next) as GroupKey[]).forEach((group) => {
      const allowed = group === "category" ? wardrobeKeys : known;
      const values = next[group].filter((key) => allowed.has(key));
      if (values.length !== next[group].length) {
        changed = true;
        next[group] = values;
      }
    });
    if (changed) applyFilter(next);
  }, [contentCategories, categories, filter, applyFilter]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setResultLimits({ outfit: 30, makeup: 30 });
    setResultTab("all");
  }, [filter]);

  useEffect(() => {
    let alive = true;
    getWithCache<Preferences>("preferences", "/api/preferences")
      .then((res) => {
        if (!alive || modeTouchedRef.current) return;
        setMode(res.data.last_outfit_tab === "makeup" ? "makeup" : "outfit");
      })
      .catch(() => {
        // 偏好讀取失敗時使用預設分頁
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(EXPANDED_KEY)
      .then((value) => {
        if (!alive || expandedTouchedRef.current) return;
        if (value === "0") setExpanded(false);
      })
      .catch(() => {
        // 讀不到本機設定時保持預設展開
      });
    return () => {
      alive = false;
    };
  }, []);

  const filterActive = hasSelection(filter);
  const result = useMemo(
    () =>
      filterRecords(
        allRecords,
        filter,
        contentCategories,
        categories,
        coldMax,
        hotMin
      ),
    [
      allRecords,
      filter,
      contentCategories,
      categories,
      coldMax,
      hotMin,
    ]
  );

  const index = useMemo(() => buildIndex(records), [records]);
  const combinedIndex = useMemo(
    () => buildIndex([...history, ...records]),
    [history, records]
  );

  const categoryGroups = useMemo(() => {
    const map = new Map<string, Outfit[]>();
    records.forEach((outfit) => {
      const itemStyles =
        mode === "outfit"
          ? outfit.items.map((row) => row.item.style)
          : outfit.products.map((row) => row.item.style);
      const rawStyles = (outfit.styles?.length ? outfit.styles : itemStyles)
        .filter(Boolean);
      const styleName = (value: string) =>
        contentCategories.find(
          (row) =>
            row.kind === "style" &&
            (row.key === value || row.name === value)
        )?.name ?? value;
      const styles = rawStyles.map(styleName);
      const names = Array.from(
        new Set(styles.length > 0 ? styles : ["未分類"])
      );
      names.forEach((name) => {
        const rows = map.get(name) ?? [];
        rows.push(outfit);
        map.set(name, rows);
      });
    });
    const order = new Map(
      contentCategories
        .filter((row) => row.kind === "style")
        .map((row, index) => [row.name, index])
    );
    return Array.from(map.entries()).sort((a, b) => {
      if (a[0] === "未分類") return 1;
      if (b[0] === "未分類") return -1;
      return (order.get(a[0]) ?? 99) - (order.get(b[0]) ?? 99);
    });
  }, [records, mode, contentCategories]);

  const current = recordFor(index, selectedDate, mode);
  const otherMode: OutfitTab = mode === "outfit" ? "makeup" : "outfit";
  const otherRecorded = dayRecorded(
    recordFor(index, selectedDate, otherMode),
    otherMode
  );

  const recordedCount = countRecorded(dates, index, mode, today);
  const eligibleCount = dates.filter((date) => date <= today).length;
  const summary = useMemo(
    () => periodSummary(dates, index, mode, today),
    [dates, index, mode, today]
  );
  const streak = streakCount(combinedIndex, mode, today);
  const photoPaths = useMemo(
    () => summary.photoDays.map((day) => day.photo),
    [summary]
  );
  const photoColors = usePhotoColors(photoPaths);

  const loading = loadedKey === "";

  const labelFor = useCallback(
    (group: GroupKey, key: string) =>
      group === "category"
        ? categories.find((row) => row.key === key)?.label ?? key
        : categoryLabel(contentCategories, key),
    [categories, contentCategories]
  );

  const lastKey =
    lastTouched && filter[lastTouched].length
      ? filter[lastTouched][filter[lastTouched].length - 1]
      : (() => {
          for (let index = FILTER_GROUPS.length - 1; index >= 0; index -= 1) {
            const group = FILTER_GROUPS[index];
            if (filter[group].length) {
              return filter[group][filter[group].length - 1];
            }
          }
          return null;
        })();
  const lastGroup =
    lastTouched ??
    (() => {
      for (let index = FILTER_GROUPS.length - 1; index >= 0; index -= 1) {
        const group = FILTER_GROUPS[index];
        if (filter[group].length) return group;
      }
      return null;
    })();

  function removeLastCondition() {
    if (selectionCount(filter) <= 1) {
      clearFilter();
      return;
    }
    if (lastGroup && lastKey) removeFilterValue(lastGroup, lastKey);
  }

  function scrollToGroups() {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({
        y: Math.max(groupsY.current - 8, 0),
        animated: true,
      });
    });
  }

  const outfitRows = result.outfit.slice(0, resultLimits.outfit);
  const makeupRows = result.makeup.slice(0, resultLimits.makeup);
  const showOutfit = resultTab !== "makeup";
  const showMakeup = resultTab !== "outfit";
  const shownTotal =
    (showOutfit ? outfitRows.length : 0) +
    (showMakeup ? makeupRows.length : 0);

  const now = new Date();
  const atCurrentMonth =
    monthCursor.getFullYear() === now.getFullYear() &&
    monthCursor.getMonth() === now.getMonth();
  const atCurrentWeek = ymd(weekCursor) === ymd(startOfWeek(now));
  const canGoNext = expanded ? !atCurrentMonth : !atCurrentWeek;

  function persistExpanded(next: boolean) {
    expandedTouchedRef.current = true;
    LayoutAnimation.configureNext({
      duration: 200,
      update: { type: LayoutAnimation.Types.easeInEaseOut },
    });
    setExpanded(next);
    void AsyncStorage.setItem(EXPANDED_KEY, next ? "1" : "0").catch(() => {
      // 本機儲存失敗不影響瀏覽
    });
  }

  function alignWeek(date: string) {
    const start = startOfSelectedWeek(date);
    if (ymd(start) !== ymd(weekCursor)) setWeekCursor(start);
  }

  function toggleExpanded() {
    const next = !expanded;
    if (!next) alignWeek(selectedDate);
    persistExpanded(next);
  }

  function collapse() {
    if (!expanded) return;
    alignWeek(selectedDate);
    persistExpanded(false);
  }

  function switchMode(next: OutfitTab) {
    if (next === mode) return;
    if (next === "makeup" && filter.category.length > 0) {
      applyFilter({ ...filter, category: [] });
    }
    modeTouchedRef.current = true;
    setMode(next);
    void http
      .patch<Preferences>("/api/preferences", { last_outfit_tab: next })
      .catch(() => {
        // 偏好寫入失敗不影響瀏覽
      });
  }

  function pageMonth(delta: number) {
    const now = new Date();
    const currentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const target = new Date(
      monthCursor.getFullYear(),
      monthCursor.getMonth() + delta,
      1
    );
    if (delta > 0 && target.getTime() > currentMonth.getTime()) return;
    setMonthCursor(target);
    if (target.getTime() === currentMonth.getTime()) {
      setSelectedDate(today);
      return;
    }
    const selected = parseYmd(selectedDate);
    const day = selected ? selected.getDate() : 1;
    const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    setSelectedDate(
      ymd(
        new Date(
          target.getFullYear(),
          target.getMonth(),
          Math.min(day, lastDay)
        )
      )
    );
  }

  function pageWeek(delta: number) {
    const now = new Date();
    const currentWeek = startOfWeek(now);
    const start = addDays(weekCursor, delta * 7);
    if (delta > 0 && start.getTime() > currentWeek.getTime()) return;
    setWeekCursor(start);
    const days = weekDatesFrom(start).map((day) => ymd(day));
    if (!days.includes(selectedDate)) {
      const fallback = nearestSelectable(days, selectedDate, today);
      if (fallback) setSelectedDate(fallback);
    }
  }

  function selectDate(date: string) {
    if (date > today) return;
    setSelectedDate(date);
  }

  function openEditor(date: string, id?: number) {
    const query = id
      ? `id=${id}&focus=${mode}`
      : `date=${date}&focus=${mode}`;
    router.push(`/outfit/edit?${query}`);
  }

  function refresh() {
    setRefreshing(true);
    void load();
  }

  const summaryTitle = expanded ? "本月小結" : "本週小結";
  const summaryRight = expanded
    ? `連續 ${streak} 天`
    : `已記錄 ${recordedCount} / ${eligibleCount} 天`;
  const summaryEmpty = expanded ? "本月還沒有紀錄" : "本週還沒有紀錄";

  const albumCard = (
    <AlbumCard
      expanded={expanded}
      mode={mode}
      monthCursor={monthCursor}
      weekCursor={weekCursor}
      selectedDate={selectedDate}
      today={today}
      index={index}
      loading={loading}
      recordedCount={recordedCount}
      eligibleCount={eligibleCount}
      canGoNext={canGoNext}
      maxWidth={twoColumn ? contentWidth - 340 : undefined}
      onToggle={toggleExpanded}
      onPrev={() => (expanded ? pageMonth(-1) : pageWeek(-1))}
      onNext={() => (expanded ? pageMonth(1) : pageWeek(1))}
      onSelect={selectDate}
      onCreate={(date) => {
        setSelectedDate(date);
        openEditor(date);
      }}
    />
  );

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.topBar,
          isDesktop && styles.topBarDesktop,
          { paddingTop: Math.max(insets.top, Platform.OS === "web" ? 8 : 6) },
        ]}
      >
        {isDesktop ? <Text style={styles.pageTitle}>紀錄</Text> : null}
        <View style={[styles.modeTabs, isDesktop && styles.modeTabsDesktop]}>
          {MODES.map((item) => {
            const active = mode === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={item.label}
                onPress={() => switchMode(item.key)}
                style={[
                  styles.modeTab,
                  isDesktop && styles.modeTabDesktop,
                  active && styles.modeTabActive,
                ]}
              >
                <Text
                  style={[
                    styles.modeTabText,
                    active && styles.modeTabTextActive,
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {isDesktop ? (
          <View style={styles.toolbarActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="篩選穿搭"
              onPress={() => setFilterOpen(true)}
              style={[
                styles.toolbarBtn,
                filterActive && styles.toolbarBtnActive,
              ]}
            >
              <Text
                style={[
                  styles.toolbarBtnText,
                  filterActive && styles.toolbarBtnTextActive,
                ]}
              >
                篩選
                {filterActive ? ` ${selectionCount(filter)}` : ""}
              </Text>
            </Pressable>
            {mode === "outfit" ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="顏色牆"
                  onPress={() => router.push("/explore/color")}
                  style={styles.toolbarBtn}
                >
                  <Text style={styles.toolbarBtnText}>顏色牆</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="隨便滑"
                  onPress={() => router.push("/explore/swipe")}
                  style={styles.toolbarBtn}
                >
                  <Text style={styles.toolbarBtnText}>隨便滑</Text>
                </Pressable>
              </>
            ) : (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="部位牆"
                  onPress={() => router.push("/explore/parts" as any)}
                  style={styles.toolbarBtn}
                >
                  <Text style={styles.toolbarBtnText}>部位牆</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="妝容隨便滑"
                  onPress={() =>
                    router.push("/explore/swipe?mode=makeup" as any)
                  }
                  style={styles.toolbarBtn}
                >
                  <Text style={styles.toolbarBtnText}>隨便滑</Text>
                </Pressable>
              </>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={mode === "outfit" ? "穿搭靈感庫" : "妝容靈感庫"}
              onPress={() => router.push(`/inspiration/${mode}` as any)}
              style={[styles.toolbarBtn, styles.toolbarBtnStrong]}
            >
              <Text style={styles.toolbarBtnText}>
                {mode === "outfit" ? "穿搭靈感庫" : "妝容靈感庫"}
              </Text>
            </Pressable>
          </View>
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="篩選穿搭"
              onPress={() => setFilterOpen(true)}
              style={({ pressed }) => [
                styles.iconButton,
                pressed && styles.pressed,
              ]}
            >
              <SlidersHorizontal
                size={16}
                color={colors.text}
                strokeWidth={2}
              />
              {filterActive ? (
                <View style={styles.filterDot}>
                  <Text style={styles.filterDotText}>
                    {selectionCount(filter)}
                  </Text>
                </View>
              ) : null}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="穿搭提醒設定"
              onPress={() => router.push("/settings/notifications")}
              style={({ pressed }) => [
                styles.iconButton,
                pressed && styles.pressed,
              ]}
            >
              <Bell size={16} color={colors.text} strokeWidth={2} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="設定"
              onPress={() => router.push("/settings")}
              style={({ pressed }) => [
                styles.iconButton,
                pressed && styles.pressed,
              ]}
            >
              <Settings size={16} color={colors.text} strokeWidth={2} />
            </Pressable>
          </>
        )}
      </View>

      {mode === "makeup" && !isDesktop ? (
        <View style={styles.mobileMakeupActions}>
          <Pressable
            style={styles.mobileMakeupBtn}
            onPress={() => router.push("/explore/parts" as any)}
          >
            <Text style={styles.mobileMakeupText}>部位牆</Text>
          </Pressable>
          <Pressable
            style={styles.mobileMakeupBtn}
            onPress={() => router.push("/explore/swipe?mode=makeup" as any)}
          >
            <Text style={styles.mobileMakeupText}>隨便滑</Text>
          </Pressable>
        </View>
      ) : null}

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          isDesktop && styles.contentDesktop,
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.sub}
          />
        }
      >
        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText} numberOfLines={2}>
              {error}
            </Text>
            <Pressable onPress={refresh} hitSlop={6}>
              <Text style={styles.retry}>重試</Text>
            </Pressable>
          </View>
        ) : null}

        {offline ? (
          <View style={styles.offlineBox}>
            <Text style={styles.offlineText}>
              目前顯示離線快取，恢復連線後下拉重新整理
            </Text>
          </View>
        ) : null}

        {isDesktop ? (
          <View style={twoColumn ? styles.columns : styles.columnsStack}>
            <View style={twoColumn ? styles.calendarCol : undefined}>
              {albumCard}
            </View>
            <View style={twoColumn ? styles.panelCol : styles.panelColStack}>
              <DesktopDayPanel
                date={selectedDate}
                mode={mode}
                record={current}
                otherRecorded={otherRecorded}
                onEdit={() => openEditor(selectedDate, current?.id)}
                onSwitchMode={() => switchMode(otherMode)}
              />
            </View>
          </View>
        ) : (
          <>
            {albumCard}

            <DayDetailCard
              date={selectedDate}
              mode={mode}
              record={current}
              expanded={expanded}
              otherRecorded={otherRecorded}
              onCollapse={collapse}
              onEdit={() => openEditor(selectedDate, current?.id)}
              onSwitchMode={() => switchMode(otherMode)}
            />

            <PeriodSummaryCard
              title={summaryTitle}
              rightText={summaryRight}
              recordedDays={summary.recordedDays}
              photoDays={summary.photoDays}
              photoColors={photoColors}
              topItem={summary.topItem}
              topBrand={summary.topBrand}
              emptyText={summaryEmpty}
              mode={mode}
            />

            <EntryRow mode={mode} />
          </>
        )}

        {filterActive || categoryGroups.length > 0 ? (
          <View
            style={styles.groups}
            onLayout={(event) => {
              groupsY.current = event.nativeEvent.layout.y;
            }}
          >
            <View style={styles.groupsHead}>
              <Text style={styles.groupsTitle}>分類</Text>
              <Pressable onPress={() => setCatManagerOpen(true)}>
                <Text style={styles.groupsManage}>管理 ›</Text>
              </Pressable>
            </View>

            {filterActive ? (
              <>
                <View style={styles.filterChipRow}>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.filterChips}
                  >
                    {FILTER_GROUPS.flatMap((group) =>
                      filter[group].map((key) => (
                        <Pressable
                          key={`${group}:${key}`}
                          style={styles.filterChip}
                          onPress={() => removeFilterValue(group, key)}
                        >
                          <Text style={styles.filterChipText}>
                            {GROUP_LABEL[group]}：{labelFor(group, key)}
                          </Text>
                          <X size={10} color={colors.sub} strokeWidth={2.4} />
                        </Pressable>
                      ))
                    )}
                  </ScrollView>
                  <Pressable onPress={clearFilter}>
                    <Text style={styles.clearFilter}>清除篩選</Text>
                  </Pressable>
                </View>

                <View style={styles.resultTabs}>
                  {(
                    [
                      { key: "all", label: "全部", count: result.total },
                      {
                        key: "outfit",
                        label: "穿搭",
                        count: result.outfit.length,
                      },
                      {
                        key: "makeup",
                        label: "妝容",
                        count: result.makeup.length,
                      },
                    ] as const
                  ).map((entry) => {
                    const active = resultTab === entry.key;
                    return (
                      <Pressable
                        key={entry.key}
                        style={[
                          styles.resultTab,
                          active && styles.resultTabActive,
                        ]}
                        onPress={() => setResultTab(entry.key)}
                      >
                        <Text
                          style={[
                            styles.resultTabText,
                            active && styles.resultTabTextActive,
                          ]}
                        >
                          {entry.label} {entry.count}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {result.total === 0 ? (
                  <View style={styles.emptyState}>
                    <View style={styles.emptyIcon}>
                      <Shirt size={26} color={colors.faint} strokeWidth={1.6} />
                    </View>
                    <Text style={styles.emptyTitle}>
                      這個組合還沒有紀錄
                    </Text>
                    <Text style={styles.emptyText}>
                      試著拿掉一個條件，或記錄一天符合的穿搭。
                    </Text>
                    <View style={styles.emptyActions}>
                      <Pressable
                        style={styles.emptyGhost}
                        onPress={removeLastCondition}
                      >
                        <Text style={styles.emptyGhostText}>
                          {selectionCount(filter) <= 1 || !lastKey
                            ? "清除篩選"
                            : `拿掉「${labelFor(
                                lastGroup as GroupKey,
                                lastKey
                              )}」`}
                        </Text>
                      </Pressable>
                      <Pressable
                        style={styles.emptyPrimary}
                        onPress={() =>
                          router.push(`/outfit/edit?date=${today}`)
                        }
                      >
                        <Text style={styles.emptyPrimaryText}>記錄今天</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <>
                    {showOutfit && result.outfit.length > 0 ? (
                      <View style={styles.resultSection}>
                        <Text style={styles.resultTitle}>
                          穿搭
                          <Text style={styles.resultCount}>
                            {" "}
                            {result.outfit.length} 天
                          </Text>
                        </Text>
                        <View style={styles.resultGrid}>
                          {outfitRows.map((record) => (
                            <ResultCard
                              key={`outfit-${record.id}`}
                              record={record}
                              side="outfit"
                              onPress={() =>
                                router.push(
                                  `/outfit/edit?id=${record.id}&focus=outfit`
                                )
                              }
                            />
                          ))}
                        </View>
                        {result.outfit.length > resultLimits.outfit ? (
                          <Pressable
                            style={styles.moreBtn}
                            onPress={() =>
                              setResultLimits((prev) => ({
                                ...prev,
                                outfit: prev.outfit + 30,
                              }))
                            }
                          >
                            <Text style={styles.moreBtnText}>看更多</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ) : null}

                    {showMakeup && result.makeup.length > 0 ? (
                      <View style={styles.resultSection}>
                        <Text style={styles.resultTitle}>
                          妝容
                          <Text style={styles.resultCount}>
                            {" "}
                            {result.makeup.length} 天
                          </Text>
                        </Text>
                        <View style={styles.resultGrid}>
                          {makeupRows.map((record) => (
                            <ResultCard
                              key={`makeup-${record.id}`}
                              record={record}
                              side="makeup"
                              onPress={() =>
                                router.push(
                                  `/outfit/edit?id=${record.id}&focus=makeup`
                                )
                              }
                            />
                          ))}
                        </View>
                        {result.makeup.length > resultLimits.makeup ? (
                          <Pressable
                            style={styles.moreBtn}
                            onPress={() =>
                              setResultLimits((prev) => ({
                                ...prev,
                                makeup: prev.makeup + 30,
                              }))
                            }
                          >
                            <Text style={styles.moreBtnText}>看更多</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ) : null}

                    <Text style={styles.resultFooter}>
                      已顯示全部 {shownTotal} 筆
                    </Text>
                  </>
                )}
              </>
            ) : (
              categoryGroups.map(([name, rows]) => (
                <View key={name} style={styles.groupBlock}>
                  <Text style={styles.groupName}>
                    {name}
                    <Text style={styles.groupCount}> {rows.length}</Text>
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.groupRow}
                  >
                    {rows.map((outfit) => {
                      const photo =
                        mode === "outfit"
                          ? outfit.photo_url
                          : outfit.makeup_photo_url || outfit.photo_url;
                      return (
                        <Pressable
                          key={outfit.id}
                          style={styles.groupCard}
                          onPress={() => {
                            selectDate(outfit.date);
                            alignWeek(outfit.date);
                          }}
                        >
                          {photo ? (
                            <Image
                              source={{ uri: mediaUri(photo) }}
                              style={styles.groupCardImage}
                              resizeMode="cover"
                            />
                          ) : (
                            <View style={styles.groupCardEmpty}>
                              <Text style={styles.groupCardPlus}>＋</Text>
                            </View>
                          )}
                          <Text style={styles.groupDate}>
                            {Number(outfit.date.slice(5, 7))}/
                            {Number(outfit.date.slice(8, 10))}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
              ))
            )}
          </View>
        ) : null}

        <View style={styles.bottomSpace} />
      </ScrollView>

      <CategoryFilterPanel
        visible={filterOpen}
        mode="filter"
        title={mode === "outfit" ? "篩選穿搭" : "篩選妝容"}
        categories={contentCategories}
        wardrobeCategories={categories}
        showCategory={mode === "outfit"}
        selection={filter}
        resultCount={(next) =>
          filterRecords(
            allRecords,
            next,
            contentCategories,
            categories,
            coldMax,
            hotMin
          ).total
        }
        onClose={() => setFilterOpen(false)}
        onApply={(next) => {
          applyFilter(next);
          setFilterOpen(false);
          scrollToGroups();
        }}
        onManage={() => {
          setFilterOpen(false);
          setManagerFromFilter(true);
          setCatManagerOpen(true);
        }}
      />

      <MyCategoriesSheet
        visible={catManagerOpen}
        categories={contentCategories}
        onClose={() => {
          setCatManagerOpen(false);
          if (managerFromFilter) {
            setManagerFromFilter(false);
            setFilterOpen(true);
          }
        }}
        onReload={() => void loadCategories()}
      />
    </View>
  );
}

function ResultCard({
  record,
  side,
  onPress,
}: {
  record: Outfit;
  side: OutfitTab;
  onPress: () => void;
}) {
  const photo =
    side === "outfit"
      ? record.photo_url
      : record.makeup_photo_url || record.photo_url;
  const items = side === "outfit" ? record.items : record.products;
  return (
    <Pressable style={styles.resultCard} onPress={onPress}>
      <View style={styles.resultThumb}>
        {photo ? (
          <Image
            source={{ uri: mediaUri(photo) }}
            style={styles.resultImage}
            resizeMode="cover"
          />
        ) : items.length > 0 ? (
          <View style={styles.resultSwatches}>
            {items.slice(0, 4).map((row, index) => (
              <View
                key={row.id ?? index}
                style={[
                  styles.resultSwatch,
                  { backgroundColor: itemColorHex(row.item) },
                ]}
              />
            ))}
          </View>
        ) : (
          <View style={styles.resultNoPhoto}>
            <Camera size={18} color={colors.faint} strokeWidth={1.8} />
          </View>
        )}
      </View>
      <Text style={styles.resultDate}>
        {Number(record.date.slice(5, 7))}/
        {Number(record.date.slice(8, 10))}
      </Text>
    </Pressable>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    mobileMakeupActions: {
      flexDirection: "row",
      gap: 6,
      paddingHorizontal: 12,
      paddingBottom: 6,
    },
    mobileMakeupBtn: {
      height: 30,
      paddingHorizontal: 12,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      alignItems: "center",
      justifyContent: "center",
    },
    mobileMakeupText: {
      fontSize: 10.5,
      fontWeight: "700",
      color: colors.text,
    },
    pageTitle: {
      fontSize: 28,
      fontWeight: "900",
      color: colors.text,
      letterSpacing: -0.6,
      marginRight: 18,
    },
    topBar: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingHorizontal: 12,
      paddingBottom: 4,
    },
    topBarDesktop: {
      paddingHorizontal: 0,
      paddingBottom: 14,
      gap: 12,
      justifyContent: "flex-start",
    },
    modeTabs: {
      flex: 1,
      height: 36,
      flexDirection: "row",
      backgroundColor: colors.chip,
      borderRadius: 999,
      padding: 3,
    },
    modeTabsDesktop: {
      flexGrow: 0,
      flexShrink: 0,
      flexBasis: 206,
      height: 44,
      padding: 3,
    },
    modeTab: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 999,
    },
    modeTabDesktop: {
      flexGrow: 0,
      flexShrink: 0,
      flexBasis: 100,
      width: 100,
    },
    modeTabActive: { backgroundColor: colors.primary },
    modeTabText: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.sub,
    },
    modeTabTextActive: { color: "#fff" },
    toolbarActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginLeft: "auto",
    },
    toolbarBtn: {
      height: 40,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      paddingHorizontal: 18,
      alignItems: "center",
      justifyContent: "center",
    },
    toolbarBtnStrong: { borderColor: colors.text },
    toolbarBtnActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    toolbarBtnText: { fontSize: 12, fontWeight: "700", color: colors.text },
    toolbarBtnTextActive: { color: "#fff" },
    filterDot: {
      position: "absolute",
      right: -3,
      top: -3,
      minWidth: 15,
      height: 15,
      paddingHorizontal: 3,
      borderRadius: 8,
      backgroundColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    filterDotText: { fontSize: 8.5, fontWeight: "800", color: "#fff" },
    iconButton: {
      width: 34,
      height: 34,
      borderRadius: 17,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      alignItems: "center",
      justifyContent: "center",
    },
    pressed: { opacity: 0.6 },
    scroll: { flex: 1 },
    content: { flexGrow: 1, paddingBottom: 2 },
    contentDesktop: { paddingHorizontal: 0, paddingTop: 4, paddingBottom: 24 },
    columns: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 20,
    },
    columnsStack: { gap: 16 },
    calendarCol: { flex: 1, minWidth: 0 },
    panelCol: { width: 320, flexShrink: 0 },
    panelColStack: { width: "100%", maxWidth: 520 },
    bottomSpace: { height: 6 },
    groups: { marginTop: 16, paddingHorizontal: 12 },
    groupsHead: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 8,
      paddingHorizontal: 4,
    },
    groupsTitle: { fontSize: 14, fontWeight: "900", color: colors.text },
    groupsManage: { fontSize: 10.5, fontWeight: "700", color: colors.sub },
    groupBlock: { marginBottom: 14 },
    groupName: {
      fontSize: 12,
      fontWeight: "800",
      color: colors.text,
      marginBottom: 6,
      paddingHorizontal: 4,
    },
    groupCount: { fontSize: 10, fontWeight: "600", color: colors.faint },
    groupRow: { gap: 8, paddingHorizontal: 4 },
    groupCard: { width: 86 },
    groupCardImage: {
      width: 86,
      height: 108,
      borderRadius: radius.md,
      backgroundColor: "#f0efec",
    },
    groupCardEmpty: {
      width: 86,
      height: 108,
      borderRadius: radius.md,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    groupCardPlus: { fontSize: 18, color: colors.faint },
    groupDate: {
      fontSize: 9.5,
      fontWeight: "600",
      color: colors.sub,
      marginTop: 4,
      textAlign: "center",
    },
    filterChipRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginBottom: 10,
    },
    filterChips: { gap: 6, paddingRight: 4 },
    filterChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      height: 28,
      paddingHorizontal: 10,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    filterChipText: { fontSize: 10, fontWeight: "700", color: colors.sub },
    clearFilter: {
      fontSize: 10,
      fontWeight: "800",
      color: colors.text,
      textDecorationLine: "underline",
    },
    resultTabs: {
      flexDirection: "row",
      gap: 6,
      marginBottom: 12,
      paddingHorizontal: 4,
    },
    resultTab: {
      height: 30,
      paddingHorizontal: 13,
      borderRadius: radius.full,
      backgroundColor: colors.chip,
      alignItems: "center",
      justifyContent: "center",
    },
    resultTabActive: { backgroundColor: colors.primary },
    resultTabText: {
      fontSize: 10.5,
      fontWeight: "700",
      color: colors.sub,
    },
    resultTabTextActive: { color: "#fff", fontWeight: "800" },
    resultSection: { marginBottom: 16 },
    resultTitle: {
      fontSize: 12.5,
      fontWeight: "900",
      color: colors.text,
      paddingHorizontal: 4,
      marginBottom: 8,
    },
    resultCount: { fontSize: 10, fontWeight: "600", color: colors.faint },
    resultGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      paddingHorizontal: 4,
    },
    resultCard: { width: "31%", minWidth: 86, flexGrow: 0 },
    resultThumb: {
      width: "100%",
      aspectRatio: 4 / 5,
      borderRadius: radius.md,
      overflow: "hidden",
      backgroundColor: colors.chip,
    },
    resultImage: { width: "100%", height: "100%" },
    resultSwatches: {
      flex: 1,
      flexDirection: "row",
      flexWrap: "wrap",
    },
    resultSwatch: { width: "50%", height: "50%" },
    resultNoPhoto: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.bg,
    },
    resultDate: {
      fontSize: 9.5,
      fontWeight: "700",
      color: colors.sub,
      marginTop: 4,
      textAlign: "center",
    },
    moreBtn: {
      alignSelf: "center",
      marginTop: 10,
      paddingHorizontal: 18,
      height: 34,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    moreBtnText: { fontSize: 11, fontWeight: "800", color: colors.text },
    resultFooter: {
      fontSize: 10,
      color: colors.faint,
      textAlign: "center",
      marginTop: 4,
      marginBottom: 6,
    },
    emptyState: {
      alignItems: "center",
      paddingVertical: 26,
      paddingHorizontal: 18,
      gap: 8,
    },
    emptyIcon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: colors.chip,
      alignItems: "center",
      justifyContent: "center",
    },
    emptyTitle: { fontSize: 13, fontWeight: "900", color: colors.text },
    emptyText: {
      fontSize: 10.5,
      lineHeight: 16,
      color: colors.sub,
      textAlign: "center",
    },
    emptyActions: {
      flexDirection: "row",
      gap: 8,
      marginTop: 8,
    },
    emptyGhost: {
      height: 38,
      paddingHorizontal: 14,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    emptyGhostText: { fontSize: 10.5, fontWeight: "700", color: colors.text },
    emptyPrimary: {
      height: 38,
      paddingHorizontal: 16,
      borderRadius: radius.full,
      backgroundColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    emptyPrimaryText: { fontSize: 10.5, fontWeight: "800", color: "#fff" },
    errorBox: {
      marginHorizontal: 12,
      marginTop: 6,
      paddingHorizontal: 10,
      paddingVertical: 8,
      backgroundColor: "#fdeeee",
      borderRadius: 10,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    errorText: { flex: 1, color: colors.danger, fontSize: 11 },
    retry: { color: colors.text, fontWeight: "700", fontSize: 11 },
    offlineBox: {
      marginHorizontal: 12,
      marginTop: 6,
      backgroundColor: colors.accentSoft,
      borderRadius: 10,
      paddingHorizontal: 10,
      paddingVertical: 7,
    },
    offlineText: { fontSize: 10, color: "#6f5a12" },
  })
);
