import React, { useState } from "react";
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Stack } from "expo-router";
import { http } from "../../api";
import {
  SettingsButton,
  SettingsNote,
  SettingsSection,
} from "../../components/SettingsUI";
import { themedStyles, useThemeRefresh } from "../../theme";

export default function DataSettingsScreen() {
  useThemeRefresh();
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function exportData() {
    setExporting(true);
    setError("");
    setNotice("");
    try {
      const data = await http.get<Record<string, unknown>>(
        "/api/users/me/export"
      );
      const json = JSON.stringify(data, null, 2);
      if (Platform.OS === "web") {
        const blob = new Blob([json], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = "ootd-box-export.json";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        const file = new File(Paths.cache, "ootd-box-export.json");
        await file.write(json);
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(file.uri, {
            mimeType: "application/json",
            dialogTitle: "匯出 OOTD Box 資料",
          });
        }
      }
      setNotice("已匯出你的資料");
    } catch (e: any) {
      setError(e.message || "匯出失敗");
    } finally {
      setExporting(false);
    }
  }

  function clearCache() {
    Alert.alert("清除快取", "會清除圖片與列表的離線快取，不會刪除帳號資料。", [
      { text: "取消", style: "cancel" },
      {
        text: "清除",
        style: "destructive",
        onPress: async () => {
          try {
            const keys = await AsyncStorage.getAllKeys();
            const cacheKeys = keys.filter((key) =>
              key.startsWith("wardrobe-cache:")
            );
            if (cacheKeys.length) await AsyncStorage.multiRemove(cacheKeys);
            setNotice(`已清除 ${cacheKeys.length} 筆快取`);
          } catch (e: any) {
            setError(e.message || "清除失敗");
          }
        },
      },
    ]);
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 44 }}>
      <Stack.Screen options={{ title: "資料與儲存" }} />

      <View style={styles.hero}>
        <Text style={styles.heroTitle}>你的資料</Text>
        <Text style={styles.heroSub}>
          匯出會包含個人資料、衣櫃、穿搭、靈感庫與偏好設定。
        </Text>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      <SettingsSection title="匯出">
        <View style={styles.body}>
          <Text style={styles.bodyTitle}>下載 JSON 備份</Text>
          <Text style={styles.bodyText}>
            適合備份或轉移到其他工具；照片不會一起打包。
          </Text>
        </View>
      </SettingsSection>

      <SettingsButton
        title="匯出我的資料"
        onPress={() => void exportData()}
        loading={exporting}
      />

      <SettingsSection title="本機儲存">
        <View style={styles.body}>
          <Text style={styles.bodyTitle}>離線快取</Text>
          <Text style={styles.bodyText}>
            清除後下次開啟頁面會重新向伺服器載入。
          </Text>
        </View>
      </SettingsSection>

      <SettingsButton
        title="清除本機快取"
        onPress={clearCache}
        variant="ghost"
      />

      <SettingsNote>
        帳號資料不會因為清除快取而消失；永久刪除帳號需要管理員處理。
      </SettingsNote>
    </ScrollView>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    hero: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 6 },
    heroTitle: { fontSize: 24, fontWeight: "800", color: colors.text },
    heroSub: { fontSize: 11, color: colors.sub, marginTop: 6, lineHeight: 17 },
    error: { color: colors.danger, fontSize: 12, marginHorizontal: 20, marginTop: 10 },
    notice: { color: "#3d6b3d", fontSize: 12, marginHorizontal: 20, marginTop: 10 },
    body: { padding: 16 },
    bodyTitle: { fontSize: 14, fontWeight: "700", color: colors.text },
    bodyText: { fontSize: 10.5, color: colors.sub, marginTop: 4, lineHeight: 16 },
  })
);
