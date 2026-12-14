import React, { useRef, useState } from "react";
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Stack } from "expo-router";
import { getToken } from "../../api";
import { confirmAction } from "../../dialog";
import {
  SettingsButton,
  SettingsNote,
  SettingsSection,
} from "../../components/SettingsUI";
import { getApiBase } from "../../types";
import { STATIC_DEMO, resetStaticDemo } from "../../staticDemo";
import { useAuth } from "../../auth";
import { themedStyles, useThemeRefresh } from "../../theme";

type ImportCounts = {
  added: {
    items: number;
    outfits: number;
    recipes: number;
    categories: number;
    content_categories: number;
    files: number;
  };
  skipped: {
    items: number;
    outfits: number;
    recipes: number;
    duplicates: number;
    missing_files: number;
    empty_outfits: number;
  };
  backup?: string | null;
};

function summaryText(counts: ImportCounts): string {
  const { added, skipped } = counts;
  const parts = [
    `單品 ${added.items} 件`,
    `穿搭／貼文 ${added.outfits} 筆`,
    `妝容 ${added.recipes} 筆`,
    `分類 ${added.categories + added.content_categories} 筆`,
  ];
  const skippedParts = [
    skipped.duplicates ? `重複 ${skipped.duplicates} 筆` : "",
    skipped.missing_files ? `缺圖 ${skipped.missing_files} 筆` : "",
    skipped.empty_outfits ? `空穿搭 ${skipped.empty_outfits} 筆` : "",
  ].filter(Boolean);
  return `將新增：${parts.join("、")}${
    skippedParts.length ? `；略過（${skippedParts.join("、")}）` : ""
  }`;
}

export default function DataSettingsScreen() {
  useThemeRefresh();
  const { user } = useAuth();
  const isGuest = !!user?.is_guest;
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportCounts | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  async function exportData() {
    setExporting(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${getApiBase()}/api/data/export`, {
        headers: { Authorization: `Bearer ${getToken() ?? ""}` },
      });
      if (!response.ok) throw new Error("匯出失敗，請重新登入再試");
      const blob = await response.blob();
      if (Platform.OS !== "web") {
        setNotice("已下載備份；手機版請用瀏覽器操作匯出");
        return;
      }
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `ootd-box-${new Date()
        .toISOString()
        .slice(0, 10)}.zip`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice("已下載備份（含照片）");
    } catch (e: any) {
      setError(e.message || "匯出失敗");
    } finally {
      setExporting(false);
    }
  }

  function pickImportFile() {
    if (Platform.OS !== "web") {
      setError("匯入目前只支援網頁版");
      return;
    }
    setError("");
    setNotice("");
    setPreview(null);
    setPendingFile(null);
    inputRef.current?.click();
  }

  async function runPreview(file: File) {
    setPendingFile(file);
    setImporting(true);
    setError("");
    setNotice("");
    try {
      setPreview(await uploadImport(file, true));
    } catch (e: any) {
      setPreview(null);
      setError(e.message || "無法讀取備份檔");
    } finally {
      setImporting(false);
    }
  }

  async function uploadImport(file: File, dryRun: boolean): Promise<ImportCounts> {
    const form = new FormData();
    form.append("file", file, file.name);
    form.append("dry_run", dryRun ? "true" : "false");
    const response = await fetch(`${getApiBase()}/api/data/import`, {
      method: "POST",
      headers: { Authorization: `Bearer ${getToken() ?? ""}` },
      body: form,
    });
    if (!response.ok) {
      let detail = "匯入失敗";
      try {
        const data = await response.json();
        if (typeof data.detail === "string") detail = data.detail;
      } catch {
        // 忽略解析失敗
      }
      throw new Error(detail);
    }
    return (await response.json()) as ImportCounts;
  }

  async function confirmImport() {
    if (!pendingFile) return;
    setError("");
    setNotice("");
    try {
      const result = await uploadImport(pendingFile, false);
      const backup = result.backup ? `（已自動備份：${result.backup}）` : "";
      setNotice(`匯入完成${backup}`);
      setPreview(null);
      setPendingFile(null);
    } catch (e: any) {
      setError(e.message || "匯入失敗");
    }
  }

  function clearCache() {
    void (async () => {
      const ok = await confirmAction(
        "清除快取",
        "會清除圖片與列表的離線快取，不會刪除帳號資料。",
        "清除"
      );
      if (!ok) return;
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
    })();
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingBottom: 44 }}
    >
      <Stack.Screen options={{ title: "資料與儲存" }} />

      <View style={styles.hero}>
        <Text style={styles.heroTitle}>你的資料</Text>
        <Text style={styles.heroSub}>
          {STATIC_DEMO
            ? "示範版：所有更動只存在這台裝置的瀏覽器，重新整理會保留，換裝置不會同步。"
            : "匯出會把衣櫃、穿搭、妝容、分類與照片打包成一個 zip 檔。"}
        </Text>
      </View>

      {STATIC_DEMO ? (
        <>
          <SettingsSection title="示範版">
            <View style={styles.body}>
              <Text style={styles.bodyTitle}>重設示範資料</Text>
              <Text style={styles.bodyText}>
                把你改過的內容還原成內建的示範資料。這個動作不會影響任何人。
              </Text>
            </View>
          </SettingsSection>
          <SettingsButton
            title="重設示範資料"
            onPress={() => {
              void (async () => {
                const ok = await confirmAction(
                  "重設示範資料",
                  "會清掉你在示範版做的修改，確定嗎？",
                  "重設"
                );
                if (!ok) return;
                await resetStaticDemo();
                if (typeof window !== "undefined") window.location.reload();
              })();
            }}
            variant="ghost"
          />
        </>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      {STATIC_DEMO || isGuest ? null : (
        <>
      {Platform.OS === "web" ? (
        <input
          ref={inputRef as any}
          type="file"
          accept=".zip,application/zip"
          style={{ display: "none" }}
          onChange={(event: any) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void runPreview(file);
          }}
        />
      ) : null}

      <SettingsSection title="匯出">
        <View style={styles.body}>
          <Text style={styles.bodyTitle}>下載備份檔（zip）</Text>
          <Text style={styles.bodyText}>
            包含你的單品、穿搭、妝容、分類、標籤與對應照片；不含密碼與其他帳號。
          </Text>
        </View>
      </SettingsSection>

      <SettingsButton
        title="匯出備份"
        onPress={() => void exportData()}
        loading={exporting}
      />

      <SettingsSection title="匯入">
        <View style={styles.body}>
          <Text style={styles.bodyTitle}>從備份檔匯入</Text>
          <Text style={styles.bodyText}>
            只新增與更新資料，不會覆蓋帳號，也不會刪除資料。重複的項目會自動略過。
          </Text>
        </View>
      </SettingsSection>

      <SettingsButton
        title="選擇備份檔"
        onPress={pickImportFile}
        loading={importing && !preview}
        variant="ghost"
      />

      {preview ? (
        <View style={styles.previewBox}>
          <Text style={styles.previewTitle}>匯入預覽</Text>
          <Text style={styles.previewText}>{summaryText(preview)}</Text>
          <View style={styles.previewActions}>
            <TouchableOpacity
              style={styles.previewCancel}
              onPress={() => {
                setPreview(null);
                setPendingFile(null);
              }}
              activeOpacity={0.8}
            >
              <Text style={styles.previewCancelText}>取消</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.previewConfirm}
              onPress={() => void confirmImport()}
              activeOpacity={0.85}
            >
              <Text style={styles.previewConfirmText}>開始匯入</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}
        </>
      )}

      <SettingsSection title="本機儲存">
        <View style={styles.body}>
          <Text style={styles.bodyTitle}>離線快取</Text>
          <Text style={styles.bodyText}>
            {STATIC_DEMO
              ? "清除後會重新載入示範資料，你做的修改不會保留。"
              : "清除後下次開啟頁面會重新向伺服器載入。"}
          </Text>
        </View>
      </SettingsSection>

      <SettingsButton
        title="清除本機快取"
        onPress={clearCache}
        variant="ghost"
      />

      <SettingsNote>
        {STATIC_DEMO
          ? "這是純靜態示範版：資料只存在這台裝置的瀏覽器，清除瀏覽資料或用無痕視窗就會回到預設示範資料。"
          : isGuest
            ? "訪客模式不開放匯出與匯入；到「帳號與安全」或上方橫幅註冊帳號即可保留目前的資料。"
            : "匯入前會自動備份資料庫；匯入只新增資料，不會刪除。若你在其他地方刪掉資料，下次匯入舊備份時仍會再次出現，請使用最新的備份檔。"}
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
    error: {
      color: colors.danger,
      fontSize: 12,
      marginHorizontal: 20,
      marginTop: 10,
    },
    notice: {
      color: "#3d6b3d",
      fontSize: 12,
      marginHorizontal: 20,
      marginTop: 10,
    },
    body: { padding: 16 },
    bodyTitle: { fontSize: 14, fontWeight: "700", color: colors.text },
    bodyText: { fontSize: 10.5, color: colors.sub, marginTop: 4, lineHeight: 16 },
    previewBox: {
      marginHorizontal: 16,
      marginTop: 4,
      padding: 14,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      gap: 8,
    },
    previewTitle: { fontSize: 13, fontWeight: "800", color: colors.text },
    previewText: { fontSize: 11, color: colors.sub, lineHeight: 17 },
    previewActions: { flexDirection: "row", gap: 8, marginTop: 4 },
    previewCancel: {
      paddingVertical: 9,
      paddingHorizontal: 16,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
    },
    previewCancelText: { fontSize: 12, fontWeight: "700", color: colors.sub },
    previewConfirm: {
      paddingVertical: 9,
      paddingHorizontal: 16,
      borderRadius: 10,
      backgroundColor: colors.primary,
    },
    previewConfirmText: { fontSize: 12, fontWeight: "700", color: "#fff" },
  })
);
