import React from "react";
import Screen from "../../screens/settings/SettingsHomeScreen";
import { SettingsDesktopShell } from "../../components/SettingsDesktopShell";

export default function SettingsRoute() {
  return (
    <SettingsDesktopShell>
      <Screen />
    </SettingsDesktopShell>
  );
}

