import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Stack, useFocusEffect } from "expo-router";
import { http } from "../../api";
import {
  SettingsButton,
  SettingsInput,
  SettingsNote,
  SettingsRow,
  SettingsSection,
} from "../../components/SettingsUI";
import { SocialLink } from "../../types";
import { themedStyles, useThemeRefresh } from "../../theme";

const PROVIDERS: {
  key: SocialLink["provider"];
  label: string;
  emoji: string;
  manual: boolean;
}[] = [
  { key: "instagram", label: "Instagram", emoji: "📷", manual: true },
  { key: "facebook", label: "Facebook", emoji: "📘", manual: true },
  { key: "discord", label: "Discord", emoji: "🎮", manual: true },
  { key: "apple", label: "Apple", emoji: "🍎", manual: false },
];

export default function SocialSettingsScreen() {
  useThemeRefresh();
  const [links, setLinks] = useState<SocialLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editProvider, setEditProvider] = useState<SocialLink["provider"] | null>(
    null
  );
  const [handle, setHandle] = useState("");
  const [url, setUrl] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setError("");
      const rows = await http.get<SocialLink[]>("/api/users/me/social");
      setLinks(rows);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  function openEditor(provider: SocialLink["provider"]) {
    const existing = links.find((row) => row.provider === provider);
    setHandle(existing?.handle ?? "");
    setUrl(existing?.url ?? "");
    setEditProvider(provider);
    setError("");
  }

  async function saveLink() {
    if (!editProvider) return;
    setSaving(true);
    setError("");
    try {
      await http.put(`/api/users/me/social/${editProvider}`, { handle, url });
      setEditProvider(null);
      setNotice("社群連結已更新");
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function removeLink(provider: SocialLink["provider"]) {
    try {
      await http.del(`/api/users/me/social/${provider}`);
      setLinks((prev) => prev.filter((row) => row.provider !== provider));
      setNotice("已解除連結");
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 44 }}>
      <Stack.Screen options={{ title: "社群連結" }} />

      <View style={styles.hero}>
        <Text style={styles.heroTitle}>把其他平台連過來</Text>
        <Text style={styles.heroSub}>
          v1 先儲存帳號或網址；Apple 登入需要 App 憑證，之後再開放。
        </Text>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      {loading ? (
        <ActivityIndicator style={{ marginTop: 32 }} />
      ) : (
        <SettingsSection title="社群平台">
          {PROVIDERS.map((provider) => {
            const link = links.find((row) => row.provider === provider.key);
            return (
              <SettingsRow
                key={provider.key}
                label={`${provider.emoji}  ${provider.label}`}
                sub={
                  provider.manual
                    ? link
                      ? [link.handle, link.url].filter(Boolean).join(" · ")
                      : "尚未連結"
                    : "需要使用 Apple 登入憑證，尚未開放"
                }
                value={link ? "已連結" : provider.manual ? "連結" : "未開放"}
                onPress={
                  provider.manual
                    ? () => openEditor(provider.key)
                    : undefined
                }
              />
            );
          })}
        </SettingsSection>
      )}

      <SettingsNote>
        手動連結不會驗證帳號擁有權；之後接上 OAuth 會改成真正的平台登入。
      </SettingsNote>

      <Modal
        visible={!!editProvider}
        transparent
        animationType="fade"
        onRequestClose={() => setEditProvider(null)}
      >
        <Pressable style={styles.backdrop} onPress={() => setEditProvider(null)}>
          <Pressable style={styles.dialog} onPress={() => {}}>
            <Text style={styles.dialogTitle}>
              {PROVIDERS.find((row) => row.key === editProvider)?.label}
            </Text>
            <SettingsInput
              label="帳號"
              value={handle}
              onChangeText={setHandle}
              placeholder="@username"
              autoCapitalize="none"
            />
            <SettingsInput
              label="網址（選填）"
              value={url}
              onChangeText={setUrl}
              placeholder="https://..."
              autoCapitalize="none"
              keyboardType="url"
            />
            <SettingsButton
              title="儲存連結"
              onPress={() => void saveLink()}
              loading={saving}
            />
            {editProvider &&
            links.some((row) => row.provider === editProvider) ? (
              <TouchableOpacity
                style={styles.removeBtn}
                onPress={() => {
                  void removeLink(editProvider);
                  setEditProvider(null);
                }}
                activeOpacity={0.7}
              >
                <Text style={styles.removeText}>解除連結</Text>
              </TouchableOpacity>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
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
    backdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      alignItems: "center",
      justifyContent: "center",
      padding: 20,
    },
    dialog: {
      width: "100%",
      maxWidth: 440,
      backgroundColor: colors.card,
      borderRadius: 24,
      paddingTop: 18,
      paddingBottom: 20,
    },
    dialogTitle: {
      fontSize: 18,
      fontWeight: "800",
      color: colors.text,
      paddingHorizontal: 20,
      marginBottom: 6,
    },
    removeBtn: { alignItems: "center", paddingVertical: 12 },
    removeText: { fontSize: 12, fontWeight: "700", color: colors.danger },
  })
);
