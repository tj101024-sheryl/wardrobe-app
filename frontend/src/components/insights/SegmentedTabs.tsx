import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { radius, themedStyles } from "../../theme";

export type SegmentOption<T extends string = string> = {
  id: T;
  label: string;
};

export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
}) {
  return (
    <View style={styles.wrap} accessibilityLabel={accessibilityLabel}>
      {options.map((option) => {
        const active = option.id === value;
        return (
          <TouchableOpacity
            key={option.id}
            style={[styles.item, active && styles.itemActive]}
            onPress={() => onChange(option.id)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <Text style={[styles.text, active && styles.textActive]}>
              {option.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    wrap: {
      flexDirection: "row",
      backgroundColor: colors.chip,
      borderRadius: radius.full,
      padding: 3,
    },
    item: {
      flex: 1,
      height: 40,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radius.full,
    },
    itemActive: { backgroundColor: colors.primary },
    text: { fontSize: 11, fontWeight: "700", color: colors.sub },
    textActive: { color: "#fff" },
  })
);
