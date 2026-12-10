import React, { useCallback, useRef, useState } from "react";
import {View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
  Image,
  Linking,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Bookmark, Heart, MessageCircle, Send } from "lucide-react-native";
import { http, getWithRetry, postWithRetry } from "../api";
import {
  AUDIENCE_LABEL,
  CATEGORY_LABEL,
  CONTENT_TYPE_LABEL,
  LikeResult,
  Outfit,
  outfitBadge,
  outfitCountable,
  outfitRecorded,
  usageLabel,
  VISIBILITY_LABEL,
  fullUrl,
} from "../types";
import { longDate, relativeDate, ymd } from "../date";
import { ItemThumb } from "../components/ItemThumb";
import { MediaViewer } from "../components/MediaViewer";
import { PostGrid } from "../components/PostGrid";
import { OutfitPreview } from "../components/OutfitCanvas";
import { InlineVideo } from "../components/InlineVideo";
import CommentsModal from "../components/CommentsModal";
import ShareSheet from "../components/ShareSheet";
import { useResponsive } from "../responsive";
import { syncOutfitReminders } from "../notifications";
import { colors, radius, shadow, type , themedStyles, useThemeRefresh} from "../theme";

function confirmDelete(onConfirm: () => void) {
  if (Platform.OS === "web") {
    if (typeof window !== "undefined" && window.confirm("確定要刪除這天的紀錄嗎？")) {
      onConfirm();
    }
    return;
  }
  Alert.alert("刪除這天", "確定要刪除這天的紀錄嗎？", [
    { text: "取消", style: "cancel" },
    { text: "刪除", style: "destructive", onPress: onConfirm },
  ]);
}

export default function OutfitDetailScreen({ outfitId }: { outfitId: number }) {
  useThemeRefresh();
  const [outfit, setOutfit] = useState<Outfit | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [commentOpen, setCommentOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [savedItemId, setSavedItemId] = useState<number | null>(null);
  const [savingItem, setSavingItem] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const { contentWidth, isDesktop } = useResponsive();
  const frame = Math.min(contentWidth, 760);
  const heroSize = Math.min(frame - 36, 360);
  const today = ymd(new Date());

  const load = useCallback(
    async (quiet = false): Promise<boolean> => {
      try {
        setError("");
        const data = await getWithRetry<Outfit>(`/api/outfits/${outfitId}`);
        setOutfit(data);
        try {
          const rows = await http.get<
            { outfit_id: number; item_id: number }[]
          >("/api/inspiration/feed-map");
          const found = rows.find((row) => row.outfit_id === data.id);
          setSavedItemId(found?.item_id ?? null);
        } catch {
          setSavedItemId(null);
        }
        return true;
      } catch (e: any) {
        if (!quiet) setError(e.message);
        return false;
      } finally {
        setLoading(false);
      }
    },
    [outfitId]
  );

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function complete() {
    if (!outfit || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await postWithRetry<{
        counted_items: number[];
        skipped_already_counted: number[];
      }>(`/api/outfits/${outfit.id}/wear`, { worn_on: outfit.date });
      const message =
        `已累計 ${res.counted_items.length} 件穿著次數` +
        (res.skipped_already_counted.length
          ? `，${res.skipped_already_counted.length} 項今天已計過`
          : "");
      const refreshed = await load(true);
      if (!refreshed) {
        setOutfit((prev) =>
          prev ? { ...prev, status: "worn" } : prev
        );
      }
      setNotice(
        refreshed
          ? message
          : `${message}（資料更新失敗，請返回列表重新整理）`
      );
      void syncOutfitReminders(true).catch(() => {});
    } catch (e: any) {
      setError(e.message);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function undo() {
    if (!outfit || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await http.del(`/api/outfits/${outfit.id}/wear`);
      const refreshed = await load(true);
      if (!refreshed) {
        setOutfit((prev) =>
          prev ? { ...prev, status: "draft" } : prev
        );
      }
      setNotice(
        refreshed
          ? "已復原這天的次數"
          : "已復原這天的次數（資料更新失敗，請返回列表重新整理）"
      );
      void syncOutfitReminders(true).catch(() => {});
    } catch (e: any) {
      setError(e.message);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function remove() {
    confirmDelete(async () => {
      try {
        await http.del(`/api/outfits/${outfitId}`);
        router.back();
      } catch (e: any) {
        setError(e.message);
      }
    });
  }

  async function toggleLike() {
    if (!outfit) return;
    const liked = !outfit.liked_by_me;
    setOutfit({
      ...outfit,
      liked_by_me: liked,
      like_count: Math.max(0, outfit.like_count + (liked ? 1 : -1)),
    });
    try {
      const res = liked
        ? await http.post<LikeResult>(`/api/outfits/${outfit.id}/like`)
        : await http.del<LikeResult>(`/api/outfits/${outfit.id}/like`);
      setOutfit((prev) =>
        prev
          ? {
              ...prev,
              liked_by_me: res.liked,
              like_count: res.like_count,
            }
          : prev
      );
    } catch (e: any) {
      setError(e.message || "按讚失敗");
      await load();
    }
  }

  async function toggleSave() {
    if (!outfit || savingItem) return;
    setSavingItem(true);
    setNotice("");
    try {
      if (savedItemId) {
        await http.del(`/api/inspiration/${savedItemId}`);
        setSavedItemId(null);
        setNotice("已取消收藏");
      } else {
        const res = await http.post<{
          item: { id: number };
          created: boolean;
        }>(`/api/inspiration/from-feed/${outfit.id}`);
        setSavedItemId(res.item.id);
        setNotice(res.created ? "已收藏到靈感庫" : "已經收藏過了");
      }
    } catch (e: any) {
      setError(e.message || "收藏失敗");
    } finally {
      setSavingItem(false);
    }
  }

  const handleCommentCount = useCallback(
    (id: number, count: number) => {
      setOutfit((prev) =>
        prev && prev.id === id ? { ...prev, comment_count: count } : prev
      );
    },
    []
  );

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: "center" }]}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  if (!outfit) {
    return (
      <View style={[styles.container, { padding: 24 }]}>
        <Text style={{ color: colors.danger }}>{error || "找不到這天的紀錄"}</Text>
      </View>
    );
  }

  const isFuture = outfit.date > today;
  const canComplete =
    outfit.is_owner &&
    outfit.status !== "worn" &&
    !isFuture &&
    outfitCountable(outfit);
  const hasMakeup = outfit.products.length > 0 || !!outfit.makeup_photo_url;

  return (
    <>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          { padding: 18, paddingBottom: 48 },
          isDesktop && styles.contentDesktop,
        ]}
      >
        <TouchableOpacity
          style={styles.ownerRow}
          onPress={() => router.push(`/user/${outfit.owner.id}`)}
          activeOpacity={0.8}
        >
          {outfit.owner.avatar_url ? (
            <Image
              source={{ uri: fullUrl(outfit.owner.avatar_url) }}
              style={styles.ownerAvatar}
            />
          ) : (
            <View style={styles.ownerAvatar}>
              <Text style={styles.ownerAvatarText}>
                {(outfit.owner.display_name || outfit.owner.username)
                  .slice(0, 1)
                  .toUpperCase()}
              </Text>
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.ownerName}>
              {outfit.owner.display_name || outfit.owner.username}
            </Text>
            <Text style={styles.ownerMeta}>
              {outfit.is_owner ? "你的穿搭" : `@${outfit.owner.username}`}
            </Text>
          </View>
          <Text style={styles.ownerArrow}>›</Text>
        </TouchableOpacity>

        <View style={[styles.body, isDesktop && styles.bodyDesktop]}>
        <View style={[styles.mediaCol, isDesktop && styles.mediaColDesktop]}>
        {outfit.media.length > 0 ? (
          <PostGrid
            media={outfit.media}
            layoutId={outfit.layout_id}
            onPressCell={(index) => setViewerIndex(index)}
          />
        ) : (
          <View style={styles.hero}>
            <OutfitPreview outfit={outfit} size={heroSize} />
          </View>
        )}
        </View>

      <View style={[styles.contentCol, isDesktop && styles.contentColDesktop]}>
      <View style={styles.titleRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>
            {outfit.title || relativeDate(outfit.date)}
          </Text>
          <Text style={styles.meta}>
            {longDate(outfit.date)}
            {outfit.items.length > 0 ? ` · ${outfit.items.length} 件` : ""}
            {outfit.products.length > 0
              ? ` · ${outfit.products.length} 樣`
              : ""}
            {outfit.occasion ? ` · ${outfit.occasion}` : ""}
            {outfit.audience
              ? ` · ${AUDIENCE_LABEL[outfit.audience] ?? outfit.audience}`
              : ""}
            {outfit.content_types?.length
              ? ` · ${outfit.content_types
                  .map((value) => CONTENT_TYPE_LABEL[value] ?? "")
                  .filter(Boolean)
                  .join("／")}`
              : ""}
            {outfit.video_url ? " · 影片" : ""}
          </Text>
        </View>
        <View
          style={[
            styles.badge,
            outfitRecorded(outfit) && styles.badgeRecorded,
            outfit.status === "scheduled" && styles.badgeScheduled,
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              outfitRecorded(outfit) && styles.badgeTextRecorded,
            ]}
          >
            {outfitBadge(outfit)}
          </Text>
        </View>
      </View>

      <View style={styles.socialRow}>
        <TouchableOpacity
          style={styles.socialBtn}
          onPress={() => void toggleLike()}
          activeOpacity={0.75}
        >
          <Heart
            size={18}
            color={outfit.liked_by_me ? colors.danger : colors.sub}
            fill={outfit.liked_by_me ? colors.danger : "transparent"}
            strokeWidth={2}
          />
          <Text
            style={[
              styles.socialText,
              outfit.liked_by_me && styles.socialTextActive,
            ]}
          >
            {outfit.like_count > 0 ? outfit.like_count : "讚"}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.socialBtn}
          onPress={() => void toggleSave()}
          activeOpacity={0.75}
        >
          <Bookmark
            size={18}
            color={savedItemId ? colors.accent : colors.sub}
            fill={savedItemId ? colors.accent : "transparent"}
            strokeWidth={2}
          />
          <Text
            style={[
              styles.socialText,
              savedItemId ? styles.savedTextActive : null,
            ]}
          >
            {savedItemId ? "已收藏" : "收藏"}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.socialBtn}
          onPress={() => setCommentOpen(true)}
          activeOpacity={0.75}
        >
          <MessageCircle size={18} color={colors.sub} strokeWidth={2} />
          <Text style={styles.socialText}>
            {outfit.comment_count > 0 ? outfit.comment_count : "留言"}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.socialBtn}
          onPress={() => setShareOpen(true)}
          activeOpacity={0.75}
        >
          <Send size={17} color={colors.sub} strokeWidth={2} />
          <Text style={styles.socialText}>分享</Text>
        </TouchableOpacity>
        {!outfit.is_owner ? (
          <View style={styles.visitorTag}>
            <Text style={styles.visitorTagText}>訪客視角</Text>
          </View>
        ) : null}
      </View>

      {notice ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      ) : null}
      {error ? (
        <View style={styles.errorRow}>
          <Text style={styles.error}>{error}</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => {
              void load();
            }}
            activeOpacity={0.85}
          >
            <Text style={styles.retryText}>重試</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {outfit.is_owner && isFuture ? (
        <View style={styles.infoBanner}>
          <Text style={styles.infoText}>
            這是預定 Look。到 {relativeDate(outfit.date)} 當天才會提醒你確認，
            確認後才累計次數。
          </Text>
        </View>
      ) : null}

      {outfit.items.length > 0 ? (
        <>
          <Text style={styles.sectionTitle}>這天的穿搭</Text>
          <View style={styles.itemsCard}>
            {outfit.items.map((row) => (
              <TouchableOpacity
                key={row.id}
                style={styles.itemRow}
                onPress={() => router.push(`/item/${row.item.id}`)}
                activeOpacity={0.8}
              >
                <ItemThumb item={row.item} size={48} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemName} numberOfLines={1}>
                    {row.item.name || "未命名"}
                  </Text>
                  <Text style={styles.itemMeta} numberOfLines={1}>
                    {CATEGORY_LABEL[row.item.category] || row.item.category}
                    {row.item.color ? ` · ${row.item.color}` : ""}
                    {row.item.wear_count > 0
                      ? ` · ${usageLabel(row.item.item_type)} ${row.item.wear_count} 次`
                      : ""}
                  </Text>
                </View>
                <Text style={styles.itemArrow}>›</Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      ) : null}

      {outfit.makeup_hidden ? (
        <>
          <Text style={styles.sectionTitle}>這天的妝容與保養</Text>
          <View style={styles.lockedCard}>
            <Text style={styles.lockedIcon}>🔒</Text>
            <Text style={styles.lockedTitle}>妝容與保養未公開</Text>
            <Text style={styles.lockedText}>
              對方只公開了穿搭，這部分維持私人或僅限追蹤者
            </Text>
          </View>
        </>
      ) : null}

      {hasMakeup ? (
        <>
          <Text style={styles.sectionTitle}>這天的妝容與保養</Text>
          {outfit.makeup_photo_url ? (
            <Image
              source={{ uri: fullUrl(outfit.makeup_photo_url) }}
              style={styles.makeupPhoto}
              resizeMode="cover"
            />
          ) : null}
          {outfit.products.length > 0 ? (
            <View style={styles.itemsCard}>
              {outfit.products.map((row) => (
                <TouchableOpacity
                  key={row.id}
                  style={styles.itemRow}
                  onPress={() => router.push(`/item/${row.item.id}`)}
                  activeOpacity={0.8}
                >
                  <ItemThumb item={row.item} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName} numberOfLines={1}>
                      {row.item.name || "未命名"}
                    </Text>
                    <Text style={styles.itemMeta} numberOfLines={1}>
                      {CATEGORY_LABEL[row.item.category] || row.item.category}
                      {row.item.wear_count > 0
                        ? ` · ${usageLabel(row.item.item_type)} ${row.item.wear_count} 次`
                        : ""}
                    </Text>
                  </View>
                  <Text style={styles.itemArrow}>›</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}
        </>
      ) : null}

      {outfit.notes ? (
        <View style={styles.notesCard}>
          <Text style={styles.notesLabel}>筆記</Text>
          <Text style={styles.notesText}>{outfit.notes}</Text>
        </View>
      ) : null}

      {outfit.video_url ? (
        /^https?:\/\//i.test(outfit.video_url) ? (
          <TouchableOpacity
            style={styles.videoCard}
            onPress={() => {
              void Linking.openURL(outfit.video_url as string).catch(() => {});
            }}
            activeOpacity={0.85}
          >
            <Text style={styles.videoTitle}>▶ 開啟影片</Text>
            <Text style={styles.videoUrl} numberOfLines={1}>
              {outfit.video_url}
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.videoInline}>
            <InlineVideo uri={fullUrl(outfit.video_url)} height={240} />
          </View>
        )
      ) : null}

      {outfit.is_owner ? (
      <View style={styles.metaCard}>
        <View style={styles.metaRow}>
          <Text style={styles.metaKey}>穿搭隱私</Text>
          <Text style={styles.metaValue}>
            {VISIBILITY_LABEL[outfit.visibility] ?? outfit.visibility}
          </Text>
        </View>
        <View style={styles.metaRow}>
          <Text style={styles.metaKey}>妝容與保養隱私</Text>
          <Text style={styles.metaValue}>
            {VISIBILITY_LABEL[outfit.makeup_visibility] ??
              outfit.makeup_visibility}
          </Text>
        </View>
        <View style={styles.metaRow}>
          <Text style={styles.metaKey}>內容取向</Text>
          <Text style={styles.metaValue}>
            {AUDIENCE_LABEL[outfit.audience] ?? "中性"}
          </Text>
        </View>
        <View style={styles.metaRow}>
          <Text style={styles.metaKey}>內容類型</Text>
          <Text style={styles.metaValue}>
            {(outfit.content_types?.length
              ? outfit.content_types
              : ["outfit"]
            )
              .map((value) => CONTENT_TYPE_LABEL[value] ?? "")
              .filter(Boolean)
              .join("、")}
          </Text>
        </View>
        <View style={styles.metaRow}>
          <Text style={styles.metaKey}>建立時間</Text>
          <Text style={styles.metaValue}>
            {new Date(outfit.created_at).toLocaleDateString()}
          </Text>
        </View>
      </View>
      ) : null}

      {canComplete ? (
        <TouchableOpacity
          style={[styles.primaryBtn, busy && { opacity: 0.6 }]}
          onPress={complete}
          disabled={busy}
          activeOpacity={0.85}
        >
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryText}>完成這天（+1 次）</Text>
          )}
        </TouchableOpacity>
      ) : null}

      {outfit.is_owner && outfit.status === "worn" ? (
        <TouchableOpacity
          style={[styles.ghostBtn, busy && { opacity: 0.6 }]}
          onPress={undo}
          disabled={busy}
          activeOpacity={0.85}
        >
          <Text style={styles.ghostText}>復原這天的次數</Text>
        </TouchableOpacity>
      ) : null}

      {outfit.is_owner ? (
        <>
          <TouchableOpacity
            style={styles.ghostBtn}
            onPress={() =>
              router.push(`/outfit/edit?id=${outfit.id}&date=${outfit.date}`)
            }
            activeOpacity={0.85}
          >
            <Text style={styles.ghostText}>編輯這天</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.deleteBtn} onPress={remove}>
            <Text style={styles.deleteText}>刪除這天</Text>
          </TouchableOpacity>
        </>
      ) : null}
      </View>
      </View>
      </ScrollView>
      <CommentsModal
        outfitId={outfit.id}
        visible={commentOpen}
        onClose={() => setCommentOpen(false)}
        onCountChange={handleCommentCount}
      />
      <ShareSheet
        outfitId={outfit.id}
        visible={shareOpen}
        onClose={() => setShareOpen(false)}
      />
      <MediaViewer
        visible={viewerIndex !== null}
        media={outfit.media}
        index={viewerIndex ?? 0}
        onClose={() => setViewerIndex(null)}
      />
    </>
  );
}

const styles = themedStyles((colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  contentDesktop: {
    width: "100%",
    maxWidth: 1180,
    alignSelf: "center",
    padding: 32,
    paddingBottom: 60,
  },
  body: {},
  bodyDesktop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 36,
    marginTop: 16,
  },
  mediaCol: {},
  mediaColDesktop: { width: 480, flexShrink: 0 },
  contentCol: {},
  contentColDesktop: { flex: 1, minWidth: 0 },
  ownerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    marginBottom: 14,
  },
  ownerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    opacity: 1,
  },
  ownerAvatarText: { fontSize: 14, fontWeight: "800", color: colors.text },
  ownerName: { fontSize: 13, fontWeight: "700", color: colors.text },
  ownerMeta: { fontSize: 10, color: colors.sub, marginTop: 2 },
  ownerArrow: { fontSize: 20, color: colors.faint },
  socialRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 14,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
  },
  socialBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginRight: 16,
  },
  socialText: { fontSize: 11, color: colors.sub, fontWeight: "600" },
  socialTextActive: { color: colors.danger },
  savedTextActive: { color: "#8a6d12" },
  visitorTag: {
    marginLeft: "auto",
    borderRadius: radius.full,
    backgroundColor: colors.chip,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  visitorTagText: { fontSize: 9, fontWeight: "700", color: colors.sub },
  lockedCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: 22,
    alignItems: "center",
    ...shadow.soft,
  },
  lockedIcon: { fontSize: 26 },
  lockedTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.text,
    marginTop: 8,
  },
  lockedText: {
    fontSize: 11,
    color: colors.sub,
    marginTop: 5,
    textAlign: "center",
    lineHeight: 17,
  },
  hero: { alignItems: "center" },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginTop: 16,
  },
  title: { ...type.title, color: colors.text },
  meta: { ...type.caption, color: colors.sub, marginTop: 5 },
  badge: {
    backgroundColor: colors.chip,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 4,
  },
  badgeWorn: { backgroundColor: colors.primary },
  badgeRecorded: { backgroundColor: colors.accentSoft },
  badgeScheduled: { backgroundColor: colors.accentSoft },
  badgeText: { fontSize: 11, fontWeight: "700", color: colors.sub },
  badgeTextRecorded: { color: "#6f5a12" },
  badgeTextWorn: { color: "#fff" },
  notice: {
    marginTop: 14,
    backgroundColor: "#eef6ee",
    borderRadius: radius.md,
    padding: 12,
  },
  noticeText: { color: "#3d6b3d", fontSize: 12, lineHeight: 18 },
  errorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 12,
  },
  error: { color: colors.danger, flex: 1, fontSize: 13 },
  retryBtn: {
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  retryText: { fontSize: 11, fontWeight: "700", color: colors.text },
  infoBanner: {
    marginTop: 14,
    backgroundColor: colors.accentSoft,
    borderRadius: radius.md,
    padding: 12,
  },
  infoText: { color: "#6f5a12", fontSize: 12, lineHeight: 18 },
  sectionTitle: {
    ...type.heading,
    color: colors.text,
    marginTop: 22,
    marginBottom: 9,
  },
  itemsCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: 8,
    ...shadow.soft,
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    padding: 6,
  },
  itemName: { fontSize: 13, fontWeight: "700", color: colors.text },
  itemMeta: { fontSize: 11, color: colors.sub, marginTop: 3 },
  itemArrow: { fontSize: 20, color: colors.faint },
  makeupPhoto: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: radius.lg,
    backgroundColor: "#f0efec",
    marginBottom: 10,
  },
  notesCard: {
    marginTop: 14,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: 16,
    ...shadow.soft,
  },
  notesLabel: { ...type.label, color: colors.sub, marginBottom: 6 },
  notesText: { fontSize: 13, color: colors.text, lineHeight: 20 },
  videoCard: {
    marginTop: 14,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: 16,
    ...shadow.soft,
  },
  videoTitle: { fontSize: 14, fontWeight: "800", color: colors.text },
  videoUrl: { fontSize: 10, color: colors.sub, marginTop: 5 },
  videoInline: { marginTop: 14 },
  metaCard: {
    marginTop: 14,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: 16,
    ...shadow.soft,
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 5,
  },
  metaKey: { fontSize: 12, color: colors.sub },
  metaValue: { fontSize: 12, color: colors.text, fontWeight: "600" },
  primaryBtn: {
    marginTop: 24,
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    paddingVertical: 15,
    alignItems: "center",
    ...shadow.card,
  },
  primaryText: { color: "#fff", fontWeight: "700", fontSize: 14 },
  ghostBtn: {
    marginTop: 10,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingVertical: 13,
    alignItems: "center",
  },
  ghostText: { color: colors.text, fontWeight: "700", fontSize: 13 },
  deleteBtn: { alignItems: "center", marginTop: 18, padding: 10 },
  deleteText: { color: colors.danger, fontSize: 13, fontWeight: "600" },
}));
