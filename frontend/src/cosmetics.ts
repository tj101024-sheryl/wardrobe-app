import { Item } from "./types";

/** 開封後建議留意天數（月）。之後要調整只需改這裡。 */
export const OPENED_REMINDER_MONTHS: Record<string, number> = {
  // 底妝
  foundation: 12,
  cushion: 12,
  concealer: 12,
  powder: 24,
  // 眼妝
  eyeshadow: 12,
  eyeliner: 6,
  mascara: 6,
  brow: 12,
  // 唇妝
  lipstick: 18,
  "lip-glaze": 18,
  "lip-gloss": 12,
  // 頰彩與修容
  blush: 18,
  contour: 18,
  highlighter: 18,
  // 美甲與工具
  "nail-polish": 24,
  "nail-gel": 24,
  "nail-remover": 36,
  brush: 24,
  puff: 6,
  "lash-curler": 60,
  // 香氛
  perfume: 36,
  "perfume-balm": 24,
  // 保養
  "makeup-remover": 12,
  "face-wash": 12,
  scrub: 12,
  toner: 12,
  lotion: 12,
  cream: 12,
  serum: 6,
  eyecream: 6,
  ampoule: 6,
  "sheet-mask": 24,
  "clay-mask": 12,
  "sleeping-mask": 12,
  "face-sunscreen": 12,
  "body-sunscreen": 12,
  "body-wash": 12,
  "body-lotion": 12,
  "hand-cream": 12,
  shampoo: 12,
  "hair-treatment": 12,
};

export const DEFAULT_REMINDER_MONTHS = 12;

export type ReminderStatus = "ok" | "soon" | "overdue";

export type OpenedReminder = {
  months: number;
  due: string;
  daysLeft: number;
  status: ReminderStatus;
};

function addMonths(ymd: string, months: number): string {
  const [year, month, day] = ymd.split("-").map(Number);
  if (!year || !month || !day) return "";
  const target = new Date(year, month - 1 + months, day);
  return target.toISOString().slice(0, 10);
}

export function openedReminder(
  item: Pick<Item, "item_type" | "category" | "opened_on">,
  nowMs: number
): OpenedReminder | null {
  if (item.item_type !== "makeup" && item.item_type !== "skincare") {
    return null;
  }
  if (!item.opened_on) return null;
  const months =
    OPENED_REMINDER_MONTHS[item.category] ?? DEFAULT_REMINDER_MONTHS;
  const due = addMonths(item.opened_on, months);
  if (!due) return null;
  const dueTime = new Date(`${due}T00:00:00`).getTime();
  const daysLeft = Math.ceil((dueTime - nowMs) / 86400000);
  const status: ReminderStatus =
    daysLeft < 0 ? "overdue" : daysLeft <= 30 ? "soon" : "ok";
  return { months, due, daysLeft, status };
}

export function reminderLabel(reminder: OpenedReminder): string {
  if (reminder.status === "overdue") {
    return `已超過提醒 ${Math.abs(reminder.daysLeft)} 天`;
  }
  if (reminder.status === "soon") {
    return `剩 ${reminder.daysLeft} 天提醒`;
  }
  return `${reminder.months} 個月後提醒`;
}
