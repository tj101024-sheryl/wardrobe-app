import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { File } from "expo-file-system";
import { Stack, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  Bookmark,
  ChevronLeft,
  MoreHorizontal,
  Plus,
  Video,
  X,
} from "lucide-react-native";
import { http, getWithRetry } from "../api";
import { getWithCache } from "../cache";
import {
  INSPIRATION_CONTENT_LABEL,
  INSPIRATION_KIND_TITLE,
  INSPIRATION_SOURCE_LABEL,
  INSPIRATION_SOURCE_OPTIONS,
  INSPIRATION_SUBCATEGORIES,
  InspirationContentType,
  InspirationItem,
  InspirationKind,
  InspirationPreview,
  InspirationSource,
  InspirationTag,
  inspirationHasKind,
  inspirationSubcategoryLabel,
} from "../inspiration";
import { Preferences, fullUrl } from "../types";
import InspirationSaveSheet, {
  SaveEntry,
} from "../components/InspirationSaveSheet";
import { PHONE_MAX_WIDTH } from "../components/PhoneFrame";
import { useResponsive } from "../responsive";
import { colors, radius, shadow, type , themedStyles, useThemeRefresh} from "../theme";

const COVER_HEIGHTS = [196, 236, 214, 252, 182, 226];

function platformFromUrl(url: string): InspirationSource {
  const value = url.toLowerCase();
  if (value.includes("xhslink.com") || value.includes("xiaohongshu.com")) {
    return "xhs";
  }
  if (value.includes("instagram.com")) return "instagram";
  if (value.includes("threads.net") || value.includes("threads.com")) {
    return "threads";
  }
  return "other_link";
}

function tagFor(
  item: InspirationItem,
  kind: InspirationKind
): InspirationTag | undefined {
  return item.tags.find((tag) => tag.kind === kind);
}

export default function InspirationScreen() {
  useThemeRefresh();
  const params = useLocalSearchParams<{ kind?: string | string[] }>();
  const rawKind = Array.isArray(params.kind) ? params.kind[0] : params.kind;
  const kind: InspirationKind = rawKind === "makeup" ? "makeup" : "outfit";

  const [items, setItems] = useState<InspirationItem[]>([]);
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [subFilter, setSubFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState<"all" | InspirationContentType>(
    "all"
  );
  const [sourceFilter, setSourceFilter] = useState<
    InspirationSource | "all"
  >("all");
  const [sourceOpen, setSourceOpen] = useState(false);
  const [moreSubs, setMoreSubs] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkText, setLinkText] = useState("");
  const [linkError, setLinkError] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);

  const [saveOpen, setSaveOpen] = useState(false);
  const [saveSeq, setSaveSeq] = useState(0);
  const [saveEntries, setSaveEntries] = useState<SaveEntry[]>([]);
  const [saveKinds, setSaveKinds] = useState<InspirationKind[]>([]);
  const [saveSub, setSaveSub] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const [menuItem, setMenuItem] = useState<InspirationItem | null>(null);
  const [menuEdit, setMenuEdit] = useState(false);
  const [menuTitle, setMenuTitle] = useState("");
  const [menuNote, setMenuNote] = useState("");

  const [viewItem, setViewItem] = useState<InspirationItem | null>(null);

  const [organizeOpen, setOrganizeOpen] = useState(false);
  const [organizeQueue, setOrganizeQueue] = useState<InspirationItem[]>([]);
  const [organizeIndex, setOrganizeIndex] = useState(0);

  const { isDesktop, contentWidth } = useResponsive();
  const columnCount = isDesktop
    ? Math.max(2, Math.floor((contentWidth + 16) / (190 + 16)))
    : 2;
  const columnWidth = isDesktop
    ? (contentWidth - 16 * (columnCount - 1)) / columnCount
    : (contentWidth - 48 - 12 * (columnCount - 1)) / columnCount;

  const load = useCallback(
    async (quiet = false) => {
      try {
        setError("");
        const res = await getWithCache<InspirationItem[]>(
          `inspiration:${kind}`,
          `/api/inspiration?kind=${kind}`
        );
        setItems(res.data);
        return true;
      } catch (e: any) {
        if (!quiet) setError(e.message);
        return false;
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [kind]
  );

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
    }, [load])
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await getWithRetry<Preferences>("/api/preferences");
        if (alive) setPrefs(res);
      } catch {
        // 偏好讀取失敗只影響排序，不影響列表
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const recentSubs = useMemo(() => {
    const values = prefs?.recent_subcategories?.[kind] ?? [];
    return Array.isArray(values) ? values : [];
  }, [prefs, kind]);

  const orderedSubs = useMemo(() => {
    const base = INSPIRATION_SUBCATEGORIES[kind];
    const recent = recentSubs
      .map((key) => base.find((row) => row.key === key))
      .filter((row): row is { key: string; label: string } => !!row);
    return [...recent, ...base.filter((row) => !recent.some((r) => r.key === row.key))];
  }, [kind, recentSubs]);

  const visibleSubs = moreSubs ? orderedSubs : orderedSubs.slice(0, 5);
  const effectiveSub =
    subFilter === "all" ||
    subFilter === "inbox" ||
    INSPIRATION_SUBCATEGORIES[kind].some((row) => row.key === subFilter)
      ? subFilter
      : "all";

  const kindItems = useMemo(
    () => items.filter((item) => inspirationHasKind(item, kind)),
    [items, kind]
  );

  const inboxItems = useMemo(
    () => kindItems.filter((item) => item.status === "inbox"),
    [kindItems]
  );

  const filtered = useMemo(
    () =>
      kindItems.filter((item) => {
        const tag = tagFor(item, kind);
        if (effectiveSub === "inbox") {
          if (item.status !== "inbox") return false;
        } else if (
          effectiveSub !== "all" &&
          tag?.subcategory !== effectiveSub
        ) {
          return false;
        }
        if (typeFilter !== "all" && item.content_type !== typeFilter) {
          return false;
        }
        if (sourceFilter !== "all" && item.source_type !== sourceFilter) {
          return false;
        }
        return true;
      }),
    [kindItems, kind, effectiveSub, typeFilter, sourceFilter]
  );

  const columns = useMemo(() => {
    const buckets: InspirationItem[][] = Array.from(
      { length: columnCount },
      () => []
    );
    filtered.forEach((item, index) => {
      buckets[index % columnCount].push(item);
    });
    return buckets;
  }, [filtered, columnCount]);

  const currentOrganize = organizeQueue[organizeIndex] ?? null;

  function rememberSub(kindValue: InspirationKind, key: string) {
    if (!key) return;
    const current = prefs?.recent_subcategories?.[kindValue] ?? [];
    const next = [key, ...current.filter((row) => row !== key)].slice(0, 4);
    const updated: Preferences = {
      last_outfit_tab: prefs?.last_outfit_tab ?? "outfit",
      last_subcategory: prefs?.last_subcategory ?? {},
      recent_subcategories: {
        ...(prefs?.recent_subcategories ?? {}),
        [kindValue]: next,
      },
      color_palette: prefs?.color_palette ?? [],
      theme_mode: prefs?.theme_mode ?? "system",
      accent_color: prefs?.accent_color ?? "black",
      notify_likes: prefs?.notify_likes ?? true,
      notify_comments: prefs?.notify_comments ?? true,
      notify_follows: prefs?.notify_follows ?? true,
      quiet_start: prefs?.quiet_start ?? "22:00",
      quiet_end: prefs?.quiet_end ?? "08:00",
      reduce_motion: prefs?.reduce_motion ?? false,
      cold_max_c: prefs?.cold_max_c ?? 15,
      hot_min_c: prefs?.hot_min_c ?? 28,
      weather_city: prefs?.weather_city ?? "",
      weather_lat: prefs?.weather_lat ?? null,
      weather_lon: prefs?.weather_lon ?? null,
    };
    setPrefs(updated);
    void http
      .patch("/api/preferences", {
        recent_subcategories: updated.recent_subcategories,
      })
      .catch(() => {});
  }

  function pickSubcategory(key: string) {
    setSubFilter(key);
    setMoreSubs(false);
    if (key === "all") return;
    rememberSub(kind, key);
  }

  function replaceItem(next: InspirationItem) {
    setItems((prev) => {
      const has = next.tags.some((tag) => tag.kind === kind);
      if (!has || next.status === "detached") {
        return prev.filter((row) => row.id !== next.id);
      }
      return prev.map((row) => (row.id === next.id ? next : row));
    });
  }

  async function updateTags(
    item: InspirationItem,
    tags: InspirationTag[],
    extra: Record<string, unknown> = {}
  ) {
    try {
      const next = await http.patch<InspirationItem>(
        `/api/inspiration/${item.id}`,
        { tags, ...extra }
      );
      replaceItem(next);
      if (menuItem?.id === item.id) setMenuItem(next);
      setNotice("已更新分類");
    } catch (e: any) {
      setError(e.message);
    }
  }

  function applySubcategory(item: InspirationItem, kindValue: InspirationKind, key: string) {
    const tags = item.tags
      .filter((tag) => tag.kind !== kindValue)
      .concat({ kind: kindValue, subcategory: key });
    void updateTags(item, tags);
  }

  function moveToOther(item: InspirationItem) {
    const other: InspirationKind = kind === "outfit" ? "makeup" : "outfit";
    const currentTag = tagFor(item, kind);
    const tags = item.tags
      .filter((tag) => tag.kind !== kind)
      .concat(
        tagFor(item, other)
          ? []
          : [{ kind: other, subcategory: currentTag?.subcategory ?? null }]
      );
    void updateTags(item, tags, { status: "inbox" });
  }

  async function removeFromLibrary(item: InspirationItem) {
    try {
      const next = await http.patch<InspirationItem>(
        `/api/inspiration/${item.id}`,
        { remove_kind: kind }
      );
      replaceItem(next);
      setMenuItem(null);
      setNotice("已從這個靈感庫移除");
    } catch (e: any) {
      setError(e.message);
    }
  }

  function deleteItem(item: InspirationItem) {
    Alert.alert("刪除項目", "這則靈感會從兩個庫一起刪除，確定嗎？", [
      { text: "取消", style: "cancel" },
      {
        text: "刪除",
        style: "destructive",
        onPress: async () => {
          try {
            await http.del(`/api/inspiration/${item.id}`);
            setItems((prev) => prev.filter((row) => row.id !== item.id));
            setMenuItem(null);
            setNotice("已刪除項目");
          } catch (e: any) {
            setError(e.message);
          }
        },
      },
    ]);
  }

  async function saveMenuEdit(item: InspirationItem) {
    try {
      const next = await http.patch<InspirationItem>(
        `/api/inspiration/${item.id}`,
        { title: menuTitle, note: menuNote }
      );
      replaceItem(next);
      setMenuItem(next);
      setMenuEdit(false);
      setNotice("已儲存標題與筆記");
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function pasteClipboard() {
    try {
      const nav = globalThis.navigator as any;
      if (!nav?.clipboard?.readText) {
        setLinkError("這個瀏覽器不支援讀取剪貼簿，請手動貼上");
        return;
      }
      const text = await nav.clipboard.readText();
      if (!text?.trim()) {
        setLinkError("剪貼簿是空的");
        return;
      }
      setLinkText(text.trim());
      setLinkError("");
    } catch {
      setLinkError("無法讀取剪貼簿，請手動貼上連結");
    }
  }

  async function openPreview() {
    const url = linkText.trim();
    if (!url) {
      setLinkError("請先貼上連結");
      return;
    }
    setPreviewLoading(true);
    setLinkError("");
    try {
      let preview: InspirationPreview;
      try {
        preview = await http.post<InspirationPreview>(
          "/api/inspiration/preview",
          { url }
        );
      } catch {
        preview = {
          url,
          resolved_url: url,
          source_type: platformFromUrl(url),
          title: "",
          cover_url: "",
          content_type: "image_text",
          detected_kind: null,
          detected_subcategory: null,
          also_kind: false,
          fetched: false,
        };
      }
      const detected = preview.detected_kind;
      const initialKinds: InspirationKind[] = detected
        ? [
            detected,
            ...(preview.also_kind && detected !== "outfit"
              ? (["outfit"] as InspirationKind[])
              : preview.also_kind && detected !== "makeup"
              ? (["makeup"] as InspirationKind[])
              : []),
          ]
        : [];
      setSaveEntries([
        {
          title: preview.title,
          coverUrl: preview.cover_url || null,
          sourceType: preview.source_type,
          sourceUrl: preview.resolved_url || preview.url,
          contentType: preview.content_type,
        },
      ]);
      const lastSub = detected
        ? prefs?.recent_subcategories?.[detected]?.[0] ?? null
        : null;
      setSaveKinds(initialKinds);
      setSaveSub(preview.detected_subcategory ?? lastSub);
      setLinkOpen(false);
      setLinkText("");
      setSaveSeq((value) => value + 1);
      setSaveOpen(true);
    } finally {
      setPreviewLoading(false);
    }
  }

  async function pickUploads() {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setError("沒有相簿權限");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
        quality: 0.85,
      });
      if (result.canceled || !result.assets.length) return;
      setUploading(true);
      setError("");
      const entries: SaveEntry[] = [];
      for (const asset of result.assets.slice(0, 12)) {
        const filename = asset.uri.split("/").pop() || "image.jpg";
        const form = new FormData();
        if (Platform.OS === "web") {
          const blob = await (await fetch(asset.uri)).blob();
          form.append("file", blob, filename);
        } else {
          form.append("file", new File(asset.uri) as any);
        }
        const res = await http.post<{ cover_token: string }>(
          "/api/inspiration/upload",
          form
        );
        entries.push({
          title: "",
          coverToken: res.cover_token,
          previewUri: asset.uri,
          sourceType: "upload",
          contentType: "image_text",
        });
      }
      setSaveEntries(entries);
      setSaveKinds([kind]);
      setSaveSub(null);
      setAddOpen(false);
      setSaveSeq((value) => value + 1);
      setSaveOpen(true);
    } catch (e: any) {
      setError(e.message || "上傳失敗");
    } finally {
      setUploading(false);
    }
  }

  function openMenu(item: InspirationItem) {
    setMenuItem(item);
    setMenuEdit(false);
    setMenuTitle(item.title);
    setMenuNote(item.note);
  }

  function onSaved(item: InspirationItem, created: boolean) {
    setItems((prev) => [item, ...prev.filter((row) => row.id !== item.id)]);
    const tag = item.tags.find((row) => row.kind === kind);
    if (tag?.subcategory) rememberSub(kind, tag.subcategory);
    setNotice(
      created
        ? item.status === "inbox"
          ? "已先存著，之後可以整理"
          : "已存入靈感庫"
        : item.status === "inbox"
        ? "這則已經存過了，分類已更新"
        : "已經收藏過了，分類已更新"
    );
    setSaveEntries([]);
    void load(true);
  }

  function openOrganize() {
    if (!inboxItems.length) return;
    setOrganizeQueue(inboxItems);
    setOrganizeIndex(0);
    setOrganizeOpen(true);
  }

  function advanceOrganize() {
    if (organizeIndex + 1 >= organizeQueue.length) {
      setOrganizeOpen(false);
      setOrganizeQueue([]);
      setOrganizeIndex(0);
      setNotice("待整理都處理完了");
      return;
    }
    setOrganizeIndex((value) => value + 1);
  }

  function openView(item: InspirationItem) {
    if (item.source_type === "feed" && item.feed_post_id) {
      if (item.status === "source_deleted") {
        openMenu(item);
      } else {
        router.push(`/outfit/${item.feed_post_id}`);
      }
      return;
    }
    if (item.source_type === "upload") {
      setViewItem(item);
      return;
    }
    if (item.source_url) {
      void Linking.openURL(item.source_url);
    } else {
      openMenu(item);
    }
  }

  const title = INSPIRATION_KIND_TITLE[kind];
  const hasItems = kindItems.length > 0;

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          headerShown: !isDesktop,
          title,
          headerRight: () => (
            <TouchableOpacity
              onPress={() => setAddOpen(true)}
              activeOpacity={0.7}
              style={styles.headerPlus}
            >
              <Plus size={21} color={colors.text} strokeWidth={2.4} />
            </TouchableOpacity>
          ),
        }}
      />

      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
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
      >
        {isDesktop ? (
          <View style={styles.dHeader}>
            <TouchableOpacity
              style={styles.dBack}
              onPress={() => router.back()}
              activeOpacity={0.8}
            >
              <ChevronLeft size={16} color={colors.text} strokeWidth={2.2} />
              <Text style={styles.dBackText}>
                回{kind === "outfit" ? "穿搭" : "妝容"}
              </Text>
            </TouchableOpacity>
            <View style={styles.dHeaderMain}>
              <Text style={styles.dTitle}>{title}</Text>
              <View style={styles.dActions}>
                <TextInput
                  style={styles.dLinkInput}
                  value={linkText}
                  onChangeText={setLinkText}
                  placeholder="貼上小紅書、IG、Threads 連結"
                  placeholderTextColor={colors.faint}
                  onSubmitEditing={() => void openPreview()}
                />
                <TouchableOpacity
                  style={styles.dPrimary}
                  onPress={() => void openPreview()}
                  activeOpacity={0.85}
                >
                  <Text style={styles.dPrimaryText}>儲存連結</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.dSecondary}
                  onPress={() => void pickUploads()}
                  activeOpacity={0.85}
                >
                  <Text style={styles.dSecondaryText}>上傳圖片</Text>
                </TouchableOpacity>
              </View>
            </View>
            {linkError ? (
              <Text style={styles.dLinkError}>{linkError}</Text>
            ) : null}
          </View>
        ) : null}
        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity onPress={() => void load()}>
              <Text style={styles.retry}>重試</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
        {uploading ? (
          <View style={styles.uploading}>
            <ActivityIndicator color={colors.text} />
            <Text style={styles.uploadingText}>正在上傳圖片…</Text>
          </View>
        ) : null}

        {loading ? (
          <ActivityIndicator style={{ marginTop: 48 }} color={colors.text} />
        ) : !hasItems ? (
          <EmptyLibrary
            kind={kind}
            onLink={() => setLinkOpen(true)}
            onUpload={() => void pickUploads()}
            onHelp={() => setHelpOpen(true)}
          />
        ) : (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[
                styles.subRow,
                isDesktop && styles.subRowDesktop,
              ]}
            >
              <TouchableOpacity
                style={[styles.subChip, effectiveSub === "all" && styles.subChipActive]}
                onPress={() => pickSubcategory("all")}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.subChipText,
                    effectiveSub === "all" && styles.subChipTextActive,
                  ]}
                >
                  全部
                </Text>
              </TouchableOpacity>
              {isDesktop ? (
                <TouchableOpacity
                  style={[
                    styles.subChip,
                    effectiveSub === "inbox" && styles.subChipActive,
                  ]}
                  onPress={() => setSubFilter("inbox")}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.subChipText,
                      effectiveSub === "inbox" && styles.subChipTextActive,
                    ]}
                  >
                    待整理
                  </Text>
                </TouchableOpacity>
              ) : null}
              {visibleSubs.map((row) => {
                const active = effectiveSub === row.key;
                return (
                  <TouchableOpacity
                    key={row.key}
                    style={[styles.subChip, active && styles.subChipActive]}
                    onPress={() => pickSubcategory(row.key)}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.subChipText,
                        active && styles.subChipTextActive,
                      ]}
                    >
                      {row.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              {orderedSubs.length > 5 ? (
                <TouchableOpacity
                  style={styles.subMore}
                  onPress={() => setMoreSubs((value) => !value)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.subMoreText}>
                    {moreSubs ? "收起" : "更多"}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </ScrollView>

            <View style={styles.toolbar}>
              <View style={styles.typeTabs}>
                {(
                  [
                    { key: "all", label: "全部" },
                    { key: "image_text", label: "圖文" },
                    { key: "video", label: "影片" },
                    { key: "tutorial", label: "教學" },
                  ] as { key: "all" | InspirationContentType; label: string }[]
                ).map((row) => {
                  const active = typeFilter === row.key;
                  return (
                    <TouchableOpacity
                      key={row.key}
                      style={[styles.typeTab, active && styles.typeTabActive]}
                      onPress={() => setTypeFilter(row.key)}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.typeTabText,
                          active && styles.typeTabTextActive,
                        ]}
                      >
                        {row.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <TouchableOpacity
                style={styles.sourceBtn}
                onPress={() => setSourceOpen(true)}
                activeOpacity={0.8}
              >
                <Text style={styles.sourceBtnText}>
                  {INSPIRATION_SOURCE_OPTIONS.find(
                    (row) => row.key === sourceFilter
                  )?.label ?? "來源"}
                </Text>
              </TouchableOpacity>
            </View>

            {inboxItems.length > 0 ? (
              <TouchableOpacity
                style={styles.inboxBanner}
                onPress={openOrganize}
                activeOpacity={0.85}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.inboxTitle}>
                    {inboxItems.length} 則待整理
                  </Text>
                  <Text style={styles.inboxSub}>
                    一次一張，點子分類就會自動換下一張
                  </Text>
                </View>
                <Text style={styles.inboxAction}>開始整理</Text>
              </TouchableOpacity>
            ) : null}

            {filtered.length === 0 ? (
              <View style={styles.noMatch}>
                <Text style={styles.noMatchTitle}>沒有符合的項目</Text>
                <TouchableOpacity
                  onPress={() => {
                    setSubFilter("all");
                    setTypeFilter("all");
                    setSourceFilter("all");
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={styles.noMatchReset}>清除篩選</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={[styles.grid, isDesktop && styles.gridDesktop]}>
                {columns.map((column, columnIndex) => (
                  <View
                    key={columnIndex}
                    style={{ width: columnWidth, gap: isDesktop ? 16 : 12 }}
                  >
                    {column.map((item) => (
                      <InspirationCard
                        key={item.id}
                        item={item}
                        kind={kind}
                        width={columnWidth}
                        desktop={isDesktop}
                        onOpen={() => openView(item)}
                        onMenu={() => openMenu(item)}
                      />
                    ))}
                  </View>
                ))}
              </View>
            )}

            <TouchableOpacity
              style={styles.helpLink}
              onPress={() => setHelpOpen(true)}
              activeOpacity={0.7}
            >
              <Bookmark size={14} color={colors.sub} strokeWidth={2} />
              <Text style={styles.helpLinkText}>如何收藏靈感</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>

      {/* 新增選單 */}
      <Modal
        visible={addOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAddOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setAddOpen(false)}>
          <Pressable
            style={[styles.menuCard, Platform.OS === "web" && styles.menuCardWeb]}
            onPress={() => {}}
          >
            <Text style={styles.menuTitle}>新增靈感</Text>
            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                setAddOpen(false);
                setLinkText("");
                setLinkError("");
                setLinkOpen(true);
              }}
              activeOpacity={0.85}
            >
              <Text style={styles.menuRowIcon}>🔗</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.menuRowTitle}>貼上連結</Text>
                <Text style={styles.menuRowSub}>小紅書、IG、Threads 或其他網頁</Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => void pickUploads()}
              activeOpacity={0.85}
            >
              <Text style={styles.menuRowIcon}>🖼️</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.menuRowTitle}>上傳截圖或相簿圖片</Text>
                <Text style={styles.menuRowSub}>可一次選多張，套用同一組分類</Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                setAddOpen(false);
                setHelpOpen(true);
              }}
              activeOpacity={0.85}
            >
              <Text style={styles.menuRowIcon}>💡</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.menuRowTitle}>如何收藏</Text>
                <Text style={styles.menuRowSub}>三個步驟，從手機分享連結開始</Text>
              </View>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* 貼連結 */}
      <Modal
        visible={linkOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setLinkOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setLinkOpen(false)}>
          <Pressable
            style={[styles.dialog, Platform.OS === "web" && styles.dialogWeb]}
            onPress={() => {}}
          >
            <Text style={styles.dialogTitle}>貼上連結</Text>
            <Text style={styles.dialogSub}>
              後端會讀取標題、封面與平台；抓不到也可以手動補。
            </Text>
            <TextInput
              style={styles.linkInput}
              value={linkText}
              onChangeText={setLinkText}
              placeholder="https://..."
              placeholderTextColor={colors.faint}
              autoCapitalize="none"
              keyboardType="url"
              multiline
            />
            {linkError ? <Text style={styles.linkError}>{linkError}</Text> : null}
            {Platform.OS === "web" ? (
              <TouchableOpacity
                style={styles.pasteBtn}
                onPress={() => void pasteClipboard()}
                activeOpacity={0.8}
              >
                <Text style={styles.pasteText}>讀取剪貼簿</Text>
              </TouchableOpacity>
            ) : null}
            <View style={styles.dialogActions}>
              <TouchableOpacity
                style={styles.dialogGhost}
                onPress={() => setLinkOpen(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.dialogGhostText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.dialogPrimary, previewLoading && { opacity: 0.6 }]}
                onPress={() => void openPreview()}
                disabled={previewLoading}
                activeOpacity={0.85}
              >
                {previewLoading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.dialogPrimaryText}>讀取並繼續</Text>
                )}
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* 來源篩選 */}
      <Modal
        visible={sourceOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSourceOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setSourceOpen(false)}>
          <Pressable
            style={[styles.menuCard, Platform.OS === "web" && styles.menuCardWeb]}
            onPress={() => {}}
          >
            <Text style={styles.menuTitle}>來源</Text>
            {INSPIRATION_SOURCE_OPTIONS.map((row) => {
              const active = sourceFilter === row.key;
              return (
                <TouchableOpacity
                  key={row.key}
                  style={styles.sourceRow}
                  onPress={() => {
                    setSourceFilter(row.key);
                    setSourceOpen(false);
                  }}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.sourceRowText,
                      active && styles.sourceRowTextActive,
                    ]}
                  >
                    {row.label}
                  </Text>
                  {active ? <Text style={styles.check}>✓</Text> : null}
                </TouchableOpacity>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>

      {/* 卡片更多選單 */}
      <Modal
        visible={!!menuItem}
        transparent
        animationType="slide"
        onRequestClose={() => setMenuItem(null)}
      >
        <View style={styles.sheetRoot}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setMenuItem(null)}
          />
          <View
            style={[
              styles.sheet,
              Platform.OS === "web" && styles.sheetWeb,
            ]}
          >
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle} numberOfLines={1}>
                {menuItem?.title || "未命名靈感"}
              </Text>
              <TouchableOpacity onPress={() => setMenuItem(null)}>
                <X size={20} color={colors.sub} />
              </TouchableOpacity>
            </View>
            {menuItem ? (
              <ScrollView showsVerticalScrollIndicator={false}>
                {menuEdit ? (
                  <>
                    <TextInput
                      style={styles.dialogInput}
                      value={menuTitle}
                      onChangeText={setMenuTitle}
                      placeholder="標題"
                      placeholderTextColor={colors.faint}
                    />
                    <TextInput
                      style={[styles.dialogInput, styles.noteInput]}
                      value={menuNote}
                      onChangeText={setMenuNote}
                      placeholder="筆記"
                      placeholderTextColor={colors.faint}
                      multiline
                    />
                    <TouchableOpacity
                      style={styles.smallPrimary}
                      onPress={() => void saveMenuEdit(menuItem)}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.smallPrimaryText}>儲存標題與筆記</Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <TouchableOpacity
                    style={styles.editRow}
                    onPress={() => setMenuEdit(true)}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.editRowText}>編輯標題與筆記</Text>
                  </TouchableOpacity>
                )}

                <Text style={styles.sheetLabel}>改分類</Text>
                <View style={styles.chips}>
                  {INSPIRATION_SUBCATEGORIES[kind].map((row) => {
                    const active =
                      tagFor(menuItem, kind)?.subcategory === row.key;
                    return (
                      <TouchableOpacity
                        key={row.key}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() =>
                          applySubcategory(menuItem, kind, row.key)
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
                </View>

                <TouchableOpacity
                  style={styles.actionRow}
                  onPress={() => moveToOther(menuItem)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.actionText}>
                    移到{kind === "outfit" ? "妝容" : "穿搭"}靈感庫
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.actionRow}
                  onPress={() => void removeFromLibrary(menuItem)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.actionText}>從此庫移除</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.actionRow}
                  onPress={() => deleteItem(menuItem)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.actionDanger}>刪除項目</Text>
                </TouchableOpacity>
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* 檢視上傳圖片 */}
      <Modal
        visible={!!viewItem}
        transparent
        animationType="fade"
        onRequestClose={() => setViewItem(null)}
      >
        <Pressable style={styles.backdrop} onPress={() => setViewItem(null)}>
          <View style={styles.viewer}>
            {viewItem?.cover_url ? (
              <Image
                source={{ uri: fullUrl(viewItem.cover_url) }}
                style={styles.viewerImage}
                resizeMode="contain"
              />
            ) : null}
            <Text style={styles.viewerTitle}>
              {viewItem?.title || "未命名靈感"}
            </Text>
            {viewItem?.note ? (
              <Text style={styles.viewerNote}>{viewItem.note}</Text>
            ) : null}
          </View>
        </Pressable>
      </Modal>

      {/* 整理模式 */}
      <Modal
        visible={organizeOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setOrganizeOpen(false)}
      >
        <View style={styles.sheetRoot}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setOrganizeOpen(false)}
          />
          <View
            style={[
              styles.sheet,
              Platform.OS === "web" && styles.sheetWeb,
            ]}
          >
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>整理待分類</Text>
              <Text style={styles.sheetCount}>
                {Math.min(organizeIndex + 1, organizeQueue.length)} /{" "}
                {organizeQueue.length}
              </Text>
            </View>
            {currentOrganize ? (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.organizeCoverWrap}>
                  {currentOrganize.cover_url ? (
                    <Image
                      source={{ uri: fullUrl(currentOrganize.cover_url) }}
                      style={styles.organizeCover}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={[styles.organizeCover, styles.previewEmpty]}>
                      <Text style={styles.previewEmoji}>🔖</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.organizeTitle} numberOfLines={2}>
                  {currentOrganize.title || "未命名靈感"}
                </Text>
                <Text style={styles.organizeMeta}>
                  {INSPIRATION_SOURCE_LABEL[currentOrganize.source_type]} ·{" "}
                  {INSPIRATION_CONTENT_LABEL[currentOrganize.content_type]}
                </Text>
                <Text style={styles.sheetLabel}>選一個子分類</Text>
                <View style={styles.chips}>
                  {INSPIRATION_SUBCATEGORIES[kind].map((row) => (
                    <TouchableOpacity
                      key={row.key}
                      style={styles.chip}
                      onPress={() => {
                        applySubcategory(currentOrganize, kind, row.key);
                        advanceOrganize();
                      }}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.chipText}>{row.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <View style={styles.organizeActions}>
                  <TouchableOpacity
                    style={styles.dialogGhost}
                    onPress={advanceOrganize}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.dialogGhostText}>略過</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.dialogGhost}
                    onPress={() => {
                      moveToOther(currentOrganize);
                      advanceOrganize();
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.dialogGhostText}>
                      判斷錯了，移到{kind === "outfit" ? "妝容" : "穿搭"}
                    </Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            ) : (
              <Text style={styles.muted}>沒有待整理的項目了</Text>
            )}
          </View>
        </View>
      </Modal>

      {/* 教學 */}
      <Modal
        visible={helpOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setHelpOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setHelpOpen(false)}>
          <View style={[styles.dialog, Platform.OS === "web" && styles.dialogWeb]}>
            <View style={styles.helpHead}>
              <Text style={styles.dialogTitle}>如何收藏靈感</Text>
              <TouchableOpacity onPress={() => setHelpOpen(false)}>
                <X size={20} color={colors.sub} />
              </TouchableOpacity>
            </View>
            <Step n="1" text="在小紅書、IG 或 Threads 點分享，選「複製連結」。" />
            <Step n="2" text="回到 OOTD Box，點右上角「+」，選「貼上連結」。" />
            <Step n="3" text="確認分類後按儲存；也可以先存著，之後再整理。" />
            <Text style={styles.helpAlt}>
              也可以用截圖或相簿，或直接從動態貼文按書籤收藏。
            </Text>
          </View>
        </Pressable>
      </Modal>

      <InspirationSaveSheet
        key={saveSeq}
        visible={saveOpen}
        fallbackKind={kind}
        entries={saveEntries}
        initialKinds={saveKinds}
        initialSubcategory={saveSub}
        onClose={() => setSaveOpen(false)}
        onSaved={onSaved}
      />
    </View>
  );
}

function Step({ n, text }: { n: string; text: string }) {
  return (
    <View style={styles.step}>
      <View style={styles.stepNum}>
        <Text style={styles.stepNumText}>{n}</Text>
      </View>
      <Text style={styles.stepText}>{text}</Text>
    </View>
  );
}

function InspirationCard({
  item,
  kind,
  width,
  desktop = false,
  onOpen,
  onMenu,
}: {
  item: InspirationItem;
  kind: InspirationKind;
  width: number;
  desktop?: boolean;
  onOpen: () => void;
  onMenu: () => void;
}) {
  const tag = tagFor(item, kind);
  const sub = inspirationSubcategoryLabel(kind, tag?.subcategory ?? null);
  const sourceLabel =
    item.source_type === "feed" && item.creator_name
      ? `動態 · ${item.creator_name}`
      : INSPIRATION_SOURCE_LABEL[item.source_type];
  const height = desktop
    ? (width * 4) / 3
    : COVER_HEIGHTS[item.id % COVER_HEIGHTS.length];
  const deleted = item.status === "source_deleted";
  const meta = item.status === "inbox"
    ? `待整理 · ${INSPIRATION_CONTENT_LABEL[item.content_type]}`
    : `${sub} · ${INSPIRATION_CONTENT_LABEL[item.content_type]}`;
  const match =
    kind === "outfit" ? item.outfit_match_count : item.makeup_match_count;

  return (
    <View style={[styles.card, { width }]}>
      <TouchableOpacity onPress={onOpen} activeOpacity={0.9}>
        <View style={[styles.cover, { height }]}>
          {item.cover_url ? (
            <Image
              source={{ uri: fullUrl(item.cover_url) }}
              style={styles.coverImage}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.coverEmpty}>
              <Text style={styles.coverEmptyText}>
                {kind === "outfit" ? "穿搭" : "妝容"}
              </Text>
            </View>
          )}
          <View style={styles.sourceBadge}>
            <Text style={styles.sourceBadgeText} numberOfLines={1}>
              {sourceLabel}
            </Text>
          </View>
          {item.content_type === "video" ? (
            <View style={styles.videoBadge}>
              <Video size={11} color="#fff" strokeWidth={2.4} />
            </View>
          ) : null}
          {deleted ? (
            <View style={styles.deletedOverlay}>
              <Text style={styles.deletedText}>原貼文已刪除</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.cardTitle} numberOfLines={2}>
          {item.title || "未命名靈感"}
        </Text>
        <Text style={styles.cardMeta} numberOfLines={1}>
          {meta}
        </Text>
        {match > 0 ? (
          <Text style={styles.matchText} numberOfLines={1}>
            {kind === "outfit"
              ? `衣櫥已有 ${match} 件可搭`
              : `已有 ${match} 項產品`}
          </Text>
        ) : null}
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.cardMore}
        onPress={onMenu}
        activeOpacity={0.75}
        accessibilityLabel="更多動作"
      >
        <MoreHorizontal size={16} color={colors.text} strokeWidth={2.4} />
      </TouchableOpacity>
    </View>
  );
}

function EmptyLibrary({
  kind,
  onLink,
  onUpload,
  onHelp,
}: {
  kind: InspirationKind;
  onLink: () => void;
  onUpload: () => void;
  onHelp: () => void;
}) {
  const makeup = kind === "makeup";
  return (
    <View style={styles.empty}>
      <View style={styles.emptyArt}>
        <Text style={styles.emptyEmoji}>{makeup ? "💄" : "👗"}</Text>
      </View>
      <Text style={styles.emptyTitle}>
        存下你喜歡的{makeup ? "妝容" : "穿搭"}
      </Text>
      <Text style={styles.emptySub}>
        看到喜歡的{makeup ? "妝容或保養" : "穿搭"}就存進來，之後再慢慢整理成自己的清單。
      </Text>
      <View style={styles.platforms}>
        {["小紅書", "IG", "Threads"].map((label) => (
          <View key={label} style={styles.platformChip}>
            <Text style={styles.platformText}>{label}</Text>
          </View>
        ))}
      </View>
      <Step n="1" text="在平台點分享，選「複製連結」。" />
      <Step n="2" text="回到 OOTD Box，點「貼上連結」。" />
      <Step n="3" text="確認分類後按儲存，或先存著進待整理。" />
      <TouchableOpacity
        style={styles.emptyPrimary}
        onPress={onLink}
        activeOpacity={0.85}
      >
        <Text style={styles.emptyPrimaryText}>貼上連結</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.emptySecondary}
        onPress={onUpload}
        activeOpacity={0.85}
      >
        <Text style={styles.emptySecondaryText}>上傳截圖或相簿圖片</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={onHelp} activeOpacity={0.7}>
        <Text style={styles.emptyHelp}>也可以從動態收藏 · 看完整教學</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = themedStyles((colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  dHeader: { marginBottom: 14 },
  dBack: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    alignSelf: "flex-start",
    height: 36,
  },
  dBackText: { fontSize: 12, fontWeight: "700", color: colors.text },
  dHeaderMain: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 20,
    flexWrap: "wrap",
    marginTop: 4,
  },
  dTitle: { fontSize: 30, fontWeight: "900", color: colors.text },
  dActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flexWrap: "wrap",
  },
  dLinkInput: {
    width: 320,
    height: 44,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: 16,
    fontSize: 12,
    color: colors.text,
  },
  dPrimary: {
    height: 44,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  dPrimaryText: { fontSize: 12, fontWeight: "800", color: "#fff" },
  dSecondary: {
    height: 44,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  dSecondaryText: { fontSize: 12, fontWeight: "700", color: colors.text },
  dLinkError: { fontSize: 10, color: colors.danger, marginTop: 6 },
  headerPlus: { paddingHorizontal: 6, paddingVertical: 4 },
  subRow: { gap: 7, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 4 },
  subRowDesktop: { paddingHorizontal: 0, paddingTop: 4 },
  subChip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    borderRadius: radius.full,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  subChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  subChipText: { fontSize: 12, fontWeight: "600", color: colors.text },
  subChipTextActive: { color: "#fff" },
  subMore: { paddingHorizontal: 10, paddingVertical: 8 },
  subMoreText: { fontSize: 12, fontWeight: "700", color: colors.sub },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 18,
    marginTop: 8,
    marginBottom: 10,
  },
  typeTabs: {
    flex: 1,
    flexDirection: "row",
    backgroundColor: colors.chip,
    borderRadius: radius.full,
    padding: 3,
  },
  typeTab: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 7,
    borderRadius: radius.full,
  },
  typeTabActive: { backgroundColor: colors.card, ...shadow.soft },
  typeTabText: { fontSize: 11, fontWeight: "700", color: colors.sub },
  typeTabTextActive: { color: colors.text },
  sourceBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    borderRadius: radius.full,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  sourceBtnText: { fontSize: 11, fontWeight: "700", color: colors.text },
  inboxBanner: {
    marginHorizontal: 18,
    marginBottom: 10,
    backgroundColor: colors.accentSoft,
    borderRadius: radius.md,
    padding: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  inboxTitle: { fontSize: 13, fontWeight: "800", color: "#6f5a12" },
  inboxSub: { fontSize: 10, color: "#8a6d12", marginTop: 2 },
  inboxAction: { fontSize: 12, fontWeight: "800", color: colors.text },
  grid: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 18,
  },
  gridDesktop: { paddingHorizontal: 0, gap: 16 },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 8,
    position: "relative",
    ...shadow.soft,
  },
  cover: {
    width: "100%",
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: colors.chip,
  },
  coverImage: { width: "100%", height: "100%" },
  coverEmpty: { flex: 1, alignItems: "center", justifyContent: "center" },
  coverEmptyText: { fontSize: 12, fontWeight: "700", color: colors.faint },
  sourceBadge: {
    position: "absolute",
    left: 6,
    top: 6,
    backgroundColor: "rgba(26,26,26,0.78)",
    borderRadius: radius.full,
    paddingHorizontal: 7,
    paddingVertical: 3,
    maxWidth: "80%",
  },
  sourceBadgeText: { color: "#fff", fontSize: 8.5, fontWeight: "700" },
  videoBadge: {
    position: "absolute",
    right: 6,
    bottom: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(26,26,26,0.75)",
    alignItems: "center",
    justifyContent: "center",
  },
  deletedOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(26,26,26,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  deletedText: { color: "#fff", fontSize: 11, fontWeight: "800" },
  cardTitle: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.text,
    marginTop: 8,
    lineHeight: 17,
  },
  cardMeta: { fontSize: 10, color: colors.sub, marginTop: 3 },
  matchText: { fontSize: 9.5, color: "#8a6d12", marginTop: 3, fontWeight: "600" },
  cardMore: {
    position: "absolute",
    right: 6,
    top: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "rgba(255,255,255,0.92)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(0,0,0,0.08)",
  },
  noMatch: { alignItems: "center", paddingVertical: 50, gap: 10 },
  noMatchTitle: { fontSize: 14, fontWeight: "700", color: colors.text },
  noMatchReset: { fontSize: 12, fontWeight: "700", color: colors.sub },
  helpLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 22,
  },
  helpLinkText: { fontSize: 12, fontWeight: "600", color: colors.sub },
  errorBox: {
    marginHorizontal: 18,
    marginTop: 8,
    padding: 14,
    backgroundColor: "#fdeeee",
    borderRadius: radius.md,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  errorText: { color: colors.danger, flex: 1, fontSize: 13 },
  retry: { color: colors.text, fontWeight: "700", fontSize: 13 },
  notice: {
    marginHorizontal: 18,
    marginTop: 8,
    fontSize: 11,
    color: "#3d6b3d",
    fontWeight: "600",
  },
  uploading: {
    marginHorizontal: 18,
    marginTop: 8,
    backgroundColor: colors.accentSoft,
    borderRadius: radius.md,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  uploadingText: { fontSize: 12, color: "#6f5a12", fontWeight: "600" },
  empty: { paddingHorizontal: 24, paddingTop: 28, alignItems: "center" },
  emptyArt: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
    ...shadow.soft,
  },
  emptyEmoji: { fontSize: 38 },
  emptyTitle: { ...type.title, color: colors.text, textAlign: "center" },
  emptySub: {
    fontSize: 12,
    color: colors.sub,
    textAlign: "center",
    lineHeight: 19,
    marginTop: 8,
    marginBottom: 14,
  },
  platforms: { flexDirection: "row", gap: 7, marginBottom: 18 },
  platformChip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    borderRadius: radius.full,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  platformText: { fontSize: 11, fontWeight: "700", color: colors.text },
  step: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    alignSelf: "stretch",
    marginBottom: 10,
  },
  stepNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  stepNumText: { color: "#fff", fontSize: 10, fontWeight: "800" },
  stepText: { flex: 1, fontSize: 12, color: colors.text, lineHeight: 19 },
  emptyPrimary: {
    alignSelf: "stretch",
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 8,
  },
  emptyPrimaryText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  emptySecondary: {
    alignSelf: "stretch",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    borderRadius: radius.full,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 8,
  },
  emptySecondaryText: { color: colors.text, fontSize: 13, fontWeight: "700" },
  emptyHelp: {
    fontSize: 11,
    color: colors.sub,
    fontWeight: "600",
    marginTop: 14,
    textDecorationLine: "underline",
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.42)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  menuCard: {
    width: "100%",
    maxWidth: 460,
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: 18,
    ...shadow.raised,
  },
  menuCardWeb: { maxWidth: 420 },
  menuTitle: { ...type.heading, color: colors.text, marginBottom: 12 },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  menuRowIcon: { fontSize: 22 },
  menuRowTitle: { fontSize: 14, fontWeight: "700", color: colors.text },
  menuRowSub: { fontSize: 10.5, color: colors.sub, marginTop: 2 },
  dialog: {
    width: "100%",
    maxWidth: 460,
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: 20,
    ...shadow.raised,
  },
  dialogWeb: { maxWidth: 440 },
  dialogTitle: { ...type.title, fontSize: 20, color: colors.text },
  dialogSub: { fontSize: 11, color: colors.sub, marginTop: 6, lineHeight: 17 },
  linkInput: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    padding: 12,
    minHeight: 74,
    fontSize: 13,
    color: colors.text,
    marginTop: 14,
    textAlignVertical: "top",
  },
  dialogInput: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    padding: 11,
    fontSize: 13,
    color: colors.text,
    marginTop: 8,
  },
  noteInput: { minHeight: 70, textAlignVertical: "top" },
  linkError: { color: colors.danger, fontSize: 11, marginTop: 8 },
  pasteBtn: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.full,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginTop: 10,
  },
  pasteText: { fontSize: 11, fontWeight: "700", color: colors.text },
  dialogActions: { flexDirection: "row", gap: 10, marginTop: 16 },
  dialogGhost: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.full,
    paddingVertical: 12,
    alignItems: "center",
  },
  dialogGhostText: { fontSize: 12, fontWeight: "700", color: colors.text },
  dialogPrimary: {
    flex: 1.3,
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    paddingVertical: 12,
    alignItems: "center",
  },
  dialogPrimaryText: { fontSize: 12, fontWeight: "700", color: "#fff" },
  sourceRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  sourceRowText: { fontSize: 14, color: colors.text },
  sourceRowTextActive: { fontWeight: "800" },
  check: { fontSize: 14, fontWeight: "800", color: colors.text },
  sheetRoot: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.42)" },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: Platform.OS === "ios" ? 30 : 18,
    maxHeight: "86%",
    ...shadow.raised,
  },
  sheetWeb: {
    maxWidth: PHONE_MAX_WIDTH,
    width: "100%",
    alignSelf: "center",
  },
  sheetHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 10,
  },
  sheetTitle: { ...type.heading, color: colors.text, flex: 1 },
  sheetCount: { fontSize: 11, color: colors.sub, fontWeight: "700" },
  sheetLabel: { fontSize: 11, fontWeight: "700", color: colors.sub, marginTop: 16, marginBottom: 8 },
  editRow: { paddingVertical: 10 },
  editRowText: { fontSize: 12, fontWeight: "700", color: colors.sub },
  smallPrimary: {
    alignSelf: "flex-start",
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    paddingHorizontal: 14,
    paddingVertical: 9,
    marginTop: 10,
  },
  smallPrimaryText: { color: "#fff", fontSize: 11, fontWeight: "700" },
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
  actionRow: {
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    marginTop: 10,
  },
  actionText: { fontSize: 14, fontWeight: "600", color: colors.text },
  actionDanger: { fontSize: 14, fontWeight: "600", color: colors.danger },
  viewer: {
    width: "100%",
    maxWidth: 520,
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: 14,
    ...shadow.raised,
  },
  viewerImage: { width: "100%", height: 360, borderRadius: radius.md },
  viewerTitle: { ...type.heading, color: colors.text, marginTop: 12 },
  viewerNote: { fontSize: 12, color: colors.sub, marginTop: 6, lineHeight: 18 },
  organizeCoverWrap: { alignItems: "center", marginTop: 4 },
  organizeCover: {
    width: "100%",
    height: 280,
    borderRadius: radius.lg,
    backgroundColor: colors.chip,
  },
  previewEmpty: { alignItems: "center", justifyContent: "center" },
  previewEmoji: { fontSize: 30 },
  organizeTitle: { ...type.heading, color: colors.text, marginTop: 12 },
  organizeMeta: { fontSize: 11, color: colors.sub, marginTop: 4 },
  organizeActions: { flexDirection: "row", gap: 10, marginTop: 18 },
  muted: { fontSize: 12, color: colors.sub, paddingVertical: 24, textAlign: "center" },
  helpHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  helpAlt: { fontSize: 11, color: colors.sub, lineHeight: 17, marginTop: 8 },
}));
