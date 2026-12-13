import React, { useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { File } from "expo-file-system";
import { router, Stack } from "expo-router";
import { useAuth } from "../../auth";
import { http } from "../../api";
import { confirmAction } from "../../dialog";
import {
  SettingsButton,
  SettingsInput,
  SettingsNote,
  SettingsSection,
} from "../../components/SettingsUI";
import { fullUrl, type User } from "../../types";
import { radius, themedStyles, useThemeRefresh } from "../../theme";

export default function AccountSettingsScreen() {
  const { user } = useAuth();
  const { colors } = useThemeRefresh();

  if (!user) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }
  return <AccountForm key={user.id} user={user} />;
}

function AccountForm({ user }: { user: User }) {
  useThemeRefresh();
  const { refresh } = useAuth();
  const [displayName, setDisplayName] = useState(user.display_name ?? "");
  const [username, setUsername] = useState(user.username ?? "");
  const [bio, setBio] = useState(user.bio ?? "");
  const [email, setEmail] = useState(user.email ?? "");
  const [phone, setPhone] = useState(user.phone ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [verifyChannel, setVerifyChannel] = useState<
    "email" | "phone" | null
  >(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyError, setVerifyError] = useState("");

  async function saveProfile() {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await http.patch("/api/auth/me", {
        display_name: displayName,
        username,
        bio,
        email,
        phone,
      });
      await refresh();
      setNotice("個人資料已更新");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function changePassword() {
    if (newPassword !== confirmPassword) {
      setError("兩次輸入的新密碼不一致");
      return;
    }
    setPasswordSaving(true);
    setError("");
    setNotice("");
    try {
      await http.post("/api/auth/me/password", {
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setNotice("密碼已更新");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setPasswordSaving(false);
    }
  }

  async function requestVerify(channel: "email" | "phone") {
    setVerifyError("");
    setDevCode(null);
    setVerifyCode("");
    const savedTarget = channel === "email" ? user.email : user.phone;
    const currentTarget = channel === "email" ? email.trim() : phone.trim();
    if (currentTarget !== savedTarget) {
      setError("請先按「儲存個人資料」，再取得驗證碼");
      return;
    }
    if (!currentTarget) {
      setError(channel === "email" ? "請先填寫 Email" : "請先填寫電話號碼");
      return;
    }
    setVerifyLoading(true);
    try {
      const res = await http.post<{
        dev_code?: string | null;
      }>(`/api/auth/me/verify/${channel}/request`);
      setDevCode(res.dev_code ?? null);
      setVerifyChannel(channel);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setVerifyLoading(false);
    }
  }

  async function confirmVerify() {
    if (!verifyChannel) return;
    setVerifyLoading(true);
    setVerifyError("");
    try {
      await http.post(`/api/auth/me/verify/${verifyChannel}/confirm`, {
        code: verifyCode.trim(),
      });
      await refresh();
      setVerifyChannel(null);
      setVerifyCode("");
      setDevCode(null);
      setNotice(
        verifyChannel === "email" ? "Email 已綁定" : "電話號碼已綁定"
      );
    } catch (e: any) {
      setVerifyError(e.message);
    } finally {
      setVerifyLoading(false);
    }
  }

  async function pickAvatar() {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setError("沒有相簿權限");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (result.canceled || !result.assets[0]) return;
      setUploading(true);
      setError("");
      const asset = result.assets[0];
      const uri = asset.uri;
      const form = new FormData();

      // 網頁版的 blob URL 沒有副檔名（blob:http://.../uuid），
      // 直接送會被後端擋掉，所以用 MIME type 補一個。
      const fallbackExt = (mime: string) => {
        if (mime.includes("png")) return ".png";
        if (mime.includes("webp")) return ".webp";
        if (mime.includes("gif")) return ".gif";
        return ".jpg";
      };

      if (Platform.OS === "web") {
        const blob = await (await fetch(uri)).blob();
        const rawName = asset.fileName || uri.split("/").pop() || "";
        const filename = /\.(jpe?g|png|webp|gif)$/i.test(rawName)
          ? rawName
          : `avatar${fallbackExt(blob.type || asset.mimeType || "")}`;
        form.append("file", blob, filename);
      } else {
        const rawName = asset.fileName || uri.split("/").pop() || "";
        const filename = /\.(jpe?g|png|webp|gif)$/i.test(rawName)
          ? rawName
          : `avatar${fallbackExt(asset.mimeType || "")}`;
        form.append("file", new File(uri) as any, filename);
      }
      await http.post("/api/auth/me/avatar", form);
      await refresh();
      setNotice("大頭貼已更新");
    } catch (e: any) {
      setError(e.message || "上傳失敗");
    } finally {
      setUploading(false);
    }
  }

  function removeAvatar() {
    void (async () => {
      const ok = await confirmAction("移除大頭貼", "要改用字母大頭貼嗎？", "移除");
      if (!ok) return;
      try {
        await http.del("/api/auth/me/avatar");
        await refresh();
        setNotice("已移除大頭貼");
      } catch (e: any) {
        setError(e.message);
      }
    })();
  }

  function toggleActive() {
    const next = !(user?.is_active ?? true);
    void (async () => {
      const ok = await confirmAction(
        next ? "重新啟用帳號" : "停用帳號",
        next
          ? "重新啟用後，你的公開檔案會再次顯示。"
          : "停用後公開檔案會隱藏，但資料不會刪除，之後可以重新啟用。",
        next ? "重新啟用" : "停用"
      );
      if (!ok) return;
      try {
        await http.post(
          next ? "/api/users/me/reactivate" : "/api/users/me/deactivate"
        );
        await refresh();
        setNotice(next ? "帳號已重新啟用" : "帳號已停用");
      } catch (e: any) {
        setError(e.message);
      }
    })();
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingBottom: 48 }}
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title: "帳號與安全" }} />

      {user.is_guest ? (
        <View style={styles.guestBox}>
          <Text style={styles.guestTitle}>目前是訪客帳號</Text>
          <Text style={styles.guestText}>
            資料只存在這台裝置。註冊後會保留目前所有資料，也能在其他裝置登入。
            如果你本來就有帳號，直接登入即可（訪客資料不會帶過去）。
          </Text>
          <View style={styles.guestActions}>
            <TouchableOpacity
              style={styles.guestBtn}
              onPress={() => router.push("/register")}
              activeOpacity={0.85}
            >
              <Text style={styles.guestBtnText}>註冊保留資料</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.guestBtnGhost}
              onPress={() => router.push("/login")}
              activeOpacity={0.85}
            >
              <Text style={styles.guestBtnGhostText}>登入現有帳號</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      <View style={styles.avatarSection}>
        <View style={styles.avatarWrap}>
          {user.avatar_url ? (
            <Image
              source={{ uri: fullUrl(user.avatar_url) }}
              style={styles.avatar}
            />
          ) : (
            <View style={[styles.avatar, styles.avatarLetter]}>
              <Text style={styles.avatarText}>
                {(user.display_name || user.username).slice(0, 1).toUpperCase()}
              </Text>
            </View>
          )}
        </View>
        <View style={styles.avatarActions}>
          <TouchableOpacity
            style={styles.avatarBtn}
            onPress={() => void pickAvatar()}
            disabled={uploading}
            activeOpacity={0.8}
          >
            <Text style={styles.avatarBtnText}>
              {uploading ? "上傳中…" : "更換大頭貼"}
            </Text>
          </TouchableOpacity>
          {user.avatar_url ? (
            <TouchableOpacity onPress={removeAvatar} activeOpacity={0.7}>
              <Text style={styles.avatarRemove}>移除</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      <SettingsSection title="個人資料">
        <SettingsInput
          label="顯示名稱"
          value={displayName}
          onChangeText={setDisplayName}
          placeholder="別人看到的名字"
        />
        <SettingsInput
          label="使用者名稱"
          value={username}
          onChangeText={setUsername}
          placeholder="唯一帳號"
          autoCapitalize="none"
        />
        <SettingsInput
          label="個人簡介"
          value={bio}
          onChangeText={setBio}
          placeholder="介紹一下自己"
          multiline
        />
      </SettingsSection>

      <SettingsSection title="聯絡方式">
        <SettingsInput
          label="Email"
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <View style={styles.verifyRow}>
          <Text style={styles.verifyText}>
            {user.email_verified ? "Email 已綁定" : "Email 尚未綁定"}
          </Text>
          <View
            style={[
              styles.verifyBadge,
              user.email_verified && styles.verifyBadgeOn,
            ]}
          >
            <Text
              style={[
                styles.verifyBadgeText,
                user.email_verified && styles.verifyBadgeTextOn,
              ]}
            >
              {user.email_verified ? "已綁定" : "未綁定"}
            </Text>
          </View>
          {!user.email_verified ? (
            <TouchableOpacity
              style={styles.verifyBtn}
              onPress={() => void requestVerify("email")}
              disabled={verifyLoading}
              activeOpacity={0.8}
            >
              <Text style={styles.verifyBtnText}>取得驗證碼</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        <SettingsInput
          label="電話號碼"
          value={phone}
          onChangeText={setPhone}
          placeholder="09xx xxx xxx"
          keyboardType="phone-pad"
        />
        <View style={styles.verifyRow}>
          <Text style={styles.verifyText}>
            {user.phone_verified ? "電話已綁定" : "電話尚未綁定"}
          </Text>
          <View
            style={[
              styles.verifyBadge,
              user.phone_verified && styles.verifyBadgeOn,
            ]}
          >
            <Text
              style={[
                styles.verifyBadgeText,
                user.phone_verified && styles.verifyBadgeTextOn,
              ]}
            >
              {user.phone_verified ? "已綁定" : "未綁定"}
            </Text>
          </View>
          {!user.phone_verified ? (
            <TouchableOpacity
              style={styles.verifyBtn}
              onPress={() => void requestVerify("phone")}
              disabled={verifyLoading}
              activeOpacity={0.8}
            >
              <Text style={styles.verifyBtnText}>取得驗證碼</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </SettingsSection>

      <SettingsButton
        title="儲存個人資料"
        onPress={() => void saveProfile()}
        loading={saving}
      />

      <SettingsSection title="變更密碼">
        <SettingsInput
          label="目前密碼"
          value={currentPassword}
          onChangeText={setCurrentPassword}
          secureTextEntry
        />
        <SettingsInput
          label="新密碼"
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry
        />
        <SettingsInput
          label="再次輸入新密碼"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
        />
      </SettingsSection>

      <SettingsButton
        title="更新密碼"
        onPress={() => void changePassword()}
        loading={passwordSaving}
        disabled={!currentPassword || !newPassword}
      />

      <SettingsSection title="帳號狀態">
        <View style={styles.statusRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.statusTitle}>
              {user.is_active ? "帳號使用中" : "帳號已停用"}
            </Text>
            <Text style={styles.statusSub}>
              {user.is_active
                ? "停用後公開檔案會隱藏，資料仍會保留。"
                : "重新啟用後，公開檔案會再次顯示。"}
            </Text>
          </View>
          <TouchableOpacity
            style={[
              styles.statusBtn,
              !user.is_active && styles.statusBtnOn,
            ]}
            onPress={toggleActive}
            activeOpacity={0.85}
          >
            <Text
              style={[
                styles.statusBtnText,
                !user.is_active && styles.statusBtnTextOn,
              ]}
            >
              {user.is_active ? "停用" : "重新啟用"}
            </Text>
          </TouchableOpacity>
        </View>
      </SettingsSection>

      <SettingsNote>
        永久刪除帳號需要管理員處理，這次先提供停用與重新啟用，避免誤刪穿搭、單品與靈感庫。
      </SettingsNote>

      <Modal
        visible={!!verifyChannel}
        transparent
        animationType="fade"
        onRequestClose={() => setVerifyChannel(null)}
      >
        <Pressable
          style={styles.backdrop}
          onPress={() => setVerifyChannel(null)}
        >
          <Pressable style={styles.dialog} onPress={() => {}}>
            <Text style={styles.dialogTitle}>
              綁定{verifyChannel === "email" ? " Email" : "電話號碼"}
            </Text>
            <Text style={styles.dialogTarget}>
              {verifyChannel === "email" ? email : phone}
            </Text>
            {devCode ? (
              <View style={styles.devCodeBox}>
                <Text style={styles.devCodeLabel}>開發模式驗證碼</Text>
                <Text style={styles.devCodeValue}>{devCode}</Text>
                <Text style={styles.devCodeHint}>
                  正式上線後會改成 Email／簡訊寄送
                </Text>
              </View>
            ) : (
              <Text style={styles.dialogHint}>
                驗證碼已寄出，請查看你的
                {verifyChannel === "email" ? "信箱" : "簡訊"}。
              </Text>
            )}
            <SettingsInput
              label="輸入驗證碼"
              value={verifyCode}
              onChangeText={setVerifyCode}
              placeholder="6 位數驗證碼"
              keyboardType="number-pad"
            />
            {verifyError ? (
              <Text style={styles.dialogError}>{verifyError}</Text>
            ) : null}
            <SettingsButton
              title="確認綁定"
              onPress={() => void confirmVerify()}
              loading={verifyLoading}
              disabled={verifyCode.trim().length < 4}
            />
            <TouchableOpacity
              style={styles.dialogCancel}
              onPress={() => setVerifyChannel(null)}
              activeOpacity={0.7}
            >
              <Text style={styles.dialogCancelText}>取消</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    center: { alignItems: "center", justifyContent: "center" },
    guestBox: {
      marginHorizontal: 16,
      marginTop: 16,
      padding: 14,
      borderRadius: radius.lg,
      backgroundColor: colors.chip,
      gap: 6,
    },
    guestTitle: { fontSize: 13, fontWeight: "800", color: colors.text },
    guestText: { fontSize: 11.5, color: colors.sub, lineHeight: 17 },
    guestActions: { flexDirection: "row", gap: 8, marginTop: 4 },
    guestBtn: {
      paddingVertical: 8,
      paddingHorizontal: 14,
      borderRadius: radius.md,
      backgroundColor: colors.primary,
    },
    guestBtnText: { color: "#fff", fontSize: 12, fontWeight: "700" },
    guestBtnGhost: {
      paddingVertical: 8,
      paddingHorizontal: 14,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
    },
    guestBtnGhostText: { color: colors.text, fontSize: 12, fontWeight: "700" },
    avatarSection: {
      alignItems: "center",
      paddingTop: 20,
      paddingBottom: 6,
    },
    avatarWrap: { marginBottom: 10 },
    avatar: {
      width: 92,
      height: 92,
      borderRadius: 46,
      backgroundColor: colors.chip,
      opacity: 1,
    },
    avatarLetter: {
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.primary,
    },
    avatarText: { fontSize: 38, fontWeight: "800", color: "#fff" },
    avatarActions: { flexDirection: "row", alignItems: "center", gap: 14 },
    avatarBtn: {
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      borderRadius: 999,
      paddingHorizontal: 15,
      paddingVertical: 8,
    },
    avatarBtnText: { fontSize: 12, fontWeight: "700", color: colors.text },
    avatarRemove: { fontSize: 11, color: colors.danger, fontWeight: "600" },
    error: { color: colors.danger, fontSize: 12, marginHorizontal: 20, marginTop: 10 },
    notice: { color: "#3d6b3d", fontSize: 12, marginHorizontal: 20, marginTop: 10 },
    verifyRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingHorizontal: 16,
      paddingBottom: 12,
    },
    verifyText: { flex: 1, fontSize: 10.5, color: colors.sub },
    verifyBadge: {
      backgroundColor: colors.chip,
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    verifyBadgeOn: { backgroundColor: colors.accentSoft },
    verifyBadgeText: { fontSize: 9, fontWeight: "700", color: colors.sub },
    verifyBadgeTextOn: { color: "#6f5a12" },
    verifyBtn: {
      backgroundColor: colors.primary,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    verifyBtnText: { fontSize: 9.5, fontWeight: "700", color: "#fff" },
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
      paddingTop: 20,
      paddingBottom: 18,
    },
    dialogTitle: {
      fontSize: 19,
      fontWeight: "800",
      color: colors.text,
      paddingHorizontal: 18,
    },
    dialogTarget: {
      fontSize: 12,
      color: colors.sub,
      paddingHorizontal: 18,
      marginTop: 4,
    },
    dialogHint: {
      fontSize: 11,
      color: colors.sub,
      lineHeight: 17,
      paddingHorizontal: 18,
      marginTop: 14,
    },
    devCodeBox: {
      marginHorizontal: 18,
      marginTop: 14,
      backgroundColor: colors.accentSoft,
      borderRadius: 14,
      padding: 14,
      alignItems: "center",
    },
    devCodeLabel: { fontSize: 10, fontWeight: "700", color: "#6f5a12" },
    devCodeValue: {
      fontSize: 28,
      fontWeight: "800",
      letterSpacing: 4,
      color: colors.text,
      marginTop: 4,
    },
    devCodeHint: { fontSize: 9, color: "#8a6d12", marginTop: 4 },
    dialogError: {
      color: colors.danger,
      fontSize: 11,
      paddingHorizontal: 18,
      marginTop: 8,
    },
    dialogCancel: { alignItems: "center", paddingVertical: 12 },
    dialogCancelText: { fontSize: 12, fontWeight: "600", color: colors.sub },
    statusRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      padding: 16,
    },
    statusTitle: { fontSize: 14, fontWeight: "700", color: colors.text },
    statusSub: { fontSize: 10.5, color: colors.sub, marginTop: 3, lineHeight: 15 },
    statusBtn: {
      borderWidth: 1,
      borderColor: colors.danger,
      borderRadius: 999,
      paddingHorizontal: 13,
      paddingVertical: 8,
    },
    statusBtnOn: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    statusBtnText: { fontSize: 11, fontWeight: "700", color: colors.danger },
    statusBtnTextOn: { color: "#fff" },
  })
);
