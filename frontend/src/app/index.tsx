import React from "react";
import { ActivityIndicator, View } from "react-native";
import { Redirect } from "expo-router";
import { useAuth } from "../auth";
import { colors, useThemeRefresh } from "../theme";

export default function Index() {
  useThemeRefresh();
  const { loading, user } = useAuth();

  if (loading) {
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

  // 有登入（或 GUEST_MODE 的 guest）才進衣櫃，否則回登入頁。
  return <Redirect href={user ? "/(tabs)" : "/login"} />;
}
