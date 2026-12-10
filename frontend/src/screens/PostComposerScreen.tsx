import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { File } from "expo-file-system";
import { getThumbnailAsync } from "expo-video-thumbnails";
import { router, Stack } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Camera, ChevronLeft, ChevronRight, Film, ImagePlus, Link2, Plus, X } from "lucide-react-native";
import { http } from "../api";
import { Item, outfitRoleOf } from "../types";
import {
  DetailValues,
  EMPTY_DETAILS,
  TOPICS,
  TopicId,
  detailGroupsForTopics,
  detailsToPayload,
  groupsForTopics,
  pruneDetails,
  selectedDetailChips,
  toggleDetail,
  topicLabel,
} from "../taxonomy";
import { BodyProfile, DEFAULT_BODY_PROFILE } from "../size";
import { DetailGroupsSheet } from "../components/DetailGroupsSheet";
import { ymd } from "../date";
import { useResponsive } from "../responsive";
import { defaultLayoutId, resolveLayout } from "../outfitLayouts";
import { MediaViewer } from "../components/MediaViewer";
import { LayoutPicker } from "../components/LayoutPicker";
import { LinkItemsSheet } from "../components/LinkItemsSheet";
import { InlineVideo } from "../components/InlineVideo";
import { PostGrid } from "../components/PostGrid";
import {
  colors,
  radius,
  shadow,
  themedStyles,
  useThemeRefresh,
} from "../theme";

type MediaItem = { id: string; uri: string; fileName: string };

const VISIBILITY: { key: string; label: string }[] = [
  { key: "public", label: "公開" },
  { key: "followers", label: "追蹤者" },
  { key: "private", label: "私人" },
];

const GRID_COLUMNS = 3;
const GRID_GAP = 8;

function formatDuration(ms: number) {
  if (!ms) return "";
  const total = Math.round(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

async function webThumbnail(uri: string, timeMs: number) {
  return new Promise<string>((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.src = uri;
    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 1;
      video.currentTime = Math.min(
        Math.max(0, timeMs / 1000),
        Math.max(0, duration - 0.1)
      );
    };
    video.onseeked = () => {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth || 720;
      canvas.height = video.videoHeight || 405;
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("無法建立封面"));
        return;
      }
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    video.onerror = () => reject(new Error("無法讀取影片"));
  });
}

function MediaThumb({
  media,
  index,
  count,
  size,
  onRemove,
  onMove,
  onOpen,
}: {
  media: MediaItem;
  index: number;
  count: number;
  size: number;
  onRemove: () => void;
  onMove: (from: number, to: number) => void;
  onOpen: () => void;
}) {  const [dragging, setDragging] = useState(false);
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onStartShouldSetPanResponderCapture: () => false,
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dx) > 12 &&
          Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onMoveShouldSetPanResponderCapture: (_, gesture) =>
          Math.abs(gesture.dx) > 12 &&
          Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderGrant: () => setDragging(true),
        onPanResponderRelease: (_, gesture) => {
          setDragging(false);
          const step = size + GRID_GAP;
          let target =
            index +
            Math.round(gesture.dx / step) +
            Math.round(gesture.dy / step) * GRID_COLUMNS;
          target = Math.max(0, Math.min(count - 1, target));
          if (target !== index) onMove(index, target);
        },
        onPanResponderTerminate: () => setDragging(false),
      }),
    [index, count, size, onMove]
  );

  return (
    <View
      style={[
        thumbStyles.wrap,
        { width: size, height: size },
        dragging && thumbStyles.dragging,
      ]}
      {...pan.panHandlers}
    >
      <Pressable style={StyleSheet.absoluteFill} onPress={onOpen}>
        <Image
          source={{ uri: media.uri }}
          style={thumbStyles.image}
          resizeMode="cover"
        />
      </Pressable>
      <View style={thumbStyles.order}>
        <Text style={thumbStyles.orderText}>{index + 1}</Text>
      </View>
      <Pressable
        style={thumbStyles.remove}
        onPress={onRemove}
        accessibilityLabel="移除照片"
      >
        <X size={12} color="#fff" strokeWidth={2.6} />
      </Pressable>
      {count > 1 ? (
        <>
          <Pressable
            style={[thumbStyles.move, thumbStyles.moveLeft]}
            onPress={() => onMove(index, index - 1)}
            disabled={index === 0}
            accessibilityLabel="往前移"
          >
            <ChevronLeft
              size={12}
              color={index === 0 ? "rgba(255,255,255,0.4)" : "#fff"}
              strokeWidth={2.6}
            />
          </Pressable>
          <Pressable
            style={[thumbStyles.move, thumbStyles.moveRight]}
            onPress={() => onMove(index, index + 1)}
            disabled={index === count - 1}
            accessibilityLabel="往後移"
          >
            <ChevronRight
              size={12}
              color={
                index === count - 1 ? "rgba(255,255,255,0.4)" : "#fff"
              }
              strokeWidth={2.6}
            />
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

const thumbStyles = StyleSheet.create({
  wrap: {
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: "#f0efec",
  },
  dragging: { opacity: 0.55, transform: [{ scale: 0.96 }] },
  image: { width: "100%", height: "100%" },
  order: {
    position: "absolute",
    left: 6,
    top: 6,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  orderText: { color: "#fff", fontSize: 10, fontWeight: "700" },
  remove: {
    position: "absolute",
    right: 5,
    top: 5,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  move: {
    position: "absolute",
    bottom: 5,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  moveLeft: { left: 5 },
  moveRight: { right: 5 },
});

export default function PostComposerScreen() {
  useThemeRefresh();
  const { isDesktop } = useResponsive();
  const insets = useSafeAreaInsets();

  const [media, setMedia] = useState<MediaItem[]>([]);
  const [layoutId, setLayoutId] = useState("");
  const [videoUri, setVideoUri] = useState<string | null>(null);
  const [videoFileName, setVideoFileName] = useState("video.mp4");
  const [videoDuration, setVideoDuration] = useState(0);
  const [coverUri, setCoverUri] = useState<string | null>(null);
  const [coverFileName, setCoverFileName] = useState("cover.jpg");
  const [coverManual, setCoverManual] = useState(false);
  const [generatingCover, setGeneratingCover] = useState(false);

  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [topics, setTopics] = useState<TopicId[]>([]);
  const [details, setDetails] = useState<DetailValues>(EMPTY_DETAILS);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [recentDetails, setRecentDetails] = useState<
    { group: string; value: string }[]
  >([]);
  const [bodyProfile, setBodyProfile] = useState<BodyProfile>(
    DEFAULT_BODY_PROFILE
  );
  const [autoDetails, setAutoDetails] = useState<string[]>([]);
  const [removedAuto, setRemovedAuto] = useState<string[]>([]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [visibilityOpen, setVisibilityOpen] = useState(false);
  const [visibility, setVisibility] = useState("public");
  const [notice, setNotice] = useState("");

  const [linkedItems, setLinkedItems] = useState<Item[]>([]);
  const [linkedProducts, setLinkedProducts] = useState<Item[]>([]);
  const [linkOpen, setLinkOpen] = useState(false);
  const [allItems, setAllItems] = useState<Item[] | null>(null);
  const [itemsLoading, setItemsLoading] = useState(false);

  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [gridWidth, setGridWidth] = useState(0);
  const [saving, setSaving] = useState(false);
  const [uploadStep, setUploadStep] = useState("");
  const [error, setError] = useState("");

  const cellSize =
    gridWidth > 0
      ? (gridWidth - GRID_GAP * (GRID_COLUMNS - 1)) / GRID_COLUMNS
      : 96;
  const hasMedia = videoUri ? !!coverUri : media.length > 0;
  const canPublish = hasMedia && topics.length > 0 && !saving;
  const detailGroups = detailGroupsForTopics(topics);
  const detailChips = selectedDetailChips(details, groupsForTopics(topics));
  const topicSummary = topics.map(topicLabel).join("・");

  useEffect(() => {
    http
      .get<BodyProfile>("/api/profile/body")
      .then((profile) =>
        setBodyProfile({ ...DEFAULT_BODY_PROFILE, ...profile })
      )
      .catch(() => {
        // 沒有個人檔案時不自動帶入
      });
    http
      .get<{ group: string; value: string }[]>(
        "/api/outfits/recent-details?limit=20"
      )
      .then(setRecentDetails)
      .catch(() => {
        // 最近用過取不到時不顯示
      });
  }, []);

  function toggleType(value: TopicId) {
    if (!topics.includes(value) && topics.length >= 2) return;
    const next = topics.includes(value)
      ? topics.filter((item) => item !== value)
      : [...topics, value];
    setTopics(next);
    const allowed = groupsForTopics(next);
    setDetails((current) => pruneDetails(current, allowed));
  }

  function changeDetails(next: DetailValues) {
    const removed = autoDetails.filter((key) => {
      const [group, value] = key.split(":");
      return !(next[group as keyof DetailValues] ?? []).includes(value);
    });
    if (removed.length) {
      setRemovedAuto((prev) => Array.from(new Set([...prev, ...removed])));
    }
    setDetails(next);
  }

  // 選了穿搭後，自動帶入個人檔案的身型與適合對象；使用者移除後不再加回。
  useEffect(() => {
    if (!topics.includes("outfit")) return;
    const pairs: { key: string; group: keyof DetailValues; value: string }[] =
      [];
    if (bodyProfile.body_type) {
      pairs.push({
        key: `body:${bodyProfile.body_type}`,
        group: "body",
        value: bodyProfile.body_type,
      });
    }
    bodyProfile.audiences.forEach((value) => {
      pairs.push({ key: `audience:${value}`, group: "audience", value });
    });
    const toAdd = pairs.filter(
      (pair) =>
        !details[pair.group].includes(pair.value) &&
        !removedAuto.includes(pair.key)
    );
    if (toAdd.length === 0) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDetails((current) => {
      const next = { ...current };
      toAdd.forEach((pair) => {
        next[pair.group] = [...next[pair.group], pair.value];
      });
      return next;
    });
    setAutoDetails((prev) =>
      Array.from(new Set([...prev, ...toAdd.map((pair) => pair.key)]))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topics, bodyProfile]);

  function clearVideo() {
    setVideoUri(null);
    setCoverUri(null);
    setCoverFileName("cover.jpg");
    setVideoDuration(0);
    setCoverManual(false);
    setLayoutId("");
  }

  function clearPhotos() {
    setMedia([]);
    setLayoutId("");
  }

  async function pickPhotos() {
    if (media.length >= 9) return;
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setError("沒有相簿權限");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
        selectionLimit: 9 - media.length,
        quality: 0.9,
      });
      if (result.canceled || result.assets.length === 0) return;
      clearVideo();
      const picked = result.assets.slice(0, 9 - media.length).map((asset, i) => ({
        id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        uri: asset.uri,
        fileName: asset.fileName || `photo${i + 1}.jpg`,
      }));
      const next = [...media, ...picked].slice(0, 9);
      setMedia(next);
      setLayoutId(defaultLayoutId(next.length));
      setError("");
    } catch (e: any) {
      setError(e?.message || "無法讀取照片");
    }
  }

  function removePhoto(index: number) {
    const next = media.filter((_, i) => i !== index);
    setMedia(next);
    setLayoutId(defaultLayoutId(next.length));
  }

  function movePhoto(from: number, to: number) {
    setMedia((prev) => {
      if (from === to) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  }

  async function generateRandomCover(uri: string, durationMs: number) {
    setGeneratingCover(true);
    setError("");
    try {
      const timeMs =
        durationMs > 1000
          ? Math.floor(durationMs * (0.15 + Math.random() * 0.6))
          : 1000;
      if (Platform.OS === "web") {
        setCoverUri(await webThumbnail(uri, timeMs));
      } else {
        const result = await getThumbnailAsync(uri, {
          time: timeMs,
          quality: 0.8,
        });
        setCoverUri(result.uri);
      }
      setCoverManual(false);
    } catch {
      setError("無法自動產生封面，請手動選一張封面照片");
    } finally {
      setGeneratingCover(false);
    }
  }

  async function pickVideo(camera = false) {
    try {
      if (camera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setError("沒有相機權限");
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          setError("沒有相簿權限");
          return;
        }
      }
      const options = {
        mediaTypes: ["videos"] as ImagePicker.MediaType[],
        videoMaxDuration: 1800,
        quality: 0.8,
      };
      const result = camera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      clearPhotos();
      setVideoUri(asset.uri);
      setVideoDuration(asset.duration ?? 0);
      setVideoFileName(
        asset.fileName ||
          (Platform.OS === "web"
            ? "video.mp4"
            : asset.uri.split("/").pop() || "video.mp4")
      );
      setLayoutId("1A");
      await generateRandomCover(asset.uri, asset.duration ?? 0);
    } catch (e: any) {
      setError(e?.message || "無法讀取影片");
    }
  }

  async function pickCover() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError("沒有相簿權限");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.9,
    });
    if (!result.canceled && result.assets[0]) {
      setCoverUri(result.assets[0].uri);
      setCoverFileName(result.assets[0].fileName || "cover.jpg");
      setCoverManual(true);
      setError("");
    }
  }

  async function uploadPhoto(uri: string, fileName = "photo.jpg") {
    const filename = /\.[a-z0-9]+$/i.test(fileName)
      ? fileName
      : uri.startsWith("data:")
      ? "cover.jpg"
      : "photo.jpg";
    const form = new FormData();
    if (Platform.OS === "web") {
      const blob = await (await fetch(uri)).blob();
      form.append("file", blob, filename);
    } else {
      form.append("file", new File(uri) as any);
    }
    const res = await http.post<{ path: string }>("/api/uploads", form);
    return res.path;
  }

  async function uploadVideo() {
    if (!videoUri) return null;
    const filename = /\.[a-z0-9]+$/i.test(videoFileName)
      ? videoFileName
      : "video.mp4";
    const form = new FormData();
    if (Platform.OS === "web") {
      const blob = await (await fetch(videoUri)).blob();
      form.append("file", blob, filename);
    } else {
      form.append("file", new File(videoUri) as any);
    }
    const res = await http.post<{ url: string }>("/api/uploads/video", form);
    return res.url;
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
    if (isProduct) {
      setLinkedProducts((prev) =>
        prev.some((row) => row.id === item.id)
          ? prev.filter((row) => row.id !== item.id)
          : [...prev, item]
      );
    } else {
      setLinkedItems((prev) =>
        prev.some((row) => row.id === item.id)
          ? prev.filter((row) => row.id !== item.id)
          : [...prev, item]
      );
    }
  }

  async function publish() {
    if (!canPublish) return;
    setSaving(true);
    setError("");
    try {
      let videoUrl: string | null = null;
      let paths: string[] = [];
      if (videoUri) {
        setUploadStep("上傳影片…");
        videoUrl = await uploadVideo();
        if (coverUri) {
          setUploadStep("上傳封面…");
          paths = [await uploadPhoto(coverUri, coverFileName)];
        }
      } else {
        const ordered = [...media];
        for (let i = 0; i < ordered.length; i += 1) {
          setUploadStep(`上傳照片 ${i + 1}/${ordered.length}`);
          paths.push(await uploadPhoto(ordered[i].uri, ordered[i].fileName));
        }
      }

      const body: Record<string, unknown> = {
        title: title.trim(),
        date: ymd(new Date()),
        notes,
        topics,
        ...detailsToPayload(details),
        media: paths,
        layout_id: videoUri ? "1A" : layoutId,
        video_url: videoUrl,
        visibility,
        makeup_visibility: visibility,
        items: linkedItems.map((item) => ({
          item_id: item.id,
          role: outfitRoleOf(item),
        })),
        product_ids: linkedProducts.map((item) => item.id),
      };
      if (videoUri && paths[0]) body.cover_url = paths[0];

      const outfit = await http.post<{ id: number }>("/api/outfits", body);
      router.replace(`/outfit/${outfit.id}`);
    } catch (e: any) {
      setError(e?.message || "發佈失敗");
    } finally {
      setSaving(false);
      setUploadStep("");
    }
  }

  const selectedIds = [...linkedItems, ...linkedProducts].map(
    (item) => item.id
  );
  const previewMedia = videoUri
    ? coverUri
      ? [coverUri]
      : []
    : media.map((item) => item.uri);
  const previewLayout = resolveLayout(
    videoUri ? "1A" : layoutId,
    Math.max(1, previewMedia.length)
  );

  return (
    <View style={styles.root}>
      <Stack.Screen options={{ headerShown: false }} />

      <View
        style={[
          styles.header,
          {
            paddingTop: isDesktop ? 16 : Math.max(insets.top, 12) + 6,
          },
        ]}
      >
        <View style={styles.headerInner}>
          <Pressable
            style={styles.headerSide}
            onPress={() => router.back()}
            accessibilityLabel="關閉"
          >
            <X size={20} color={colors.text} strokeWidth={2.2} />
          </Pressable>
          <Text style={styles.headerTitle}>新貼文</Text>
          <Pressable
            style={[
              styles.publishBtn,
              !canPublish && styles.publishBtnOff,
              saving && styles.publishBtnBusy,
            ]}
            onPress={() => setPreviewOpen(true)}
            disabled={!canPublish}
          >
            {saving ? (
              <View style={styles.busyRow}>
                <ActivityIndicator size="small" color="#fff" />
                <Text style={styles.publishText} numberOfLines={1}>
                  {uploadStep || "上傳中…"}
                </Text>
              </View>
            ) : (
              <Text style={styles.publishText}>發佈</Text>
            )}
          </Pressable>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          isDesktop && styles.contentDesktop,
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.body, isDesktop && styles.bodyDesktop]}>
          <View style={[styles.col, isDesktop && styles.colLeft]}>
            <View style={styles.sectionHead}>
              <Text style={styles.label}>媒體</Text>
              <Text style={styles.labelMeta}>
                {videoUri
                  ? `1 / 1 · 影片`
                  : `${media.length} / 9 張`}
              </Text>
            </View>

            {videoUri ? (
              <View style={styles.videoBlock}>
                <InlineVideo uri={videoUri} height={isDesktop ? 320 : 220} />
                <View style={styles.videoMetaRow}>
                  <Text style={styles.videoMeta} numberOfLines={1}>
                    {videoFileName}
                    {videoDuration ? ` · ${formatDuration(videoDuration)}` : ""}
                  </Text>
                  <Pressable onPress={clearVideo} accessibilityLabel="移除影片">
                    <Text style={styles.removeText}>移除影片</Text>
                  </Pressable>
                </View>

                <Text style={styles.subLabel}>封面</Text>
                <View style={styles.coverRow}>
                  <View style={styles.coverThumb}>
                    {coverUri ? (
                      <Image
                        source={{ uri: coverUri }}
                        style={styles.coverImage}
                        resizeMode="cover"
                      />
                    ) : (
                      <Text style={styles.coverEmptyText}>無封面</Text>
                    )}
                  </View>
                  <View style={styles.coverActions}>
                    <Pressable
                      style={styles.smallAction}
                      onPress={() => generateRandomCover(videoUri, videoDuration)}
                      disabled={generatingCover}
                    >
                      <Text style={styles.smallActionText}>
                        {generatingCover ? "產生中…" : "隨機封面"}
                      </Text>
                    </Pressable>
                    <Pressable style={styles.smallAction} onPress={pickCover}>
                      <Text style={styles.smallActionText}>自選封面</Text>
                    </Pressable>
                    <Text style={styles.coverHint}>
                      {coverManual ? "使用自訂封面" : "系統從影片擷取"}
                    </Text>
                  </View>
                </View>
              </View>
            ) : (
              <>
                <View
                  style={styles.mediaGrid}
                  onLayout={(event) =>
                    setGridWidth(event.nativeEvent.layout.width)
                  }
                >
                  {media.map((item, index) => (
                    <MediaThumb
                      key={item.id}
                      media={item}
                      index={index}
                      count={media.length}
                      size={cellSize}
                      onRemove={() => removePhoto(index)}
                      onMove={movePhoto}
                      onOpen={() => setViewerIndex(index)}
                    />
                  ))}
                  {media.length < 9 ? (
                    <Pressable
                      style={[
                        styles.addTile,
                        {
                          width: cellSize,
                          height: cellSize,
                        },
                      ]}
                      onPress={pickPhotos}
                      accessibilityLabel="新增照片"
                    >
                      <Plus size={24} color="#8a8780" strokeWidth={2} />
                      <Text style={styles.addTileText}>
                        {media.length === 0 ? "新增照片" : "再加"}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>

                <View style={styles.mediaFooter}>
                  <Text style={styles.hint}>
                    1–9 張 · 拖曳或 ‹ › 調整順序
                  </Text>
                  <View style={styles.mediaActions}>
                    {Platform.OS !== "web" ? (
                      <Pressable
                        style={styles.videoPick}
                        onPress={() => pickVideo(true)}
                      >
                        <Camera size={14} color={colors.sub} strokeWidth={2} />
                        <Text style={styles.videoPickText}>錄影</Text>
                      </Pressable>
                    ) : null}
                    <Pressable
                      style={styles.videoPick}
                      onPress={() => pickVideo(false)}
                    >
                      <Film size={14} color={colors.sub} strokeWidth={2} />
                      <Text style={styles.videoPickText}>選影片</Text>
                    </Pressable>
                  </View>
                </View>
              </>
            )}

            <View style={styles.layoutHead}>
              <Text style={styles.label}>版型</Text>
              <Text style={styles.labelMeta}>
                {videoUri
                  ? "1A · 影片固定"
                  : media.length
                  ? previewLayout.id
                  : "—"}
              </Text>
            </View>
            {videoUri ? (
              <View style={styles.videoLayoutPreview}>
                <PostGrid
                  media={previewMedia}
                  layoutId="1A"
                  rounded={radius.lg}
                />
              </View>
            ) : media.length > 0 ? (
              <>
                <View style={isDesktop ? styles.previewDesktop : undefined}>
                  <PostGrid
                    media={previewMedia}
                    layoutId={layoutId}
                    onPressCell={(index) => setViewerIndex(index)}
                  />
                </View>
                <View style={styles.pickerWrap}>
                  <LayoutPicker
                    count={media.length}
                    value={layoutId}
                    onChange={setLayoutId}
                  />
                </View>
              </>
            ) : (
              <View style={styles.emptyPreview}>
                <ImagePlus size={22} color="#b3b0a8" strokeWidth={1.8} />
                <Text style={styles.emptyPreviewText}>
                  先加照片，這裡會顯示版型預覽
                </Text>
              </View>
            )}
          </View>

          <View style={[styles.col, isDesktop && styles.colRight]}>
            <Text style={styles.label}>主題 *</Text>
            <View style={styles.chips}>
              {TOPICS.map((option) => {
                const active = topics.includes(option.id);
                const blocked = !active && topics.length >= 2;
                return (
                  <Pressable
                    key={option.id}
                    style={[
                      styles.chip,
                      active && styles.chipActive,
                      blocked && styles.chipBlocked,
                    ]}
                    onPress={() => toggleType(option.id)}
                    disabled={blocked}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        active && styles.chipTextActive,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={styles.hint}>選 1–2 個，第 3 個會自動鎖住</Text>

            <Pressable
              style={styles.detailsRow}
              onPress={() => {
                if (topics.length === 0) {
                  setNotice("先選主題");
                  return;
                }
                setNotice("");
                setDetailsOpen(true);
              }}
            >
              <View>
                <Text style={styles.detailsLabel}>加上細節</Text>
                <Text style={styles.detailsSub}>
                  {topics.length
                    ? `${topicSummary} 的選填細節`
                    : "選填，先選主題"}
                </Text>
              </View>
              <Text style={styles.detailsMore}>
                {detailChips.length ? `${detailChips.length} 個 ›` : "選填 ›"}
              </Text>
            </Pressable>

            {detailChips.length > 0 ? (
              <View style={styles.chips}>
                {detailChips.map((chip) => (
                  <Pressable
                    key={`${chip.group}:${chip.value}`}
                    style={[styles.chip, styles.chipActive]}
                    onPress={() =>
                      changeDetails(
                        toggleDetail(details, chip.group, chip.value)
                      )
                    }
                  >
                    <Text style={styles.chipTextActive}>{chip.label}</Text>
                    <X size={11} color="#fff" strokeWidth={2.6} />
                  </Pressable>
                ))}
              </View>
            ) : null}

            {notice ? <Text style={styles.notice}>{notice}</Text> : null}

            <Text style={styles.label}>標題</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="例如：開箱這件秋冬外套"
              placeholderTextColor={colors.faint}
            />

            <Text style={styles.label}>內容</Text>
            <TextInput
              style={[styles.input, styles.notes]}
              value={notes}
              onChangeText={setNotes}
              placeholder="想分享什麼？材質、尺寸、使用心得…"
              placeholderTextColor={colors.faint}
              multiline
            />

            <Text style={styles.label}>連結衣櫥單品或產品</Text>
            <View style={styles.linkRow}>
              {[...linkedItems, ...linkedProducts].map((item) => (
                <View key={item.id} style={styles.linkChip}>
                  <Text style={styles.linkChipText} numberOfLines={1}>
                    {item.name || "未命名"}
                  </Text>
                  <Pressable
                    onPress={() => toggleLink(item)}
                    accessibilityLabel="移除連結"
                  >
                    <X size={11} color={colors.sub} strokeWidth={2.4} />
                  </Pressable>
                </View>
              ))}
              <Pressable style={styles.linkAdd} onPress={openLinker}>
                <Link2 size={14} color={colors.sub} strokeWidth={2} />
                <Text style={styles.linkAddText}>連結</Text>
              </Pressable>
            </View>

            <Pressable
              style={styles.visibilityRow}
              onPress={() => setVisibilityOpen(true)}
            >
              <Text style={styles.visibilityLabel}>誰可以看到</Text>
              <Text style={styles.visibilityValue}>
                {VISIBILITY.find((option) => option.key === visibility)
                  ?.label ?? "公開"}{" "}
                ›
              </Text>
            </Pressable>

            {error ? <Text style={styles.error}>{error}</Text> : null}
            {!hasMedia || topics.length === 0 ? (
              <Text style={styles.needHint}>
                {!hasMedia ? "至少需要 1 張照片" : "至少選 1 個主題"}
                才能發佈
              </Text>
            ) : null}

            {isDesktop ? (
              <Pressable
                style={[
                  styles.bigPublish,
                  (!canPublish || saving) && styles.bigPublishOff,
                ]}
                onPress={() => setPreviewOpen(true)}
                disabled={!canPublish}
              >
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.bigPublishText}>發佈貼文</Text>
                )}
              </Pressable>
            ) : null}
          </View>
        </View>
      </ScrollView>

      <Modal
        visible={previewOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewOpen(false)}
      >
        <View style={styles.previewBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setPreviewOpen(false)}
          />
          <View style={styles.previewCard}>
            <View style={styles.previewHead}>
              <Text style={styles.previewTitle}>預覽貼文</Text>
              <Pressable
                style={styles.previewClose}
                onPress={() => setPreviewOpen(false)}
                accessibilityLabel="關閉預覽"
              >
                <X size={17} color="#8a8780" strokeWidth={2.2} />
              </Pressable>
            </View>

            <ScrollView style={styles.previewScroll}>
              <View style={styles.previewPost}>
                <View style={styles.previewByline}>
                  <View style={styles.previewAvatar}>
                    <Text style={styles.previewAvatarText}>你</Text>
                  </View>
                  <Text style={styles.previewUser}>你的貼文</Text>
                  <Text style={styles.previewVis}>
                    {VISIBILITY.find((item) => item.key === visibility)
                      ?.label ?? "公開"}
                  </Text>
                </View>

                <View style={styles.previewMediaWrap}>
                  <PostGrid
                    media={previewMedia}
                    layoutId={videoUri ? "1A" : layoutId}
                  />
                  {videoUri ? (
                    <View style={styles.previewPlay}>
                      <Text style={styles.previewPlayText}>▶ 影片</Text>
                    </View>
                  ) : null}
                </View>

                <Text style={styles.previewPostTitle}>
                  {title.trim() || "未命名貼文"}
                </Text>
                <View style={styles.previewChips}>
                  {topics.map((key) => (
                    <View key={key} style={styles.previewChip}>
                      <Text style={styles.previewChipText}>
                        {topicLabel(key)}
                      </Text>
                    </View>
                  ))}
                  {detailChips.map((chip) => (
                    <View
                      key={`${chip.group}:${chip.value}`}
                      style={[styles.previewChip, styles.previewChipSoft]}
                    >
                      <Text
                        style={[
                          styles.previewChipText,
                          styles.previewChipTextSoft,
                        ]}
                      >
                        {chip.label}
                      </Text>
                    </View>
                  ))}
                </View>
                {notes.trim() ? (
                  <Text style={styles.previewNotes} numberOfLines={3}>
                    {notes.trim()}
                  </Text>
                ) : null}
              </View>
            </ScrollView>

            <View style={styles.previewActions}>
              <Pressable
                style={styles.previewGhost}
                onPress={() => setPreviewOpen(false)}
              >
                <Text style={styles.previewGhostText}>返回修改</Text>
              </Pressable>
              <Pressable
                style={styles.previewPrimary}
                onPress={() => {
                  setPreviewOpen(false);
                  void publish();
                }}
              >
                <Text style={styles.previewPrimaryText}>確認發佈</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <MediaViewer
        visible={viewerIndex !== null}
        media={previewMedia}
        index={viewerIndex ?? 0}
        onClose={() => setViewerIndex(null)}
      />

      <LinkItemsSheet
        visible={linkOpen}
        items={allItems ?? []}
        selectedIds={selectedIds}
        loading={itemsLoading}
        onToggle={toggleLink}
        onClose={() => setLinkOpen(false)}
      />

      <DetailGroupsSheet
        visible={detailsOpen}
        title="加上細節"
        subtitle={topicSummary}
        groups={detailGroups}
        value={details}
        mode="post"
        recent={recentDetails}
        onClose={() => setDetailsOpen(false)}
        onChange={(next) => changeDetails(next as DetailValues)}
      />

      <Modal
        visible={visibilityOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setVisibilityOpen(false)}
      >
        <View style={styles.visibilityBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setVisibilityOpen(false)}
          />
          <View style={styles.visibilityCard}>
            <Text style={styles.visibilityTitle}>誰可以看到</Text>
            {VISIBILITY.map((option) => {
              const active = visibility === option.key;
              return (
                <Pressable
                  key={option.key}
                  style={[
                    styles.visibilityOption,
                    active && styles.visibilityOptionActive,
                  ]}
                  onPress={() => {
                    setVisibility(option.key);
                    setVisibilityOpen(false);
                  }}
                >
                  <Text
                    style={[
                      styles.visibilityOptionText,
                      active && styles.visibilityOptionTextActive,
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    header: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
      backgroundColor: colors.bg,
    },
    headerInner: {
      width: "100%",
      maxWidth: 1080,
      alignSelf: "center",
      paddingHorizontal: 18,
      paddingBottom: 12,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    headerSide: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: "center",
      justifyContent: "center",
    },
    headerTitle: {
      fontSize: 16,
      fontWeight: "900",
      color: colors.text,
    },
    publishBtn: {
      minWidth: 68,
      height: 34,
      paddingHorizontal: 14,
      borderRadius: radius.full,
      backgroundColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    publishBtnOff: { opacity: 0.35 },
    publishBtnBusy: { minWidth: 110 },
    publishText: { fontSize: 12.5, fontWeight: "800", color: "#fff" },
    busyRow: { flexDirection: "row", alignItems: "center", gap: 6 },
    scroll: { flex: 1 },
    content: { padding: 18, paddingBottom: 60 },
    contentDesktop: {
      width: "100%",
      maxWidth: 1080,
      alignSelf: "center",
      paddingHorizontal: 24,
      paddingTop: 24,
    },
    body: { gap: 20 },
    bodyDesktop: { flexDirection: "row", gap: 40, alignItems: "flex-start" },
    col: { gap: 2 },
    colLeft: { flex: 1.15, minWidth: 0 },
    colRight: {
      flex: 1,
      minWidth: 0,
      paddingLeft: 40,
      borderLeftWidth: StyleSheet.hairlineWidth,
      borderLeftColor: colors.border,
    },
    sectionHead: {
      flexDirection: "row",
      alignItems: "baseline",
      justifyContent: "space-between",
      marginBottom: 8,
    },
    label: {
      fontSize: 12,
      fontWeight: "800",
      color: colors.text,
      marginTop: 16,
      marginBottom: 8,
    },
    labelMeta: { fontSize: 10.5, color: colors.faint },
    detailsRow: {
      marginTop: 18,
      paddingVertical: 13,
      paddingHorizontal: 14,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
    },
    detailsLabel: {
      fontSize: 13,
      fontWeight: "800",
      color: colors.text,
    },
    detailsSub: { fontSize: 10, color: colors.faint, marginTop: 3 },
    detailsMore: {
      fontSize: 11,
      fontWeight: "800",
      color: colors.text,
    },
    notice: { fontSize: 10.5, color: colors.danger, marginTop: 8 },
    visibilityRow: {
      marginTop: 18,
      height: 44,
      paddingHorizontal: 14,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    visibilityLabel: {
      fontSize: 12,
      fontWeight: "800",
      color: colors.text,
    },
    visibilityValue: {
      fontSize: 11.5,
      fontWeight: "700",
      color: colors.text,
    },
    visibilityBackdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.4)",
      alignItems: "center",
      justifyContent: "center",
      padding: 24,
    },
    visibilityCard: {
      width: "100%",
      maxWidth: 320,
      backgroundColor: colors.card,
      borderRadius: radius.xl,
      padding: 14,
      gap: 6,
    },
    visibilityTitle: {
      fontSize: 14,
      fontWeight: "900",
      color: colors.text,
      paddingHorizontal: 6,
      paddingBottom: 6,
    },
    visibilityOption: {
      height: 44,
      borderRadius: radius.md,
      paddingHorizontal: 12,
      alignItems: "flex-start",
      justifyContent: "center",
    },
    visibilityOptionActive: { backgroundColor: colors.primary },
    visibilityOptionText: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.text,
    },
    visibilityOptionTextActive: { color: "#fff", fontWeight: "800" },
    subLabel: {
      fontSize: 11,
      fontWeight: "800",
      color: colors.text,
      marginTop: 10,
      marginBottom: 8,
    },
    mediaGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: GRID_GAP,
    },
    addTile: {
      borderRadius: radius.md,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: colors.faint,
      backgroundColor: colors.card,
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
    },
    addTileText: { fontSize: 10.5, fontWeight: "600", color: colors.sub },
    mediaFooter: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: 10,
      gap: 10,
    },
    hint: { fontSize: 10, color: colors.faint },
    mediaActions: { flexDirection: "row", gap: 6 },
    videoPick: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderRadius: radius.full,
      backgroundColor: colors.chip,
    },
    videoPickText: { fontSize: 11, fontWeight: "700", color: colors.sub },
    videoBlock: { gap: 2 },
    videoMetaRow: {
      marginTop: 8,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
    },
    videoMeta: { flex: 1, fontSize: 10, color: colors.sub },
    removeText: { fontSize: 11, fontWeight: "700", color: colors.danger },
    coverRow: { flexDirection: "row", gap: 12, alignItems: "center" },
    coverThumb: {
      width: 72,
      height: 72,
      borderRadius: radius.sm,
      overflow: "hidden",
      backgroundColor: colors.chip,
      alignItems: "center",
      justifyContent: "center",
    },
    coverImage: { width: "100%", height: "100%" },
    coverEmptyText: { fontSize: 10, color: colors.faint },
    coverActions: { flex: 1, gap: 6 },
    smallAction: {
      alignSelf: "flex-start",
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: radius.full,
      backgroundColor: colors.chip,
    },
    smallActionText: { fontSize: 10.5, fontWeight: "700", color: colors.sub },
    coverHint: { fontSize: 9.5, color: colors.faint },
    layoutHead: {
      flexDirection: "row",
      alignItems: "baseline",
      justifyContent: "space-between",
      marginTop: 22,
      marginBottom: 8,
    },
    previewDesktop: { maxWidth: 420 },
    pickerWrap: { marginTop: 10 },
    videoLayoutPreview: { maxWidth: 260 },
    emptyPreview: {
      height: 120,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    emptyPreviewText: { fontSize: 11, color: colors.faint },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    tagHead: {
      flexDirection: "row",
      alignItems: "baseline",
      justifyContent: "space-between",
    },
    moreTags: { fontSize: 10.5, fontWeight: "700", color: colors.sub },
    subTagRow: { marginTop: 10, gap: 6 },
    subTagLabel: { fontSize: 10, fontWeight: "700", color: colors.faint },
    chipSmall: { height: 28, paddingHorizontal: 11 },
    chip: {
      height: 34,
      paddingHorizontal: 14,
      borderRadius: radius.full,
      backgroundColor: colors.chip,
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
    },
    chipActive: { backgroundColor: colors.primary },
    chipBlocked: { opacity: 0.4 },
    chipText: { fontSize: 12, fontWeight: "600", color: colors.sub },
    chipTextActive: { color: "#fff", fontWeight: "800" },
    input: {
      backgroundColor: colors.card,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 14,
      paddingVertical: 11,
      fontSize: 13,
      color: colors.text,
    },
    notes: { minHeight: 110, textAlignVertical: "top" },
    linkRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    linkChip: {
      maxWidth: 180,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingLeft: 10,
      paddingRight: 8,
      height: 30,
      borderRadius: radius.full,
      backgroundColor: colors.chip,
    },
    linkChipText: { fontSize: 10.5, fontWeight: "600", color: colors.sub },
    linkAdd: {
      height: 30,
      paddingHorizontal: 11,
      borderRadius: radius.full,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: colors.faint,
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
    },
    linkAddText: { fontSize: 10.5, fontWeight: "700", color: colors.sub },
    error: { color: colors.danger, fontSize: 11, marginTop: 12 },
    needHint: { fontSize: 10.5, color: colors.faint, marginTop: 12 },
    bigPublish: {
      marginTop: 22,
      height: 48,
      borderRadius: radius.full,
      backgroundColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
      ...shadow.soft,
    },
    bigPublishOff: { opacity: 0.35 },
    bigPublishText: { fontSize: 13.5, fontWeight: "800", color: "#fff" },
    previewBackdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.45)",
      alignItems: "center",
      justifyContent: "center",
      padding: 18,
    },
    previewCard: {
      width: "100%",
      maxWidth: 430,
      maxHeight: "86%",
      backgroundColor: colors.bg,
      borderRadius: radius.xl,
      padding: 14,
      gap: 10,
    },
    previewHead: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    previewTitle: { fontSize: 15, fontWeight: "900", color: colors.text },
    previewClose: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: colors.chip,
      alignItems: "center",
      justifyContent: "center",
    },
    previewScroll: { flexGrow: 0 },
    previewPost: {
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 10,
      gap: 8,
    },
    previewByline: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
    },
    previewAvatar: {
      width: 26,
      height: 26,
      borderRadius: 13,
      backgroundColor: colors.chip,
      alignItems: "center",
      justifyContent: "center",
    },
    previewAvatarText: {
      fontSize: 10,
      fontWeight: "800",
      color: colors.sub,
    },
    previewUser: {
      flex: 1,
      fontSize: 11.5,
      fontWeight: "800",
      color: colors.text,
    },
    previewVis: { fontSize: 9.5, color: colors.faint },
    previewMediaWrap: { position: "relative" },
    previewPlay: {
      position: "absolute",
      right: 8,
      top: 8,
      backgroundColor: "rgba(0,0,0,0.55)",
      borderRadius: radius.full,
      paddingHorizontal: 9,
      paddingVertical: 4,
    },
    previewPlayText: { fontSize: 9, fontWeight: "700", color: "#fff" },
    previewPostTitle: {
      fontSize: 13,
      fontWeight: "800",
      color: colors.text,
      paddingHorizontal: 2,
    },
    previewChips: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 5,
      paddingHorizontal: 2,
    },
    previewChip: {
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: radius.full,
      backgroundColor: colors.primary,
    },
    previewChipSoft: { backgroundColor: colors.chip },
    previewChipText: { fontSize: 9.5, fontWeight: "700", color: "#fff" },
    previewChipTextSoft: { color: colors.sub },
    previewNotes: {
      fontSize: 10.5,
      lineHeight: 16,
      color: colors.sub,
      paddingHorizontal: 2,
    },
    previewActions: { flexDirection: "row", gap: 8 },
    previewGhost: {
      flex: 1,
      height: 42,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    previewGhostText: { fontSize: 12, fontWeight: "800", color: colors.text },
    previewPrimary: {
      flex: 1,
      height: 42,
      borderRadius: radius.full,
      backgroundColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    previewPrimaryText: { fontSize: 12, fontWeight: "800", color: "#fff" },
  })
);
