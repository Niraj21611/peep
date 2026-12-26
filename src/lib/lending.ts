import { roundMoney } from "@/lib/utils";
import type { LentRecord, LentStatus } from "@/types";

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * Returns today's calendar date normalized to UTC midnight
 * based on the current local calendar date.
 */
export function getTodayUtcMidnight(now: Date = new Date()): number {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

/**
 * Converts a Date or ISO string to its UTC midnight timestamp (date-only).
 */
export function toUtcMidnight(date: Date | string): number {
  const d = new Date(date);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/**
 * Returns true if the record is unpaid and its due date is strictly before today.
 */
export function isLentOverdue(
  record: { status: LentStatus; dueDate: Date | string },
  todayUtc: number = getTodayUtcMidnight()
): boolean {
  if (record.status !== "UNPAID") return false;
  return toUtcMidnight(record.dueDate) < todayUtc;
}

/**
 * Returns true if the record is unpaid and due today.
 */
export function isLentDueToday(
  record: { status: LentStatus; dueDate: Date | string },
  todayUtc: number = getTodayUtcMidnight()
): boolean {
  if (record.status !== "UNPAID") return false;
  return toUtcMidnight(record.dueDate) === todayUtc;
}

/**
 * Number of calendar days past the due date (0 if not overdue).
 */
export function getDaysOverdue(
  dueDate: Date | string,
  todayUtc: number = getTodayUtcMidnight()
): number {
  const diff = todayUtc - toUtcMidnight(dueDate);
  if (diff <= 0) return 0;
  return Math.floor(diff / MS_PER_DAY);
}

/**
 * Number of calendar days remaining until due date (0 if today or past).
 */
export function getDaysUntilDue(
  dueDate: Date | string,
  todayUtc: number = getTodayUtcMidnight()
): number {
  const diff = toUtcMidnight(dueDate) - todayUtc;
  if (diff <= 0) return 0;
  return Math.floor(diff / MS_PER_DAY);
}

export interface LentSummary {
  totalOutstanding: number;
  unpaidCount: number;
  totalOverdue: number;
  overdueCount: number;
  totalRecovered: number;
  paidCount: number;
}

/**
 * Computes summary metrics from a list of lent records.
 */
export function computeLentSummary(
  records: LentRecord[],
  todayUtc: number = getTodayUtcMidnight()
): LentSummary {
  let totalOutstanding = 0;
  let unpaidCount = 0;
  let totalOverdue = 0;
  let overdueCount = 0;
  let totalRecovered = 0;
  let paidCount = 0;

  for (const record of records) {
    if (record.status === "PAID") {
      totalRecovered += record.amount;
      paidCount += 1;
    } else {
      totalOutstanding += record.amount;
      unpaidCount += 1;
      if (isLentOverdue(record, todayUtc)) {
        totalOverdue += record.amount;
        overdueCount += 1;
      }
    }
  }

  return {
    totalOutstanding: roundMoney(totalOutstanding),
    unpaidCount,
    totalOverdue: roundMoney(totalOverdue),
    overdueCount,
    totalRecovered: roundMoney(totalRecovered),
    paidCount,
  };
}

