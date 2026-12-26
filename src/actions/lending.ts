"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { lentRecordSchema, toUtcDate } from "@/lib/validations/lending";
import {
  createLentRecord,
  updateLentRecord,
  toggleLentRecordStatus,
  deleteLentRecord,
} from "@/lib/db/lending";
import type { ActionResponse, LentRecord, LentStatus } from "@/types";

export async function createLentRecordAction(
  formData: FormData
): Promise<ActionResponse<LentRecord>> {
  try {
    const user = await requireUser();

    const validation = lentRecordSchema.safeParse({
      borrowerName: formData.get("borrowerName"),
      amount: formData.get("amount"),
      lentDate: formData.get("lentDate"),
      dueDate: formData.get("dueDate"),
      status: formData.get("status") || "UNPAID",
      notes: formData.get("notes") || "",
    });

    if (!validation.success) {
      return {
        success: false,
        message: "Please check the form for errors.",
        errors: validation.error.flatten().fieldErrors as Record<string, string[]>,
      };
    }

    const record = await createLentRecord({
      userId: user.id,
      borrowerName: validation.data.borrowerName,
      amount: validation.data.amount,
      lentDate: toUtcDate(validation.data.lentDate),
      dueDate: toUtcDate(validation.data.dueDate),
      status: validation.data.status,
      notes: validation.data.notes || null,
    });

    revalidatePath("/lending");
    revalidatePath("/dashboard");

    return {
      success: true,
      message: `Added entry for ${record.borrowerName}.`,
      data: record,
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Failed to save lending entry.",
    };
  }
}

export async function updateLentRecordAction(
  id: string,
  formData: FormData
): Promise<ActionResponse<LentRecord>> {
  try {
    const user = await requireUser();

    const validation = lentRecordSchema.safeParse({
      borrowerName: formData.get("borrowerName"),
      amount: formData.get("amount"),
      lentDate: formData.get("lentDate"),
      dueDate: formData.get("dueDate"),
      status: formData.get("status") || "UNPAID",
      notes: formData.get("notes") || "",
    });

    if (!validation.success) {
      return {
        success: false,
        message: "Please check the form for errors.",
        errors: validation.error.flatten().fieldErrors as Record<string, string[]>,
      };
    }

    const record = await updateLentRecord(id, user.id, {
      borrowerName: validation.data.borrowerName,
      amount: validation.data.amount,
      lentDate: toUtcDate(validation.data.lentDate),
      dueDate: toUtcDate(validation.data.dueDate),
      status: validation.data.status,
      notes: validation.data.notes || null,
    });

    revalidatePath("/lending");
    revalidatePath("/dashboard");

    return {
      success: true,
      message: `Updated entry for ${record.borrowerName}.`,
      data: record,
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Failed to update lending entry.",
    };
  }
}

export async function toggleLentRecordStatusAction(
  id: string,
  nextStatus: LentStatus
): Promise<ActionResponse<LentRecord>> {
  try {
    const user = await requireUser();

    const record = await toggleLentRecordStatus(id, user.id, nextStatus);

    revalidatePath("/lending");
    revalidatePath("/dashboard");

    return {
      success: true,
      message:
        nextStatus === "PAID"
          ? `Marked ${record.borrowerName} as paid.`
          : `Marked ${record.borrowerName} as unpaid.`,
      data: record,
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Failed to update status.",
    };
  }
}

export async function deleteLentRecordAction(
  id: string
): Promise<ActionResponse> {
  try {
    const user = await requireUser();

    await deleteLentRecord(id, user.id);

    revalidatePath("/lending");
    revalidatePath("/dashboard");

    return {
      success: true,
      message: "Entry deleted.",
    };
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Failed to delete entry.",
    };
  }
}

