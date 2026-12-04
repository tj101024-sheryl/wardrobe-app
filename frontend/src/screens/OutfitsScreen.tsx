import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  LayoutAnimation,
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
import { Bell, Settings } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getWithCache } from "../cache";
import { http } from "../api";
import { Outfit, OutfitTab, Preferences } from "../types";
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
import { usePhotoColors } from "../photoColors";
import { syncOutfitReminders } from "../notifications";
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

  const [records, setRecords] = useState<Outfit[]>([]);
  const [history, setHistory] = useState<Outfit[]>([]);
  const [loadedKey, setLoadedKey] = useState("");
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const modeTouchedRef = useRef(false);
  const expandedTouchedRef = useRef(false);

  const range = useMemo(
    () => rangeFor(expanded, monthCursor, weekCursor),
    [expanded, monthCursor, weekCursor]
  );
  const rangeKey = `${range.from}:${range.to}`;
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

  useFocusEffect(
    useCallback(() => {
      void load();
      void syncOutfitReminders().catch(() => {
        // 沒有通知權限或 Web 版時忽略
      });
    }, [load])
  );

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

  const index = useMemo(() => buildIndex(records), [records]);
  const combinedIndex = useMemo(
    () => buildIndex([...history, ...records]),
    [history, records]
  );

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

  const loading = loadedKey !== rangeKey;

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
            ) : null}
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

      <ScrollView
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
        <View style={styles.bottomSpace} />
      </ScrollView>
    </View>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    topBar: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingHorizontal: 12,
      paddingBottom: 8,
    },
    topBarDesktop: {
      paddingHorizontal: 0,
      paddingBottom: 14,
      gap: 12,
      justifyContent: "space-between",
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
    toolbarBtnText: { fontSize: 12, fontWeight: "700", color: colors.text },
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
