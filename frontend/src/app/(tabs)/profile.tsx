import React from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useAuth } from "../../auth";
import UserProfileScreen from "../../screens/UserProfileScreen";
import { themedStyles, useThemeRefresh } from "../../theme";

export default function ProfileScreen() {
  useThemeRefresh();
  const { user, loading } = useAuth();

  if (loading || !user) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  return <UserProfileScreen userId={user.id} />;
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    center: {
      flex: 1,
      backgroundColor: colors.bg,
      alignItems: "center",
      justifyContent: "center",
    },
  })
);
