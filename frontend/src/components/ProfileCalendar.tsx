import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import {
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Plus,
  SlidersHorizontal,
  X,
} from "lucide-react-native";
import {
  CATEGORY_LABEL,
  Outfit,
  RecordCalendarDay,
  ServerCategory,
  usageLabel,
} from "../types";
import { http } from "../api";
import { CategoryFilterPanel } from "./CategoryFilterPanel";
import { MyCategoriesSheet } from "./MyCategoriesSheet";
import {
  FILTER_GROUPS,
  GROUP_LABEL,
  categoryLabel,
  filterRecords,
  hasSelection,
  matchesSelection,
  selectionCount,
  useClassification,
} from "../classification";
import {
  addDays,
  monthGrid,
  startOfWeek,
  weekDates,
  ymd,
} from "../date";
import { useResponsive } from "../responsive";
import { ItemThumb } from "./ItemThumb";
import { mediaUri } from "./PostGrid";
import { colors, radius, themedStyles, useThemeRefresh } from "../theme";

type Mode = "outfit" | "makeup";

export function ProfileCalendar({
  userId,
  isMe,
}: {
  userId: number;
  isMe: boolean;
}) {
  useThemeRefresh();
  const { isDesktop } = useResponsive();
  const {
    categories,
    filter,
    applyFilter,
    removeFilterValue,
    clearFilter,
    reloadCategories,
    preferences,
  } = useClassification();
  const coldMax = preferences?.cold_max_c ?? 15;
  const hotMin = preferences?.hot_min_c ?? 28;
  const [mode, setMode] = useState<Mode>("outfit");
  const [anchor, setAnchor] = useState(new Date());
  const [expanded, setExpanded] = useState(false);
  const [days, setDays] = useState<Record<string, RecordCalendarDay>>({});
  const [allRecords, setAllRecords] = useState<Outfit[]>([]);
  const [wardrobeCategories, setWardrobeCategories] = useState<
    ServerCategory[]
  >([]);
  const [filterOpen, setFilterOpen] = useState(false);
  const [catManagerOpen, setCatManagerOpen] = useState(false);
  const [managerFromFilter, setManagerFromFilter] = useState(false);
  const [allOpen, setAllOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<RecordCalendarDay | null>(null);
  const [detail, setDetail] = useState<Outfit | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const year = anchor.getFullYear();
  const month = anchor.getMonth();

  const load = useCallback(async () => {
    await Promise.resolve();
    setLoading(true);
    setError("");
    try {
      const months = [-1, 0, 1].map(
        (offset) => new Date(year, month + offset, 1)
      );
      const [results, records] = await Promise.all([
        Promise.all(
          months.map((value) =>
            http.get<RecordCalendarDay[]>(
              `/api/users/${userId}/calendar?year=${value.getFullYear()}&month=${
                value.getMonth() + 1
              }`
            )
          )
        ),
        http
          .get<Outfit[]>(`/api/users/${userId}/records?limit=2000`)
          .catch(() => [] as Outfit[]),
      ]);
      const map: Record<string, RecordCalendarDay> = {};
      results.flat().forEach((day) => {
        map[day.date] = day;
      });
      setDays(map);
      setAllRecords(records);
    } catch (e: any) {
      setError(e?.message || "載入日曆失敗");
    } finally {
      setLoading(false);
    }
  }, [userId, year, month]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  useEffect(() => {
    const types =
      mode === "outfit"
        ? ["clothes", "accessories"]
        : ["makeup", "skincare"];
    Promise.all(
      types.map((type) =>
        http
          .get<ServerCategory[]>(`/api/categories?item_type=${type}`)
          .catch(() => [] as ServerCategory[])
      )
    ).then((lists) => setWardrobeCategories(lists.flat()));
  }, [mode]);

  const filterActive = hasSelection(filter);
  const matching = useMemo(() => {
    if (!filterActive) return [] as Outfit[];
    return allRecords
      .filter((record) => {
        const sideReady =
          mode === "outfit"
            ? record.items.length > 0 || !!record.photo_url
            : record.products.length > 0 || !!record.makeup_photo_url;
        return (
          sideReady &&
          matchesSelection(
            record,
            mode,
            filter,
            categories,
            wardrobeCategories,
            coldMax,
            hotMin
          )
        );
      })
      .sort((a, b) =>
        a.date === b.date ? b.id - a.id : a.date < b.date ? 1 : -1
      );
  }, [
    allRecords,
    filter,
    filterActive,
    mode,
    categories,
    wardrobeCategories,
    coldMax,
    hotMin,
  ]);

  const matchingDates = useMemo(
    () => new Set(matching.map((record) => record.date)),
    [matching]
  );

  const visibleDates = useMemo(() => {
    if (expanded) {
      return monthGrid(year, month + 1).filter(
        (value): value is Date => !!value
      );
    }
    return weekDates(anchor);
  }, [expanded, year, month, anchor]);

  const weekStart = startOfWeek(anchor);
  const weekEnd = addDays(weekStart, 6);
  const visibleMatching = useMemo(() => {
    const keys = new Set(visibleDates.map((value) => ymd(value)));
    return matching.filter((record) => keys.has(record.date));
  }, [matching, visibleDates]);

  function dayOf(record: Outfit): RecordCalendarDay {
    return {
      date: record.date,
      record_id: record.id,
      is_hidden: record.is_hidden,
      post_id: record.post_id,
      photo_url: record.photo_url,
      makeup_photo_url: record.makeup_photo_url,
      title: record.title,
      styles: record.styles ?? [],
      occasion: record.occasion ?? "",
      season: record.season ?? "",
      weather_tag: record.weather_tag ?? "",
      occasions: record.occasions ?? [],
      seasons: record.seasons ?? [],
      weather_tags: record.weather_tags ?? [],
      temp_c: record.temp_c,
      weather_confirmed: record.weather_confirmed,
    };
  }

  function shift(delta: number) {
    if (expanded) {
      setAnchor(new Date(year, month + delta, 1));
    } else {
      setAnchor(addDays(anchor, delta));
    }
  }

  function photoFor(day: RecordCalendarDay | null | undefined) {
    if (!day) return null;
    return mode === "outfit" ? day.photo_url : day.makeup_photo_url;
  }

  async function openDay(day: RecordCalendarDay) {
    setSelected(day);
    setMenuOpen(false);
    setDetail(null);
    setDetailLoading(true);
    try {
      setDetail(await http.get<Outfit>(`/api/outfits/${day.record_id}`));
    } catch (e: any) {
      setError(e?.message || "載入這天失敗");
    } finally {
      setDetailLoading(false);
    }
  }

  async function toggleHidden() {
    if (!selected || busy) return;
    setBusy(true);
    try {
      await http.patch(`/api/outfits/${selected.record_id}`, {
        is_hidden: !selected.is_hidden,
      });
      setSelected({ ...selected, is_hidden: !selected.is_hidden });
      setMenuOpen(false);
      void load();
    } catch (e: any) {
      setError(e?.message || "更新失敗");
    } finally {
      setBusy(false);
    }
  }

  async function shareAsPost() {
    if (!selected || busy) return;
    setBusy(true);
    try {
      const post = await http.post<Outfit>(
        `/api/outfits/record/${selected.date}/publish`
      );
      setSelected({ ...selected, post_id: post.id });
      setMenuOpen(false);
      setSelected(null);
      void load();
      router.push(`/outfit/${post.id}`);
    } catch (e: any) {
      setError(e?.message || "分享失敗");
    } finally {
      setBusy(false);
    }
  }

  const detailPhotos = detail
    ? [detail.photo_url, detail.makeup_photo_url].filter(
        (value): value is string => !!value
      )
    : [];

  return (
    <View style={styles.wrap}>
      <View style={styles.modeRow}>
        {(["outfit", "makeup"] as Mode[]).map((value) => {
          const active = mode === value;
          return (
            <Pressable
              key={value}
              style={[styles.modeChip, active && styles.modeChipActive]}
              onPress={() => {
                if (value === "makeup" && filter.category.length > 0) {
                  applyFilter({ ...filter, category: [] });
                }
                setMode(value);
              }}
            >
              <Text
                style={[styles.modeText, active && styles.modeTextActive]}
              >
                {value === "outfit" ? "穿搭" : "妝容"}
              </Text>
            </Pressable>
          );
        })}
        <View style={styles.modeSpacer} />
        {loading ? (
          <ActivityIndicator size="small" color={colors.faint} />
        ) : null}
        <Pressable
          style={[
            styles.filterBtn,
            filterActive && styles.filterBtnActive,
          ]}
          onPress={() => setFilterOpen(true)}
          accessibilityLabel="篩選日曆"
        >
          <SlidersHorizontal
            size={15}
            color={filterActive ? "#fff" : colors.text}
            strokeWidth={2}
          />
          {filterActive ? (
            <View style={styles.filterCount}>
              <Text style={styles.filterCountText}>
                {selectionCount(filter)}
              </Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      {filterActive ? (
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
                    {GROUP_LABEL[group]}：
                    {group === "category"
                      ? wardrobeCategories.find((row) => row.key === key)
                          ?.label ?? key
                      : categoryLabel(categories, key)}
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
      ) : null}

      <View style={styles.navRow}>
        <Pressable
          style={styles.navBtn}
          onPress={() => shift(expanded ? -1 : -7)}
          accessibilityLabel={expanded ? "上個月" : "上一週"}
        >
          <ChevronLeft size={18} color="#8a8780" strokeWidth={2.2} />
        </Pressable>
        <Text style={styles.navLabel}>
          {expanded
            ? `${year} 年 ${month + 1} 月`
            : `${weekStart.getMonth() + 1}/${weekStart.getDate()} – ${
                weekEnd.getMonth() + 1
              }/${weekEnd.getDate()}`}
        </Text>
        <Pressable
          style={styles.navBtn}
          onPress={() => shift(expanded ? 1 : 7)}
          accessibilityLabel={expanded ? "下個月" : "下一週"}
        >
          <ChevronRight size={18} color="#8a8780" strokeWidth={2.2} />
        </Pressable>
      </View>

      <View style={[styles.calendarBox, isDesktop && styles.calendarBoxDesktop]}>
        <View style={styles.weekHead}>
          {["一", "二", "三", "四", "五", "六", "日"].map((label) => (
            <Text key={label} style={styles.weekHeadText}>
              {label}
            </Text>
          ))}
        </View>
        <View style={styles.grid}>
          {visibleDates.map((value) => {
            const key = ymd(value);
            const day = days[key];
            const photo = photoFor(day);
            const hidden = !!day?.is_hidden;
            const matched = matchingDates.has(key);
            const faded = filterActive && !matched;
            return (
              <Pressable
                key={key}
                style={[styles.cell, faded && styles.cellFaded]}
                onPress={() => {
                  if (day) void openDay(day);
                  else if (isMe) {
                    router.push(`/outfit/edit?date=${key}`);
                  }
                }}
              >
                <View
                  style={[
                    styles.cellImage,
                    filterActive && matched && styles.cellMatched,
                  ]}
                >
                  {photo ? (
                    <Image
                      source={{ uri: mediaUri(photo) }}
                      style={styles.cellPhoto}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={styles.cellEmpty}>
                      {isMe ? (
                        <Plus size={16} color="#b3b0a8" strokeWidth={2} />
                      ) : null}
                    </View>
                  )}
                  {hidden ? (
                    <View style={styles.hiddenBadge}>
                      <EyeOff size={10} color="#fff" strokeWidth={2.2} />
                    </View>
                  ) : null}
                  {day && !photo ? (
                    <View style={styles.dot} />
                  ) : null}
                </View>
                <Text style={styles.cellDate}>{value.getDate()}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Pressable
        style={styles.expandBtn}
        onPress={() => setExpanded((prev) => !prev)}
      >
        <Text style={styles.expandText}>
          {expanded ? "⌃ 收合" : "⌄ 展開整個月"}
        </Text>
      </Pressable>

      {filterActive ? (
        <View style={styles.matchBlock}>
          <View style={styles.matchHead}>
            <Text style={styles.matchTitle}>
              {expanded ? "這個月" : "這週"}符合的紀錄
            </Text>
            <Text style={styles.matchCount}>
              {visibleMatching.length} 天
            </Text>
          </View>
          {visibleMatching.length > 0 ? (
            <View style={styles.matchGrid}>
              {visibleMatching.slice(0, 6).map((record) => {
                const photo = photoFor(dayOf(record));
                return (
                  <Pressable
                    key={record.id}
                    style={styles.matchCard}
                    onPress={() => void openDay(dayOf(record))}
                  >
                    <View style={styles.matchThumb}>
                      {photo ? (
                        <Image
                          source={{ uri: mediaUri(photo) }}
                          style={styles.matchImage}
                          resizeMode="cover"
                        />
                      ) : (
                        <View style={styles.matchEmpty} />
                      )}
                    </View>
                    <Text style={styles.matchDate}>
                      {Number(record.date.slice(5, 7))}/
                      {Number(record.date.slice(8, 10))}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <Text style={styles.matchEmptyText}>
              {expanded ? "這個月" : "這週"}還沒有符合的紀錄
            </Text>
          )}
          <Pressable
            style={styles.allBtn}
            onPress={() => setAllOpen(true)}
          >
            <Text style={styles.allBtnText}>
              看全部符合的 {matching.length} 筆 ›
            </Text>
          </Pressable>
        </View>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Modal
        visible={!!selected}
        transparent
        animationType="fade"
        onRequestClose={() => setSelected(null)}
      >
        <View style={styles.backdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setSelected(null)}
          />
          <View style={styles.detailCard}>
            <View style={styles.detailHead}>
              <View style={styles.detailTitleWrap}>
                <Text style={styles.detailDate}>
                  {selected
                    ? `${Number(selected.date.slice(5, 7))} 月 ${Number(
                        selected.date.slice(8, 10)
                      )} 日`
                    : ""}
                </Text>
                {selected?.is_hidden ? (
                  <View style={styles.hiddenChip}>
                    <EyeOff size={10} color="#fff" strokeWidth={2.2} />
                    <Text style={styles.hiddenChipText}>已隱藏</Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.detailHeadRight}>
                {isMe && selected ? (
                  <Pressable
                    style={styles.moreBtn}
                    onPress={() => setMenuOpen((prev) => !prev)}
                    accessibilityLabel="更多"
                  >
                    <Text style={styles.moreText}>⋯</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  style={styles.closeBtn}
                  onPress={() => setSelected(null)}
                  accessibilityLabel="關閉"
                >
                  <X size={17} color="#8a8780" strokeWidth={2.2} />
                </Pressable>
              </View>
            </View>

            {menuOpen ? (
              <Pressable style={styles.menuRow} onPress={() => void toggleHidden()}>
                <EyeOff size={14} color="#4b4a46" strokeWidth={2} />
                <Text style={styles.menuText}>
                  {selected?.is_hidden ? "取消隱藏這天" : "隱藏這天"}
                </Text>
              </Pressable>
            ) : null}

            <ScrollView style={styles.detailScroll}>
              {detailLoading ? (
                <View style={styles.detailLoading}>
                  <ActivityIndicator color="#8a8780" />
                </View>
              ) : detail ? (
                <>
                  {detailPhotos.length > 0 ? (
                    <View
                      style={[
                        styles.detailPhotos,
                        isDesktop && styles.detailPhotosRow,
                      ]}
                    >
                      {detailPhotos.map((photo) => (
                        <Image
                          key={photo}
                          source={{ uri: mediaUri(photo) }}
                          style={styles.detailPhoto}
                          resizeMode="cover"
                        />
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.detailEmpty}>這天沒有照片</Text>
                  )}

                  {detail.items.length > 0 ? (
                    <>
                      <Text style={styles.blockTitle}>穿搭單品</Text>
                      <View style={styles.itemList}>
                        {detail.items.map((row) => (
                          <View key={row.id} style={styles.itemRow}>
                            <ItemThumb item={row.item} size={38} />
                            <View style={styles.itemText}>
                              <Text style={styles.itemName} numberOfLines={1}>
                                {row.item.name || "未命名"}
                              </Text>
                              <Text style={styles.itemMeta} numberOfLines={1}>
                                {CATEGORY_LABEL[row.item.category] ||
                                  row.item.category}
                                {row.item.brand ? ` · ${row.item.brand}` : ""}
                              </Text>
                            </View>
                          </View>
                        ))}
                      </View>
                    </>
                  ) : null}

                  {detail.products.length > 0 ? (
                    <>
                      <Text style={styles.blockTitle}>妝容與保養</Text>
                      <View style={styles.itemList}>
                        {detail.products.map((row) => (
                          <View key={row.id} style={styles.itemRow}>
                            <ItemThumb item={row.item} size={38} />
                            <View style={styles.itemText}>
                              <Text style={styles.itemName} numberOfLines={1}>
                                {row.item.name || "未命名"}
                              </Text>
                              <Text style={styles.itemMeta} numberOfLines={1}>
                                {CATEGORY_LABEL[row.item.category] ||
                                  row.item.category}
                                {row.item.wear_count > 0
                                  ? ` · ${usageLabel(
                                      row.item.item_type
                                    )} ${row.item.wear_count} 次`
                                  : ""}
                              </Text>
                            </View>
                          </View>
                        ))}
                      </View>
                    </>
                  ) : null}
                </>
              ) : (
                <Text style={styles.detailEmpty}>找不到這天的資料</Text>
              )}
            </ScrollView>

            {isMe && selected ? (
              <View style={styles.detailActions}>
                <Pressable
                  style={styles.ghostBtn}
                  onPress={() => {
                    const value = selected.date;
                    setSelected(null);
                    router.push(`/outfit/edit?date=${value}`);
                  }}
                >
                  <Text style={styles.ghostText}>編輯</Text>
                </Pressable>
                {selected.post_id ? (
                  <Pressable
                    style={styles.primaryBtn}
                    onPress={() => {
                      const id = selected.post_id;
                      setSelected(null);
                      router.push(`/outfit/${id}`);
                    }}
                  >
                    <Text style={styles.primaryText}>查看貼文</Text>
                  </Pressable>
                ) : selected.photo_url || selected.makeup_photo_url ? (
                  <Pressable
                    style={styles.primaryBtn}
                    onPress={() => void shareAsPost()}
                    disabled={busy}
                  >
                    {busy ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Text style={styles.primaryText}>分享成貼文</Text>
                    )}
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
      </Modal>

      <Modal
        visible={allOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAllOpen(false)}
      >
        <View style={styles.backdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setAllOpen(false)}
          />
          <View style={styles.listCard}>
            <View style={styles.detailHead}>
              <Text style={styles.detailDate}>
                全部符合的紀錄（{matching.length}）
              </Text>
              <Pressable
                style={styles.closeBtn}
                onPress={() => setAllOpen(false)}
                accessibilityLabel="關閉"
              >
                <X size={17} color={colors.faint} strokeWidth={2.2} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.listGrid}>
              {matching.map((record) => {
                const photo = photoFor(dayOf(record));
                return (
                  <Pressable
                    key={record.id}
                    style={styles.listItem}
                    onPress={() => {
                      setAllOpen(false);
                      void openDay(dayOf(record));
                    }}
                  >
                    <View style={styles.listThumb}>
                      {photo ? (
                        <Image
                          source={{ uri: mediaUri(photo) }}
                          style={styles.listImage}
                          resizeMode="cover"
                        />
                      ) : (
                        <View style={styles.matchEmpty} />
                      )}
                    </View>
                    <Text style={styles.listDate}>
                      {Number(record.date.slice(5, 7))}/
                      {Number(record.date.slice(8, 10))}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <CategoryFilterPanel
        visible={filterOpen}
        mode="filter"
        title={mode === "outfit" ? "篩選穿搭" : "篩選妝容"}
        categories={categories}
        wardrobeCategories={wardrobeCategories}
        showCategory={mode === "outfit"}
        selection={filter}
        resultCount={(next) => {
          const result = filterRecords(
            allRecords,
            next,
            categories,
            wardrobeCategories,
            coldMax,
            hotMin
          );
          return mode === "outfit" ? result.outfit.length : result.makeup.length;
        }}
        onClose={() => setFilterOpen(false)}
        onApply={(next) => {
          applyFilter(next);
          setFilterOpen(false);
        }}
        onManage={() => {
          setFilterOpen(false);
          setManagerFromFilter(true);
          setCatManagerOpen(true);
        }}
      />

      <MyCategoriesSheet
        visible={catManagerOpen}
        categories={categories}
        onClose={() => {
          setCatManagerOpen(false);
          if (managerFromFilter) {
            setManagerFromFilter(false);
            setFilterOpen(true);
          }
        }}
        onReload={() => {
          void reloadCategories();
          void load();
        }}
      />
    </View>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    wrap: { paddingHorizontal: 18, paddingTop: 4 },
    modeRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      marginBottom: 12,
    },
    modeChip: {
      height: 30,
      paddingHorizontal: 13,
      borderRadius: radius.full,
      backgroundColor: colors.chip,
      alignItems: "center",
      justifyContent: "center",
    },
    modeChipActive: { backgroundColor: colors.primary },
    modeText: { fontSize: 11, fontWeight: "700", color: colors.sub },
    modeTextActive: { color: "#fff", fontWeight: "800" },
    modeSpacer: { flex: 1 },
    filterBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      alignItems: "center",
      justifyContent: "center",
    },
    filterBtnActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    filterCount: {
      position: "absolute",
      right: -3,
      top: -3,
      minWidth: 14,
      height: 14,
      paddingHorizontal: 3,
      borderRadius: 7,
      backgroundColor: colors.accent,
      alignItems: "center",
      justifyContent: "center",
    },
    filterCountText: { fontSize: 8, fontWeight: "800", color: "#1f1e1d" },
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
      height: 27,
      paddingHorizontal: 10,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    filterChipText: { fontSize: 9.5, fontWeight: "700", color: colors.sub },
    clearFilter: {
      fontSize: 9.5,
      fontWeight: "800",
      color: colors.text,
      textDecorationLine: "underline",
    },
    navRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 10,
    },
    navBtn: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: colors.chip,
      alignItems: "center",
      justifyContent: "center",
    },
    navLabel: { fontSize: 12.5, fontWeight: "800", color: colors.text },
    calendarBox: {
      width: "100%",
      maxWidth: 560,
      alignSelf: "center",
    },
    calendarBoxDesktop: { maxWidth: 640 },
    weekHead: { flexDirection: "row", marginBottom: 4 },
    weekHeadText: {
      flex: 1,
      textAlign: "center",
      fontSize: 9.5,
      fontWeight: "700",
      color: colors.faint,
    },
    grid: { flexDirection: "row", flexWrap: "wrap" },
    cell: { width: `${100 / 7}%`, padding: 2, alignItems: "center" },
    cellFaded: { opacity: 0.35 },
    cellMatched: { borderWidth: 2, borderColor: colors.text },
    cellImage: {
      width: "100%",
      aspectRatio: 1,
      borderRadius: 8,
      overflow: "hidden",
      backgroundColor: colors.chip,
    },
    cellPhoto: { width: "100%", height: "100%" },
    cellEmpty: {
      width: "100%",
      height: "100%",
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: colors.border,
      borderRadius: 8,
    },
    hiddenBadge: {
      position: "absolute",
      right: 3,
      top: 3,
      width: 16,
      height: 16,
      borderRadius: 8,
      backgroundColor: "rgba(0,0,0,0.55)",
      alignItems: "center",
      justifyContent: "center",
    },
    dot: {
      position: "absolute",
      left: 4,
      bottom: 4,
      width: 5,
      height: 5,
      borderRadius: 3,
      backgroundColor: colors.accent,
    },
    cellDate: {
      fontSize: 9,
      color: colors.sub,
      marginTop: 3,
      fontWeight: "600",
    },
    expandBtn: { alignSelf: "center", paddingVertical: 12 },
    expandText: { fontSize: 11, fontWeight: "700", color: colors.sub },
    matchBlock: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      paddingTop: 12,
      gap: 9,
    },
    matchHead: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    matchTitle: { fontSize: 12, fontWeight: "900", color: colors.text },
    matchCount: { fontSize: 10, fontWeight: "700", color: colors.sub },
    matchGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    matchCard: { width: 64 },
    matchThumb: {
      width: 64,
      height: 80,
      borderRadius: 8,
      overflow: "hidden",
      backgroundColor: colors.chip,
    },
    matchImage: { width: "100%", height: "100%" },
    matchEmpty: { flex: 1, backgroundColor: colors.chip },
    matchDate: {
      fontSize: 9,
      fontWeight: "600",
      color: colors.sub,
      textAlign: "center",
      marginTop: 3,
    },
    matchEmptyText: { fontSize: 10, color: colors.faint },
    allBtn: { alignSelf: "flex-start", paddingVertical: 3 },
    allBtnText: { fontSize: 10, fontWeight: "800", color: colors.text },
    listCard: {
      width: "100%",
      maxWidth: 560,
      maxHeight: "86%",
      backgroundColor: colors.card,
      borderRadius: radius.xl,
      padding: 16,
      gap: 10,
    },
    listGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      paddingBottom: 4,
    },
    listItem: { width: 72 },
    listThumb: {
      width: 72,
      height: 90,
      borderRadius: 9,
      overflow: "hidden",
      backgroundColor: colors.chip,
    },
    listImage: { width: "100%", height: "100%" },
    listDate: {
      fontSize: 9.5,
      fontWeight: "700",
      color: colors.sub,
      textAlign: "center",
      marginTop: 3,
    },
    error: { color: colors.danger, fontSize: 11, marginTop: 8 },
    backdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.45)",
      alignItems: "center",
      justifyContent: "center",
      padding: 18,
    },
    detailCard: {
      width: "100%",
      maxWidth: 620,
      maxHeight: "86%",
      backgroundColor: colors.card,
      borderRadius: radius.xl,
      padding: 16,
      gap: 10,
    },
    detailHead: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    detailTitleWrap: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    detailDate: { fontSize: 16, fontWeight: "900", color: colors.text },
    hiddenChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: "#8a8780",
      borderRadius: radius.full,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    hiddenChipText: { fontSize: 9, fontWeight: "700", color: "#fff" },
    detailHeadRight: { flexDirection: "row", alignItems: "center", gap: 6 },
    moreBtn: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: colors.chip,
      alignItems: "center",
      justifyContent: "center",
    },
    moreText: {
      fontSize: 16,
      fontWeight: "900",
      color: colors.sub,
      marginTop: -6,
    },
    closeBtn: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: colors.chip,
      alignItems: "center",
      justifyContent: "center",
    },
    menuRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      alignSelf: "flex-start",
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: radius.md,
      backgroundColor: colors.chip,
    },
    menuText: { fontSize: 11, fontWeight: "700", color: colors.text },
    detailScroll: { flexGrow: 0 },
    detailLoading: { paddingVertical: 40, alignItems: "center" },
    detailPhotos: { gap: 6 },
    detailPhotosRow: { flexDirection: "row" },
    detailPhoto: {
      flex: 1,
      aspectRatio: 4 / 5,
      borderRadius: radius.md,
      backgroundColor: colors.chip,
    },
    detailEmpty: {
      paddingVertical: 26,
      textAlign: "center",
      fontSize: 11,
      color: colors.faint,
    },
    blockTitle: {
      fontSize: 12,
      fontWeight: "900",
      color: colors.text,
      marginTop: 14,
      marginBottom: 6,
    },
    itemList: { gap: 6 },
    itemRow: { flexDirection: "row", alignItems: "center", gap: 9 },
    itemText: { flex: 1, gap: 2 },
    itemName: { fontSize: 12, fontWeight: "700", color: colors.text },
    itemMeta: { fontSize: 10, color: colors.sub },
    detailActions: {
      flexDirection: "row",
      gap: 8,
      paddingTop: 4,
    },
    ghostBtn: {
      flex: 1,
      height: 40,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    ghostText: { fontSize: 12, fontWeight: "800", color: colors.text },
    primaryBtn: {
      flex: 1,
      height: 40,
      borderRadius: radius.full,
      backgroundColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    primaryText: { fontSize: 12, fontWeight: "800", color: "#fff" },
  })
);
