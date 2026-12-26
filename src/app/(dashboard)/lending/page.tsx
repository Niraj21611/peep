import { requireUser } from "@/lib/auth/session";
import { getLentRecordsByUserId } from "@/lib/db/lending";
import { getTodayUtcMidnight } from "@/lib/lending";
import { formatDateForInput } from "@/lib/utils";
import { LendingView, type LendingFilter } from "@/components/lending/lending-view";

interface LendingPageProps {
  searchParams: Promise<{
    filter?: string;
  }>;
}

const VALID_FILTERS = new Set<LendingFilter>(["ALL", "UNPAID", "OVERDUE", "PAID"]);

export default async function LendingPage({ searchParams }: LendingPageProps) {
  const user = await requireUser();
  const params = await searchParams;

  const records = await getLentRecordsByUserId(user.id);
  const todayUtc = getTodayUtcMidnight();
  const todayDateStr = formatDateForInput(new Date(todayUtc));

  const rawFilter = params.filter?.toUpperCase() as LendingFilter | undefined;
  const initialFilter: LendingFilter =
    rawFilter && VALID_FILTERS.has(rawFilter) ? rawFilter : "ALL";

  return (
    <LendingView
      records={records}
      todayUtc={todayUtc}
      todayDateStr={todayDateStr}
      initialFilter={initialFilter}
    />
  );
}

