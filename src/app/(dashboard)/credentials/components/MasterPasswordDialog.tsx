"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { evaluatePassphraseStrength } from "@/lib/crypto/vault";
import { cn } from "@/lib/utils";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
} from "lucide-react";

interface MasterPasswordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "unlock";
  onSubmit: (passphrase: string) => Promise<void>;
  title?: string;
  description?: string;
}

const STRENGTH_COLORS: Record<number, string> = {
  0: "bg-slate-200 dark:bg-slate-700",
  1: "bg-rose-500",
  2: "bg-amber-500",
  3: "bg-blue-500",
  4: "bg-emerald-500",
};

export function MasterPasswordDialog({
  open,
  onOpenChange,
  mode,
  onSubmit,
  title,
  description,
}: MasterPasswordDialogProps) {
  const [passphrase, setPassphrase] = useState("");
  const [confirmPassphrase, setConfirmPassphrase] = useState("");
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isCreate = mode === "create";
  const strength = evaluatePassphraseStrength(passphrase);

  useEffect(() => {
    if (!open) {
      setPassphrase("");
      setConfirmPassphrase("");
      setShowPassphrase(false);
      setShowConfirm(false);
      setError(null);
      setSubmitting(false);
    }
  }, [open]);

  const handleFormSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (!passphrase) {
      setError("Please enter your master password.");
      return;
    }

    if (isCreate) {
      if (passphrase.length < 8) {
        setError("Master password must be at least 8 characters long.");
        return;
      }
      if (passphrase !== confirmPassphrase) {
        setError("Master passwords do not match.");
        return;
      }
    }

    setSubmitting(true);
    try {
      await onSubmit(passphrase);
      setPassphrase("");
      setConfirmPassphrase("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to unlock the vault."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <div className="flex items-center gap-2.5 mb-1">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
              {isCreate ? (
                <ShieldCheck className="h-5 w-5" />
              ) : (
                <Lock className="h-5 w-5" />
              )}
            </div>
            <DialogTitle className="text-lg font-semibold tracking-tight">
              {title || (isCreate ? "Initialize Credentials Vault" : "Unlock Vault")}
            </DialogTitle>
          </div>
          <DialogDescription className="text-sm text-muted-foreground">
            {description ||
              (isCreate
                ? "Create a strong master passphrase to protect your vault with client-side Argon2id + AES-256-GCM encryption. This passphrase cannot be recovered if lost."
                : "Enter your master passphrase to derive the encryption key in your browser. It is never sent to the server.")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleFormSubmit} className="space-y-4 pt-2" autoComplete="off">
          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="vault-master-input" className="text-xs font-medium">
              Master Password
            </Label>
            <div className="relative">
              <Input
                id="vault-master-input"
                type={showPassphrase ? "text" : "password"}
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder={isCreate ? "Create a strong passphrase" : "Enter master password"}
                autoComplete="off"
                className="pr-10"
                disabled={submitting}
                autoFocus
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7 text-muted-foreground hover:text-foreground"
                onClick={() => setShowPassphrase((v) => !v)}
                aria-label={showPassphrase ? "Hide master password" : "Show master password"}
                tabIndex={-1}
              >
                {showPassphrase ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </Button>
            </div>

            {isCreate && passphrase.length > 0 && (
              <div className="space-y-1 pt-1">
                <div className="flex gap-1">
                  {[1, 2, 3, 4].map((segment) => (
                    <div
                      key={segment}
                      className={cn(
                        "h-1.5 flex-1 rounded-full transition-colors",
                        strength.score >= segment
                          ? STRENGTH_COLORS[strength.score]
                          : "bg-slate-200 dark:bg-slate-700"
                      )}
                    />
                  ))}
                </div>
                <p className="text-[11px] font-medium text-muted-foreground">
                  Strength: <span className="text-foreground">{strength.label}</span>
                </p>
              </div>
            )}
          </div>

          {isCreate && (
            <div className="space-y-1.5">
              <Label htmlFor="vault-confirm-input" className="text-xs font-medium">
                Confirm Master Password
              </Label>
              <div className="relative">
                <Input
                  id="vault-confirm-input"
                  type={showConfirm ? "text" : "password"}
                  value={confirmPassphrase}
                  onChange={(e) => setConfirmPassphrase(e.target.value)}
                  placeholder="Re-enter master password"
                  autoComplete="off"
                  className="pr-10"
                  disabled={submitting}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7 text-muted-foreground hover:text-foreground"
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={showConfirm ? "Hide confirmation" : "Show confirmation"}
                  tabIndex={-1}
                >
                  {showConfirm ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>
          )}

          {isCreate && (
            <div className="rounded-lg border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
              Use a memorable passphrase (10+ characters with mixed case, numbers, and symbols). For zero-knowledge security, there is no reset option if forgotten.
            </div>
          )}

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="min-w-[120px] bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {submitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {isCreate ? "Creating..." : "Unlocking..."}
                </>
              ) : isCreate ? (
                "Create Vault"
              ) : (
                "Unlock"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

