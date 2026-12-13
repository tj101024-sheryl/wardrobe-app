import React, { useEffect, useRef } from "react";
import { ActivityIndicator, View } from "react-native";
import { Redirect } from "expo-router";
import { useAuth } from "../auth";
import { colors, useThemeRefresh } from "../theme";

const DEMO = process.env.EXPO_PUBLIC_DEMO === "true";

export default function Index() {
  useThemeRefresh();
  const { loading, user, guestLogin } = useAuth();
  const triedDemo = useRef(false);

  useEffect(() => {
    if (!DEMO || loading || user || triedDemo.current) return;
    triedDemo.current = true;
    void guestLogin().catch(() => {
      triedDemo.current = false;
    });
  }, [loading, user, guestLogin]);

  if (loading || (DEMO && !user)) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          backgroundColor: colors.bg,
        }}
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  // 有登入（含自己一組的訪客帳號）才進衣櫃，否則回登入頁。
  return <Redirect href={user ? "/(tabs)" : "/login"} />;
}
