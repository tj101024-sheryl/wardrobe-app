import React from "react";
import {
  Image,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import { fullUrl } from "../types";
import {
  LayoutRatio,
  RATIO_VALUE,
  layoutById,
  parseGrid,
  resolveLayout,
} from "../outfitLayouts";
import { radius, themedStyles, useThemeRefresh } from "../theme";

export function mediaUri(path: string | null | undefined) {
  if (!path) return "";
  if (/^(https?:|data:|blob:|file:|content:)/i.test(path)) return path;
  return fullUrl(path);
}

export function PostGrid({
  media,
  layoutId,
  ratio,
  labels = false,
  placeholder = false,
  gap = 2,
  rounded = radius.lg,
  onPressCell,
  style,
}: {
  media: string[];
  layoutId?: string;
  ratio?: LayoutRatio;
  labels?: boolean;
  placeholder?: boolean;
  gap?: number;
  rounded?: number;
  onPressCell?: (index: number) => void;
  style?: StyleProp<ViewStyle>;
}) {
  useThemeRefresh();
  const layoutCount = layoutById(layoutId)
    ? Number(layoutId?.[0])
    : media.length || 1;
  const count = media.length || layoutCount;
  const layout = resolveLayout(layoutId, count);
  const grid = parseGrid(layout.areas);
  const aspectRatio = RATIO_VALUE[ratio ?? layout.ratio];
  const pad = gap / 2;

  return (
    <View
      style={[
        styles.frame,
        { aspectRatio, borderRadius: rounded },
        style,
      ]}
    >
      {grid.cells.map((cell, index) => {
        const uri = placeholder ? "" : media[index];
        return (
          <Pressable
            key={`${layout.id}-${cell.key}`}
            disabled={!onPressCell}
            onPress={() => onPressCell?.(index)}
            style={[
              styles.cell,
              {
                left: `${(cell.col / grid.cols) * 100}%`,
                top: `${(cell.row / grid.rows) * 100}%`,
                width: `${(cell.colSpan / grid.cols) * 100}%`,
                height: `${(cell.rowSpan / grid.rows) * 100}%`,
                padding: pad,
              },
            ]}
          >
            {uri ? (
              <Image
                source={{ uri: mediaUri(uri) }}
                style={styles.image}
                resizeMode="cover"
              />
            ) : (
              <View style={styles.empty}>
                {labels || placeholder ? (
                  <Text style={styles.emptyLabel}>{cell.key}</Text>
                ) : null}
              </View>
            )}
            {labels ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{cell.key}</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = themedStyles((themeColors) =>
  StyleSheet.create({
    frame: {
      width: "100%",
      backgroundColor: themeColors.chip,
      overflow: "hidden",
    },
    cell: {
      position: "absolute",
    },
    image: {
      width: "100%",
      height: "100%",
      borderRadius: 2,
      backgroundColor: themeColors.chip,
    },
    empty: {
      width: "100%",
      height: "100%",
      borderRadius: 2,
      backgroundColor: themeColors.card,
      borderWidth: 1,
      borderColor: themeColors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    emptyLabel: {
      fontSize: 18,
      fontWeight: "800",
      color: themeColors.faint,
    },
    badge: {
      position: "absolute",
      left: 6,
      top: 6,
      minWidth: 18,
      height: 18,
      paddingHorizontal: 5,
      borderRadius: 9,
      backgroundColor: "rgba(0,0,0,0.55)",
      alignItems: "center",
      justifyContent: "center",
    },
    badgeText: {
      fontSize: 10,
      fontWeight: "800",
      color: "#fff",
    },
  })
);
