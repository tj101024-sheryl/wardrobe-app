import React from "react";
import { Redirect } from "expo-router";
import { RegisterScreen } from "../screens/AuthScreens";
import { useAuth } from "../auth";

export default function RegisterRoute() {
  const { user, loading } = useAuth();
  // 訪客可以進來把帳號升級，正式帳號才直接回衣櫃。
  if (!loading && user && !user.is_guest) return <Redirect href="/(tabs)" />;
  return <RegisterScreen onSwitch={() => (window.location.href = "/login")} />;
}
