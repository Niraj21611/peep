"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { DecryptedCredential } from "@/types/credentials";
import { getSafeExternalUrl } from "@/lib/crypto/vault";
import { formatDateDisplay } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Pencil,
  Trash2,
} from "lucide-react";

interface ViewCredentialDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: DecryptedCredential | null;
  onEdit: (item: DecryptedCredential) => void;
  onDelete: (item: DecryptedCredential) => void;
}

export function ViewCredentialDialog({
  open,
  onOpenChange,
  item,
  onEdit,
  onDelete,
}: ViewCredentialDialogProps) {
  const [revealed, setRevealed] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setRevealed(false);
      setCopiedKey(null);
    }
  }, [open]);

  if (!item) return null;

  const { data } = item;
  const safeUrl = getSafeExternalUrl(data.url);

  const handleCopy = async (value: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      toast.success(`${label} copied.`);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      toast.error("Unable to copy to clipboard.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <DialogTitle className="text-lg font-semibold tracking-tight">
              {data.bankName}
            </DialogTitle>
            <Badge variant="outline" className="text-xs font-medium">
              {data.category}
            </Badge>
          </div>
          <DialogDescription className="text-xs text-muted-foreground tabular-nums">
            Created {formatDateDisplay(item.createdAt)} · Updated{" "}
            {formatDateDisplay(item.updatedAt)}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 pt-1">
          <div className="rounded-lg border bg-slate-50 dark:bg-slate-800/60 p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                User ID
              </span>
              <span className="block text-sm font-medium text-foreground break-all mt-0.5">
                {data.username}
              </span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0"
              onClick={() => handleCopy(data.username, "user", "User ID")}
              title="Copy user ID"
            >
              {copiedKey === "user" ? (
                <Check className="h-4 w-4 text-emerald-600" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </Button>
          </div>

          <div className="rounded-lg border bg-slate-50 dark:bg-slate-800/60 p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Secret
              </span>
              <span className="block text-sm font-mono font-medium text-foreground break-all mt-0.5">
                {revealed ? data.password : "••••••••••••"}
              </span>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => setRevealed((v) => !v)}
                aria-label={revealed ? "Hide value" : "Show value"}
              >
                {revealed ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => handleCopy(data.password, "secret", "Value")}
                title="Copy value"
              >
                {copiedKey === "secret" ? (
                  <Check className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>

          {safeUrl && (
            <div className="rounded-lg border bg-slate-50 dark:bg-slate-800/60 p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Website
                </span>
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-blue-600 hover:underline break-all mt-0.5 inline-flex items-center gap-1 dark:text-blue-400"
                >
                  <span className="truncate">{data.url}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
              </div>
            </div>
          )}

          {data.notes && (
            <div className="rounded-lg border bg-slate-50 dark:bg-slate-800/60 p-3">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Notes
              </span>
              <p className="text-sm text-foreground whitespace-pre-wrap break-words mt-1">
                {data.notes}
              </p>
            </div>
          )}
        </div>

        <DialogFooter className="flex-row justify-between sm:justify-between gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5 text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-rose-900 dark:hover:bg-rose-950/40"
            onClick={() => {
              onOpenChange(false);
              onDelete(item);
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                onOpenChange(false);
                onEdit(item);
              }}
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </Button>
            <Button type="button" size="sm" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

