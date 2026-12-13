import { useState } from "react";
import { Redirect, Tabs, router } from "expo-router";
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import {
  LucideIcon,
  Menu,
  Shirt,
  Sparkles,
  Plus,
  Globe,
  User,
} from "lucide-react-native";
import { colors, themedStyles, useThemeRefresh } from "../../theme";
import { useResponsive } from "../../responsive";
import AddSheet from "../../components/AddSheet";
import { useAuth } from "../../auth";

function TabIcon({
  Icon,
  focused,
}: {
  Icon: LucideIcon;
  focused: boolean;
}) {
  return (
    <View style={tabStyles.item}>
      <Icon
        size={23}
        color={focused ? colors.text : colors.faint}
        strokeWidth={focused ? 2.6 : 1.8}
      />
    </View>
  );
}

export default function TabsLayout() {
  useThemeRefresh();
  const { isDesktop } = useResponsive();
  const [addOpen, setAddOpen] = useState(false);
  const { user, loading } = useAuth();

  // 未登入不要把畫面畫出來，避免先顯示再一堆 401。
  if (loading) {
    return (
      <View style={tabStyles.guard}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }
  if (!user) return <Redirect href="/login" />;

  return (
    <>
      <Tabs
      screenOptions={{
        headerShown: false,
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: "800", fontSize: 18 },
        tabBarStyle: isDesktop ? tabStyles.hidden : tabStyles.bar,
        tabBarShowLabel: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "�??",
          tabBarIcon: ({ focused }) => (
            <TabIcon Icon={Shirt} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="outfits"
        options={{
          title: "穿搭",
          headerShown: false,
          tabBarIcon: ({ focused }) => (
            <TabIcon Icon={Sparkles} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="add"
        options={{
          title: "",
          tabBarButton: (props) => {
            const rest = { ...(props as any) };
            delete rest.onPress;
            delete rest.href;
            return (
              <TouchableOpacity
                {...rest}
                accessibilityRole="button"
                accessibilityLabel="?��?"
                style={tabStyles.fabWrap}
                activeOpacity={0.85}
                onPress={() => setAddOpen(true)}
              >
                <View style={tabStyles.fab}>
                  <Plus size={24} color="#fff" strokeWidth={2.6} />
                </View>
              </TouchableOpacity>
            );
          },
        }}
      />
      <Tabs.Screen
        name="feed"
        options={{
          title: "?��?",
          tabBarIcon: ({ focused }) => (
            <TabIcon Icon={Globe} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "?��?",
          headerRight: () => (
            <TouchableOpacity
              onPress={() => router.push("/settings")}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="設�?"
              style={tabStyles.headerMenu}
            >
              <Menu size={24} color={colors.text} strokeWidth={2.2} />
            </TouchableOpacity>
          ),
          tabBarIcon: ({ focused }) => (
            <TabIcon Icon={User} focused={focused} />
          ),
        }}
      />
    </Tabs>
      <AddSheet visible={addOpen} onClose={() => setAddOpen(false)} />
    </>
  );
}

const tabStyles = themedStyles((colors) => StyleSheet.create({
  guard: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.bg,
  },
  hidden: { display: "none" },
  bar: {
    backgroundColor: colors.card,
    borderTopColor: colors.divider,
    borderTopWidth: StyleSheet.hairlineWidth,
    height: Platform.OS === "ios" ? 88 : 68,
    paddingBottom: Platform.OS === "ios" ? 28 : 10,
    paddingTop: 8,
    elevation: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
  },
  item: { alignItems: "center", justifyContent: "center", width: 64, height: 48 },
  headerMenu: { paddingHorizontal: 16, paddingVertical: 4 },
  fabWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  fab: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 6,
  },
}));
