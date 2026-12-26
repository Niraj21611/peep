import Link from "next/link";
import { AlertCircle, ArrowRight } from "lucide-react";
import { getDaysOverdue } from "@/lib/lending";
import { formatCurrency, formatDateDisplay, roundMoney } from "@/lib/utils";
import type { LentRecord } from "@/types";
import { Button } from "@/components/ui/button";

interface OverdueLendingNoticeProps {
  records: LentRecord[];
  todayUtc: number;
}

const MAX_VISIBLE = 3;

export function OverdueLendingNotice({
  records,
  todayUtc,
}: OverdueLendingNoticeProps) {
  if (records.length === 0) return null;

  const totalOverdue = roundMoney(
    records.reduce((sum, record) => sum + record.amount, 0)
  );
  const visibleRecords = records.slice(0, MAX_VISIBLE);
  const remainingCount = records.length - visibleRecords.length;

  return (
    <section
      aria-label="Overdue payment notice"
      className="rounded-xl border border-rose-200/80 border-l-4 border-l-rose-500 bg-rose-50/40 dark:border-rose-900/60 dark:border-l-rose-500 dark:bg-rose-950/20 shadow-sm overflow-hidden"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-600 dark:bg-rose-950/70 dark:text-rose-400">
            <AlertCircle className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-tight text-foreground">
              {records.length === 1
                ? "1 payment is overdue"
                : `${records.length} payments are overdue`}
            </h2>
            <p className="text-xs text-muted-foreground">
              <span className="font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                {formatCurrency(totalOverdue)}
              </span>{" "}
              remains unpaid past its due date.
            </p>
          </div>
        </div>

        <Button
          asChild
          variant="outline"
          size="sm"
          className="h-8 text-xs font-medium gap-1.5 border-rose-200 bg-background hover:bg-rose-50 hover:text-rose-700 dark:border-rose-900 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 shrink-0 self-start sm:self-auto"
        >
          <Link href="/lending?filter=overdue">
            Review overdue
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>

      <div className="border-t border-rose-200/60 dark:border-rose-900/50 bg-background/80 divide-y divide-border/60">
        {visibleRecords.map((record) => {
          const daysOverdue = getDaysOverdue(record.dueDate, todayUtc);
          return (
            <div
              key={record.id}
              className="flex items-center justify-between gap-4 px-4 py-2.5 sm:px-5 text-sm"
            >
              <div className="min-w-0">
                <span className="font-medium text-foreground truncate block">
                  {record.borrowerName}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  Due {formatDateDisplay(record.dueDate)} ·{" "}
                  <span className="text-rose-600 dark:text-rose-400 font-medium">
                    {daysOverdue} {daysOverdue === 1 ? "day" : "days"} overdue
                  </span>
                </span>
              </div>
              <span className="font-semibold tabular-nums text-foreground shrink-0">
                {formatCurrency(record.amount)}
              </span>
            </div>
          );
        })}

        {remainingCount > 0 && (
          <div className="px-4 py-2 sm:px-5 text-xs text-muted-foreground">
            +{remainingCount} more overdue{" "}
            {remainingCount === 1 ? "payment" : "payments"} in{" "}
            <Link
              href="/lending?filter=overdue"
              className="font-medium text-foreground underline underline-offset-4 hover:text-rose-600 dark:hover:text-rose-400"
            >
              Money Lent
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}

