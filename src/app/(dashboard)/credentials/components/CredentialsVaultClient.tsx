"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  CREDENTIAL_CATEGORIES,
  type CredentialCategory,
  type CredentialPayload,
  type DecryptedCredential,
  type EncryptedCredentialRecord,
  type VaultMetadata,
} from "@/types/credentials";
import {
  VAULT_AUTO_LOCK_MS,
  createVault,
  decryptAllCredentials,
  encryptCredential,
  unlockVault,
} from "@/lib/crypto/vault";
import {
  createCredentialAction,
  deleteCredentialAction,
  fetchEncryptedCredentialsAction,
  initializeVaultAction,
  updateCredentialAction,
} from "@/actions/credentials";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { MasterPasswordDialog } from "./MasterPasswordDialog";
import { CredentialCard } from "./CredentialCard";
import { AddCredentialDialog } from "./AddCredentialDialog";
import { ViewCredentialDialog } from "./ViewCredentialDialog";
import { cn, formatDateDisplay } from "@/lib/utils";
import {
  AlertTriangle,
  Clock,
  KeyRound,
  Loader2,
  Lock,
  LockOpen,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";

type PendingIntent =
  | { type: "unlock" }
  | { type: "add" }
  | { type: "view"; recordId: string }
  | { type: "edit"; recordId: string }
  | null;

interface CredentialsVaultClientProps {
  initialVault: VaultMetadata | null;
  initialRecords: EncryptedCredentialRecord[];
}

export function CredentialsVaultClient({
  initialVault,
  initialRecords,
}: CredentialsVaultClientProps) {
  const [vault, setVault] = useState<VaultMetadata | null>(initialVault);
  const [encryptedRecords, setEncryptedRecords] =
    useState<EncryptedCredentialRecord[]>(initialRecords);

  // Ephemeral unlocked state — never persisted in browser storage
  const keyRef = useRef<CryptoKey | null>(null);
  const expiryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const unlockExpiresAtRef = useRef<number | null>(null);

  const [isUnlocked, setIsUnlocked] = useState(false);
  const [secondsRemaining, setSecondsRemaining] = useState(0);
  const [decryptedItems, setDecryptedItems] = useState<DecryptedCredential[]>([]);
  const [corruptedIds, setCorruptedIds] = useState<string[]>([]);

  // Filtering (only active while unlocked)
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CredentialCategory | "ALL">("ALL");

  // Dialog states
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [pendingIntent, setPendingIntent] = useState<PendingIntent>(null);

  const [formDialogOpen, setFormDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<DecryptedCredential | null>(null);

  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [viewingItem, setViewingItem] = useState<DecryptedCredential | null>(null);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingTarget, setDeletingTarget] = useState<{
    id: string;
    label: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const clearTimers = useCallback(() => {
    if (expiryTimerRef.current) {
      clearTimeout(expiryTimerRef.current);
      expiryTimerRef.current = null;
    }
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    unlockExpiresAtRef.current = null;
  }, []);

  const lockVault = useCallback(
    (reason?: "auto" | "manual" | "hidden" | "unmount") => {
      clearTimers();
      keyRef.current = null;
      setIsUnlocked(false);
      setSecondsRemaining(0);
      setDecryptedItems([]);
      setCorruptedIds([]);
      setSearch("");
      setCategoryFilter("ALL");
      setViewingItem(null);
      setViewDialogOpen(false);
      setEditingItem(null);
      setFormDialogOpen(false);
      setPendingIntent(null);

      if (reason === "auto") {
        toast.info("Vault locked automatically after 5 minutes.");
      } else if (reason === "manual") {
        toast.success("Vault locked.");
      }
    },
    [clearTimers]
  );

  // Start a strict 60-second visibility timer (never extended by ordinary interactions)
  const startAutoLockTimer = useCallback(() => {
    clearTimers();
    const expiresAt = Date.now() + VAULT_AUTO_LOCK_MS;
    unlockExpiresAtRef.current = expiresAt;
    setSecondsRemaining(Math.ceil(VAULT_AUTO_LOCK_MS / 1000));

    countdownIntervalRef.current = setInterval(() => {
      const remainingMs = Math.max(0, (unlockExpiresAtRef.current ?? 0) - Date.now());
      const nextSeconds = Math.ceil(remainingMs / 1000);
      setSecondsRemaining(nextSeconds);
      if (remainingMs <= 0) {
        lockVault("auto");
      }
    }, 500);

    expiryTimerRef.current = setTimeout(() => {
      lockVault("auto");
    }, VAULT_AUTO_LOCK_MS);
  }, [clearTimers, lockVault]);

  // Lock on unmount (navigating away from /credentials)
  useEffect(() => {
    return () => {
      clearTimers();
      keyRef.current = null;
    };
  }, [clearTimers]);

  // Lock when browser tab becomes hidden or page hides
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && keyRef.current) {
        lockVault("hidden");
      }
    };
    const handlePageHide = () => {
      if (keyRef.current) {
        lockVault("unmount");
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [lockVault]);

  const executeIntent = useCallback(
    (intent: PendingIntent, items: DecryptedCredential[]) => {
      if (!intent) return;
      if (intent.type === "add") {
        setEditingItem(null);
        setFormDialogOpen(true);
      } else if (intent.type === "view") {
        const found = items.find((i) => i.id === intent.recordId);
        if (found) {
          setViewingItem(found);
          setViewDialogOpen(true);
        } else {
          toast.error("This entry could not be decrypted.");
        }
      } else if (intent.type === "edit") {
        const found = items.find((i) => i.id === intent.recordId);
        if (found) {
          setEditingItem(found);
          setFormDialogOpen(true);
        } else {
          toast.error("This entry could not be decrypted.");
        }
      }
    },
    []
  );

  const requestAuth = (intent: PendingIntent) => {
    if (isUnlocked && keyRef.current) {
      executeIntent(intent, decryptedItems);
      return;
    }
    setPendingIntent(intent);
    setAuthDialogOpen(true);
  };

  const handleMasterPasswordSubmit = async (passphrase: string) => {
    if (!vault) {
      // First-time initialization
      const { key, vaultInput } = await createVault(passphrase);
      const res = await initializeVaultAction(vaultInput);
      if (!res.success || !res.data) {
        throw new Error(res.message || "Failed to initialize vault.");
      }

      setVault(res.data);
      keyRef.current = key;
      setDecryptedItems([]);
      setCorruptedIds([]);
      setIsUnlocked(true);
      startAutoLockTimer();
      setAuthDialogOpen(false);
      toast.success("Credentials vault created and unlocked for 5 minutes.");

      const intent = pendingIntent;
      setPendingIntent(null);
      executeIntent(intent, []);
      return;
    }

    // Unlock existing vault
    const key = await unlockVault(passphrase, vault);

    // Fetch latest ciphertext envelopes from the server
    let latestRecords = encryptedRecords;
    const latestRes = await fetchEncryptedCredentialsAction();
    if (latestRes.success && latestRes.data) {
      latestRecords = latestRes.data;
      setEncryptedRecords(latestRes.data);
    }

    const { decrypted, corruptedIds: badIds } = await decryptAllCredentials(
      latestRecords,
      key
    );

    keyRef.current = key;
    setDecryptedItems(decrypted);
    setCorruptedIds(badIds);
    setIsUnlocked(true);
    startAutoLockTimer();
    setAuthDialogOpen(false);

    if (badIds.length > 0) {
      toast.warning(
        `Vault unlocked, but ${badIds.length} corrupted ${
          badIds.length === 1 ? "entry" : "entries"
        } could not be decrypted.`
      );
    } else {
      toast.success("Vault unlocked for 5 minutes.");
    }

    const intent = pendingIntent;
    setPendingIntent(null);
    executeIntent(intent, decrypted);
  };

  const handleSaveEntry = async (
    payload: CredentialPayload,
    existingId?: string
  ) => {
    const key = keyRef.current;
    if (!key) {
      throw new Error("Vault is locked. Please unlock it first.");
    }

    const encrypted = await encryptCredential(payload, key);

    if (existingId) {
      const res = await updateCredentialAction(existingId, encrypted);
      if (!res.success || !res.data) {
        throw new Error(res.message || "Failed to update entry.");
      }

      const saved = res.data;
      setEncryptedRecords((prev) =>
        prev.map((rec) => (rec.id === existingId ? saved : rec))
      );
      setDecryptedItems((prev) =>
        prev
          .map((item) =>
            item.id === existingId
              ? {
                  id: saved.id,
                  userId: saved.userId,
                  createdAt: saved.createdAt,
                  updatedAt: saved.updatedAt,
                  data: payload,
                }
              : item
          )
          .sort((a, b) => a.data.bankName.localeCompare(b.data.bankName))
      );
      toast.success("Entry re-encrypted and updated.");
    } else {
      const res = await createCredentialAction(encrypted);
      if (!res.success || !res.data) {
        throw new Error(res.message || "Failed to save entry.");
      }

      const saved = res.data;
      setEncryptedRecords((prev) => [saved, ...prev]);
      setDecryptedItems((prev) =>
        [
          ...prev,
          {
            id: saved.id,
            userId: saved.userId,
            createdAt: saved.createdAt,
            updatedAt: saved.updatedAt,
            data: payload,
          },
        ].sort((a, b) => a.data.bankName.localeCompare(b.data.bankName))
      );
      toast.success("Entry encrypted and saved.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTarget) return;
    setDeleting(true);

    const res = await deleteCredentialAction(deletingTarget.id);
    setDeleting(false);

    if (!res.success) {
      toast.error(res.message || "Failed to delete entry.");
      return;
    }

    setEncryptedRecords((prev) =>
      prev.filter((rec) => rec.id !== deletingTarget.id)
    );
    setDecryptedItems((prev) =>
      prev.filter((item) => item.id !== deletingTarget.id)
    );
    setCorruptedIds((prev) => prev.filter((id) => id !== deletingTarget.id));
    setDeleteDialogOpen(false);
    setDeletingTarget(null);
    toast.success("Entry deleted permanently.");
  };

  const filteredItems = useMemo(() => {
    if (!isUnlocked) return [];
    const query = search.trim().toLowerCase();

    return decryptedItems.filter((item) => {
      if (categoryFilter !== "ALL" && item.data.category !== categoryFilter) {
        return false;
      }
      if (query) {
        const nameMatch = item.data.bankName.toLowerCase().includes(query);
        const userMatch = item.data.username.toLowerCase().includes(query);
        const catMatch = item.data.category.toLowerCase().includes(query);
        const noteMatch = (item.data.notes || "").toLowerCase().includes(query);
        return nameMatch || userMatch || catMatch || noteMatch;
      }
      return true;
    });
  }, [isUnlocked, decryptedItems, search, categoryFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Credentials Vault"
        description="Store banking and account details with zero-knowledge client-side AES-256-GCM encryption derived via Argon2id."
      >
        <div className="flex flex-wrap items-center gap-2">
          {isUnlocked && (
            <Badge
              variant="outline"
              className={cn(
                "h-9 px-3 gap-1.5 font-semibold tabular-nums rounded-lg",
                secondsRemaining <= 15
                  ? "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800"
                  : "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
              )}
            >
              <Clock className="h-3.5 w-3.5" />
              Auto-locks in {Math.floor(secondsRemaining / 60)}:
              {String(secondsRemaining % 60).padStart(2, "0")}
            </Badge>
          )}

          {vault && (
            <Button
              variant="outline"
              onClick={() =>
                isUnlocked ? lockVault("manual") : requestAuth({ type: "unlock" })
              }
              className="gap-1.5 h-9"
            >
              {isUnlocked ? (
                <>
                  <Lock className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                  Lock Vault
                </>
              ) : (
                <>
                  <LockOpen className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  Unlock Vault
                </>
              )}
            </Button>
          )}

          <Button
            onClick={() => requestAuth({ type: "add" })}
            className="gap-1.5 h-9 bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
          >
            <Plus className="h-4 w-4" />
            Add Credential
          </Button>
        </div>
      </PageHeader>

      {/* First-time Vault Setup Banner */}
      {!vault && (
        <Card className="p-8 sm:p-10 text-center border-dashed border-2 border-indigo-200 dark:border-indigo-900 bg-indigo-50/30 dark:bg-indigo-950/15 space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              Set up your encrypted vault
            </h2>
            <p className="text-sm text-muted-foreground">
              Create a master passphrase once. Every entry is encrypted inside your browser before saving—your passphrase and derived key never leave your device.
            </p>
          </div>
          <Button
            onClick={() => requestAuth({ type: "unlock" })}
            className="gap-2 bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            <Lock className="h-4 w-4" />
            Initialize Vault
          </Button>
        </Card>
      )}

      {/* Corrupted records notice */}
      {isUnlocked && corruptedIds.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            {corruptedIds.length}{" "}
            {corruptedIds.length === 1 ? "record" : "records"} could not be
            decrypted due to corrupted ciphertext or invalid formatting.
          </span>
        </div>
      )}

      {/* Search & Category Filter (unlocked only) */}
      {vault && isUnlocked && decryptedItems.length > 0 && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(["ALL", ...CREDENTIAL_CATEGORIES] as const).map((cat) => {
              const isActive = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-medium transition-colors border",
                    isActive
                      ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-800 dark:hover:bg-slate-800"
                  )}
                >
                  {cat === "ALL" ? `All (${decryptedItems.length})` : cat}
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              placeholder="Search institutions, IDs, notes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 bg-background text-sm"
            />
          </div>
        </div>
      )}

      {/* Locked State */}
      {vault && !isUnlocked && (
        <div className="space-y-4">
          <Card className="p-5 sm:p-6 border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/30 dark:bg-indigo-950/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Vault is locked
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {encryptedRecords.length === 0
                    ? "No credentials saved yet. Unlock or add your first entry."
                    : `${encryptedRecords.length} encrypted ${
                        encryptedRecords.length === 1 ? "entry" : "entries"
                      } stored. Unlock with your master passphrase to decrypt for 5 minutes.`}
                </p>
              </div>
            </div>
            <Button
              onClick={() => requestAuth({ type: "unlock" })}
              className="gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white shrink-0"
            >
              <LockOpen className="h-4 w-4" />
              Unlock Vault
            </Button>
          </Card>

          {encryptedRecords.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {encryptedRecords.map((record, index) => (
                <Card
                  key={record.id}
                  className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                        <Lock className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">
                          Encrypted Entry #{index + 1}
                        </p>
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          Updated {formatDateDisplay(record.updatedAt)}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs text-muted-foreground font-mono truncate">
                    ••••••••••••••••••••
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 px-2.5 text-xs gap-1"
                      onClick={() =>
                        requestAuth({ type: "view", recordId: record.id })
                      }
                    >
                      <LockOpen className="h-3 w-3" />
                      Unlock to View
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      onClick={() => {
                        setDeletingTarget({
                          id: record.id,
                          label: `Encrypted Entry #${index + 1}`,
                        });
                        setDeleteDialogOpen(true);
                      }}
                      title="Delete encrypted entry"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Unlocked State */}
      {vault && isUnlocked && (
        <>
          {decryptedItems.length === 0 ? (
            <Card className="p-12 text-center border-dashed space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-muted-foreground dark:bg-slate-800">
                <KeyRound className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-foreground">
                  No credentials stored yet
                </h3>
                <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                  Add your first bank or investment account entry. It will be encrypted locally before saving.
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => requestAuth({ type: "add" })}
                className="gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                <Plus className="h-4 w-4" />
                Add First Entry
              </Button>
            </Card>
          ) : filteredItems.length === 0 ? (
            <Card className="p-10 text-center space-y-2">
              <h3 className="text-sm font-semibold text-foreground">
                No matching entries
              </h3>
              <p className="text-xs text-muted-foreground">
                Try clearing your search or switching category filters.
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredItems.map((item) => (
                <CredentialCard
                  key={item.id}
                  credential={item}
                  onView={(entry) => {
                    setViewingItem(entry);
                    setViewDialogOpen(true);
                  }}
                  onEdit={(entry) => {
                    setEditingItem(entry);
                    setFormDialogOpen(true);
                  }}
                  onDelete={(entry) => {
                    setDeletingTarget({
                      id: entry.id,
                      label: entry.data.bankName,
                    });
                    setDeleteDialogOpen(true);
                  }}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* Master Password Dialog */}
      <MasterPasswordDialog
        open={authDialogOpen}
        onOpenChange={(open) => {
          setAuthDialogOpen(open);
          if (!open) setPendingIntent(null);
        }}
        mode={vault ? "unlock" : "create"}
        onSubmit={handleMasterPasswordSubmit}
      />

      {/* Add / Edit Dialog */}
      <AddCredentialDialog
        open={formDialogOpen}
        onOpenChange={(open) => {
          setFormDialogOpen(open);
          if (!open) setEditingItem(null);
        }}
        editingItem={editingItem}
        onSave={handleSaveEntry}
      />

      {/* View Detail Dialog */}
      <ViewCredentialDialog
        open={viewDialogOpen}
        onOpenChange={(open) => {
          setViewDialogOpen(open);
          if (!open) setViewingItem(null);
        }}
        item={viewingItem}
        onEdit={(entry) => {
          setEditingItem(entry);
          setFormDialogOpen(true);
        }}
        onDelete={(entry) => {
          setDeletingTarget({
            id: entry.id,
            label: entry.data.bankName,
          });
          setDeleteDialogOpen(true);
        }}
      />

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete credential?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the encrypted record for{" "}
              <strong>{deletingTarget?.label}</strong>. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleConfirmDelete();
              }}
              disabled={deleting}
              className="bg-rose-600 text-white hover:bg-rose-700"
            >
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

