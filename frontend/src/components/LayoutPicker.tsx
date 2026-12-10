import React, { useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { layoutsForCount } from "../outfitLayouts";
import { useResponsive } from "../responsive";
import { radius, themedStyles, useThemeRefresh } from "../theme";
import { PostGrid } from "./PostGrid";

export function LayoutPicker({
  count,
  value,
  onChange,
}: {
  count: number;
  value: string;
  onChange: (id: string) => void;
}) {
  useThemeRefresh();
  const { isDesktop } = useResponsive();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [offset, setOffset] = useState(0);
  const layouts = layoutsForCount(count);
  const step = isDesktop ? 84 : 74;

  function nudge(direction: -1 | 1) {
    const next = Math.max(0, offset + direction * step * 3);
    scrollRef.current?.scrollTo({ x: next, animated: true });
    setOffset(next);
  }

  if (layouts.length === 0) return null;

  return (
    <View style={styles.wrap}>
      {isDesktop ? (
        <Pressable
          style={styles.arrow}
          onPress={() => nudge(-1)}
          accessibilityLabel="上一組版型"
        >
          <ChevronLeft size={18} color="#8a8780" strokeWidth={2.2} />
        </Pressable>
      ) : null}

      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        onScroll={(event) => setOffset(event.nativeEvent.contentOffset.x)}
        scrollEventThrottle={32}
        style={styles.scroll}
      >
        {layouts.map((layout) => {
          const active = layout.id === value;
          return (
            <Pressable
              key={layout.id}
              style={[styles.card, active && styles.cardActive]}
              onPress={() => onChange(layout.id)}
              accessibilityLabel={`版型 ${layout.id}`}
            >
              <View style={styles.thumb}>
                <PostGrid
                  media={[]}
                  layoutId={layout.id}
                  placeholder
                  labels
                  rounded={8}
                  gap={1}
                />
              </View>
              <Text style={[styles.id, active && styles.idActive]}>
                {layout.id}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {isDesktop ? (
        <Pressable
          style={styles.arrow}
          onPress={() => nudge(1)}
          accessibilityLabel="下一組版型"
        >
          <ChevronRight size={18} color="#8a8780" strokeWidth={2.2} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    wrap: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    scroll: { flex: 1 },
    row: { gap: 8, paddingVertical: 2 },
    arrow: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: colors.chip,
      alignItems: "center",
      justifyContent: "center",
    },
    card: {
      width: 64,
      padding: 6,
      borderRadius: radius.md,
      borderWidth: 1.5,
      borderColor: "transparent",
      backgroundColor: colors.card,
      alignItems: "center",
    },
    cardActive: {
      borderColor: colors.primary,
      backgroundColor: colors.chip,
    },
    thumb: { width: 48, height: 52, justifyContent: "center" },
    id: {
      fontSize: 10,
      fontWeight: "700",
      color: colors.sub,
      marginTop: 5,
    },
    idActive: { color: colors.text, fontWeight: "900" },
  })
);
