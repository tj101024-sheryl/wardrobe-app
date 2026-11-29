import { useState } from "react";
import { Tabs, router } from "expo-router";
import { Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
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
import AddSheet from "../../components/AddSheet";

function TabIcon({
  Icon,
  label,
  focused,
}: {
  Icon: LucideIcon;
  label: string;
  focused: boolean;
}) {
  return (
    <View style={tabStyles.item}>
      <Icon
        size={22}
        color={focused ? colors.text : colors.faint}
        strokeWidth={focused ? 2.4 : 1.8}
      />
      <Text style={[tabStyles.label, focused && tabStyles.labelActive]}>
        {label}
      </Text>
      <View style={[tabStyles.pill, focused && tabStyles.pillActive]} />
    </View>
  );
}

export default function TabsLayout() {
  useThemeRefresh();
  const [addOpen, setAddOpen] = useState(false);

  return (
    <>
      <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: "800", fontSize: 18 },
        tabBarStyle: tabStyles.bar,
        tabBarShowLabel: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "衣櫃",
          tabBarIcon: ({ focused }) => (
            <TabIcon Icon={Shirt} label="衣櫃" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="outfits"
        options={{
          title: "穿搭",
          headerShown: false,
          tabBarIcon: ({ focused }) => (
            <TabIcon Icon={Sparkles} label="穿搭" focused={focused} />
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
                accessibilityLabel="新增"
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
          title: "動態",
          tabBarIcon: ({ focused }) => (
            <TabIcon Icon={Globe} label="動態" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "我的",
          headerRight: () => (
            <TouchableOpacity
              onPress={() => router.push("/settings")}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="設定"
              style={tabStyles.headerMenu}
            >
              <Menu size={24} color={colors.text} strokeWidth={2.2} />
            </TouchableOpacity>
          ),
          tabBarIcon: ({ focused }) => (
            <TabIcon Icon={User} label="我的" focused={focused} />
          ),
        }}
      />
    </Tabs>
      <AddSheet visible={addOpen} onClose={() => setAddOpen(false)} />
    </>
  );
}

const tabStyles = themedStyles((colors) => StyleSheet.create({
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
  item: { alignItems: "center", justifyContent: "center", width: 64, gap: 2 },
  headerMenu: { paddingHorizontal: 16, paddingVertical: 4 },
  label: { fontSize: 10, color: colors.faint, fontWeight: "600" },
  labelActive: { color: colors.text },
  pill: {
    width: 18,
    height: 3,
    borderRadius: 2,
    marginTop: 2,
    backgroundColor: "transparent",
  },
  pillActive: { backgroundColor: colors.accent },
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
