import React from "react";
import Screen from "../../screens/settings/DataSettingsScreen";
import { SettingsDesktopShell } from "../../components/SettingsDesktopShell";

export default function SettingsRoute() {
  return (
    <SettingsDesktopShell>
      <Screen />
    </SettingsDesktopShell>
  );
}

