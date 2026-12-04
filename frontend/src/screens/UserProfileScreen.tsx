import React, { useCallback, useState } from "react";
import {View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  Image,
  Linking,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { http } from "../api";
import {
  FollowResult,
  Outfit,
  UserProfile,
  fullUrl,
  outfitRecorded,
} from "../types";
import { relativeDate, ymd } from "../date";
import { OutfitPreview } from "../components/OutfitCanvas";
import { useResponsive } from "../responsive";
import { colors, radius, shadow, type , themedStyles, useThemeRefresh} from "../theme";

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statNum} numberOfLines={1}>
        {value}
      </Text>
      <Text style={styles.statLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function OutfitCard({
  outfit,
  width,
  desktop = false,
  onPress,
}: {
  outfit: Outfit;
  width: number;
  desktop?: boolean;
  onPress: () => void;
}) {
  const height = desktop ? (width * 4) / 3 : width;
  return (
    <TouchableOpacity
      style={{ width }}
      onPress={onPress}
      activeOpacity={0.88}
    >
      <View style={[styles.thumbWrap, { height }]}>
        {outfit.photo_url ? (
          <Image
            source={{ uri: fullUrl(outfit.photo_url) }}
            style={{ width: "100%", height: "100%" }}
            resizeMode="cover"
          />
        ) : outfitRecorded(outfit) ? (
          <OutfitPreview outfit={outfit} size={width} />
        ) : (
          <View style={[styles.emptyThumb, { width, height }]}>
            <Text style={{ fontSize: 32 }}>👗</Text>
          </View>
        )}
      </View>
      <Text style={styles.cardTitle} numberOfLines={1}>
        {outfit.title || `${relativeDate(outfit.date)}的穿搭`}
      </Text>
      <Text style={styles.cardMeta} numberOfLines={1}>
        {relativeDate(outfit.date)}
        {outfit.like_count > 0 ? ` · ${outfit.like_count} 個讚` : ""}
      </Text>
    </TouchableOpacity>
  );
}

export default function UserProfileScreen({ userId }: { userId: number }) {
  useThemeRefresh();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const { isDesktop, contentWidth } = useResponsive();
  const columns = isDesktop
    ? Math.max(2, Math.floor((contentWidth + 16) / (200 + 16)))
    : 2;
  const cardW = isDesktop
    ? (contentWidth - 16 * (columns - 1)) / columns
    : (contentWidth - 32 - 12) / 2;

  const load = useCallback(async () => {
    try {
      setError("");
      const data = await http.get<UserProfile>(`/api/users/${userId}`);
      setProfile(data);
    } catch (e: any) {
      setError(e.message || "載入個人檔案失敗");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  async function toggleFollow() {
    if (!profile || profile.is_me || busy) return;
    setBusy(true);
    setError("");
    try {
      const value = profile.is_following
        ? await http.del<FollowResult>(`/api/users/${profile.id}/follow`)
        : await http.post<FollowResult>(`/api/users/${profile.id}/follow`);
      setProfile({
        ...profile,
        is_following: value.following,
        follower_count: value.follower_count,
      });
    } catch (e: any) {
      setError(e.message || "追蹤失敗");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={[styles.container, styles.center]}>
        <Text style={styles.errorText}>{error || "找不到這位使用者"}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={() => void load()}>
          <Text style={styles.retryText}>重試</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        { paddingBottom: 40 },
        isDesktop && { paddingTop: 24 },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void load();
          }}
          tintColor={colors.sub}
        />
      }
    >
      {isDesktop ? (
        <View style={styles.dProfileCard}>
          <View style={styles.dProfileMain}>
            {profile.avatar_url ? (
              <Image
                source={{ uri: fullUrl(profile.avatar_url) }}
                style={styles.dAvatar}
              />
            ) : (
              <View style={styles.dAvatar}>
                <Text style={styles.dAvatarText}>
                  {(profile.display_name || profile.username)
                    .slice(0, 1)
                    .toUpperCase()}
                </Text>
              </View>
            )}
            <View style={styles.dProfileInfo}>
              <Text style={styles.dName}>
                {profile.display_name || profile.username}
              </Text>
              {profile.display_name ? (
                <Text style={styles.handle}>@{profile.username}</Text>
              ) : null}
              <Text style={styles.dBio}>
                {profile.bio || "還沒有介紹自己，先看看他的穿搭吧"}
              </Text>
              {profile.social_links.length ? (
                <View style={styles.socialRow}>
                  {profile.social_links.map((link) => (
                    <TouchableOpacity
                      key={link.provider}
                      style={styles.socialChip}
                      activeOpacity={0.8}
                      onPress={() => {
                        if (link.url) void Linking.openURL(link.url);
                      }}
                    >
                      <Text style={styles.socialChipText}>
                        {link.provider === "instagram"
                          ? "IG"
                          : link.provider === "facebook"
                          ? "FB"
                          : link.provider === "discord"
                          ? "Discord"
                          : "Apple"}
                        {link.handle ? ` · ${link.handle}` : ""}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : null}
              {profile.is_me ? (
                <View style={styles.meChip}>
                  <Text style={styles.meChipText}>這是你的公開檔案</Text>
                </View>
              ) : (
                <TouchableOpacity
                  style={[
                    styles.followBtn,
                    profile.is_following && styles.followBtnOn,
                    busy && { opacity: 0.6 },
                  ]}
                  onPress={() => void toggleFollow()}
                  disabled={busy}
                  activeOpacity={0.85}
                >
                  {busy ? (
                    <ActivityIndicator
                      color={profile.is_following ? colors.text : "#fff"}
                      size="small"
                    />
                  ) : (
                    <Text
                      style={[
                        styles.followText,
                        profile.is_following && styles.followTextOn,
                      ]}
                    >
                      {profile.is_following ? "已追蹤" : "＋ 追蹤"}
                    </Text>
                  )}
                </TouchableOpacity>
              )}
              {error ? <Text style={styles.inlineError}>{error}</Text> : null}
            </View>
          </View>
          <View style={styles.dStats}>
            <Stat value={profile.outfit_count} label="套穿搭" />
            <View style={styles.statDivider} />
            <Stat value={profile.follower_count} label="粉絲" />
            <View style={styles.statDivider} />
            <Stat value={profile.following_count} label="追蹤中" />
          </View>
        </View>
      ) : null}

      <View style={[styles.hero, isDesktop && styles.heroHidden]}>
        {profile.avatar_url ? (
          <Image
            source={{ uri: fullUrl(profile.avatar_url) }}
            style={styles.avatar}
          />
        ) : (
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(profile.display_name || profile.username)
                .slice(0, 1)
                .toUpperCase()}
            </Text>
          </View>
        )}
        <Text style={styles.name}>
          {profile.display_name || profile.username}
        </Text>
        {profile.display_name ? (
          <Text style={styles.handle}>@{profile.username}</Text>
        ) : null}
        <Text style={styles.bio}>
          {profile.bio || "還沒有介紹自己，先看看他的穿搭吧"}
        </Text>
        {profile.social_links.length ? (
          <View style={styles.socialRow}>
            {profile.social_links.map((link) => (
              <TouchableOpacity
                key={link.provider}
                style={styles.socialChip}
                activeOpacity={0.8}
                onPress={() => {
                  if (link.url) void Linking.openURL(link.url);
                }}
              >
                <Text style={styles.socialChipText}>
                  {link.provider === "instagram"
                    ? "IG"
                    : link.provider === "facebook"
                    ? "FB"
                    : link.provider === "discord"
                    ? "Discord"
                    : "Apple"}
                  {link.handle ? ` · ${link.handle}` : ""}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}

        <View style={styles.statsRow}>
          <Stat value={profile.outfit_count} label="套穿搭" />
          <View style={styles.statDivider} />
          <Stat value={profile.follower_count} label="粉絲" />
          <View style={styles.statDivider} />
          <Stat value={profile.following_count} label="追蹤中" />
        </View>

        {profile.is_me ? (
          <View style={styles.meChip}>
            <Text style={styles.meChipText}>這是你的公開檔案</Text>
          </View>
        ) : (
          <TouchableOpacity
            style={[
              styles.followBtn,
              profile.is_following && styles.followBtnOn,
              busy && { opacity: 0.6 },
            ]}
            onPress={() => void toggleFollow()}
            disabled={busy}
            activeOpacity={0.85}
          >
            {busy ? (
              <ActivityIndicator
                color={profile.is_following ? colors.text : "#fff"}
                size="small"
              />
            ) : (
              <Text
                style={[
                  styles.followText,
                  profile.is_following && styles.followTextOn,
                ]}
              >
                {profile.is_following ? "已追蹤" : "＋ 追蹤"}
              </Text>
            )}
          </TouchableOpacity>
        )}

        {error ? <Text style={styles.inlineError}>{error}</Text> : null}
      </View>

      {profile.is_me ? (
        <TouchableOpacity
          style={[styles.insightCard, isDesktop && styles.insightCardDesktop]}
          onPress={() => router.push("/insights")}
          activeOpacity={0.85}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.insightTitle}>我的回顧</Text>
            <Text style={styles.insightSub}>
              年度、季度與季節統計：顏色、品牌、類別與最常穿
            </Text>
          </View>
          <Text style={styles.insightArrow}>›</Text>
        </TouchableOpacity>
      ) : null}

      <View style={[styles.sectionHead, isDesktop && styles.sectionHeadDesktop]}>
        <Text style={styles.sectionTitle}>穿搭</Text>
        <Text style={styles.sectionMeta}>{profile.outfits.length} 套</Text>
      </View>

      {profile.outfits.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>🧺</Text>
          <Text style={styles.emptyTitle}>還沒有公開的穿搭</Text>
          <Text style={styles.emptyText}>
            {profile.is_me
              ? "把穿搭分享為公開，就會出現在這裡"
              : "等對方分享公開穿搭後再回來看看"}
          </Text>
        </View>
      ) : (
        <View style={[styles.grid, isDesktop && styles.gridDesktop]}>
          {profile.outfits.map((outfit) => (
            <OutfitCard
              key={outfit.id}
              outfit={outfit}
              width={cardW}
              desktop={isDesktop}
              onPress={() => router.push(`/outfit/${outfit.id}`)}
            />
          ))}
          {isDesktop && profile.is_me ? (
            <TouchableOpacity
              style={[
                styles.addOutfitTile,
                { width: cardW, height: (cardW * 4) / 3 },
              ]}
              onPress={() =>
                router.push(`/outfit/edit?date=${ymd(new Date())}`)
              }
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="記錄穿搭"
            >
              <Text style={styles.addOutfitPlus}>＋</Text>
              <Text style={styles.addOutfitText}>記錄穿搭</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}

const styles = themedStyles((colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: "center", justifyContent: "center", padding: 24 },
  hero: {
    alignItems: "center",
    paddingTop: 26,
    paddingBottom: 24,
    paddingHorizontal: 20,
    backgroundColor: colors.card,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  heroHidden: { display: "none" },
  dProfileCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 24,
    marginBottom: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 24,
    flexWrap: "wrap",
  },
  dProfileMain: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 20,
  },
  dAvatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.chip,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  dAvatarText: { fontSize: 34, fontWeight: "800", color: colors.text },
  dProfileInfo: { flex: 1, minWidth: 0, alignItems: "flex-start" },
  dName: { fontSize: 26, fontWeight: "900", color: colors.text },
  dBio: {
    fontSize: 12,
    color: colors.sub,
    marginTop: 6,
    lineHeight: 18,
  },
  dStats: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    flexShrink: 0,
    width: 240,
  },
  avatar: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
    opacity: 1,
    ...shadow.raised,
  },
  avatarText: { color: "#fff", fontSize: 32, fontWeight: "800" },
  name: { ...type.title, color: colors.text },
  handle: { fontSize: 11, color: colors.faint, marginTop: 3 },
  socialRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 10,
    justifyContent: "center",
  },
  socialChip: {
    backgroundColor: colors.chip,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  socialChipText: { fontSize: 9.5, color: colors.text, fontWeight: "600" },
  bio: {
    ...type.caption,
    color: colors.sub,
    textAlign: "center",
    marginTop: 6,
    lineHeight: 18,
  },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 20,
    backgroundColor: colors.bg,
    borderRadius: radius.lg,
    paddingVertical: 13,
    width: "100%",
    ...shadow.soft,
  },
  stat: { flex: 1, alignItems: "center" },
  statNum: { fontSize: 19, fontWeight: "800", color: colors.text },
  statLabel: { fontSize: 10, color: colors.sub, marginTop: 2 },
  statDivider: { width: 1, height: 26, backgroundColor: colors.border },
  followBtn: {
    marginTop: 16,
    minWidth: 150,
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    paddingVertical: 11,
    paddingHorizontal: 24,
    alignItems: "center",
  },
  followBtnOn: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  followText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  followTextOn: { color: colors.text },
  meChip: {
    marginTop: 16,
    backgroundColor: colors.chip,
    borderRadius: radius.full,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  meChipText: { fontSize: 11, fontWeight: "600", color: colors.sub },
  insightCard: {
    marginHorizontal: 18,
    marginTop: 12,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    ...shadow.soft,
  },
  insightCardDesktop: { marginHorizontal: 0, marginTop: 0 },
  insightTitle: { fontSize: 14, fontWeight: "800", color: colors.text },
  insightSub: { fontSize: 10, color: colors.sub, marginTop: 3 },
  insightArrow: { fontSize: 22, color: colors.faint },
  inlineError: { color: colors.danger, fontSize: 11, marginTop: 10 },
  sectionHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginTop: 20,
    marginBottom: 10,
  },
  sectionHeadDesktop: { paddingHorizontal: 0 },
  sectionTitle: { ...type.heading, color: colors.text },
  sectionMeta: { ...type.caption, color: colors.faint },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    paddingHorizontal: 16,
  },
  gridDesktop: { paddingHorizontal: 0, gap: 16 },
  addOutfitTile: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.faint,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  addOutfitPlus: { fontSize: 24, color: colors.sub, lineHeight: 26 },
  addOutfitText: { fontSize: 12, fontWeight: "700", color: colors.sub },
  thumbWrap: {
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: "#f0efec",
  },
  emptyThumb: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f0efec",
  },
  cardTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.text,
    marginTop: 6,
  },
  cardMeta: { fontSize: 10, color: colors.sub, marginTop: 2 },
  empty: {
    alignItems: "center",
    paddingVertical: 42,
    paddingHorizontal: 32,
  },
  emptyIcon: { fontSize: 38 },
  emptyTitle: { ...type.heading, color: colors.text, marginTop: 10 },
  emptyText: {
    ...type.caption,
    color: colors.sub,
    textAlign: "center",
    marginTop: 6,
    lineHeight: 18,
  },
  errorText: { color: colors.danger, fontSize: 13, textAlign: "center" },
  retryBtn: {
    marginTop: 14,
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  retryText: { color: "#fff", fontWeight: "700", fontSize: 12 },
}));
