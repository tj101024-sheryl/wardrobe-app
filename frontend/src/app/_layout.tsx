import React, { useState } from "react";
import { View } from "react-native";
import { Stack, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { AuthProvider } from "../auth";
import { ClassificationProvider } from "../classification";
import AddSheet from "../components/AddSheet";
import { DesktopSidebar } from "../components/DesktopSidebar";
import { PhoneFrame } from "../components/PhoneFrame";
import { CONTENT_OUTER_MAX_WIDTH, useResponsive } from "../responsive";
import { useNotificationObserver } from "../useNotificationObserver";
import { ThemeProvider, useTheme } from "../theme";

export default function RootLayout() {
  useNotificationObserver();

  return (
    <AuthProvider>
      <ThemeProvider>
        <ClassificationProvider>
          <RootLayoutInner />
        </ClassificationProvider>
      </ThemeProvider>
    </AuthProvider>
  );
}

function RootLayoutInner() {
  const { colors, effectiveMode } = useTheme();
  const { isDesktop } = useResponsive();
  const pathname = usePathname();
  const [addOpen, setAddOpen] = useState(false);
  const authRoute = pathname === "/login" || pathname === "/register";

  const content = (
    <>
      <StatusBar style={effectiveMode === "dark" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: "800", fontSize: 17 },
          headerTitleAlign: "center",
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="register" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="scrape" options={{ title: "貼連結抓圖" }} />
          <Stack.Screen name="upload" options={{ title: "新增項目" }} />
          <Stack.Screen name="post/new" options={{ headerShown: false }} />
          <Stack.Screen name="item/[id]" options={{ title: "項目資訊" }} />
          <Stack.Screen name="user/[id]" options={{ title: "個人檔案" }} />
          <Stack.Screen name="outfit/edit" options={{ title: "記錄今天" }} />
          <Stack.Screen name="outfit/[id]" options={{ title: "這天的紀錄" }} />
          <Stack.Screen name="outfits/calendar" options={{ title: "穿搭日曆" }} />
          <Stack.Screen name="outfits/pending" options={{ title: "待確認穿搭" }} />
          <Stack.Screen name="outfits/weather" options={{ title: "天氣穿搭" }} />
          <Stack.Screen name="size-guide" options={{ title: "尺寸指南" }} />
          <Stack.Screen name="insights" options={{ headerShown: false }} />
          <Stack.Screen
            name="inspiration/[kind]"
            options={{ title: "靈感庫" }}
          />
          <Stack.Screen
            name="makeup/products"
            options={{ title: "我的化妝品" }}
          />
          <Stack.Screen
            name="makeup/brands"
            options={{ title: "品牌偏好" }}
          />
          <Stack.Screen name="explore/color" options={{ title: "顏色牆" }} />
          <Stack.Screen
            name="explore/swipe"
            options={{ title: "隨便滑滑", gestureEnabled: false }}
          />
          <Stack.Screen
            name="settings/notifications"
            options={{ title: "通知設定" }}
          />
          <Stack.Screen name="settings/index" options={{ title: "設定" }} />
          <Stack.Screen
            name="settings/account"
            options={{ title: "帳號與安全" }}
          />
          <Stack.Screen name="settings/social" options={{ title: "社群連結" }} />
          <Stack.Screen name="settings/appearance" options={{ title: "外觀" }} />
          <Stack.Screen name="settings/privacy" options={{ title: "隱私" }} />
          <Stack.Screen name="settings/data" options={{ title: "資料與儲存" }} />
          <Stack.Screen name="settings/body" options={{ title: "我的身形" }} />
          <Stack.Screen name="settings/thermal" options={{ title: "體感溫度" }} />
          <Stack.Screen name="settings/about" options={{ title: "關於" }} />
        </Stack>
    </>
  );

  if (!isDesktop) {
    return <PhoneFrame>{content}</PhoneFrame>;
  }

  return (
    <View style={{ flex: 1, flexDirection: "row", backgroundColor: colors.bg }}>
      {authRoute ? null : <DesktopSidebar onAdd={() => setAddOpen(true)} />}
      <View style={{ flex: 1, alignItems: "center" }}>
        <View
          style={{
            flex: 1,
            width: "100%",
            maxWidth: CONTENT_OUTER_MAX_WIDTH,
            paddingHorizontal: 32,
          }}
        >
          {content}
        </View>
      </View>
      {authRoute ? null : (
        <AddSheet visible={addOpen} onClose={() => setAddOpen(false)} />
      )}
    </View>
  );
}
