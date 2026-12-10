import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Stack, router } from "expo-router";
import { useAuth } from "../../auth";
import { WeatherCityPicker } from "../../components/WeatherCityPicker";
import { useClassification } from "../../classification";
import {
  SettingsNote,
  SettingsRow,
  SettingsSection,
} from "../../components/SettingsUI";
import { themedStyles, useThemeRefresh } from "../../theme";

export default function SettingsHomeScreen() {
  useThemeRefresh();
  const { user, logout } = useAuth();
  const { preferences, reloadPreferences } = useClassification();
  const [cityOpen, setCityOpen] = useState(false);

  async function handleLogout() {
    await logout();
    router.replace("/login");
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 44 }}>
      <Stack.Screen options={{ title: "設定" }} />

      <View style={styles.hero}>
        <Text style={styles.heroTitle}>帳號設定</Text>
        <Text style={styles.heroSub}>
          {user?.display_name || user?.username || "訪客"}
          {user?.is_active === false ? " · 已停用" : ""}
        </Text>
      </View>

      <SettingsSection title="帳號">
        <SettingsRow
          label="帳號與安全"
          sub="名稱、Email、電話、密碼與停用帳號"
          onPress={() => router.push("/settings/account")}
        />
        <SettingsRow
          label="社群連結"
          sub="Instagram、Facebook、Discord、Apple"
          onPress={() => router.push("/settings/social")}
        />
      </SettingsSection>

      <SettingsSection title="個人化">
        <SettingsRow
          label="我的身形"
          sub="身高、尺寸偏好與版型"
          onPress={() => router.push("/settings/body")}
        />
        <SettingsRow
          label="體感溫度"
          sub="怕冷／怕熱與天氣推薦偏移"
          onPress={() => router.push("/settings/thermal")}
        />
        <SettingsRow
          label="天氣城市"
          sub={
            preferences?.weather_city
              ? preferences.weather_city
              : "沒有定位權限時，手動選一個城市"
          }
          onPress={() => setCityOpen(true)}
        />
        <SettingsRow
          label="外觀"
          sub="深色模式與主題色"
          onPress={() => router.push("/settings/appearance")}
        />
        <SettingsRow
          label="隱私"
          sub="預設可見度、搜尋與追蹤"
          onPress={() => router.push("/settings/privacy")}
        />
      </SettingsSection>

      <SettingsSection title="通知">
        <SettingsRow
          label="通知設定"
          sub="每日提醒、互動通知與安靜時段"
          onPress={() => router.push("/settings/notifications")}
        />
      </SettingsSection>

      <SettingsSection title="其他">
        <SettingsRow
          label="資料與儲存"
          sub="匯出資料、清除快取"
          onPress={() => router.push("/settings/data")}
        />
        <SettingsRow
          label="關於 OOTD Box"
          sub="版本、隱私權政策與服務條款"
          onPress={() => router.push("/settings/about")}
        />
      </SettingsSection>

      <SettingsSection>
        <SettingsRow label="登出" danger onPress={handleLogout} />
      </SettingsSection>

      <SettingsNote>
        停用帳號不會立即刪除資料；你的公開檔案會先隱藏，之後可以在帳號頁重新啟用。
      </SettingsNote>

      <WeatherCityPicker
        visible={cityOpen}
        onClose={() => setCityOpen(false)}
        onSaved={() => {
          void reloadPreferences();
        }}
      />
    </ScrollView>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    hero: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 10 },
    heroTitle: { fontSize: 26, fontWeight: "800", color: colors.text },
    heroSub: { fontSize: 12, color: colors.sub, marginTop: 5 },
  })
);
