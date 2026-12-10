import React, { useCallback, useState } from "react";
import {View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  Image,
} from "react-native";
import { useFocusEffect, router } from "expo-router";
import { http } from "../api";
import {
  CATEGORY_LABEL,
  ContentCategory,
  ITEM_TYPE_LABEL,
  Item,
  OCCASIONS,
  SEASONS,
  STYLES,
  WEATHERS,
  categoryIcon,
  hasClothingFields,
  joinEfficacy,
  parseEfficacy,
  usageLabel,
  fullUrl,
} from "../types";
import { CategoryPicker, EfficacyPicker } from "../components/CategoryPickers";
import { BrandPicker, ColorPicker } from "../components/ItemOptionPickers";
import {
  BodyProfile,
  categoryForItem,
  categoryMeta,
  heightRangeForLength,
  itemSuitability,
  loadBodyProfile,
} from "../size";
import { colors, radius, shadow, type , themedStyles, useThemeRefresh} from "../theme";
import { useResponsive } from "../responsive";
import { openedReminder, reminderLabel } from "../cosmetics";
import { ChevronDown, ChevronUp } from "lucide-react-native";

function ChipRow({
  options,
  value,
  onChange,
}: {
  options: readonly string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <View style={styles.chipRow}>
      <TouchableOpacity
        style={[styles.chip, !value && styles.chipActive]}
        onPress={() => onChange("")}
        activeOpacity={0.8}
      >
        <Text style={[styles.chipText, !value && styles.chipTextActive]}>
          不設
        </Text>
      </TouchableOpacity>
      {options.map((o) => (
        <TouchableOpacity
          key={o}
          style={[styles.chip, value === o && styles.chipActive]}
          onPress={() => onChange(value === o ? "" : o)}
          activeOpacity={0.8}
        >
          <Text style={[styles.chipText, value === o && styles.chipTextActive]}>
            {o}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <Text style={styles.label}>{children}</Text>;
}

export default function ItemDetailScreen({ itemId }: { itemId: number }) {
  useThemeRefresh();
  const id = itemId;
  const [item, setItem] = useState<Item | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [color, setColor] = useState("");
  const [colorFamily, setColorFamily] = useState("");
  const [colorHex, setColorHex] = useState("");
  const [season, setSeason] = useState("");
  const [occasion, setOccasion] = useState("");
  const [weather, setWeather] = useState("");
  const [style, setStyle] = useState("");
  const [expiry, setExpiry] = useState("");
  const [openedOn, setOpenedOn] = useState("");
  const [brand, setBrand] = useState("");
  const [shade, setShade] = useState("");
  const [size, setSize] = useState("");
  const [price, setPrice] = useState("");
  const [lengthCm, setLengthCm] = useState("");
  const [bodyProfile, setBodyProfile] = useState<BodyProfile | null>(null);
  const [efficacy, setEfficacy] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showMore, setShowMore] = useState(false);
  const [nowMs] = useState(() => Date.now());
  const { isDesktop } = useResponsive();
  const [loading, setLoading] = useState(true);
  const [isOwner, setIsOwner] = useState(false);
  const [contentCategories, setContentCategories] = useState<ContentCategory[]>(
    []
  );

  const load = useCallback(async () => {
    try {
      const all = await http.get<Item[]>("/api/items");
      let found = all.find((i) => i.id === id);
      const owner = !!found;
      if (!found) {
        found = await http.get<Item>(`/api/items/${id}`);
      }
      if (!found) {
        setError("找不到這件項目");
        return;
      }
      setIsOwner(owner);
      setItem(found);
      setName(found.name);
      setCategory(found.category);
      setColor(found.color);
      setColorFamily(found.color_family || "");
      setColorHex(found.color_hex || "");
      setSeason(found.season);
      setOccasion(found.occasion);
      setWeather(found.weather);
      setStyle(found.style);
      setExpiry(found.expiry);
      setOpenedOn(found.opened_on);
      setBrand(found.brand);
      setShade(found.shade);
      setSize(found.size);
      setPrice(found.price);
      setLengthCm(found.length_cm ? String(found.length_cm) : "");
      setEfficacy(parseEfficacy(found.efficacy));
      try {
        setContentCategories(
          await http.get<ContentCategory[]>("/api/content-categories")
        );
      } catch {
        setContentCategories([]);
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
      void loadBodyProfile()
        .then(setBodyProfile)
        .catch(() => {
          // 尚未設定身形時不影響單品編輯
        });
    }, [load])
  );

  async function save() {
    if (!item) return;
    setSaving(true);
    setError("");
    try {
      await http.patch(`/api/items/${item.id}`, {
        name,
        category,
        color,
        color_family: colorFamily,
        color_hex: colorHex,
        season: hasClothingFields(item.item_type) ? season : "",
        occasion,
        weather: hasClothingFields(item.item_type) ? weather : "",
        style,
        expiry: hasClothingFields(item.item_type) ? "" : expiry,
        opened_on: hasClothingFields(item.item_type) ? "" : openedOn,
        efficacy: joinEfficacy(efficacy),
        brand,
        shade: hasClothingFields(item.item_type) ? "" : shade,
        size,
        price,
        length_cm: lengthCm ? Number(lengthCm) : null,
      });
      Alert.alert("已更新");
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function removeItem() {
    if (!item) return;
    Alert.alert("刪除項目", "確定要刪掉這件嗎？", [
      { text: "取消", style: "cancel" },
      {
        text: "刪除",
        style: "destructive",
        onPress: async () => {
          try {
            await http.del(`/api/items/${item.id}`);
            router.back();
          } catch (e: any) {
            setError(e.message);
          }
        },
      },
    ]);
  }

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: "center" }]}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }

  if (!item) {
    return (
      <View style={[styles.container, { padding: 24 }]}>
        <Text style={{ color: colors.danger }}>{error}</Text>
      </View>
    );
  }

  if (!isOwner) {
    const photo = item.cutout_path || item.image_path;
    return (
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ padding: 18, paddingBottom: 40 }}
      >
        <View style={styles.imgCard}>
          {photo ? (
            <Image
              source={{ uri: fullUrl(photo) }}
              style={styles.publicImage}
              resizeMode="contain"
            />
          ) : (
            <View style={styles.iconBox}>
              <Text style={styles.iconEmoji}>
                {categoryIcon(item.item_type, item.category)}
              </Text>
            </View>
          )}
        </View>
        <View style={styles.formCard}>
          <Text style={styles.publicName}>{item.name || "未命名"}</Text>
          <Text style={styles.publicMeta}>
            {ITEM_TYPE_LABEL[item.item_type] || "單品"} ·{" "}
            {CATEGORY_LABEL[item.category] || item.category}
          </Text>
          {[
            ["品牌", item.brand],
            ["顏色", item.color],
            ["尺寸", item.size],
            ["色號", item.shade],
            ["風格", item.style],
            ["場合", item.occasion],
            ["季節", item.season],
            ["開封日期", item.opened_on],
            ["價格", item.price],
          ]
            .filter(([, value]) => !!value)
            .map(([label, value]) => (
              <View key={label} style={styles.publicRow}>
                <Text style={styles.publicLabel}>{label}</Text>
                <Text style={styles.publicValue}>{value}</Text>
              </View>
            ))}
          {item.wear_count > 0 ? (
            <View style={styles.publicRow}>
              <Text style={styles.publicLabel}>使用次數</Text>
              <Text style={styles.publicValue}>
                {usageLabel(item.item_type)} {item.wear_count} 次
              </Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    );
  }

  const namesFor = (kind: ContentCategory["kind"]) =>
    contentCategories.filter((row) => row.kind === kind).map((row) => row.name);
  const seasonOptions = namesFor("season").length
    ? namesFor("season")
    : SEASONS;
  const occasionOptions = namesFor("occasion").length
    ? namesFor("occasion")
    : OCCASIONS;
  const weatherOptions = namesFor("weather").length
    ? namesFor("weather")
    : WEATHERS;
  const styleOptions = namesFor("style").length ? namesFor("style") : STYLES;

  const sizeCategory = categoryForItem(item.category);
  const lengthLabel = sizeCategory
    ? categoryMeta(sizeCategory).lengthLabel
    : "長度";
  const suitability = itemSuitability(
    lengthCm ? Number(lengthCm) : null,
    sizeCategory,
    bodyProfile
  );
  const genericHeightRange =
    sizeCategory && lengthCm
      ? heightRangeForLength(
          Number(lengthCm),
          sizeCategory,
          bodyProfile?.size_system ?? "unisex",
          bodyProfile?.fit_preference ?? "regular"
        )
      : null;

  const photo = item.cutout_path || item.image_path;
  const reminder = openedReminder(
    { ...item, opened_on: openedOn },
    nowMs
  );
  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        { padding: 18, paddingBottom: 48 },
        isDesktop && styles.contentDesktop,
      ]}
    >
      <View style={[styles.body, isDesktop && styles.bodyDesktop]}>
      <View style={[styles.imgCol, isDesktop && styles.imgColDesktop]}>
      <View style={[styles.imgCard, isDesktop && styles.imgCardDesktop]}>
        {photo ? (
          <Image
            source={{ uri: fullUrl(photo) }}
            style={[
              styles.publicImage,
              isDesktop && styles.publicImageDesktop,
            ]}
            resizeMode="contain"
          />
        ) : (
          <View style={styles.iconBox}>
            <Text style={styles.iconEmoji}>
              {categoryIcon(item.item_type, item.category)}
            </Text>
          </View>
        )}
      </View>
      </View>

      <View style={[styles.formCol, isDesktop && styles.formColDesktop]}>
      <View style={styles.formCard}>
        <Label>名稱</Label>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="名稱"
          placeholderTextColor={colors.faint}
        />

        <Label>種類</Label>
        <View style={styles.readonlyPill}>
          <Text style={styles.readonlyPillText}>
            {ITEM_TYPE_LABEL[item.item_type] || "衣服"}
          </Text>
        </View>

        <Label>分類</Label>
        <CategoryPicker
          itemType={item.item_type}
          value={category}
          onChange={setCategory}
          autoDefault={false}
        />

        <EfficacyPicker
          itemType={item.item_type}
          values={efficacy}
          onChange={setEfficacy}
        />

        <ColorPicker
          value={color}
          family={colorFamily}
          onChange={(label, family, hex) => {
            setColor(label);
            setColorFamily(family);
            setColorHex(hex);
          }}
        />

        {!hasClothingFields(item.item_type) ? (
          <>
            <Label>開封日期（選填）</Label>
            <TextInput
              style={styles.input}
              value={openedOn}
              onChangeText={setOpenedOn}
              placeholder="例如：2026-12-01"
              placeholderTextColor={colors.faint}
              autoCapitalize="none"
            />
            {reminder ? (
              <Text style={styles.hint}>
                依類別建議開封後 {reminder.months} 個月留意：{reminder.due}
                （{reminderLabel(reminder)}）
              </Text>
            ) : null}
            <Label>到期日（選填）</Label>
            <TextInput
              style={styles.input}
              value={expiry}
              onChangeText={setExpiry}
              placeholder="例如：2027-06 或 2027-06-30"
              placeholderTextColor={colors.faint}
              autoCapitalize="none"
            />
          </>
        ) : null}
      </View>

      <View style={styles.formCard}>
        <Label>
          {item.item_type === "clothes" ? "穿著次數" : "使用次數"}
        </Label>
        <View style={styles.wearRow}>
          <Text style={styles.wearCount}>
            {item.wear_count > 0
              ? `${usageLabel(item.item_type)} ${item.wear_count} 次`
              : item.item_type === "clothes"
              ? "還沒穿過"
              : "還沒用過"}
          </Text>
        </View>

        <BrandPicker
          value={brand}
          onChange={setBrand}
          showInput={false}
        />

        {!hasClothingFields(item.item_type) ? (
          <>
            <Label>色號</Label>
            <TextInput
              style={styles.input}
              value={shade}
              onChangeText={setShade}
              placeholder="例如：02 玫瑰棕"
              placeholderTextColor={colors.faint}
            />
          </>
        ) : null}

        <Label>尺寸</Label>
        <TextInput
          style={styles.input}
          value={size}
          onChangeText={setSize}
          placeholder="例如：M / 280mm / 50ml"
          placeholderTextColor={colors.faint}
        />

        {sizeCategory ? (
          <>
            <Label>平量{lengthLabel}（選填）</Label>
            <TextInput
              style={styles.input}
              value={lengthCm}
              onChangeText={setLengthCm}
              placeholder="例如：62"
              placeholderTextColor={colors.faint}
              keyboardType="decimal-pad"
            />
            {suitability ? (
              <View style={styles.fitHint}>
                <Text style={styles.fitHintText}>
                  你的{lengthLabel}偏好 {suitability.preference.min}–
                  {suitability.preference.max}cm（
                  {suitability.preference.source === "manual"
                    ? "我的習慣"
                    : "系統建議"}
                  ）；這件 {Number(lengthCm)}cm →{" "}
                  {suitability.status === "just"
                    ? "剛好"
                    : suitability.status === "short"
                    ? `偏短 ${suitability.diff}cm`
                    : `偏長 ${suitability.diff}cm`}
                </Text>
              </View>
            ) : (
              <Text style={styles.hint}>
                {bodyProfile?.height_cm
                  ? "填寫平量長度，就能比對你的身形。"
                  : genericHeightRange
                  ? `這件${lengthLabel} ${Number(lengthCm)}cm，約適合身高 ${genericHeightRange.min}–${genericHeightRange.max}cm；設定我的身形可看個人適合度。`
                  : "填寫平量長度，就能看大約適合的身高範圍。"}
              </Text>
            )}
            <TouchableOpacity
              onPress={() => router.push("/size-guide")}
              activeOpacity={0.7}
            >
              <Text style={styles.guideLink}>查看尺寸指南 ›</Text>
            </TouchableOpacity>
          </>
        ) : null}

        <Label>價錢</Label>
        <TextInput
          style={styles.input}
          value={price}
          onChangeText={setPrice}
          placeholder="例如：1290"
          placeholderTextColor={colors.faint}
          keyboardType="numeric"
        />
      </View>

      <View style={styles.formCard}>
        <TouchableOpacity
          style={styles.moreHead}
          onPress={() => setShowMore((value) => !value)}
          activeOpacity={0.8}
        >
          <View>
            <Text style={styles.moreTitle}>更多資訊</Text>
            <Text style={styles.moreSub}>季節、場合、天氣、風格</Text>
          </View>
          {showMore ? (
            <ChevronUp size={18} color={colors.sub} />
          ) : (
            <ChevronDown size={18} color={colors.sub} />
          )}
        </TouchableOpacity>
        {showMore ? (
          <View style={styles.moreBody}>
            {hasClothingFields(item.item_type) ? (
              <>
                <Label>季節</Label>
                <ChipRow
                  options={seasonOptions}
                  value={season}
                  onChange={setSeason}
                />
              </>
            ) : null}
            <Label>場合</Label>
            <ChipRow
              options={occasionOptions}
              value={occasion}
              onChange={setOccasion}
            />
            {hasClothingFields(item.item_type) ? (
              <>
                <Label>天氣</Label>
                <ChipRow
                  options={weatherOptions}
                  value={weather}
                  onChange={setWeather}
                />
              </>
            ) : null}
            <Label>風格</Label>
            <ChipRow options={styleOptions} value={style} onChange={setStyle} />
          </View>
        ) : null}
      </View>

      {item.source_url ? (
        <View style={styles.formCard}>
          <Label>來源</Label>
          <Text style={styles.link} numberOfLines={2}>
            {item.source_url}
          </Text>
        </View>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <TouchableOpacity
        style={[styles.save, saving && { opacity: 0.6 }]}
        onPress={save}
        disabled={saving}
        activeOpacity={0.85}
      >
        {saving ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.saveText}>儲存變更</Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity style={styles.delete} onPress={removeItem}>
        <Text style={styles.deleteText}>刪除這件項目</Text>
      </TouchableOpacity>
      </View>
      </View>
    </ScrollView>
  );
}

const styles = themedStyles((colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  contentDesktop: {
    width: "100%",
    maxWidth: 1120,
    alignSelf: "center",
    padding: 32,
    paddingBottom: 60,
  },
  body: {},
  bodyDesktop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 36,
  },
  imgCol: {},
  imgColDesktop: { width: 360, flexShrink: 0 },
  imgCardDesktop: {
    width: "100%",
    maxWidth: "100%",
    alignSelf: "flex-start",
  },
  formCol: {},
  formColDesktop: { flex: 1, minWidth: 0 },
  moreHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  moreTitle: { fontSize: 14, fontWeight: "800", color: colors.text },
  moreSub: { fontSize: 10.5, color: colors.sub, marginTop: 3 },
  moreBody: { marginTop: 14 },
  imgCard: {
    width: "100%",
    maxWidth: 240,
    alignSelf: "center",
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    overflow: "hidden",
    ...shadow.card,
  },
  iconBox: {
    width: "100%",
    aspectRatio: 1,
    backgroundColor: "#f0efec",
    alignItems: "center",
    justifyContent: "center",
  },
  iconEmoji: { fontSize: 64 },
  publicImage: { width: "100%", aspectRatio: 1, backgroundColor: "#f0efec" },
  publicImageDesktop: { aspectRatio: 3 / 4 },
  publicName: {
    fontSize: 20,
    fontWeight: "900",
    color: colors.text,
    marginBottom: 4,
  },
  publicMeta: { fontSize: 11, color: colors.sub, marginBottom: 14 },
  publicRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  publicLabel: { fontSize: 11, color: colors.faint },
  publicValue: {
    flex: 1,
    textAlign: "right",
    fontSize: 12,
    fontWeight: "600",
    color: colors.text,
  },
  formCard: {
    marginTop: 16,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: 18,
    ...shadow.soft,
  },
  label: { ...type.label, color: colors.sub, marginBottom: 8, marginTop: 4 },
  labelFirst: { marginTop: 0 },
  input: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.text,
  },
  readonlyPill: {
    alignSelf: "flex-start",
    backgroundColor: colors.chip,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.full,
  },
  readonlyPillText: { fontSize: 14, color: colors.text, fontWeight: "600" },
  wearRow: { flexDirection: "row", alignItems: "center" },
  wearCount: { fontSize: 15, color: colors.text, fontWeight: "700" },
  fitHint: {
    marginTop: 8,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  fitHintText: { fontSize: 11, lineHeight: 17, color: colors.text },
  hint: { fontSize: 10, color: colors.faint, marginTop: 7 },
  guideLink: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.sub,
    marginTop: 8,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 6,
  },
  chip: {
    backgroundColor: colors.chip,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.full,
  },
  chipActive: { backgroundColor: colors.chipActive },
  chipText: { fontSize: 13, color: colors.sub, fontWeight: "500" },
  chipTextActive: { color: "#fff", fontWeight: "700" },
  link: { color: colors.text, fontSize: 13, textDecorationLine: "underline" },
  error: { color: colors.danger, marginTop: 16, fontSize: 13 },
  save: {
    backgroundColor: colors.primary,
    paddingVertical: 16,
    borderRadius: radius.full,
    alignItems: "center",
    marginTop: 24,
    ...shadow.card,
  },
  saveText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  delete: { alignItems: "center", marginTop: 14, padding: 12 },
  deleteText: { color: colors.danger, fontSize: 14, fontWeight: "600" },
}));
