import React, { useRef, useState } from "react";
import {
  FlatList,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronLeft, ChevronRight, X } from "lucide-react-native";
import { mediaUri } from "./PostGrid";
import { useResponsive } from "../responsive";

export function MediaViewer({
  visible,
  media,
  index = 0,
  onClose,
}: {
  visible: boolean;
  media: string[];
  index?: number;
  onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { isDesktop } = useResponsive();
  const [current, setCurrent] = useState(index);
  const [lastKey, setLastKey] = useState(`${visible}-${index}`);
  const currentKey = `${visible}-${index}`;
  if (currentKey !== lastKey) {
    setLastKey(currentKey);
    setCurrent(Math.min(index, Math.max(0, media.length - 1)));
  }
  const listRef = useRef<FlatList<string>>(null);

  function goTo(next: number) {
    if (next < 0 || next >= media.length) return;
    setCurrent(next);
    listRef.current?.scrollToOffset({ offset: next * width, animated: true });
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <FlatList
          ref={listRef}
          key={`${visible}-${index}-${media.length}`}
          data={media}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={Math.min(index, Math.max(0, media.length - 1))}
          getItemLayout={(_, itemIndex) => ({
            length: width,
            offset: width * itemIndex,
            index: itemIndex,
          })}
          onMomentumScrollEnd={(event) => {
            const next = Math.round(event.nativeEvent.contentOffset.x / width);
            setCurrent(Math.max(0, Math.min(media.length - 1, next)));
          }}
          keyExtractor={(item, itemIndex) => `${item}-${itemIndex}`}
          renderItem={({ item }) => (
            <View style={{ width, height }}>
              <Image
                source={{ uri: mediaUri(item) }}
                style={styles.image}
                resizeMode="contain"
              />
            </View>
          )}
        />

        <View style={[styles.topBar, { paddingTop: insets.top + 10 }]}>
          <View style={styles.counter}>
            <Text style={styles.counterText}>
              {media.length ? `${current + 1} / ${media.length}` : "0 / 0"}
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            style={styles.close}
            accessibilityLabel="關閉"
          >
            <X size={20} color="#fff" strokeWidth={2.2} />
          </Pressable>
        </View>

        {isDesktop && media.length > 1 ? (
          <>
            <Pressable
              style={[styles.arrow, styles.arrowLeft]}
              onPress={() => goTo(current - 1)}
              disabled={current === 0}
            >
              <ChevronLeft
                size={26}
                color={current === 0 ? "rgba(255,255,255,0.25)" : "#fff"}
                strokeWidth={2.2}
              />
            </Pressable>
            <Pressable
              style={[styles.arrow, styles.arrowRight]}
              onPress={() => goTo(current + 1)}
              disabled={current === media.length - 1}
            >
              <ChevronRight
                size={26}
                color={
                  current === media.length - 1
                    ? "rgba(255,255,255,0.25)"
                    : "#fff"
                }
                strokeWidth={2.2}
              />
            </Pressable>
          </>
        ) : null}

        <View style={{ height: insets.bottom }} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.96)",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  counter: {
    backgroundColor: "rgba(255,255,255,0.16)",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  counterText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  arrow: {
    position: "absolute",
    top: "50%",
    marginTop: -22,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  arrowLeft: { left: 18 },
  arrowRight: { right: 18 },
});
