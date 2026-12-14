import { useState } from "react";
import { Redirect, Tabs, router } from "expo-router";
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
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
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {user.is_guest ? (
        <View style={tabStyles.guestBanner}>
          <Text style={tabStyles.guestBannerText}>
            訪客模式：資料約 24 小時後自動清除，不會永久保存
          </Text>
          <TouchableOpacity
            style={tabStyles.guestBannerBtn}
            onPress={() => router.push("/register")}
            activeOpacity={0.85}
          >
            <Text style={tabStyles.guestBannerBtnText}>註冊保留資料</Text>
          </TouchableOpacity>
        </View>
      ) : null}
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
    </View>
  );
}

const tabStyles = themedStyles((colors) => StyleSheet.create({
  guestBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: colors.chip,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  guestBannerText: {
    flex: 1,
    fontSize: 11,
    fontWeight: "700",
    color: colors.text,
  },
  guestBannerBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: colors.primary,
  },
  guestBannerBtnText: { color: "#fff", fontSize: 11, fontWeight: "800" },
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
