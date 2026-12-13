import React, { useState } from "react";
import { Redirect } from "expo-router";
import LoginScreen, { RegisterScreen } from "../screens/AuthScreens";
import { useAuth } from "../auth";

export default function LoginRoute() {
  const { user, loading } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");

  // 訪客也要能進登入頁（切換到自己的正式帳號）。
  if (!loading && user && !user.is_guest) return <Redirect href="/(tabs)" />;

  return mode === "login" ? (
    <LoginScreen onSwitch={() => setMode("register")} />
  ) : (
    <RegisterScreen onSwitch={() => setMode("login")} />
  );
}
