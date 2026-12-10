import React from "react";
import Screen from "../../screens/settings/AppearanceSettingsScreen";
import { SettingsDesktopShell } from "../../components/SettingsDesktopShell";

export default function SettingsRoute() {
  return (
    <SettingsDesktopShell>
      <Screen />
    </SettingsDesktopShell>
  );
}

