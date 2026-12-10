import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { File } from "expo-file-system";
import { router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Link2,
  X,
} from "lucide-react-native";
import { http } from "../api";
import {
  CONTENT_TYPE_LABEL,
  Item,
  Outfit,
  OutfitTag,
  OutfitTopic,
  RecordSaveResult,
  TAG_KEYS,
  TOPIC_KEYS,
  DayWeather,
  fullUrl,
  outfitRoleOf,
} from "../types";
import {
  WEEKDAY_LABELS,
  addDays,
  isToday,
  monthGrid,
  parseYmd,
  ymd,
} from "../date";
import { useResponsive } from "../responsive";
import { LinkItemsSheet } from "../components/LinkItemsSheet";
import { CategoryFilterPanel } from "../components/CategoryFilterPanel";
import { WeatherCityPicker } from "../components/WeatherCityPicker";
import { RecipeSheet } from "../components/RecipeSheet";
import { CropEditor } from "../components/CropEditor";
import {
  EMPTY_SELECTION,
  Selection,
  categoryLabel,
  recordKeys,
  useClassification,
} from "../classification";
import { mediaUri } from "../components/PostGrid";
import {
  colors,
  radius,
  shadow,
  themedStyles,
  useThemeRefresh,
} from "../theme";

type PhotoValue = { uri: string; name: string };

function isLocalUri(uri: string) {
  return /^(file:|blob:|data:|content:)/i.test(uri);
}

function Toggle({
  value,
  onChange,
  disabled,
}: {
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      style={[
        styles.toggle,
        value && styles.toggleOn,
        disabled && styles.toggleDisabled,
      ]}
      onPress={() => {
        if (!disabled) onChange(!value);
      }}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled: !!disabled }}
    >
      <View style={[styles.knob, value && styles.knobOn]} />
    </Pressable>
  );
}

export default function RecordDayScreen() {
  useThemeRefresh();
  const params = useLocalSearchParams<{ date?: string; id?: string }>();
  const { isDesktop } = useResponsive();
  const insets = useSafeAreaInsets();
  const pendingId = useRef(
    typeof params.id === "string" ? params.id : null
  );

  const todayStr = ymd(new Date());
  const initialDate =
    typeof params.date === "string" && parseYmd(params.date)
      ? params.date
      : todayStr;

  const [dateStr, setDateStr] = useState(initialDate);
  const [record, setRecord] = useState<Outfit | null>(null);
  const [photo, setPhoto] = useState<PhotoValue | null>(null);
  const [makeup, setMakeup] = useState<PhotoValue | null>(null);
  const { categories, reloadCategories, preferences, reloadPreferences } =
    useClassification();
  const [linkedItems, setLinkedItems] = useState<Item[]>([]);
  const [linkedProducts, setLinkedProducts] = useState<Item[]>([]);
  const [selection, setSelection] = useState<Selection>(EMPTY_SELECTION);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [cityOpen, setCityOpen] = useState(false);
  const [tempC, setTempC] = useState<number | null>(null);
  const [autoWeather, setAutoWeather] = useState<string[]>([]);
  const [weatherTouched, setWeatherTouched] = useState(false);
  const [topics, setTopics] = useState<OutfitTopic[]>([]);
  const [tags, setTags] = useState<OutfitTag[]>([]);
  const [showAllTags, setShowAllTags] = useState(false);
  const [publish, setPublish] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [datePicker, setDatePicker] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const base = parseYmd(initialDate) ?? new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const [linkOpen, setLinkOpen] = useState(false);
  const [recipeOpen, setRecipeOpen] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
  const [allItems, setAllItems] = useState<Item[] | null>(null);
  const [itemsLoading, setItemsLoading] = useState(false);

  const loadWeather = useCallback(
    async (day: string, source: Outfit | null) => {
      const lat = preferences?.weather_lat;
      const lon = preferences?.weather_lon;
      if (lat == null || lon == null) return;
      if (source?.weather_confirmed) return;
      try {
        const result = await http.get<DayWeather>(
          `/api/weather/day?date=${day}&lat=${lat}&lon=${lon}${
            preferences?.weather_city
              ? `&city=${encodeURIComponent(preferences.weather_city)}`
              : ""
          }`
        );
        if (!result.available) return;
        const keys = [...result.keys];
        const coldMax = preferences?.cold_max_c ?? 15;
        const hotMin = preferences?.hot_min_c ?? 28;
        if (result.temp_c <= coldMax) keys.push("weather:cold");
        if (result.temp_c >= hotMin) keys.push("weather:hot");
        setSelection((prev) => ({ ...prev, weather: keys }));
        setTempC(result.temp_c);
        setAutoWeather(keys);
        setWeatherTouched(false);
      } catch {
        // 取不到天氣時維持手動，不阻擋記錄
      }
    },
    [preferences]
  );

  const load = useCallback(async (value: string) => {
    await Promise.resolve();
    setLoading(true);
    setError("");
    setNotice("");
    try {
      let target = value;
      let preset: Outfit | null = null;
      if (pendingId.current) {
        const id = Number(pendingId.current);
        pendingId.current = null;
        try {
          const outfit = await http.get<Outfit>(`/api/outfits/${id}`);
          target = outfit.date;
          preset = outfit;
          setDateStr(outfit.date);
          const base = parseYmd(outfit.date) ?? new Date();
          setCalendarMonth(
            new Date(base.getFullYear(), base.getMonth(), 1)
          );
        } catch {
          preset = null;
        }
      }
      const data = await http.get<Outfit | null>(
        `/api/outfits/record/${target}`
      );
      let source = data;
      if (!data) {
        if (preset) {
          source = preset;
        } else {
          try {
            const legacy = await http.get<Outfit | null>(
              `/api/outfits/by-date/${target}`
            );
            if (legacy && legacy.kind === "post") source = legacy;
          } catch {
            source = null;
          }
        }
      }
      setRecord(data);
      setPhoto(
        source?.photo_url
          ? { uri: source.photo_url, name: "record.jpg" }
          : null
      );
      setMakeup(
        source?.makeup_photo_url
          ? { uri: source.makeup_photo_url, name: "record-makeup.jpg" }
          : null
      );
      setLinkedItems(
        (source?.items ?? [])
          .map((row) => row.item)
          .filter(
            (item) =>
              item.item_type === "clothes" ||
              item.item_type === "accessories"
          )
      );
      setLinkedProducts((source?.products ?? []).map((row) => row.item));
      setSelection({
        category: [],
        style: recordKeys(source, "style"),
        occasion: recordKeys(source, "occasion"),
        season: recordKeys(source, "season"),
        weather: recordKeys(source, "weather"),
      });
      setTempC(source?.temp_c ?? null);
      setWeatherTouched(false);
      setAutoWeather(
        data && !data.weather_confirmed ? recordKeys(data, "weather") : []
      );
      setHidden(!!data?.is_hidden);
      setPublish(false);
      setTopics([]);
      setTags([]);
    } catch (e: any) {
      setError(e?.message || "載入失敗");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(initialDate);
      void reloadCategories();
      void reloadPreferences();
    }, [load, reloadCategories, reloadPreferences, initialDate])
  );

  useEffect(() => {
    if (loading || weatherTouched) return;
    if (preferences?.weather_lat == null || preferences?.weather_lon == null) {
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadWeather(dateStr, record);
    // 換日期或選好城市後自動帶入天氣
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    dateStr,
    loading,
    preferences?.weather_lat,
    preferences?.weather_lon,
  ]);

  function changeDate(next: string) {
    if (next === dateStr) {
      setDatePicker(false);
      return;
    }
    setDateStr(next);
    const base = parseYmd(next) ?? new Date();
    setCalendarMonth(new Date(base.getFullYear(), base.getMonth(), 1));
    setDatePicker(false);
    void load(next);
  }

  function shiftMonth(delta: number) {
    setCalendarMonth(
      (current) =>
        new Date(current.getFullYear(), current.getMonth() + delta, 1)
    );
  }

  const hasPhoto = !!photo || !!makeup;
  const hasCity = !!(preferences?.weather_city || preferences?.weather_lat != null);
  const weatherLabels = selection.weather.map((key) =>
    categoryLabel(categories, key)
  );
  const summaryItems: string[] = [
    ...selection.style.map((key) => categoryLabel(categories, key)),
    ...selection.occasion.map((key) => categoryLabel(categories, key)),
    ...selection.season.map((key) => categoryLabel(categories, key)),
    ...weatherLabels.map((label, index) =>
      index === weatherLabels.length - 1 && tempC != null
        ? `${label} ${Math.round(tempC)}°`
        : label
    ),
  ];
  if (!hasCity) summaryItems.push("選擇城市");
  const previewItems = summaryItems.slice(0, 3);
  const hiddenCount = Math.max(summaryItems.length - previewItems.length, 0);
  const summaryText =
    summaryItems.length === 0
      ? "選填"
      : `${previewItems.join("・")}${
          hiddenCount > 0 ? ` +${hiddenCount}` : ""
        }`;

  function togglePublish(next: boolean) {
    if (next && !hasPhoto) {
      setNotice("先加照片才能發佈");
      setPublish(false);
      return;
    }
    setPublish(next);
    if (!next) return;
    if (topics.length === 0) {
      const derived: OutfitTopic[] = [];
      if (photo) derived.push("outfit");
      if (makeup) derived.push("makeup");
      if (derived.length > 0) setTopics(derived);
    }
  }

  function toggleTopic(value: OutfitTopic) {
    setTopics((prev) => {
      if (prev.includes(value)) return prev.filter((item) => item !== value);
      if (prev.length >= 2) return prev;
      return [...prev, value];
    });
  }

  function toggleTag(value: OutfitTag) {
    setTags((prev) =>
      prev.includes(value)
        ? prev.filter((item) => item !== value)
        : [...prev, value]
    );
  }

  async function pickPhoto(kind: "outfit" | "makeup") {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setError("沒有相簿權限");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.9,
      });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      const value = {
        uri: asset.uri,
        name: asset.fileName || `${kind}.jpg`,
      };
      if (kind === "outfit") setPhoto(value);
      else setMakeup(value);
      setError("");
    } catch (e: any) {
      setError(e?.message || "無法讀取照片");
    }
  }

  function removePhoto(kind: "outfit" | "makeup") {
    if (kind === "outfit") setPhoto(null);
    else setMakeup(null);
    if (!(kind === "outfit" ? makeup : photo)) {
      setPublish(false);
    }
  }

  async function uploadPhoto(value: PhotoValue) {
    const filename = /\.[a-z0-9]+$/i.test(value.name)
      ? value.name
      : "record.jpg";
    const form = new FormData();
    if (Platform.OS === "web") {
      const blob = await (await fetch(value.uri)).blob();
      form.append("file", blob, filename);
    } else {
      form.append("file", new File(value.uri) as any);
    }
    const res = await http.post<{ path: string }>("/api/uploads", form);
    return res.path;
  }

  async function resolvePhoto(value: PhotoValue | null) {
    if (!value) return null;
    if (isLocalUri(value.uri)) return await uploadPhoto(value);
    return value.uri;
  }

  function openCrop() {
    if (!record) {
      setNotice("先儲存這天，再框選妝容部位");
      return;
    }
    if (!makeup) {
      setNotice("先加妝容照才能框選部位");
      return;
    }
    if (isLocalUri(makeup.uri)) {
      setNotice("先儲存這天，再框選妝容部位");
      return;
    }
    setNotice("");
    setCropOpen(true);
  }

  async function openLinker() {
    setLinkOpen(true);
    if (allItems || itemsLoading) return;
    setItemsLoading(true);
    try {
      setAllItems(await http.get<Item[]>("/api/items"));
    } catch {
      setError("無法載入衣櫥單品");
    } finally {
      setItemsLoading(false);
    }
  }

  function toggleLink(item: Item) {
    const isProduct =
      item.item_type === "makeup" || item.item_type === "skincare";
    const setter = isProduct ? setLinkedProducts : setLinkedItems;
    setter((prev) =>
      prev.some((row) => row.id === item.id)
        ? prev.filter((row) => row.id !== item.id)
        : [...prev, item]
    );
  }

  async function save() {
    const nothingSelected =
      !photo &&
      !makeup &&
      linkedItems.length === 0 &&
      linkedProducts.length === 0 &&
      Object.values(selection).every((values) => values.length === 0);
    if (!record && nothingSelected) {
      router.back();
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const photoPath = await resolvePhoto(photo);
      const makeupPath = await resolvePhoto(makeup);
      const result = await http.put<RecordSaveResult>(
        `/api/outfits/record/${dateStr}`,
        {
          photo_path: photoPath,
          makeup_photo_path: makeupPath,
          items: linkedItems.map((item) => ({
            item_id: item.id,
            role: outfitRoleOf(item),
          })),
          product_ids: linkedProducts.map((item) => item.id),
          styles: selection.style,
          occasions: selection.occasion,
          seasons: selection.season,
          weather_tags: selection.weather.filter(
            (key) =>
              key !== "weather:cold" && key !== "weather:hot"
          ),
          temp_c: tempC,
          weather_confirmed:
            weatherTouched || !!record?.weather_confirmed,
          topics,
          tags,
          is_hidden: hidden,
          publish: publish && !!(photoPath || makeupPath),
          visibility: "public",
          makeup_visibility: "public",
        }
      );
      if (publish && result.post) {
        router.replace(`/outfit/${result.post.id}`);
        return;
      }
      setNotice(result.post ? "已儲存，動態貼文也已更新" : "已儲存這天");
      setRecord(result.record);
      setHidden(result.record.is_hidden);
      setPhoto(
        result.record.photo_url
          ? { uri: result.record.photo_url, name: "record.jpg" }
          : null
      );
      setMakeup(
        result.record.makeup_photo_url
          ? { uri: result.record.makeup_photo_url, name: "record-makeup.jpg" }
          : null
      );
      setPublish(false);
    } catch (e: any) {
      setError(e?.message || "儲存失敗");
    } finally {
      setSaving(false);
    }
  }

  const quickDates = useMemo(
    () => [
      { key: "today", label: "今天", value: todayStr },
      {
        key: "yesterday",
        label: "昨天",
        value: ymd(addDays(new Date(), -1)),
      },
    ],
    [todayStr]
  );

  const selectedIds = [...linkedItems, ...linkedProducts].map(
    (item) => item.id
  );
  const parsedDate = parseYmd(dateStr);
  const dateLabel = isToday(dateStr)
    ? "今天"
    : parsedDate
    ? `${parsedDate.getMonth() + 1} 月 ${parsedDate.getDate()} 日`
    : dateStr;

  return (
    <View style={styles.root}>
      <Stack.Screen options={{ title: "記錄今天" }} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          isDesktop && styles.contentDesktop,
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.dateBlock}>
          <View style={styles.quickRow}>
            {quickDates.map((entry) => {
              const active = dateStr === entry.value;
              return (
                <Pressable
                  key={entry.key}
                  style={[styles.quick, active && styles.quickActive]}
                  onPress={() => changeDate(entry.value)}
                >
                  <Text
                    style={[
                      styles.quickText,
                      active && styles.quickTextActive,
                    ]}
                  >
                    {entry.label}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              style={[
                styles.quick,
                !isToday(dateStr) &&
                  dateStr !== quickDates[1].value &&
                  styles.quickActive,
              ]}
              onPress={() => setDatePicker(true)}
            >
              <CalendarDays size={13} color={colors.sub} strokeWidth={2} />
              <Text style={styles.quickText}>選日期</Text>
            </Pressable>
          </View>
          <Text style={styles.dateLabel}>{dateLabel}</Text>
        </View>

        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator color={colors.text} />
          </View>
        ) : (
          <>
            <View
              style={[styles.bodyCols, isDesktop && styles.bodyColsDesktop]}
            >
            <View style={[styles.cards, isDesktop && styles.cardsRow]}>
              <View style={styles.card}>
                <View style={styles.cardHead}>
                  <Text style={styles.cardTitle}>穿搭</Text>
                  <Text style={styles.cardMeta}>
                    {linkedItems.length > 0
                      ? `${linkedItems.length} 件單品`
                      : ""}
                  </Text>
                </View>
                <PhotoSlot
                  value={photo}
                  label="加穿搭照"
                  onPick={() => void pickPhoto("outfit")}
                  onRemove={() => removePhoto("outfit")}
                />
                <View style={styles.linkRow}>
                  {linkedItems.map((item) => (
                    <View key={item.id} style={styles.linkChip}>
                      <Text style={styles.linkChipText} numberOfLines={1}>
                        {item.name || "未命名"}
                      </Text>
                      <Pressable
                        onPress={() => toggleLink(item)}
                        accessibilityLabel="移除單品"
                      >
                        <X size={11} color={colors.sub} strokeWidth={2.4} />
                      </Pressable>
                    </View>
                  ))}
                  <Pressable style={styles.linkAdd} onPress={openLinker}>
                    <Link2 size={13} color={colors.sub} strokeWidth={2} />
                    <Text style={styles.linkAddText}>單品</Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.card}>
                <View style={styles.cardHead}>
                  <Text style={styles.cardTitle}>妝容 / 保養</Text>
                  <Text style={styles.cardMeta}>
                    {linkedProducts.length > 0
                      ? `${linkedProducts.length} 樣產品`
                      : ""}
                  </Text>
                </View>
                <PhotoSlot
                  value={makeup}
                  label="加妝容照"
                  onPick={() => void pickPhoto("makeup")}
                  onRemove={() => removePhoto("makeup")}
                />
                <View style={styles.linkRow}>
                  {linkedProducts.map((item) => (
                    <View key={item.id} style={styles.linkChip}>
                      <Text style={styles.linkChipText} numberOfLines={1}>
                        {item.name || "未命名"}
                      </Text>
                      <Pressable
                        onPress={() => toggleLink(item)}
                        accessibilityLabel="移除產品"
                      >
                        <X size={11} color={colors.sub} strokeWidth={2.4} />
                      </Pressable>
                    </View>
                  ))}
                  <Pressable style={styles.linkAdd} onPress={openLinker}>
                    <Link2 size={13} color={colors.sub} strokeWidth={2} />
                    <Text style={styles.linkAddText}>品項</Text>
                  </Pressable>
                </View>
                <View style={styles.makeupActions}>
                  <Pressable
                    style={styles.makeupAction}
                    onPress={() => setRecipeOpen(true)}
                  >
                    <Text style={styles.makeupActionText}>儲存為配方</Text>
                  </Pressable>
                  <Pressable
                    style={styles.makeupAction}
                    onPress={openCrop}
                  >
                    <Text style={styles.makeupActionText}>框選部位</Text>
                  </Pressable>
                </View>
              </View>
            </View>

            <View style={[styles.sideCol, isDesktop && styles.sideColDesktop]}>
            <View style={styles.settingCard}>
              <Pressable
                style={styles.categoryRow}
                onPress={() => setCategoryOpen(true)}
              >
                <View style={styles.settingText}>
                  <Text style={styles.settingTitle}>這天的分類</Text>
                  <Text style={styles.categorySummary} numberOfLines={1}>
                    {summaryText}
                  </Text>
                </View>
                <ChevronRight
                  size={17}
                  color={colors.faint}
                  strokeWidth={2.1}
                />
              </Pressable>
              {!hasCity ? (
                <Pressable
                  style={styles.cityHint}
                  onPress={() => setCityOpen(true)}
                >
                  <Text style={styles.cityHintText}>
                    還沒有天氣城市，點此選擇
                  </Text>
                </Pressable>
              ) : null}
            </View>

            <View style={styles.settingCard}>
              <View style={styles.settingRow}>
                <View style={styles.settingText}>
                  <Text style={styles.settingTitle}>同時發佈到動態</Text>
                  <Text style={styles.settingSub}>
                    {hasPhoto
                      ? "會建立一則貼文：穿搭照歸穿搭，妝容照歸妝容"
                      : "先加照片才能發佈"}
                  </Text>
                </View>
                <Toggle value={publish} onChange={togglePublish} />
              </View>
              <View style={styles.divider} />
              <View style={styles.settingRow}>
                <View style={styles.settingText}>
                  <Text style={styles.settingTitle}>
                    在日曆隱藏這天
                  </Text>
                  <Text style={styles.settingSub}>
                    {hidden
                      ? "只有你看得到這天，其他人不會看到"
                      : record
                      ? "這天會顯示在你的穿搭日曆"
                      : "儲存後這天會顯示在你的穿搭日曆"}
                  </Text>
                </View>
                <Toggle value={hidden} onChange={setHidden} />
              </View>
            </View>

            {publish ? (
              <View style={styles.settingCard}>
                <Text style={styles.settingTitle}>貼文分類（動態）</Text>
                <Text style={styles.catLabel}>主題</Text>
                <View style={styles.catChips}>
                  {TOPIC_KEYS.map((key) => {
                    const active = topics.includes(key);
                    const blocked = !active && topics.length >= 2;
                    return (
                      <Pressable
                        key={key}
                        style={[
                          styles.catChip,
                          active && styles.catChipOn,
                          blocked && styles.catChipBlocked,
                        ]}
                        onPress={() => toggleTopic(key)}
                        disabled={blocked}
                      >
                        <Text
                          style={[
                            styles.catChipText,
                            active && styles.catChipTextOn,
                          ]}
                        >
                          {CONTENT_TYPE_LABEL[key]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={styles.tagHead}>
                  <Text style={styles.catLabel}>標籤</Text>
                  <Pressable onPress={() => setShowAllTags((prev) => !prev)}>
                    <Text style={styles.catManage}>
                      {showAllTags ? "收起" : "更多"}
                    </Text>
                  </Pressable>
                </View>
                <View style={styles.catChips}>
                  {TAG_KEYS.filter(
                    (key) =>
                      showAllTags ||
                      ["tutorial", "review", "unboxing", "vlog"].includes(
                        key
                      ) ||
                      tags.includes(key)
                  ).map((key) => {
                    const active = tags.includes(key);
                    return (
                      <Pressable
                        key={key}
                        style={[
                          styles.catChip,
                          active && styles.catChipOn,
                        ]}
                        onPress={() => toggleTag(key)}
                      >
                        <Text
                          style={[
                            styles.catChipText,
                            active && styles.catChipTextOn,
                          ]}
                        >
                          {CONTENT_TYPE_LABEL[key]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={styles.settingSub}>
                  名稱與你的分類相同時會自動勾選，也可以自己改。
                </Text>
              </View>
            ) : null}

            {record?.post_id ? (
              <Pressable
                style={styles.postRow}
                onPress={() => router.push(`/outfit/${record.post_id}`)}
              >
                <View style={styles.postDot} />
                <Text style={styles.postText}>這天已發佈成貼文</Text>
                <Text style={styles.postLink}>查看貼文 ›</Text>
              </Pressable>
            ) : null}

            {error ? <Text style={styles.error}>{error}</Text> : null}
            {notice ? <Text style={styles.notice}>{notice}</Text> : null}
            </View>
            </View>
          </>
        )}
      </ScrollView>

      <View
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom, 12) },
        ]}
      >
        <Pressable
          style={[
            styles.saveBtn,
            (saving || loading) && styles.saveBtnOff,
          ]}
          onPress={() => void save()}
          disabled={saving || loading}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.saveText}>儲存</Text>
          )}
        </Pressable>
      </View>

      <Modal
        visible={datePicker}
        transparent
        animationType="fade"
        onRequestClose={() => setDatePicker(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setDatePicker(false)}
        >
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>選擇日期</Text>
            <View style={styles.calHeader}>
              <Pressable
                style={styles.dateArrow}
                onPress={() => shiftMonth(-1)}
                accessibilityLabel="上一個月"
              >
                <ChevronLeft size={18} color={colors.text} strokeWidth={2.2} />
              </Pressable>
              <Text style={styles.calTitle}>
                {calendarMonth.getFullYear()} 年{" "}
                {calendarMonth.getMonth() + 1} 月
              </Text>
              <Pressable
                style={styles.dateArrow}
                onPress={() => shiftMonth(1)}
                accessibilityLabel="下一個月"
              >
                <ChevronRight size={18} color={colors.text} strokeWidth={2.2} />
              </Pressable>
            </View>

            <View style={styles.calWeekRow}>
              {WEEKDAY_LABELS.map((label) => (
                <Text key={label} style={styles.calWeekText}>
                  {label}
                </Text>
              ))}
            </View>

            <View style={styles.calGrid}>
              {monthGrid(
                calendarMonth.getFullYear(),
                calendarMonth.getMonth() + 1
              ).map((day, index) => {
                if (!day) {
                  return <View key={`blank-${index}`} style={styles.calCell} />;
                }
                const value = ymd(day);
                const selected = value === dateStr;
                const today = value === todayStr;
                return (
                  <Pressable
                    key={value}
                    style={[
                      styles.calCell,
                      today && !selected && styles.calCellToday,
                      selected && styles.calCellActive,
                    ]}
                    onPress={() => changeDate(value)}
                  >
                    <Text
                      style={[
                        styles.calCellText,
                        today && !selected && styles.calCellTextToday,
                        selected && styles.calCellTextActive,
                      ]}
                    >
                      {day.getDate()}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.calFooter}>
              <Pressable onPress={() => changeDate(todayStr)}>
                <Text style={styles.calFooterText}>今天</Text>
              </Pressable>
              <Pressable onPress={() => setDatePicker(false)}>
                <Text style={styles.calFooterText}>取消</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <LinkItemsSheet
        visible={linkOpen}
        items={allItems ?? []}
        selectedIds={selectedIds}
        loading={itemsLoading}
        onToggle={toggleLink}
        onClose={() => setLinkOpen(false)}
      />

      <CategoryFilterPanel
        visible={categoryOpen}
        mode="record"
        title="這天的分類"
        categories={categories}
        selection={selection}
        tempC={tempC}
        autoWeather={weatherTouched ? [] : autoWeather}
        cityLabel={preferences?.weather_city || ""}
        onPickCity={() => setCityOpen(true)}
        onClose={() => setCategoryOpen(false)}
        onApply={(next) => {
          const weatherChanged =
            JSON.stringify(next.weather) !== JSON.stringify(selection.weather);
          setSelection(next);
          if (weatherChanged) {
            setWeatherTouched(true);
            setAutoWeather([]);
          }
          setCategoryOpen(false);
        }}
      />

      <WeatherCityPicker
        visible={cityOpen}
        onClose={() => setCityOpen(false)}
        onSaved={() => {
          void reloadPreferences();
        }}
      />

      <RecipeSheet
        visible={recipeOpen}
        date={dateStr}
        productIds={linkedProducts.map((item) => item.id)}
        onClose={() => setRecipeOpen(false)}
        onApplied={() => {
          void load(dateStr);
        }}
      />

      {record && makeup ? (
        <CropEditor
          visible={cropOpen}
          outfitId={record.id}
          imageUri={
            isLocalUri(makeup.uri) ? makeup.uri : fullUrl(makeup.uri)
          }
          onClose={() => setCropOpen(false)}
          onSaved={() => {
            setNotice("已儲存框選部位");
          }}
        />
      ) : null}
    </View>
  );
}

function PhotoSlot({
  value,
  label,
  onPick,
  onRemove,
}: {
  value: PhotoValue | null;
  label: string;
  onPick: () => void;
  onRemove: () => void;
}) {
  if (!value) {
    return (
      <Pressable style={styles.photoEmpty} onPress={onPick}>
        <ImagePlus size={24} color="#9a978f" strokeWidth={1.8} />
        <Text style={styles.photoEmptyText}>{label}</Text>
      </Pressable>
    );
  }
  return (
    <View style={styles.photoWrap}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onPick}>
        <Image
          source={{ uri: mediaUri(value.uri) }}
          style={styles.photo}
          resizeMode="cover"
        />
      </Pressable>
      <View style={styles.photoBadge}>
        <Text style={styles.photoBadgeText}>更換</Text>
      </View>
      <Pressable
        style={styles.photoRemove}
        onPress={onRemove}
        accessibilityLabel="移除照片"
      >
        <X size={12} color="#fff" strokeWidth={2.6} />
      </Pressable>
    </View>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    scroll: { flex: 1 },
    content: { padding: 18, paddingBottom: 32 },
    contentDesktop: {
      width: "100%",
      maxWidth: 1120,
      alignSelf: "center",
      paddingTop: 24,
      paddingBottom: 40,
    },
    bodyCols: {},
    bodyColsDesktop: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 20,
    },
    sideCol: {},
    sideColDesktop: { width: 320, flexShrink: 0, marginTop: -14 },
    dateBlock: { marginBottom: 14 },
    quickRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    quick: {
      height: 34,
      paddingHorizontal: 14,
      borderRadius: radius.full,
      backgroundColor: colors.chip,
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
      gap: 5,
    },
    quickActive: { backgroundColor: colors.primary },
    quickText: { fontSize: 12, fontWeight: "700", color: colors.sub },
    quickTextActive: { color: "#fff" },
    dateLabel: {
      fontSize: 11,
      color: colors.faint,
      marginTop: 8,
      marginLeft: 4,
    },
    loadingBox: { paddingVertical: 60, alignItems: "center" },
    cards: { gap: 12, flex: 1 },
    cardsRow: { flexDirection: "row", alignItems: "stretch" },
    card: {
      flex: 1,
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      gap: 10,
    },
    cardHead: {
      flexDirection: "row",
      alignItems: "baseline",
      justifyContent: "space-between",
    },
    cardTitle: { fontSize: 14, fontWeight: "900", color: colors.text },
    cardMeta: { fontSize: 10, color: colors.faint },
    photoEmpty: {
      width: "100%",
      maxWidth: 180,
      aspectRatio: 4 / 5,
      borderRadius: radius.md,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: colors.faint,
      backgroundColor: colors.bg,
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      alignSelf: "flex-start",
    },
    photoEmptyText: { fontSize: 11, fontWeight: "600", color: colors.sub },
    photoWrap: {
      width: "100%",
      maxWidth: 180,
      aspectRatio: 4 / 5,
      borderRadius: radius.md,
      overflow: "hidden",
      backgroundColor: colors.chip,
      alignSelf: "flex-start",
    },
    photo: { width: "100%", height: "100%" },
    photoBadge: {
      position: "absolute",
      left: 8,
      bottom: 8,
      borderRadius: radius.full,
      backgroundColor: "rgba(0,0,0,0.55)",
      paddingHorizontal: 9,
      paddingVertical: 4,
    },
    photoBadgeText: { fontSize: 9.5, fontWeight: "700", color: "#fff" },
    photoRemove: {
      position: "absolute",
      right: 8,
      top: 8,
      width: 22,
      height: 22,
      borderRadius: 11,
      backgroundColor: "rgba(0,0,0,0.55)",
      alignItems: "center",
      justifyContent: "center",
    },
    linkRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    makeupActions: { flexDirection: "row", gap: 6, marginTop: 10 },
    makeupAction: {
      height: 30,
      paddingHorizontal: 10,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.bg,
      alignItems: "center",
      justifyContent: "center",
    },
    makeupActionText: {
      fontSize: 10,
      fontWeight: "700",
      color: colors.sub,
    },
    linkChip: {
      maxWidth: 160,
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingLeft: 9,
      paddingRight: 7,
      height: 28,
      borderRadius: radius.full,
      backgroundColor: colors.chip,
    },
    linkChipText: { fontSize: 10, fontWeight: "600", color: colors.sub },
    linkAdd: {
      height: 28,
      paddingHorizontal: 10,
      borderRadius: radius.full,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: colors.faint,
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    linkAddText: { fontSize: 10, fontWeight: "700", color: colors.sub },
    settingCard: {
      marginTop: 14,
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 14,
      paddingBottom: 14,
    },
    settingRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      paddingVertical: 13,
    },
    settingText: { flex: 1, gap: 3 },
    settingTitle: {
      fontSize: 13,
      lineHeight: 18,
      fontWeight: "800",
      color: colors.text,
    },
    settingSub: { fontSize: 10.5, color: colors.sub, lineHeight: 16 },
    categoryRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingVertical: 14,
    },
    categorySummary: {
      fontSize: 11,
      color: colors.sub,
      marginTop: 2,
    },
    cityHint: {
      paddingBottom: 10,
      marginTop: -4,
    },
    cityHintText: {
      fontSize: 10,
      fontWeight: "700",
      color: colors.sub,
      textDecorationLine: "underline",
    },
    catHead: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      minHeight: 34,
      paddingTop: 13,
    },
    catManage: {
      fontSize: 10.5,
      lineHeight: 16,
      fontWeight: "700",
      color: colors.sub,
      textAlignVertical: "center",
    },
    catEmpty: {
      fontSize: 10,
      color: colors.faint,
      marginTop: 6,
      marginBottom: 4,
    },
    catLabel: {
      fontSize: 10,
      fontWeight: "700",
      color: colors.faint,
      marginTop: 10,
      marginBottom: 6,
    },
    catChips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    catScroll: { marginTop: 2, marginBottom: 2 },
    catChipsRow: { gap: 6, paddingRight: 6 },
    catChip: {
      height: 28,
      paddingHorizontal: 10,
      borderRadius: radius.full,
      backgroundColor: colors.chip,
      alignItems: "center",
      justifyContent: "center",
    },
    catChipOn: { backgroundColor: colors.primary },
    catChipBlocked: { opacity: 0.4 },
    catChipText: { fontSize: 10.5, fontWeight: "600", color: colors.sub },
    catChipTextOn: { color: "#fff", fontWeight: "800" },
    tagHead: {
      flexDirection: "row",
      alignItems: "baseline",
      justifyContent: "space-between",
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
    },
    toggle: {
      width: 46,
      height: 27,
      borderRadius: 14,
      backgroundColor: colors.chip,
      padding: 3,
      justifyContent: "center",
    },
    toggleOn: { backgroundColor: colors.primary },
    toggleDisabled: { opacity: 0.4 },
    knob: {
      width: 21,
      height: 21,
      borderRadius: 11,
      backgroundColor: "#fff",
      ...shadow.soft,
    },
    knobOn: { alignSelf: "flex-end" },
    postRow: {
      marginTop: 14,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    postDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      backgroundColor: colors.accent,
    },
    postText: { flex: 1, fontSize: 11.5, color: colors.sub },
    postLink: { fontSize: 11.5, fontWeight: "800", color: colors.text },
    error: { color: colors.danger, fontSize: 11, marginTop: 12 },
    notice: { color: colors.sub, fontSize: 11, marginTop: 12 },
    footer: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      backgroundColor: colors.bg,
      paddingTop: 10,
      paddingHorizontal: 18,
      alignItems: "center",
    },
    saveBtn: {
      width: "100%",
      maxWidth: 860,
      height: 48,
      borderRadius: radius.full,
      backgroundColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
      ...shadow.soft,
    },
    saveBtnOff: { opacity: 0.6 },
    saveText: { fontSize: 14, fontWeight: "800", color: "#fff" },
    modalBackdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.45)",
      alignItems: "center",
      justifyContent: "center",
      padding: 20,
    },
    modalCard: {
      width: "100%",
      maxWidth: 380,
      backgroundColor: colors.card,
      borderRadius: radius.xl,
      padding: 18,
    },
    modalTitle: {
      fontSize: 15,
      fontWeight: "900",
      color: colors.text,
      marginBottom: 10,
    },
    calHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 8,
    },
    dateArrow: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.chip,
      alignItems: "center",
      justifyContent: "center",
    },
    calTitle: { fontSize: 13, fontWeight: "800", color: colors.text },
    calWeekRow: { flexDirection: "row", marginBottom: 4 },
    calWeekText: {
      flex: 1,
      textAlign: "center",
      fontSize: 10,
      fontWeight: "700",
      color: colors.faint,
    },
    calGrid: { flexDirection: "row", flexWrap: "wrap" },
    calCell: {
      width: `${100 / 7}%`,
      aspectRatio: 1,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 999,
    },
    calCellToday: { backgroundColor: colors.chip },
    calCellActive: { backgroundColor: colors.primary },
    calCellText: { fontSize: 12, color: colors.text },
    calCellTextToday: { fontWeight: "800" },
    calCellTextActive: { color: "#fff", fontWeight: "800" },
    calFooter: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginTop: 12,
      paddingHorizontal: 6,
    },
    calFooterText: { fontSize: 12, fontWeight: "700", color: colors.sub },
  })
);

