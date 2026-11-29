import React, { useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Stack } from "expo-router";
import { useAuth } from "../../auth";
import { http } from "../../api";
import {
  SettingsButton,
  SettingsChipRow,
  SettingsNote,
  SettingsSection,
  SettingsSwitchRow,
} from "../../components/SettingsUI";
import { themedStyles, useThemeRefresh } from "../../theme";
import type { User } from "../../types";

const VISIBILITIES = [
  { key: "public", label: "公開" },
  { key: "followers", label: "追蹤者" },
  { key: "private", label: "私人" },
];

export default function PrivacySettingsScreen() {
  useThemeRefresh();
  const { user } = useAuth();
  if (!user) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator />
      </View>
    );
  }
  return <PrivacyForm key={user.id} user={user} />;
}

function PrivacyForm({ user }: { user: User }) {
  useThemeRefresh();
  const { refresh } = useAuth();
  const [outfitVisibility, setOutfitVisibility] = useState(
    user.default_outfit_visibility || "public"
  );
  const [makeupVisibility, setMakeupVisibility] = useState(
    user.default_makeup_visibility || "public"
  );
  const [allowSearch, setAllowSearch] = useState(user.allow_search ?? true);
  const [allowFollow, setAllowFollow] = useState(user.allow_follow ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function save() {
    setSaving(true);
    setError("");
    try {
      await http.patch("/api/auth/me", {
        default_outfit_visibility: outfitVisibility,
        default_makeup_visibility: makeupVisibility,
        allow_search: allowSearch,
        allow_follow: allowFollow,
      });
      await refresh();
      setNotice("隱私設定已更新");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 44 }}>
      <Stack.Screen options={{ title: "隱私" }} />

      <View style={styles.hero}>
        <Text style={styles.heroTitle}>誰可以看到你</Text>
        <Text style={styles.heroSub}>
          這裡設定的是「新穿搭」的預設值；既有貼文不會被批次修改。
        </Text>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      <SettingsSection title="預設穿搭可見度">
        <SettingsChipRow
          options={VISIBILITIES}
          value={outfitVisibility}
          onChange={setOutfitVisibility}
        />
      </SettingsSection>

      <SettingsSection title="預設妝容可見度">
        <SettingsChipRow
          options={VISIBILITIES}
          value={makeupVisibility}
          onChange={setMakeupVisibility}
        />
      </SettingsSection>

      <SettingsSection title="互動">
        <SettingsSwitchRow
          label="允許其他人搜尋到我"
          sub="關閉後不會出現在搜尋結果"
          value={allowSearch}
          onValueChange={setAllowSearch}
        />
        <SettingsSwitchRow
          label="允許其他人追蹤我"
          sub="關閉後新追蹤會被拒絕"
          value={allowFollow}
          onValueChange={setAllowFollow}
        />
      </SettingsSection>

      <SettingsButton
        title="儲存隱私設定"
        onPress={() => void save()}
        loading={saving}
      />

      <SettingsNote>
        公開檔案若停用帳號，會對其他人隱藏；你自己仍可登入並重新啟用。
      </SettingsNote>
    </ScrollView>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    center: { alignItems: "center", justifyContent: "center" },
    hero: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 6 },
    heroTitle: { fontSize: 24, fontWeight: "800", color: colors.text },
    heroSub: { fontSize: 11, color: colors.sub, marginTop: 6, lineHeight: 17 },
    error: { color: colors.danger, fontSize: 12, marginHorizontal: 20, marginTop: 10 },
    notice: { color: "#3d6b3d", fontSize: 12, marginHorizontal: 20, marginTop: 10 },
  })
);
