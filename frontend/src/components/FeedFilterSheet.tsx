import React from "react";
import { DetailGroupsSheet, PickerValues } from "./DetailGroupsSheet";
import {
  ALL_DETAIL_GROUPS,
  DETAIL_GROUPS,
  PickerGroup,
  groupsForDomain,
  topicLabel,
} from "../taxonomy";

export type FeedDomain =
  | "all"
  | "outfit"
  | "makeup"
  | "skincare"
  | "hair"
  | "accessories"
  | "life";

export type FeedFilterState = {
  details: Record<string, string[]>;
};

export type FeedFormat = "all" | "photo" | "video";
export type FeedSort = "latest" | "popular";

export const EMPTY_FEED_FILTERS: FeedFilterState = { details: {} };

export function filterCount(filters: FeedFilterState): number {
  return Object.values(filters.details).reduce(
    (sum, values) => sum + values.length,
    0
  );
}

export function filterKey(filters: FeedFilterState): string {
  return JSON.stringify(filters);
}

const FORMAT_GROUP: PickerGroup = {
  id: "format",
  label: "類型",
  single: true,
  options: [
    { id: "all", label: "全部" },
    { id: "photo", label: "圖文" },
    { id: "video", label: "影片" },
  ],
};

const SORT_GROUP: PickerGroup = {
  id: "sort",
  label: "排序",
  single: true,
  options: [
    { id: "latest", label: "最新" },
    { id: "popular", label: "最熱" },
  ],
};

export default function FeedFilterSheet({
  visible,
  domain,
  value,
  format,
  sort,
  onFormat,
  onSort,
  onClose,
  onApply,
}: {
  visible: boolean;
  domain: FeedDomain;
  value: FeedFilterState;
  format: FeedFormat;
  sort: FeedSort;
  onFormat: (value: FeedFormat) => void;
  onSort: (value: FeedSort) => void;
  onClose: () => void;
  onApply: (filters: FeedFilterState) => void;
}) {
  const detailIds = groupsForDomain(domain);
  const groups: PickerGroup[] = [
    ...detailIds.map((id) => DETAIL_GROUPS[id]),
    FORMAT_GROUP,
    SORT_GROUP,
  ];
  const values: PickerValues = {
    ...value.details,
    format: [format],
    sort: [sort],
  };

  function apply(next: PickerValues) {
    const details: Record<string, string[]> = {};
    ALL_DETAIL_GROUPS.forEach((id) => {
      if (detailIds.includes(id)) {
        details[id] = next[id] ?? [];
      }
    });
    const nextFormat = (next.format?.[0] ?? "all") as FeedFormat;
    const nextSort = (next.sort?.[0] ?? "latest") as FeedSort;
    if (nextFormat !== format) onFormat(nextFormat);
    if (nextSort !== sort) onSort(nextSort);
    onApply({ details });
    onClose();
  }

  return (
    <DetailGroupsSheet
      visible={visible}
      title="篩選"
      subtitle={`目前領域：${domain === "all" ? "全部" : topicLabel(domain)}`}
      groups={groups}
      value={values}
      mode="filter"
      onClose={onClose}
      onApply={apply}
    />
  );
}
