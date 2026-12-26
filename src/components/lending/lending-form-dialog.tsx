"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  createLentRecordAction,
  updateLentRecordAction,
} from "@/actions/lending";
import { formatDateForInput } from "@/lib/utils";
import type { LentRecord, LentStatus } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AlertCircle, Loader2 } from "lucide-react";

interface LendingFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  record: LentRecord | null;
  todayDateStr: string;
  onSaved: () => void;
}

export function LendingFormDialog({
  open,
  onOpenChange,
  record,
  todayDateStr,
  onSaved,
}: LendingFormDialogProps) {
  const isEditing = !!record;

  const [borrowerName, setBorrowerName] = useState("");
  const [amount, setAmount] = useState("");
  const [lentDate, setLentDate] = useState(todayDateStr);
  const [dueDate, setDueDate] = useState(todayDateStr);
  const [status, setStatus] = useState<LentStatus>("UNPAID");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  useEffect(() => {
    if (!open) return;

    if (record) {
      setBorrowerName(record.borrowerName);
      setAmount(String(record.amount));
      setLentDate(formatDateForInput(record.lentDate));
      setDueDate(formatDateForInput(record.dueDate));
      setStatus(record.status);
      setNotes(record.notes || "");
    } else {
      setBorrowerName("");
      setAmount("");
      setLentDate(todayDateStr);
      setDueDate(todayDateStr);
      setStatus("UNPAID");
      setNotes("");
    }
    setErrorMessage(null);
    setFieldErrors({});
  }, [open, record, todayDateStr]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setFieldErrors({});

    const formData = new FormData();
    formData.set("borrowerName", borrowerName);
    formData.set("amount", amount);
    formData.set("lentDate", lentDate);
    formData.set("dueDate", dueDate);
    formData.set("status", status);
    formData.set("notes", notes);

    const result = isEditing
      ? await updateLentRecordAction(record.id, formData)
      : await createLentRecordAction(formData);

    setSubmitting(false);

    if (result.success) {
      toast.success(result.message || "Saved successfully.");
      onOpenChange(false);
      onSaved();
    } else {
      setErrorMessage(result.message || "Could not save entry.");
      if (result.errors) {
        setFieldErrors(result.errors);
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold tracking-tight">
            {isEditing ? "Edit Lending Entry" : "Add Lending Entry"}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {isEditing
              ? "Update borrower details, due date, or repayment status."
              : "Record money lent to someone. This is tracked separately from your transactions."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          {errorMessage && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="lending-name" className="text-xs font-medium">
              Borrower Name
            </Label>
            <Input
              id="lending-name"
              placeholder="e.g., Rohan Sharma"
              value={borrowerName}
              onChange={(e) => setBorrowerName(e.target.value)}
              required
              autoFocus
            />
            {fieldErrors.borrowerName?.[0] && (
              <p className="text-xs text-rose-600 dark:text-rose-400">
                {fieldErrors.borrowerName[0]}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="lending-amount" className="text-xs font-medium">
                Amount (₹)
              </Label>
              <Input
                id="lending-amount"
                type="number"
                step="0.01"
                min="0.01"
                placeholder="0.00"
                className="tabular-nums"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
              {fieldErrors.amount?.[0] && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.amount[0]}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lending-status" className="text-xs font-medium">
                Payment Status
              </Label>
              <Select
                value={status}
                onValueChange={(value) => setStatus(value as LentStatus)}
              >
                <SelectTrigger id="lending-status">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="UNPAID">Unpaid</SelectItem>
                  <SelectItem value="PAID">Paid</SelectItem>
                </SelectContent>
              </Select>
              {fieldErrors.status?.[0] && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.status[0]}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="lending-date-taken" className="text-xs font-medium">
                Date Taken
              </Label>
              <Input
                id="lending-date-taken"
                type="date"
                className="tabular-nums"
                value={lentDate}
                onChange={(e) => setLentDate(e.target.value)}
                required
              />
              {fieldErrors.lentDate?.[0] && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.lentDate[0]}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lending-due-date" className="text-xs font-medium">
                Due Date
              </Label>
              <Input
                id="lending-due-date"
                type="date"
                className="tabular-nums"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                required
              />
              {fieldErrors.dueDate?.[0] && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.dueDate[0]}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lending-notes" className="text-xs font-medium">
              Note <span className="text-muted-foreground font-normal">(optional)</span>
            </Label>
            <Input
              id="lending-notes"
              placeholder="e.g., Split dinner or emergency help"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={300}
            />
            {fieldErrors.notes?.[0] && (
              <p className="text-xs text-rose-600 dark:text-rose-400">
                {fieldErrors.notes[0]}
              </p>
            )}
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting} className="min-w-[116px]">
              {submitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : isEditing ? (
                "Save Changes"
              ) : (
                "Add Entry"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

