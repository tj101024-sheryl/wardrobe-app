import React, { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as Location from "expo-location";
import { MapPin, Search, X } from "lucide-react-native";
import { http } from "../api";
import { WeatherCity } from "../types";
import { colors, radius, themedStyles, useThemeRefresh } from "../theme";

export function WeatherCityPicker({
  visible,
  onClose,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  useThemeRefresh();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<WeatherCity[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function search() {
    const value = query.trim();
    if (!value || busy) return;
    setBusy(true);
    setError("");
    try {
      setResults(
        await http.get<WeatherCity[]>(
          `/api/weather/search?q=${encodeURIComponent(value)}`
        )
      );
    } catch (e: any) {
      setError(e?.message || "找不到城市");
    } finally {
      setBusy(false);
    }
  }

  async function save(city: {
    name: string;
    lat: number;
    lon: number;
  }) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await http.patch("/api/preferences", {
        weather_city: city.name,
        weather_lat: city.lat,
        weather_lon: city.lon,
      });
      onSaved();
      onClose();
    } catch (e: any) {
      setError(e?.message || "儲存失敗");
    } finally {
      setBusy(false);
    }
  }

  async function selectCurrentLocation() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setError("沒有定位權限，請改用搜尋城市");
        return;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      await save({
        name: "目前位置",
        lat: position.coords.latitude,
        lon: position.coords.longitude,
      });
    } catch (e: any) {
      setError(e?.message || "取不到目前位置");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.card}>
          <View style={styles.head}>
            <Text style={styles.title}>天氣城市</Text>
            <Pressable
              style={styles.close}
              onPress={onClose}
              accessibilityLabel="關閉"
            >
              <X size={17} color={colors.sub} strokeWidth={2.2} />
            </Pressable>
          </View>
          <Text style={styles.hint}>
            記錄今天會用這個城市的天氣自動帶入，也可以只用目前位置。
          </Text>
          <View style={styles.searchRow}>
            <TextInput
              style={styles.input}
              value={query}
              onChangeText={setQuery}
              placeholder="搜尋城市，例如 台北"
              placeholderTextColor={colors.faint}
              onSubmitEditing={() => void search()}
              returnKeyType="search"
            />
            <Pressable style={styles.searchBtn} onPress={() => void search()}>
              <Search size={15} color="#fff" strokeWidth={2.2} />
            </Pressable>
          </View>
          <Pressable
            style={styles.locationBtn}
            onPress={() => void selectCurrentLocation()}
          >
            <MapPin size={14} color={colors.text} strokeWidth={2} />
            <Text style={styles.locationText}>使用目前位置</Text>
          </Pressable>

          <ScrollView style={styles.results}>
            {results.map((row) => (
              <Pressable
                key={`${row.id ?? row.name}-${row.lat}-${row.lon}`}
                style={styles.resultRow}
                onPress={() =>
                  void save({
                    name: [row.name, row.admin1].filter(Boolean).join(" · "),
                    lat: row.lat,
                    lon: row.lon,
                  })
                }
              >
                <Text style={styles.resultName}>{row.name}</Text>
                <Text style={styles.resultMeta}>
                  {[row.admin1, row.country].filter(Boolean).join(" · ")}
                </Text>
              </Pressable>
            ))}
            {busy ? (
              <ActivityIndicator style={{ marginTop: 18 }} color={colors.sub} />
            ) : null}
          </ScrollView>
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = themedStyles((themeColors) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.45)",
      alignItems: "center",
      justifyContent: "center",
      padding: 18,
    },
    card: {
      width: "100%",
      maxWidth: 480,
      maxHeight: "80%",
      backgroundColor: themeColors.card,
      borderRadius: radius.xl,
      padding: 16,
      gap: 9,
    },
    head: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    title: { fontSize: 16, fontWeight: "900", color: themeColors.text },
    close: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: themeColors.chip,
      alignItems: "center",
      justifyContent: "center",
    },
    hint: { fontSize: 10.5, lineHeight: 15, color: themeColors.sub },
    searchRow: { flexDirection: "row", gap: 6 },
    input: {
      flex: 1,
      height: 40,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: themeColors.border,
      backgroundColor: themeColors.bg,
      paddingHorizontal: 12,
      fontSize: 12,
      color: themeColors.text,
    },
    searchBtn: {
      width: 40,
      height: 40,
      borderRadius: radius.md,
      backgroundColor: themeColors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    locationBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingVertical: 8,
    },
    locationText: { fontSize: 11, fontWeight: "700", color: themeColors.text },
    results: { flexGrow: 0 },
    resultRow: {
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: themeColors.border,
    },
    resultName: { fontSize: 12.5, fontWeight: "700", color: themeColors.text },
    resultMeta: { fontSize: 10, color: themeColors.sub, marginTop: 2 },
    error: { fontSize: 10.5, color: themeColors.danger },
  })
);
