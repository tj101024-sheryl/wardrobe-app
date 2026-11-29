import React, { useMemo, useState } from "react";
import {
  Image,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  List,
} from "lucide-react-native";
import {
  DayState,
  RecordIndex,
  dayPhoto,
  dayState,
  recordFor,
  weekDatesFrom,
  weekLabel,
} from "../album";
import { WEEKDAY_LABELS, monthGrid, parseYmd, ymd } from "../date";
import { OutfitTab, fullUrl } from "../types";
import { colors, themedStyles } from "../theme";

const FRAME_MAX = 430;
const CARD_MARGIN = 12;
const CARD_PADDING = 8;
const GRID_GAP = 3;
const COLUMNS = 7;
const FILL = { position: "absolute" as const, top: 0, left: 0, right: 0, bottom: 0 };

type CellProps = {
  date: string;
  state: DayState;
  selected: boolean;
  photo: string | null;
  loading: boolean;
  width: number;
  height: number;
  mode: OutfitTab;
  onSelect: (date: string) => void;
  onCreate: (date: string) => void;
};

function DayCell({
  date,
  state,
  selected,
  photo,
  loading,
  width,
  height,
  mode,
  onSelect,
  onCreate,
}: CellProps) {
  const [loadedPhoto, setLoadedPhoto] = useState<string | null>(null);
  const parsed = parseYmd(date);
  const dayNumber = parsed ? parsed.getDate() : "";
  const loaded = !!photo && loadedPhoto === photo;

  const isFuture = state === "future";
  const showSkeleton = loading;
  const disabled = isFuture || showSkeleton;
  const label = `${dayNumber} 日，${
    state === "photo"
      ? "已記錄照片"
      : state === "itemsOnly"
      ? `已記錄${mode === "outfit" ? "單品" : "化妝品"}`
      : state === "future"
      ? "尚未到來"
      : "未記錄"
  }`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      hitSlop={4}
      onPress={() => {
        if (state === "empty") onCreate(date);
        else onSelect(date);
      }}
      style={[
        styles.cell,
        { width, height },
        state === "itemsOnly" && styles.cellItems,
        state === "empty" && styles.cellEmpty,
        state === "future" && styles.cellFuture,
      ]}
    >
      {showSkeleton ? (
        <View style={styles.skeleton} />
      ) : state === "photo" && photo ? (
        <>
          <View style={styles.photoWrap}>
            <Image
              source={{ uri: fullUrl(photo) }}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
              onLoad={() => setLoadedPhoto(photo)}
              onError={() => setLoadedPhoto(photo)}
            />
            {!loaded ? <View style={styles.skeleton} /> : null}
          </View>
        </>
      ) : state === "itemsOnly" ? (
        <View style={styles.cellCenter}>
          <List size={16} color={colors.faint} strokeWidth={2.2} />
        </View>
      ) : state === "empty" ? (
        <View style={styles.cellCenter}>
          <Text style={styles.plus}>＋</Text>
        </View>
      ) : null}

      <View
        style={[
          styles.dateBadge,
          state !== "photo" && styles.dateBadgePlain,
        ]}
      >
        <Text
          style={[
            styles.dateText,
            state !== "photo" && { color: colors.sub },
            isFuture && { color: colors.faint },
          ]}
          numberOfLines={1}
        >
          {dayNumber}
        </Text>
      </View>

      {selected ? (
        <View
          pointerEvents="none"
          style={[styles.selectedRing, { borderColor: colors.text }]}
        />
      ) : null}
    </Pressable>
  );
}

type AlbumCardProps = {
  expanded: boolean;
  mode: OutfitTab;
  monthCursor: Date;
  weekCursor: Date;
  selectedDate: string;
  today: string;
  index: RecordIndex;
  loading: boolean;
  recordedCount: number;
  eligibleCount: number;
  canGoNext: boolean;
  onToggle: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSelect: (date: string) => void;
  onCreate: (date: string) => void;
};

export default function AlbumCard({
  expanded,
  mode,
  monthCursor,
  weekCursor,
  selectedDate,
  today,
  index,
  loading,
  recordedCount,
  eligibleCount,
  canGoNext,
  onToggle,
  onPrev,
  onNext,
  onSelect,
  onCreate,
}: AlbumCardProps) {
  const { width } = useWindowDimensions();
  const frame = Math.min(width, FRAME_MAX);
  const innerWidth = frame - CARD_MARGIN * 2 - CARD_PADDING * 2;
  const cellWidth = (innerWidth - GRID_GAP * (COLUMNS - 1)) / COLUMNS;
  const monthCellHeight = (cellWidth * 5) / 4;
  const weekCellHeight = (cellWidth * 4) / 3;

  const monthCells: (string | null)[] = monthGrid(
    monthCursor.getFullYear(),
    monthCursor.getMonth() + 1
  ).map((day) => (day ? ymd(day) : null));
  const weekCells = weekDatesFrom(weekCursor).map((day) => ymd(day));
  const cells = expanded ? monthCells : weekCells;
  const title = expanded
    ? `${monthCursor.getMonth() + 1} 月`
    : weekLabel(weekCursor);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) =>
          Math.abs(gesture.dx) > 10 || Math.abs(gesture.dy) > 10,
        onMoveShouldSetPanResponderCapture: (_event, gesture) =>
          Math.abs(gesture.dx) > 10 || Math.abs(gesture.dy) > 10,
        onPanResponderRelease: (_event, gesture) => {
          const dx = Math.abs(gesture.dx);
          const dy = Math.abs(gesture.dy);
          if (dx > dy * 1.2 && dx > 40) {
            if (gesture.dx < 0) onNext();
            else onPrev();
            return;
          }
          if (dy > dx * 1.2 && dy > 34) {
            if (gesture.dy < 0 && expanded) onToggle();
            if (gesture.dy > 0 && !expanded) onToggle();
          }
        },
      }),
    [expanded, onNext, onPrev, onToggle]
  );

  const rows = Array.from(
    { length: Math.ceil(cells.length / COLUMNS) },
    (_, row) => cells.slice(row * COLUMNS, row * COLUMNS + COLUMNS)
  );

  return (
    <View style={styles.card} {...pan.panHandlers}>
      <View style={styles.titleRow}>
        <View style={styles.titleLeft}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={expanded ? "上一個月" : "上一週"}
            hitSlop={8}
            onPress={onPrev}
            style={styles.arrowButton}
          >
            <ChevronLeft size={17} color={colors.text} strokeWidth={2.2} />
          </Pressable>
          <Text style={styles.title}>{title}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={expanded ? "下一個月" : "下一週"}
            accessibilityState={{ disabled: !canGoNext }}
            disabled={!canGoNext}
            hitSlop={8}
            onPress={onNext}
            style={[styles.arrowButton, !canGoNext && styles.arrowDisabled]}
          >
            <ChevronRight size={17} color={colors.text} strokeWidth={2.2} />
          </Pressable>
        </View>
        {expanded ? (
          <Text style={styles.titleStat}>
            已記錄 {recordedCount} / {eligibleCount} 天
          </Text>
        ) : null}
      </View>

      {!expanded ? (
        <View style={styles.weekHeader}>
          {WEEKDAY_LABELS.map((label) => (
            <Text
              key={label}
              style={[styles.weekHeaderText, { width: cellWidth }]}
            >
              {label}
            </Text>
          ))}
        </View>
      ) : null}

      <View style={styles.grid}>
        {rows.map((row, rowIndex) => (
          <View key={`row-${rowIndex}`} style={styles.gridRow}>
            {row.map((date, columnIndex) => {
              if (!date) {
                return (
                  <View
                    key={`blank-${rowIndex}-${columnIndex}`}
                    style={{
                      width: cellWidth,
                      height: expanded ? monthCellHeight : weekCellHeight,
                    }}
                  />
                );
              }
              const record = recordFor(index, date, mode);
              const state = dayState(record, date, today, mode);
              return (
                <DayCell
                  key={date}
                  date={date}
                  state={state}
                  selected={date === selectedDate}
                  photo={dayPhoto(record, mode)}
                  loading={loading}
                  width={cellWidth}
                  height={expanded ? monthCellHeight : weekCellHeight}
                  mode={mode}
                  onSelect={onSelect}
                  onCreate={onCreate}
                />
              );
            })}
          </View>
        ))}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={expanded ? "收起成本週" : "展開整個月"}
        onPress={onToggle}
        style={styles.handle}
      >
        {expanded ? (
          <ChevronUp size={15} color={colors.sub} strokeWidth={2.2} />
        ) : (
          <ChevronDown size={15} color={colors.sub} strokeWidth={2.2} />
        )}
        <Text style={styles.handleText}>
          {expanded ? "收起成本週" : "展開整個月"}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = themedStyles((colors) =>
  StyleSheet.create({
    card: {
      marginHorizontal: CARD_MARGIN,
      marginTop: 2,
      backgroundColor: colors.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: CARD_PADDING,
      paddingTop: 8,
      paddingBottom: 2,
    },
    titleRow: {
      minHeight: 28,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      paddingHorizontal: 2,
    },
    titleLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 1,
      flexShrink: 1,
    },
    arrowButton: {
      width: 28,
      height: 28,
      alignItems: "center",
      justifyContent: "center",
    },
    arrowDisabled: { opacity: 0.25 },
    title: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.text,
      letterSpacing: -0.2,
    },
    titleStat: {
      fontSize: 10,
      color: colors.sub,
      fontWeight: "500",
    },
    weekHeader: {
      flexDirection: "row",
      gap: GRID_GAP,
      marginTop: 3,
      marginBottom: 4,
    },
    weekHeaderText: {
      textAlign: "center",
      fontSize: 10,
      color: colors.faint,
      fontWeight: "600",
    },
    grid: {
      gap: GRID_GAP,
    },
    gridRow: {
      flexDirection: "row",
      gap: GRID_GAP,
    },
    cell: {
      borderRadius: 5,
      backgroundColor: colors.card,
      overflow: "visible",
    },
    cellItems: {
      backgroundColor: colors.chip,
      borderWidth: 1,
      borderColor: colors.border,
    },
    cellEmpty: {
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: colors.faint,
      backgroundColor: colors.card,
    },
    cellFuture: {
      borderWidth: 1,
      borderColor: colors.border,
      opacity: 0.45,
    },
    photoWrap: {
      ...FILL,
      borderRadius: 5,
      overflow: "hidden",
      backgroundColor: colors.chip,
    },
    skeleton: {
      ...FILL,
      borderRadius: 5,
      backgroundColor: colors.faint,
      opacity: 0.35,
    },
    cellCenter: {
      ...FILL,
      alignItems: "center",
      justifyContent: "center",
    },
    plus: {
      fontSize: 17,
      lineHeight: 20,
      color: colors.faint,
      fontWeight: "500",
    },
    dateBadge: {
      position: "absolute",
      top: 3,
      left: 3,
      minWidth: 15,
      paddingHorizontal: 3,
      paddingVertical: 1,
      borderRadius: 4,
      backgroundColor: "rgba(255,255,255,0.82)",
    },
    dateBadgePlain: {
      backgroundColor: "transparent",
      paddingHorizontal: 0,
      paddingVertical: 0,
    },
    dateText: {
      fontSize: 11,
      lineHeight: 13,
      fontWeight: "600",
      color: "#222",
    },
    selectedRing: {
      position: "absolute",
      top: -2,
      left: -2,
      right: -2,
      bottom: -2,
      borderWidth: 2,
      borderRadius: 7,
    },
    handle: {
      height: 44,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 3,
    },
    handleText: {
      fontSize: 11,
      color: colors.sub,
      fontWeight: "600",
    },
  })
);
