"use client";

import { useEffect, useState } from "react";
import {
  CREDENTIAL_CATEGORIES,
  type CredentialCategory,
  type CredentialPayload,
  type DecryptedCredential,
} from "@/types/credentials";
import { credentialFormSchema } from "@/lib/validations/credentials";
import { generateStrongPassword } from "@/lib/crypto/vault";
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
import { AlertCircle, Eye, EyeOff, Loader2, RefreshCw } from "lucide-react";

interface AddCredentialDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingItem: DecryptedCredential | null;
  onSave: (payload: CredentialPayload, existingId?: string) => Promise<void>;
}

export function AddCredentialDialog({
  open,
  onOpenChange,
  editingItem,
  onSave,
}: AddCredentialDialogProps) {
  const isEditing = !!editingItem;

  const [bankName, setBankName] = useState("");
  const [category, setCategory] = useState<CredentialCategory>("Banking");
  const [username, setUsername] = useState("");
  const [secretValue, setSecretValue] = useState("");
  const [url, setUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  useEffect(() => {
    if (!open) return;

    if (editingItem) {
      setBankName(editingItem.data.bankName);
      setCategory(editingItem.data.category);
      setUsername(editingItem.data.username);
      setSecretValue(editingItem.data.password);
      setUrl(editingItem.data.url || "");
      setNotes(editingItem.data.notes || "");
    } else {
      setBankName("");
      setCategory("Banking");
      setUsername("");
      setSecretValue("");
      setUrl("");
      setNotes("");
    }
    setRevealed(false);
    setError(null);
    setFieldErrors({});
  }, [open, editingItem]);

  const handleGenerate = () => {
    const generated = generateStrongPassword(20);
    setSecretValue(generated);
    setRevealed(true);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const parsed = credentialFormSchema.safeParse({
      bankName,
      category,
      username,
      password: secretValue,
      url,
      notes,
    });

    if (!parsed.success) {
      setFieldErrors(
        parsed.error.flatten().fieldErrors as Record<string, string[]>
      );
      setError("Please review the highlighted fields.");
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          bankName: parsed.data.bankName,
          category: parsed.data.category,
          username: parsed.data.username,
          password: parsed.data.password,
          url: parsed.data.url || undefined,
          notes: parsed.data.notes || undefined,
        },
        editingItem?.id
      );
      setSecretValue("");
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save entry.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold tracking-tight">
            {isEditing ? "Edit Vault Entry" : "Add Vault Entry"}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            All fields are encrypted in your browser with AES-256-GCM before being saved.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-1" autoComplete="off">
          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="vault-inst" className="text-xs font-medium">
                Institution Name
              </Label>
              <Input
                id="vault-inst"
                placeholder="e.g., HDFC, SBI, Zerodha"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                required
                autoFocus
              />
              {fieldErrors.bankName?.[0] && (
                <p className="text-xs text-rose-600">{fieldErrors.bankName[0]}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="vault-cat" className="text-xs font-medium">
                Category
              </Label>
              <Select
                value={category}
                onValueChange={(value) => setCategory(value as CredentialCategory)}
              >
                <SelectTrigger id="vault-cat">
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  {CREDENTIAL_CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="vault-user" className="text-xs font-medium">
              User ID / Username
            </Label>
            <Input
              id="vault-user"
              placeholder="Account identifier"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="off"
              required
            />
            {fieldErrors.username?.[0] && (
              <p className="text-xs text-rose-600">{fieldErrors.username[0]}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="vault-secret" className="text-xs font-medium">
                Password
              </Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-[11px] font-medium gap-1 text-indigo-600 hover:text-indigo-700"
                onClick={handleGenerate}
              >
                <RefreshCw className="h-3 w-3" />
                Generate
              </Button>
            </div>
            <div className="relative">
              <Input
                id="vault-secret"
                type={revealed ? "text" : "password"}
                value={secretValue}
                onChange={(e) => setSecretValue(e.target.value)}
                autoComplete="off"
                className="pr-10 font-mono text-sm"
                required
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7 text-muted-foreground hover:text-foreground"
                onClick={() => setRevealed((v) => !v)}
                aria-label={revealed ? "Hide value" : "Show value"}
                tabIndex={-1}
              >
                {revealed ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </Button>
            </div>
            {fieldErrors.password?.[0] && (
              <p className="text-xs text-rose-600">{fieldErrors.password[0]}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="vault-url" className="text-xs font-medium">
              Website URL{" "}
              <span className="text-muted-foreground font-normal">(optional)</span>
            </Label>
            <Input
              id="vault-url"
              placeholder="https://example.com"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              autoComplete="off"
            />
            {fieldErrors.url?.[0] && (
              <p className="text-xs text-rose-600">{fieldErrors.url[0]}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="vault-notes" className="text-xs font-medium">
              Notes{" "}
              <span className="text-muted-foreground font-normal">(optional)</span>
            </Label>
            <textarea
              id="vault-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={2000}
              placeholder="Additional account notes"
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            />
            {fieldErrors.notes?.[0] && (
              <p className="text-xs text-rose-600">{fieldErrors.notes[0]}</p>
            )}
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="min-w-[120px] bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {saving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Encrypting...
                </>
              ) : isEditing ? (
                "Save Changes"
              ) : (
                "Save Entry"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

