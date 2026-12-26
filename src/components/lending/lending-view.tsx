"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  deleteLentRecordAction,
  toggleLentRecordStatusAction,
} from "@/actions/lending";
import {
  computeLentSummary,
  getDaysOverdue,
  getDaysUntilDue,
  isLentDueToday,
  isLentOverdue,
} from "@/lib/lending";
import { cn, formatCurrency, formatDateDisplay } from "@/lib/utils";
import type { LentRecord } from "@/types";
import { PageHeader } from "@/components/layout/page-header";
import { LendingFormDialog } from "./lending-form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  HandCoins,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Wallet,
} from "lucide-react";

export type LendingFilter = "ALL" | "UNPAID" | "OVERDUE" | "PAID";
type SortField = "borrowerName" | "lentDate" | "dueDate" | "amount" | "status";
type SortDirection = "asc" | "desc";

const AVATAR_COLORS = [
  "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800",
  "bg-violet-100 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800",
  "bg-teal-100 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800",
  "bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800",
  "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
  "bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
  "bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
];

function getAvatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % AVATAR_COLORS.length;
  return AVATAR_COLORS[index] ?? AVATAR_COLORS[0]!;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]!.charAt(0)}${parts[1]!.charAt(0)}`.toUpperCase();
  }
  return name.trim().slice(0, 2).toUpperCase() || "?";
}

function getStatusRank(record: LentRecord, todayUtc: number): number {
  if (isLentOverdue(record, todayUtc)) return 0; // Overdue first
  if (record.status === "UNPAID") return 1; // Unpaid second
  return 2; // Paid last
}

interface LendingViewProps {
  records: LentRecord[];
  todayUtc: number;
  todayDateStr: string;
  initialFilter?: LendingFilter;
}

export function LendingView({
  records,
  todayUtc,
  todayDateStr,
  initialFilter = "ALL",
}: LendingViewProps) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  const [filter, setFilter] = useState<LendingFilter>(initialFilter);
  const [search, setSearch] = useState("");
  const [sortField, setSortField] = useState<SortField>("dueDate");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [formOpen, setFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<LentRecord | null>(null);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingRecord, setDeletingRecord] = useState<LentRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const summary = useMemo(
    () => computeLentSummary(records, todayUtc),
    [records, todayUtc]
  );

  const filteredAndSortedRecords = useMemo(() => {
    const query = search.trim().toLowerCase();

    const filtered = records.filter((record) => {
      if (filter === "UNPAID" && record.status !== "UNPAID") return false;
      if (filter === "OVERDUE" && !isLentOverdue(record, todayUtc)) return false;
      if (filter === "PAID" && record.status !== "PAID") return false;

      if (query) {
        const matchesName = record.borrowerName.toLowerCase().includes(query);
        const matchesNotes = (record.notes || "").toLowerCase().includes(query);
        return matchesName || matchesNotes;
      }

      return true;
    });

    const direction = sortDirection === "asc" ? 1 : -1;

    return [...filtered].sort((a, b) => {
      switch (sortField) {
        case "borrowerName":
          return a.borrowerName.localeCompare(b.borrowerName) * direction;
        case "lentDate":
          return (
            (new Date(a.lentDate).getTime() - new Date(b.lentDate).getTime()) *
            direction
          );
        case "dueDate":
          return (
            (new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()) *
            direction
          );
        case "amount":
          return (a.amount - b.amount) * direction;
        case "status": {
          const rankDiff =
            getStatusRank(a, todayUtc) - getStatusRank(b, todayUtc);
          if (rankDiff !== 0) return rankDiff * direction;
          return (
            (new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()) *
            direction
          );
        }
        default:
          return 0;
      }
    });
  }, [records, filter, search, sortField, sortDirection, todayUtc]);

  const totalItems = filteredAndSortedRecords.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedRecords = useMemo(() => {
    const startIdx = (safePage - 1) * pageSize;
    return filteredAndSortedRecords.slice(startIdx, startIdx + pageSize);
  }, [filteredAndSortedRecords, safePage, pageSize]);

  const startEntry = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endEntry = Math.min(safePage * pageSize, totalItems);

  const refreshData = () => {
    startTransition(() => router.refresh());
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection(field === "amount" || field === "lentDate" ? "desc" : "asc");
    }
    setCurrentPage(1);
  };

  const handleFilterChange = (nextFilter: LendingFilter) => {
    setFilter(nextFilter);
    setCurrentPage(1);
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setCurrentPage(1);
  };

  const handlePageSizeChange = (value: string) => {
    setPageSize(Number(value));
    setCurrentPage(1);
  };

  const handleOpenAdd = () => {
    setEditingRecord(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (record: LentRecord) => {
    setEditingRecord(record);
    setFormOpen(true);
  };

  const handleToggleStatus = async (record: LentRecord) => {
    const nextStatus = record.status === "PAID" ? "UNPAID" : "PAID";
    setTogglingId(record.id);

    const result = await toggleLentRecordStatusAction(record.id, nextStatus);
    setTogglingId(null);

    if (result.success) {
      toast.success(result.message);
      refreshData();
    } else {
      toast.error(result.message || "Failed to update payment status.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingRecord) return;
    setDeleting(true);

    const result = await deleteLentRecordAction(deletingRecord.id);
    setDeleting(false);

    if (result.success) {
      toast.success(result.message);
      setDeleteDialogOpen(false);
      setDeletingRecord(null);
      refreshData();
    } else {
      toast.error(result.message || "Failed to delete entry.");
    }
  };

  const filterTabs: {
    id: LendingFilter;
    label: string;
    count: number;
    activeClass: string;
    inactiveCountClass: string;
  }[] = [
    {
      id: "ALL",
      label: "All",
      count: records.length,
      activeClass: "bg-blue-600 text-white shadow-sm",
      inactiveCountClass: "text-blue-600 dark:text-blue-400",
    },
    {
      id: "UNPAID",
      label: "Unpaid",
      count: summary.unpaidCount,
      activeClass: "bg-amber-500 text-white shadow-sm",
      inactiveCountClass: "text-amber-600 dark:text-amber-400",
    },
    {
      id: "OVERDUE",
      label: "Overdue",
      count: summary.overdueCount,
      activeClass: "bg-rose-600 text-white shadow-sm",
      inactiveCountClass: "text-rose-600 dark:text-rose-400",
    },
    {
      id: "PAID",
      label: "Paid",
      count: summary.paidCount,
      activeClass: "bg-emerald-600 text-white shadow-sm",
      inactiveCountClass: "text-emerald-600 dark:text-emerald-400",
    },
  ];

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3.5 w-3.5 opacity-55 shrink-0" />;
    }
    return sortDirection === "asc" ? (
      <ArrowUp className="h-3.5 w-3.5 text-sky-300 shrink-0" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-sky-300 shrink-0" />
    );
  };

  const renderDueMeta = (record: LentRecord) => {
    if (record.status === "PAID") {
      return record.paidAt ? (
        <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
          Paid {formatDateDisplay(record.paidAt)}
        </span>
      ) : null;
    }

    if (isLentOverdue(record, todayUtc)) {
      const days = getDaysOverdue(record.dueDate, todayUtc);
      return (
        <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
          {days} {days === 1 ? "day" : "days"} overdue
        </span>
      );
    }

    if (isLentDueToday(record, todayUtc)) {
      return (
        <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
          Due today
        </span>
      );
    }

    const daysLeft = getDaysUntilDue(record.dueDate, todayUtc);
    return (
      <span className="text-[11px] text-slate-500 dark:text-slate-400">
        Due in {daysLeft} {daysLeft === 1 ? "day" : "days"}
      </span>
    );
  };

  const renderStatusBadge = (record: LentRecord) => {
    if (record.status === "PAID") {
      return (
        <Badge
          variant="outline"
          className="gap-1 rounded-full bg-emerald-100/80 text-emerald-800 border-emerald-300 font-semibold text-xs px-2.5 py-0.5 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
        >
          <CheckCircle2 className="h-3 w-3" />
          Paid
        </Badge>
      );
    }

    if (isLentOverdue(record, todayUtc)) {
      return (
        <Badge
          variant="outline"
          className="gap-1 rounded-full bg-rose-100/90 text-rose-700 border-rose-300 font-semibold text-xs px-2.5 py-0.5 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800"
        >
          <AlertCircle className="h-3 w-3" />
          Overdue
        </Badge>
      );
    }

    return (
      <Badge
        variant="outline"
        className="gap-1 rounded-full bg-amber-100/80 text-amber-800 border-amber-300 font-semibold text-xs px-2.5 py-0.5 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800"
      >
        <Clock className="h-3 w-3" />
        Unpaid
      </Badge>
    );
  };

  const pageNumbers = useMemo(() => {
    const pages: number[] = [];
    const maxButtons = 5;
    let start = Math.max(1, safePage - Math.floor(maxButtons / 2));
    const end = Math.min(totalPages, start + maxButtons - 1);
    if (end - start + 1 < maxButtons) {
      start = Math.max(1, end - maxButtons + 1);
    }
    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  }, [safePage, totalPages]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Money Lent"
        description="Keep track of who borrowed money from you, due dates, and repayment status. Kept separate from your ledger."
      >
        <Button
          onClick={handleOpenAdd}
          className="gap-1.5 shadow-sm bg-blue-600 hover:bg-blue-700 text-white"
        >
          <Plus className="h-4 w-4" />
          Add Entry
        </Button>
      </PageHeader>

      {/* Compact, Concise, Colored KPI Cards */}
      <div className="flex flex-wrap gap-3">
        {/* Outstanding */}
        <div className="flex items-center gap-3.5 rounded-xl border border-blue-200/90 border-l-4 border-l-blue-600 bg-gradient-to-br from-blue-50 to-white dark:from-blue-950/40 dark:to-slate-900 dark:border-blue-900/70 px-4 py-3 shadow-sm min-w-[205px]">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600/10 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400">
            <Wallet className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
              Outstanding
            </p>
            <p className="text-xl font-bold tracking-tight tabular-nums text-blue-950 dark:text-blue-50 mt-0.5">
              {formatCurrency(summary.totalOutstanding)}
            </p>
            <p className="text-[11px] font-medium text-blue-600/80 dark:text-blue-300/80 mt-0.5">
              {summary.unpaidCount}{" "}
              {summary.unpaidCount === 1 ? "unpaid entry" : "unpaid entries"}
            </p>
          </div>
        </div>

        {/* Overdue */}
        <div className="flex items-center gap-3.5 rounded-xl border border-rose-200/90 border-l-4 border-l-rose-500 bg-gradient-to-br from-rose-50 to-white dark:from-rose-950/40 dark:to-slate-900 dark:border-rose-900/70 px-4 py-3 shadow-sm min-w-[205px]">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400">
            <AlertCircle className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <p className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
              Overdue
            </p>
            <p className="text-xl font-bold tracking-tight tabular-nums text-rose-950 dark:text-rose-50 mt-0.5">
              {formatCurrency(summary.totalOverdue)}
            </p>
            <p className="text-[11px] font-medium text-rose-600/80 dark:text-rose-300/80 mt-0.5">
              {summary.overdueCount > 0
                ? `${summary.overdueCount} past due ${summary.overdueCount === 1 ? "date" : "dates"}`
                : "No overdue payments"}
            </p>
          </div>
        </div>

        {/* Recovered */}
        <div className="flex items-center gap-3.5 rounded-xl border border-emerald-200/90 border-l-4 border-l-emerald-500 bg-gradient-to-br from-emerald-50 to-white dark:from-emerald-950/40 dark:to-slate-900 dark:border-emerald-900/70 px-4 py-3 shadow-sm min-w-[205px]">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Recovered
            </p>
            <p className="text-xl font-bold tracking-tight tabular-nums text-emerald-950 dark:text-emerald-50 mt-0.5">
              {formatCurrency(summary.totalRecovered)}
            </p>
            <p className="text-[11px] font-medium text-emerald-600/80 dark:text-emerald-300/80 mt-0.5">
              {summary.paidCount}{" "}
              {summary.paidCount === 1 ? "settled entry" : "settled entries"}
            </p>
          </div>
        </div>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white dark:bg-slate-900 dark:border-slate-800 p-1 gap-1 shadow-sm self-start">
          {filterTabs.map((tab) => {
            const isActive = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleFilterChange(tab.id)}
                className={cn(
                  "px-3 py-1.5 rounded-md text-xs font-semibold transition-all inline-flex items-center gap-1.5",
                  isActive
                    ? tab.activeClass
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "tabular-nums text-[11px] px-1.5 py-0.2 rounded-full",
                    isActive
                      ? "bg-white/25 text-white"
                      : cn("bg-slate-100 dark:bg-slate-800 font-bold", tab.inactiveCountClass)
                  )}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="h-4 w-4 text-blue-500/80 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            placeholder="Search by name or note..."
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="pl-9 h-9 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 focus-visible:ring-blue-500 text-sm"
          />
        </div>
      </div>

      {/* Lending Table Card */}
      <Card className="overflow-hidden border border-slate-200 dark:border-slate-800 shadow-sm">
        {filteredAndSortedRecords.length > 0 ? (
          <>
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-800 hover:bg-slate-800 dark:bg-slate-950 dark:hover:bg-slate-950 border-b border-slate-700">
                  <TableHead className="px-5 py-3.5 text-white w-[24%]">
                    <button
                      type="button"
                      onClick={() => handleSort("borrowerName")}
                      className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-100 hover:text-sky-300 transition-colors"
                    >
                      <span>Name</span>
                      {renderSortIcon("borrowerName")}
                    </button>
                  </TableHead>

                  <TableHead className="px-5 py-3.5 text-white w-[14%]">
                    <button
                      type="button"
                      onClick={() => handleSort("lentDate")}
                      className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-100 hover:text-sky-300 transition-colors"
                    >
                      <span>Date Taken</span>
                      {renderSortIcon("lentDate")}
                    </button>
                  </TableHead>

                  <TableHead className="px-5 py-3.5 text-white w-[16%]">
                    <button
                      type="button"
                      onClick={() => handleSort("dueDate")}
                      className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-100 hover:text-sky-300 transition-colors"
                    >
                      <span>Due Date</span>
                      {renderSortIcon("dueDate")}
                    </button>
                  </TableHead>

                  <TableHead className="px-5 py-3.5 text-white text-right w-[13%]">
                    <button
                      type="button"
                      onClick={() => handleSort("amount")}
                      className="inline-flex items-center justify-end gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-100 hover:text-sky-300 transition-colors ml-auto"
                    >
                      <span>Amount</span>
                      {renderSortIcon("amount")}
                    </button>
                  </TableHead>

                  <TableHead className="px-5 py-3.5 text-white text-center w-[12%]">
                    <button
                      type="button"
                      onClick={() => handleSort("status")}
                      className="inline-flex items-center justify-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-100 hover:text-sky-300 transition-colors"
                    >
                      <span>Status</span>
                      {renderSortIcon("status")}
                    </button>
                  </TableHead>

                  <TableHead className="px-5 py-3.5 text-center text-xs font-bold uppercase tracking-wider text-slate-100 w-[13%]">
                    Payment
                  </TableHead>

                  <TableHead className="px-5 py-3.5 text-center text-xs font-bold uppercase tracking-wider text-slate-100 w-[8%]">
                    Actions
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {paginatedRecords.map((record) => {
                  const overdue = isLentOverdue(record, todayUtc);
                  const isToggling = togglingId === record.id;

                  return (
                    <TableRow
                      key={record.id}
                      className={cn(
                        "transition-colors border-b border-slate-100 dark:border-slate-800/80 last:border-b-0",
                        overdue
                          ? "bg-rose-50/60 hover:bg-rose-50 dark:bg-rose-950/20 dark:hover:bg-rose-950/30"
                          : "even:bg-slate-50/60 hover:bg-blue-50/40 dark:even:bg-slate-900/40 dark:hover:bg-slate-800/50"
                      )}
                    >
                      {/* Name */}
                      <TableCell className="px-5 py-3.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={cn(
                              "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-bold",
                              getAvatarColor(record.borrowerName)
                            )}
                          >
                            {getInitials(record.borrowerName)}
                          </div>
                          <div className="flex flex-col min-w-0">
                            <span className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                              {record.borrowerName}
                            </span>
                            {record.notes && (
                              <span className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                                {record.notes}
                              </span>
                            )}
                          </div>
                        </div>
                      </TableCell>

                      {/* Date Taken */}
                      <TableCell className="px-5 py-3.5 text-sm text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {formatDateDisplay(record.lentDate)}
                      </TableCell>

                      {/* Due Date */}
                      <TableCell className="px-5 py-3.5 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span
                            className={cn(
                              "text-sm font-medium tabular-nums",
                              overdue
                                ? "text-rose-700 dark:text-rose-400"
                                : "text-slate-800 dark:text-slate-200"
                            )}
                          >
                            {formatDateDisplay(record.dueDate)}
                          </span>
                          {renderDueMeta(record)}
                        </div>
                      </TableCell>

                      {/* Amount */}
                      <TableCell className="px-5 py-3.5 text-right whitespace-nowrap">
                        <span
                          className={cn(
                            "text-sm font-bold tabular-nums",
                            record.status === "PAID"
                              ? "text-emerald-600 dark:text-emerald-400"
                              : overdue
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-blue-700 dark:text-blue-300"
                          )}
                        >
                          {formatCurrency(record.amount)}
                        </span>
                      </TableCell>

                      {/* Status */}
                      <TableCell className="px-5 py-3.5 text-center whitespace-nowrap">
                        {renderStatusBadge(record)}
                      </TableCell>

                      {/* Separate Mark Paid / Unpaid Column */}
                      <TableCell className="px-5 py-3.5 text-center whitespace-nowrap">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isToggling}
                          onClick={() => handleToggleStatus(record)}
                          className={cn(
                            "h-8 px-3 text-xs font-semibold gap-1.5 rounded-full transition-colors",
                            record.status === "PAID"
                              ? "border-slate-200 bg-white text-slate-600 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-200 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-amber-950/30 dark:hover:text-amber-300"
                              : "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-600 dark:hover:text-white"
                          )}
                        >
                          {isToggling ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : record.status === "PAID" ? (
                            <>
                              <RotateCcw className="h-3.5 w-3.5" />
                              Mark unpaid
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Mark paid
                            </>
                          )}
                        </Button>
                      </TableCell>

                      {/* Three-Dots Actions Menu */}
                      <TableCell className="px-5 py-3.5 text-center whitespace-nowrap">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800"
                              aria-label={`Actions for ${record.borrowerName}`}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-36">
                            <DropdownMenuItem
                              onClick={() => handleOpenEdit(record)}
                              className="cursor-pointer gap-2 text-xs font-medium"
                            >
                              <Pencil className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                              <span>Edit</span>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => {
                                setDeletingRecord(record);
                                setDeleteDialogOpen(true);
                              }}
                              className="cursor-pointer gap-2 text-xs font-medium text-rose-600 focus:text-rose-700 focus:bg-rose-50 dark:text-rose-400 dark:focus:bg-rose-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete</span>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>

            {/* Pagination Footer */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60">
              <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
                <span className="tabular-nums">
                  Showing{" "}
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {startEntry}–{endEntry}
                  </span>{" "}
                  of{" "}
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {totalItems}
                  </span>{" "}
                  {totalItems === 1 ? "entry" : "entries"}
                </span>

                <div className="flex items-center gap-1.5">
                  <span className="hidden sm:inline">Rows:</span>
                  <Select
                    value={String(pageSize)}
                    onValueChange={handlePageSizeChange}
                  >
                    <SelectTrigger className="h-7 w-[64px] text-xs bg-white dark:bg-slate-900">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="5">5</SelectItem>
                      <SelectItem value="10">10</SelectItem>
                      <SelectItem value="20">20</SelectItem>
                      <SelectItem value="50">50</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex items-center gap-1 self-end sm:self-auto">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 bg-white dark:bg-slate-900"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  aria-label="Previous page"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>

                {pageNumbers.map((page) => (
                  <Button
                    key={page}
                    variant={page === safePage ? "default" : "outline"}
                    size="sm"
                    className={cn(
                      "h-7 min-w-[28px] px-2 text-xs tabular-nums",
                      page === safePage
                        ? "bg-blue-600 hover:bg-blue-700 text-white"
                        : "bg-white dark:bg-slate-900"
                    )}
                    onClick={() => setCurrentPage(page)}
                  >
                    {page}
                  </Button>
                ))}

                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 bg-white dark:bg-slate-900"
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  disabled={safePage >= totalPages}
                  aria-label="Next page"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </>
        ) : (
          <div className="py-16 px-4 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
              <HandCoins className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-foreground">
                {records.length === 0
                  ? "No lending entries yet"
                  : "No matching entries"}
              </h3>
              <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                {records.length === 0
                  ? "Add someone who borrowed money from you to track repayment status and get dashboard alerts when a due date passes."
                  : "Try switching the filter tab or clearing your search query."}
              </p>
            </div>
            {records.length === 0 && (
              <Button
                size="sm"
                onClick={handleOpenAdd}
                className="gap-1.5 mt-1 bg-blue-600 hover:bg-blue-700 text-white"
              >
                <Plus className="h-4 w-4" />
                Add First Entry
              </Button>
            )}
          </div>
        )}
      </Card>

      {/* Add / Edit Dialog */}
      <LendingFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        record={editingRecord}
        todayDateStr={todayDateStr}
        onSaved={refreshData}
      />

      {/* Delete Confirmation */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete entry?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove the record for{" "}
              <strong>{deletingRecord?.borrowerName}</strong> (
              {deletingRecord ? formatCurrency(deletingRecord.amount) : ""}).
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
