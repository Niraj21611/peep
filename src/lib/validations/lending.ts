import { z } from "zod";

const dateStringRegex = /^\d{4}-\d{2}-\d{2}$/;

const parseDateStringToUtc = (value: string) =>
  new Date(`${value}T00:00:00.000Z`);

export const lentRecordSchema = z
  .object({
    borrowerName: z
      .string()
      .trim()
      .min(1, "Name is required")
      .max(100, "Name must be 100 characters or fewer"),
    amount: z.coerce
      .number({
        required_error: "Amount is required",
        invalid_type_error: "Amount must be a valid number",
      })
      .positive("Amount must be greater than 0"),
    lentDate: z
      .string()
      .regex(dateStringRegex, "Please select a valid date taken"),
    dueDate: z
      .string()
      .regex(dateStringRegex, "Please select a valid due date"),
    status: z.enum(["UNPAID", "PAID"]).default("UNPAID"),
    notes: z
      .string()
      .trim()
      .max(300, "Notes must be 300 characters or fewer")
      .optional()
      .or(z.literal("")),
  })
  .refine(
    (data) => {
      const lent = parseDateStringToUtc(data.lentDate);
      const due = parseDateStringToUtc(data.dueDate);
      return due.getTime() >= lent.getTime();
    },
    {
      message: "Due date cannot be earlier than the date taken",
      path: ["dueDate"],
    }
  );

export type LentRecordInput = z.infer<typeof lentRecordSchema>;

export function toUtcDate(dateStr: string): Date {
  return parseDateStringToUtc(dateStr);
}

