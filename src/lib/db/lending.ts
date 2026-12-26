import { prisma } from "./prisma";
import { roundMoney } from "@/lib/utils";
import { getTodayUtcMidnight } from "@/lib/lending";
import type { LentStatus } from "@/types";

export interface CreateLentRecordData {
  userId: string;
  borrowerName: string;
  amount: number;
  lentDate: Date;
  dueDate: Date;
  status: LentStatus;
  notes?: string | null;
}

export interface UpdateLentRecordData {
  borrowerName: string;
  amount: number;
  lentDate: Date;
  dueDate: Date;
  status: LentStatus;
  notes?: string | null;
}

/**
 * Fetch all lent records for a user, ordered so unpaid records due soonest appear first.
 */
export async function getLentRecordsByUserId(userId: string) {
  const records = await prisma.lentRecord.findMany({
    where: { userId },
    orderBy: [{ status: "asc" }, { dueDate: "asc" }, { createdAt: "desc" }],
  });

  // Ensure UNPAID always precedes PAID regardless of enum order in MongoDB
  return records.sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === "UNPAID" ? -1 : 1;
    }
    if (a.status === "UNPAID") {
      return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
    }
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

/**
 * Fetch unpaid lent records whose due date has strictly passed before today.
 */
export async function getOverdueLentRecords(userId: string) {
  const todayUtcDate = new Date(getTodayUtcMidnight());

  return prisma.lentRecord.findMany({
    where: {
      userId,
      status: "UNPAID",
      dueDate: {
        lt: todayUtcDate,
      },
    },
    orderBy: { dueDate: "asc" },
  });
}

/**
 * Create a new lent money record.
 */
export async function createLentRecord(data: CreateLentRecordData) {
  return prisma.lentRecord.create({
    data: {
      userId: data.userId,
      borrowerName: data.borrowerName.trim(),
      amount: roundMoney(data.amount),
      lentDate: data.lentDate,
      dueDate: data.dueDate,
      status: data.status,
      paidAt: data.status === "PAID" ? new Date() : null,
      notes: data.notes?.trim() || null,
    },
  });
}

/**
 * Update an existing lent record belonging to the user.
 */
export async function updateLentRecord(
  id: string,
  userId: string,
  data: UpdateLentRecordData
) {
  const existing = await prisma.lentRecord.findFirst({
    where: { id, userId },
  });

  if (!existing) {
    throw new Error("Record not found or unauthorized access.");
  }

  let paidAt = existing.paidAt;
  if (data.status === "PAID" && existing.status !== "PAID") {
    paidAt = new Date();
  } else if (data.status === "UNPAID") {
    paidAt = null;
  }

  return prisma.lentRecord.update({
    where: { id },
    data: {
      borrowerName: data.borrowerName.trim(),
      amount: roundMoney(data.amount),
      lentDate: data.lentDate,
      dueDate: data.dueDate,
      status: data.status,
      paidAt,
      notes: data.notes?.trim() || null,
    },
  });
}

/**
 * Toggle payment status (PAID / UNPAID) on a lent record belonging to the user.
 */
export async function toggleLentRecordStatus(
  id: string,
  userId: string,
  status: LentStatus
) {
  const existing = await prisma.lentRecord.findFirst({
    where: { id, userId },
  });

  if (!existing) {
    throw new Error("Record not found or unauthorized access.");
  }

  return prisma.lentRecord.update({
    where: { id },
    data: {
      status,
      paidAt: status === "PAID" ? new Date() : null,
    },
  });
}

/**
 * Delete a lent record belonging to the user.
 */
export async function deleteLentRecord(id: string, userId: string) {
  const existing = await prisma.lentRecord.findFirst({
    where: { id, userId },
  });

  if (!existing) {
    throw new Error("Record not found or unauthorized access.");
  }

  return prisma.lentRecord.delete({
    where: { id },
  });
}

