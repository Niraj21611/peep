"use client";

import { useState } from "react";
import { toast } from "sonner";
import type { CredentialCategory, DecryptedCredential } from "@/types/credentials";
import { getSafeExternalUrl } from "@/lib/crypto/vault";
import { cn, formatDateDisplay } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Landmark,
  Pencil,
  Shield,
  Trash2,
  TrendingUp,
} from "lucide-react";

interface CredentialCardProps {
  credential: DecryptedCredential;
  onView: (credential: DecryptedCredential) => void;
  onEdit: (credential: DecryptedCredential) => void;
  onDelete: (credential: DecryptedCredential) => void;
}

const CATEGORY_STYLES: Record<
  CredentialCategory,
  { badge: string; iconBg: string; accent: string }
> = {
  Banking: {
    badge: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
    iconBg: "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300",
    accent: "border-t-blue-500",
  },
  "Credit Card": {
    badge: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800",
    iconBg: "bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300",
    accent: "border-t-purple-500",
  },
  Investment: {
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
    iconBg: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
    accent: "border-t-emerald-500",
  },
  Insurance: {
    badge: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
    iconBg: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
    accent: "border-t-amber-500",
  },
  Other: {
    badge: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    iconBg: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    accent: "border-t-slate-400",
  },
};

function renderCategoryIcon(category: CredentialCategory) {
  switch (category) {
    case "Banking":
      return <Landmark className="h-4 w-4" />;
    case "Credit Card":
      return <CreditCard className="h-4 w-4" />;
    case "Investment":
      return <TrendingUp className="h-4 w-4" />;
    case "Insurance":
      return <Shield className="h-4 w-4" />;
    default:
      return <KeyRound className="h-4 w-4" />;
  }
}

export function CredentialCard({
  credential,
  onView,
  onEdit,
  onDelete,
}: CredentialCardProps) {
  const [revealed, setRevealed] = useState(false);
  const [copiedField, setCopiedField] = useState<"username" | "password" | null>(null);

  const { data } = credential;
  const style = CATEGORY_STYLES[data.category] ?? CATEGORY_STYLES.Other;
  const safeUrl = getSafeExternalUrl(data.url);

  const handleCopy = async (value: string, field: "username" | "password") => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      toast.success(field === "username" ? "Username copied." : "Password copied.");
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      toast.error("Unable to copy to clipboard.");
    }
  };

  return (
    <Card
      className={cn(
        "flex flex-col border border-t-4 rounded-xl bg-white dark:bg-slate-900 shadow-sm hover:shadow-md transition-shadow overflow-hidden",
        style.accent
      )}
    >
      <div className="p-4 space-y-3.5 flex-1">
        {/* Header */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                style.iconBg
              )}
            >
              {renderCategoryIcon(data.category)}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-foreground truncate">
                {data.bankName}
              </h3>
              <Badge
                variant="outline"
                className={cn("mt-0.5 text-[10px] font-semibold px-2 py-0", style.badge)}
              >
                {data.category}
              </Badge>
            </div>
          </div>

          {safeUrl && (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1.5 rounded-md text-muted-foreground hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors shrink-0"
              title="Open website"
              aria-label={`Open ${data.bankName} website`}
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        {/* Fields */}
        <div className="space-y-2.5">
          {/* Username */}
          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                User ID
              </span>
              <span className="block text-xs font-medium text-foreground truncate mt-0.5">
                {data.username}
              </span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
              onClick={() => handleCopy(data.username, "username")}
              title="Copy username"
            >
              {copiedField === "username" ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>

          {/* Password */}
          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 px-3 py-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Password
              </span>
              <span className="block text-xs font-mono font-medium text-foreground truncate mt-0.5">
                {revealed ? data.password : "••••••••••••"}
              </span>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                onClick={() => setRevealed((v) => !v)}
                title={revealed ? "Hide password" : "Show password"}
                aria-label={revealed ? "Hide password" : "Show password"}
              >
                {revealed ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                onClick={() => handleCopy(data.password, "password")}
                title="Copy password"
              >
                {copiedField === "password" ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </Button>
            </div>
          </div>
        </div>

        <p className="text-[11px] text-muted-foreground tabular-nums">
          Updated {formatDateDisplay(credential.updatedAt)}
        </p>
      </div>

      {/* Footer Actions */}
      <div className="px-4 py-2.5 border-t bg-slate-50/70 dark:bg-slate-900/60 flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2.5 text-xs font-medium gap-1 text-indigo-700 hover:text-indigo-800 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/40"
          onClick={() => onView(credential)}
        >
          <Eye className="h-3.5 w-3.5" />
          View
        </Button>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40"
            onClick={() => onEdit(credential)}
            title="Edit credential"
            aria-label={`Edit ${data.bankName}`}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            onClick={() => onDelete(credential)}
            title="Delete credential"
            aria-label={`Delete ${data.bankName}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </Card>
  );
}

