import { prisma } from "@/lib/db/prisma";
import { TransactionType, CategoryType } from "@prisma/client";
import { getBudgetStatus, BudgetStatus } from "@/constants/budget";
import { roundMoney } from "@/lib/utils";

export interface DashboardSummaryData {
  totalIncome: number;
  totalExpense: number;
  netSavings: number;
  savingsRate: number;
  transactionCount: number;
}

export interface CategoryExpenseBreakdown {
  categoryId: string;
  name: string;
  amount: number;
  percentage: number;
}

export interface MonthlyComparisonData {
  month: string; // e.g. "Oct 2026"
  monthKey: string; // e.g. "2026-10"
  income: number;
  expense: number;
  net: number;
}

export interface DashboardHighlights {
  highestSpendingCategory: { name: string; amount: number } | null;
  largestTransaction: {
    id: string;
    amount: number;
    type: TransactionType;
    categoryName: string;
    date: Date;
  } | null;
}

export interface DashboardBudgetSummary {
  month: string;
  totalBudget: number;
  totalSpent: number;
  totalRemaining: number;
  percentUsed: number;
  status: BudgetStatus;
  overBudgetCount: number;
}

/**
 * Calculate Summary Metrics for Date Range
 */
export async function getDashboardSummary(
  userId: string,
  startDate: Date,
  endDate: Date
): Promise<DashboardSummaryData> {
  const whereCondition = {
    userId,
    date: {
      gte: startDate,
      lte: endDate,
    },
  };

  const [aggregateSummary, transactionCount] = await Promise.all([
    prisma.transaction.groupBy({
      by: ["type"],
      where: whereCondition,
      _sum: { amount: true },
    }),
    prisma.transaction.count({ where: whereCondition }),
  ]);

  let totalIncome = 0;
  let totalExpense = 0;

  for (const group of aggregateSummary) {
    if (group.type === TransactionType.INCOME) {
      totalIncome = roundMoney(group._sum.amount || 0);
    } else if (group.type === TransactionType.EXPENSE) {
      totalExpense = roundMoney(group._sum.amount || 0);
    }
  }

  const netSavings = roundMoney(totalIncome - totalExpense);
  const savingsRate =
    totalIncome > 0 ? Math.max(0, Math.round((netSavings / totalIncome) * 1000) / 10) : 0;

  return {
    totalIncome,
    totalExpense,
    netSavings,
    savingsRate,
    transactionCount,
  };
}

/**
 * Get Expense Breakdown by Category for Date Range
 */
export async function getExpensesByCategory(
  userId: string,
  startDate: Date,
  endDate: Date
): Promise<CategoryExpenseBreakdown[]> {
  const expenseGroup = await prisma.transaction.groupBy({
    by: ["categoryId"],
    where: {
      userId,
      type: TransactionType.EXPENSE,
      date: {
        gte: startDate,
        lte: endDate,
      },
    },
    _sum: {
      amount: true,
    },
    orderBy: {
      _sum: {
        amount: "desc",
      },
    },
  });

  if (expenseGroup.length === 0) return [];

  const categoryIds = expenseGroup.map((g) => g.categoryId);
  const categories = await prisma.category.findMany({
    where: { id: { in: categoryIds } },
  });
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  const totalExpense = roundMoney(
    expenseGroup.reduce((acc, g) => acc + (g._sum.amount || 0), 0)
  );

  return expenseGroup.map((group) => {
    const amount = roundMoney(group._sum.amount || 0);
    const percentage =
      totalExpense > 0 ? Math.round((amount / totalExpense) * 1000) / 10 : 0;

    return {
      categoryId: group.categoryId,
      name: categoryMap.get(group.categoryId) || "Uncategorized",
      amount,
      percentage,
    };
  });
}

/**
 * Get Historical Monthly Income vs Expense Comparison (Last N months)
 */
export async function getMonthlySummary(
  userId: string,
  monthsCount = 6
): Promise<MonthlyComparisonData[]> {
  const now = new Date();

  // Create an array of indices from (monthsCount - 1) down to 0
  const indices = Array.from({ length: monthsCount }, (_, k) => monthsCount - 1 - k);

  const promises = indices.map(async (i) => {
    const year = new Date(now.getFullYear(), now.getMonth() - i, 1).getFullYear();
    const monthIdx = new Date(now.getFullYear(), now.getMonth() - i, 1).getMonth();

    const startDate = new Date(Date.UTC(year, monthIdx, 1, 0, 0, 0, 0));
    const endDate = new Date(Date.UTC(year, monthIdx + 1, 0, 23, 59, 59, 999));

    const monthKey = `${year}-${String(monthIdx + 1).padStart(2, "0")}`;
    const monthLabel = startDate.toLocaleDateString("en-US", {
      timeZone: "UTC",
      month: "short",
      year: "numeric",
    });

    const aggregate = await prisma.transaction.groupBy({
      by: ["type"],
      where: {
        userId,
        date: {
          gte: startDate,
          lte: endDate,
        },
      },
      _sum: { amount: true },
    });

    let income = 0;
    let expense = 0;

    for (const group of aggregate) {
      if (group.type === TransactionType.INCOME) {
        income = roundMoney(group._sum.amount || 0);
      } else if (group.type === TransactionType.EXPENSE) {
        expense = roundMoney(group._sum.amount || 0);
      }
    }

    return {
      month: monthLabel,
      monthKey,
      income,
      expense,
      net: roundMoney(income - expense),
    };
  });

  return Promise.all(promises);
}

/**
 * Get Dashboard Highlights (Highest Spending Category & Largest Transaction)
 */
export async function getDashboardHighlights(
  userId: string,
  startDate: Date,
  endDate: Date
): Promise<DashboardHighlights> {
  const [highestGroup, largestTx] = await Promise.all([
    prisma.transaction.groupBy({
      by: ["categoryId"],
      where: {
        userId,
        type: TransactionType.EXPENSE,
        date: { gte: startDate, lte: endDate },
      },
      _sum: { amount: true },
      orderBy: { _sum: { amount: "desc" } },
      take: 1,
    }),
    prisma.transaction.findFirst({
      where: {
        userId,
        date: { gte: startDate, lte: endDate },
      },
      include: { category: true },
      orderBy: { amount: "desc" },
    }),
  ]);

  let highestSpendingCategory: { name: string; amount: number } | null = null;

  if (highestGroup.length > 0 && highestGroup[0]?._sum.amount) {
    const cat = await prisma.category.findUnique({
      where: { id: highestGroup[0].categoryId },
    });
    if (cat) {
      highestSpendingCategory = {
        name: cat.name,
        amount: roundMoney(highestGroup[0]._sum.amount),
      };
    }
  }

  const largestTransaction = largestTx
    ? {
        id: largestTx.id,
        amount: roundMoney(largestTx.amount),
        type: largestTx.type,
        categoryName: largestTx.category.name,
        date: largestTx.date,
      }
    : null;

  return {
    highestSpendingCategory,
    largestTransaction,
  };
}

/**
 * Get Budget Overview for Selected Month
 */
export async function getDashboardBudgetOverview(
  userId: string,
  month: string
): Promise<DashboardBudgetSummary> {
  const [yStr, mStr] = month.split("-");
  const now = new Date();
  const year = parseInt(yStr || "", 10) || now.getFullYear();
  const monthIdx = (parseInt(mStr || "", 10) || (now.getMonth() + 1)) - 1;

  const startDate = new Date(Date.UTC(year, monthIdx, 1, 0, 0, 0, 0));
  const endDate = new Date(Date.UTC(year, monthIdx + 1, 0, 23, 59, 59, 999));

  const [categories, budgets, spentGroup] = await Promise.all([
    prisma.category.findMany({
      where: {
        userId,
        active: true,
        type: { in: [CategoryType.EXPENSE, CategoryType.BOTH] },
      },
    }),
    prisma.budget.findMany({
      where: { userId, month },
    }),
    prisma.transaction.groupBy({
      by: ["categoryId"],
      where: {
        userId,
        type: TransactionType.EXPENSE,
        date: { gte: startDate, lte: endDate },
      },
      _sum: { amount: true },
    }),
  ]);

  const budgetMap = new Map(budgets.map((b) => [b.categoryId, roundMoney(b.amount)]));
  const spentMap = new Map(spentGroup.map((s) => [s.categoryId, roundMoney(s._sum.amount || 0)]));

  let rawTotalBudget = 0;
  let rawTotalSpent = 0;
  let overBudgetCount = 0;

  for (const cat of categories) {
    const bAmt = budgetMap.get(cat.id) || 0;
    const sAmt = spentMap.get(cat.id) || 0;

    rawTotalBudget += bAmt;
    rawTotalSpent += sAmt;

    if (bAmt > 0 && sAmt > bAmt) {
      overBudgetCount++;
    }
  }

  const totalBudget = roundMoney(rawTotalBudget);
  const totalSpent = roundMoney(rawTotalSpent);
  const totalRemaining = roundMoney(totalBudget - totalSpent);
  const percentUsed =
    totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 1000) / 10 : 0;
  const status = getBudgetStatus(totalBudget, percentUsed);

  return {
    month,
    totalBudget,
    totalSpent,
    totalRemaining,
    percentUsed,
    status,
    overBudgetCount,
  };
}

export interface DashboardBundle {
  summary: DashboardSummaryData;
  categoryExpenses: CategoryExpenseBreakdown[];
  monthlySummary: MonthlyComparisonData[];
  highlights: DashboardHighlights;
  budgetSummary: DashboardBudgetSummary;
}

/**
 * Single-pass Dashboard loader that replaces ~23 separate/waterfall MongoDB calls
 * with 3-4 parallel lightweight queries.
 */
export async function getDashboardData(
  userId: string,
  startDate: Date,
  endDate: Date,
  currentMonthKey: string,
  monthsCount = 12
): Promise<DashboardBundle> {
  const now = new Date();

  // Build month buckets for the trailing `monthsCount` months (oldest -> newest)
  const monthBuckets: Array<{
    month: string;
    monthKey: string;
    startMs: number;
    endMs: number;
    income: number;
    expense: number;
  }> = [];

  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getFullYear(), now.getMonth() - i, 1));
    const year = d.getUTCFullYear();
    const monthIdx = d.getUTCMonth();
    const start = Date.UTC(year, monthIdx, 1, 0, 0, 0, 0);
    const end = Date.UTC(year, monthIdx + 1, 0, 23, 59, 59, 999);
    monthBuckets.push({
      month: d.toLocaleDateString("en-US", {
        timeZone: "UTC",
        month: "short",
        year: "numeric",
      }),
      monthKey: `${year}-${String(monthIdx + 1).padStart(2, "0")}`,
      startMs: start,
      endMs: end,
      income: 0,
      expense: 0,
    });
  }

  const historyStart = new Date(monthBuckets[0]!.startMs);
  const historyEnd = new Date(monthBuckets[monthBuckets.length - 1]!.endMs);

  const [yStr, mStr] = currentMonthKey.split("-");
  const budgetYear = parseInt(yStr || "", 10) || now.getFullYear();
  const budgetMonthIdx = (parseInt(mStr || "", 10) || now.getMonth() + 1) - 1;
  const budgetStartMs = Date.UTC(budgetYear, budgetMonthIdx, 1, 0, 0, 0, 0);
  const budgetEndMs = Date.UTC(budgetYear, budgetMonthIdx + 1, 0, 23, 59, 59, 999);

  const rangeStartMs = startDate.getTime();
  const rangeEndMs = endDate.getTime();
  const rangeCoveredByHistory =
    rangeStartMs >= historyStart.getTime() && rangeEndMs <= historyEnd.getTime();

  const [categories, budgets, historyTxs, extraRangeTxs] = await Promise.all([
    prisma.category.findMany({
      where: { userId },
      select: { id: true, name: true, type: true, active: true },
    }),
    prisma.budget.findMany({
      where: { userId, month: currentMonthKey },
      select: { categoryId: true, amount: true },
    }),
    prisma.transaction.findMany({
      where: {
        userId,
        date: { gte: historyStart, lte: historyEnd },
      },
      select: { id: true, date: true, type: true, amount: true, categoryId: true },
    }),
    rangeCoveredByHistory
      ? Promise.resolve(null)
      : prisma.transaction.findMany({
          where: {
            userId,
            date: { gte: startDate, lte: endDate },
          },
          select: { id: true, date: true, type: true, amount: true, categoryId: true },
        }),
  ]);

  const categoryNameMap = new Map(categories.map((c) => [c.id, c.name]));
  const bucketByKey = new Map(monthBuckets.map((b) => [b.monthKey, b]));
  const budgetSpentMap = new Map<string, number>();

  // Aggregate monthly summary + current-month budget spending from history query
  for (const tx of historyTxs) {
    const ms = tx.date.getTime();
    const d = new Date(ms);
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const bucket = bucketByKey.get(key);
    if (bucket) {
      if (tx.type === TransactionType.INCOME) {
        bucket.income += tx.amount;
      } else {
        bucket.expense += tx.amount;
      }
    }

    if (
      tx.type === TransactionType.EXPENSE &&
      ms >= budgetStartMs &&
      ms <= budgetEndMs
    ) {
      budgetSpentMap.set(
        tx.categoryId,
        (budgetSpentMap.get(tx.categoryId) || 0) + tx.amount
      );
    }
  }

  // Aggregate selected date range metrics (summary, category breakdown, highlights)
  const rangeSource = extraRangeTxs ?? historyTxs;
  let totalIncome = 0;
  let totalExpense = 0;
  let transactionCount = 0;
  const catExpenseMap = new Map<string, number>();
  let largestTx: {
    id: string;
    amount: number;
    type: TransactionType;
    categoryName: string;
    date: Date;
  } | null = null;

  for (const tx of rangeSource) {
    const ms = tx.date.getTime();
    if (!extraRangeTxs && (ms < rangeStartMs || ms > rangeEndMs)) continue;

    transactionCount += 1;
    if (tx.type === TransactionType.INCOME) {
      totalIncome += tx.amount;
    } else {
      totalExpense += tx.amount;
      catExpenseMap.set(
        tx.categoryId,
        (catExpenseMap.get(tx.categoryId) || 0) + tx.amount
      );
    }

    if (!largestTx || tx.amount > largestTx.amount) {
      largestTx = {
        id: tx.id,
        amount: roundMoney(tx.amount),
        type: tx.type,
        categoryName: categoryNameMap.get(tx.categoryId) || "Uncategorized",
        date: tx.date,
      };
    }
  }

  totalIncome = roundMoney(totalIncome);
  totalExpense = roundMoney(totalExpense);
  const netSavings = roundMoney(totalIncome - totalExpense);
  const savingsRate =
    totalIncome > 0
      ? Math.max(0, Math.round((netSavings / totalIncome) * 1000) / 10)
      : 0;

  const categoryExpenses: CategoryExpenseBreakdown[] = Array.from(
    catExpenseMap.entries()
  )
    .map(([categoryId, rawAmount]) => {
      const amount = roundMoney(rawAmount);
      return {
        categoryId,
        name: categoryNameMap.get(categoryId) || "Uncategorized",
        amount,
        percentage:
          totalExpense > 0
            ? Math.round((amount / totalExpense) * 1000) / 10
            : 0,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const highestSpendingCategory =
    categoryExpenses.length > 0
      ? {
          name: categoryExpenses[0]!.name,
          amount: categoryExpenses[0]!.amount,
        }
      : null;

  const monthlySummary: MonthlyComparisonData[] = monthBuckets.map((b) => {
    const income = roundMoney(b.income);
    const expense = roundMoney(b.expense);
    return {
      month: b.month,
      monthKey: b.monthKey,
      income,
      expense,
      net: roundMoney(income - expense),
    };
  });

  // Compute current-month budget overview
  const budgetMap = new Map(
    budgets.map((b) => [b.categoryId, roundMoney(b.amount)])
  );
  let rawTotalBudget = 0;
  let rawTotalSpent = 0;
  let overBudgetCount = 0;

  for (const cat of categories) {
    if (
      !cat.active ||
      (cat.type !== CategoryType.EXPENSE && cat.type !== CategoryType.BOTH)
    ) {
      continue;
    }
    const bAmt = budgetMap.get(cat.id) || 0;
    const sAmt = roundMoney(budgetSpentMap.get(cat.id) || 0);
    rawTotalBudget += bAmt;
    rawTotalSpent += sAmt;
    if (bAmt > 0 && sAmt > bAmt) {
      overBudgetCount += 1;
    }
  }

  const bTotalBudget = roundMoney(rawTotalBudget);
  const bTotalSpent = roundMoney(rawTotalSpent);
  const bTotalRemaining = roundMoney(bTotalBudget - bTotalSpent);
  const bPercentUsed =
    bTotalBudget > 0
      ? Math.round((bTotalSpent / bTotalBudget) * 1000) / 10
      : 0;

  return {
    summary: {
      totalIncome,
      totalExpense,
      netSavings,
      savingsRate,
      transactionCount,
    },
    categoryExpenses,
    monthlySummary,
    highlights: {
      highestSpendingCategory,
      largestTransaction: largestTx,
    },
    budgetSummary: {
      month: currentMonthKey,
      totalBudget: bTotalBudget,
      totalSpent: bTotalSpent,
      totalRemaining: bTotalRemaining,
      percentUsed: bPercentUsed,
      status: getBudgetStatus(bTotalBudget, bPercentUsed),
      overBudgetCount,
    },
  };
}
