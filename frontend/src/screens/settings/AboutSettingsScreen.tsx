import React from "react";
import { Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import Constants from "expo-constants";
import { Stack } from "expo-router";
import {
  SettingsNote,
  SettingsRow,
  SettingsSection,
} from "../../components/SettingsUI";
import { notify } from "../../dialog";
import { themedStyles, useThemeRefresh } from "../../theme";

export default function AboutSettingsScreen() {
  useThemeRefresh();
  const version = Constants.expoConfig?.version ?? "1.0.0";

  function showPolicy(title: string, body: string) {
    notify(title, body);
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 44 }}>
      <Stack.Screen options={{ title: "關於" }} />

      <View style={styles.hero}>
        <View style={styles.logo}>
          <Text style={styles.logoText}>OOTD</Text>
        </View>
        <Text style={styles.title}>OOTD Box</Text>
        <Text style={styles.sub}>把穿搭、妝容與靈感收進同一個盒子</Text>
        <Text style={styles.version}>版本 {version}</Text>
      </View>

      <SettingsSection title="關於 App">
        <SettingsRow
          label="隱私權政策"
          onPress={() =>
            showPolicy(
              "隱私權政策",
              "你的衣櫃、穿搭與靈感庫預設只屬於你。公開內容會依你設定的可見度顯示；私人封面不會放在公開檔案目錄。"
            )
          }
        />
        <SettingsRow
          label="服務條款"
          onPress={() =>
            showPolicy(
              "服務條款",
              "請尊重著作權與其他使用者。收藏外部連結時，內容仍屬於原創作者；OOTD Box 只儲存連結與必要的預覽資訊。"
            )
          }
        />
        <SettingsRow
          label="開源授權"
          onPress={() =>
            showPolicy(
              "開源授權",
              "本 App 使用 Expo、React Native、FastAPI、SQLAlchemy 等開源專案，授權資訊以各專案原始授權為準。"
            )
          }
        />
        <SettingsRow
          label="聯絡我們"
          value="support@ootdbox.app"
          onPress={() => void Linking.openURL("mailto:support@ootdbox.app")}
        />
      </SettingsSection>

      <SettingsSection title="開發資訊">
        <SettingsRow label="API 伺服器" value="本機／開發環境" />
        <SettingsRow label="建置版本" value={version} />
      </SettingsSection>

      <SettingsNote>
        這是課堂專題版本；正式上線前會補上完整隱私權政策、服務條款與資料刪除流程。
      </SettingsNote>
    </ScrollView>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    hero: { alignItems: "center", paddingTop: 26, paddingBottom: 16 },
    logo: {
      width: 78,
      height: 78,
      borderRadius: 22,
      backgroundColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 12,
    },
    logoText: { color: "#fff", fontSize: 20, fontWeight: "800" },
    title: { fontSize: 24, fontWeight: "800", color: colors.text },
    sub: { fontSize: 11, color: colors.sub, marginTop: 5 },
    version: { fontSize: 10, color: colors.faint, marginTop: 8 },
  })
);
