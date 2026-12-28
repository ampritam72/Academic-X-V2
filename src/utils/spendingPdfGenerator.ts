/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { jsPDF } from 'jspdf';
import { saveJsPdfDoc } from './fileDownloader';
import {
  formatMonthYear,
  formatReadableDate,
  formatTime12h,
  getDhakaTodayDateStr,
} from './calendarDateUtils';
import { formatBDT } from './spendingMath';
import {
  CATEGORY_META,
  PAYMENT_METHOD_META,
  type MonthlyAnalyticsSummary,
  type SpendingTransaction,
} from '../types/spending';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [26, 100, 240];
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function safeAscii(text: string): string {
  // Strip non-Latin characters that Helvetica cannot encode cleanly while keeping punctuation
  return text.replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim();
}

export async function generateSpendingReportPDF(
  analytics: MonthlyAnalyticsSummary,
  monthTransactions: SpendingTransaction[],
  studentName: string,
  includeIncome: boolean
): Promise<string> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const monthLabel = formatMonthYear(analytics.year, analytics.month);
  const generatedLabel = formatReadableDate(getDhakaTodayDateStr());
  const fileName = `Academic-X-Spending-Report-${analytics.monthKey}.pdf`;

  let y = 0;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 18) {
      doc.addPage();
      y = 18;
    }
  };

  // --- Top Cobalt Brand Header Banner ---
  doc.setFillColor(26, 100, 240);
  doc.rect(0, 0, pageWidth, 34, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('Academic X', margin, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Student Spending Report', margin, 21);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(monthLabel, pageWidth - margin, 14, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Student: ${safeAscii(studentName || 'Student')}  |  Generated: ${generatedLabel}`,
    pageWidth - margin,
    22,
    { align: 'right' }
  );

  doc.setFontSize(8);
  doc.setTextColor(219, 234, 254);
  doc.text('Currency: Bangladeshi Taka (BDT)  |  Timezone: Asia/Dhaka', margin, 29);

  y = 43;

  // --- Financial Summary KPI Cards ---
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Monthly Financial Summary', margin, y);
  y += 4;

  const kpis: { label: string; value: string; sub: string; accent: [number, number, number] }[] = [
    {
      label: 'Total Spent',
      value: formatBDT(analytics.totalExpenseMinor, { asciiCurrency: true }),
      sub: `${analytics.expenseCount} expense${analytics.expenseCount === 1 ? '' : 's'}`,
      accent: [26, 100, 240],
    },
    {
      label: 'Monthly Budget',
      value:
        analytics.budget.budgetMinor > 0
          ? formatBDT(analytics.budget.budgetMinor, { asciiCurrency: true })
          : 'Not set',
      sub:
        analytics.budget.budgetMinor > 0
          ? `${Math.round(analytics.budget.utilizationPct)}% utilized`
          : 'No cap configured',
      accent: [71, 85, 105],
    },
    {
      label: analytics.budget.status === 'exceeded' ? 'Budget Exceeded' : 'Remaining Budget',
      value:
        analytics.budget.budgetMinor <= 0
          ? 'N/A'
          : analytics.budget.status === 'exceeded'
          ? formatBDT(analytics.budget.exceededMinor, { asciiCurrency: true })
          : formatBDT(analytics.budget.remainingMinor, { asciiCurrency: true }),
      sub:
        analytics.budget.remainingDaysInMonth > 0 && analytics.budget.budgetMinor > 0
          ? `Safe limit: ${formatBDT(analytics.budget.safeDailyLimitMinor, { asciiCurrency: true })}/day`
          : analytics.budget.status === 'exceeded'
          ? 'Over monthly target'
          : 'Month complete',
      accent:
        analytics.budget.status === 'exceeded' || analytics.budget.status === 'danger'
          ? [220, 38, 38]
          : analytics.budget.status === 'warning'
          ? [217, 119, 6]
          : [16, 185, 129],
    },
  ];

  if (includeIncome) {
    kpis.push(
      {
        label: 'Total Income',
        value: formatBDT(analytics.totalIncomeMinor, { asciiCurrency: true }),
        sub: `${analytics.incomeCount} income entr${analytics.incomeCount === 1 ? 'y' : 'ies'}`,
        accent: [16, 185, 129],
      },
      {
        label: 'Net Cash Flow',
        value: formatBDT(analytics.netCashFlowMinor, { showSign: true, asciiCurrency: true }),
        sub: 'Income minus Expenses',
        accent: analytics.netCashFlowMinor >= 0 ? [16, 185, 129] : [220, 38, 38],
      }
    );
  }

  const cols = kpis.length <= 3 ? 3 : 3;
  const gap = 4;
  const cardW = (contentWidth - gap * (cols - 1)) / cols;
  const cardH = 20;

  kpis.forEach((kpi, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const cx = margin + col * (cardW + gap);
    const cy = y + row * (cardH + 3.5);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(cx, cy, cardW, cardH, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label.toUpperCase(), cx + 3.5, cy + 5.5);

    doc.setFontSize(11);
    doc.setTextColor(...kpi.accent);
    doc.text(kpi.value, cx + 3.5, cy + 12.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.sub, cx + 3.5, cy + 17);
  });

  const kpiRows = Math.ceil(kpis.length / cols);
  y += kpiRows * (cardH + 3.5) + 6;

  // --- Spending by Category ---
  ensureSpace(35);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Spending by Category', margin, y);
  y += 5;

  if (analytics.categoryBreakdown.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('No expenses recorded for this month.', margin, y + 2);
    y += 10;
  } else {
    analytics.categoryBreakdown.forEach((item) => {
      ensureSpace(10);
      const [r, g, b] = hexToRgb(item.hex);

      doc.setFillColor(r, g, b);
      doc.circle(margin + 2, y + 2.2, 1.5, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      doc.setTextColor(15, 23, 42);
      doc.text(item.label, margin + 6, y + 3.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.3);
      doc.setTextColor(71, 85, 105);
      const rightText = `${formatBDT(item.amountMinor, { asciiCurrency: true })}  (${item.percentage.toFixed(1)}%)  |  ${item.count}x`;
      doc.text(rightText, pageWidth - margin, y + 3.2, { align: 'right' });

      // Progress track
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(margin + 6, y + 4.8, contentWidth - 6, 2.2, 1, 1, 'F');
      doc.setFillColor(r, g, b);
      const fillW = Math.max(1.5, ((contentWidth - 6) * Math.min(100, item.percentage)) / 100);
      doc.roundedRect(margin + 6, y + 4.8, fillW, 2.2, 1, 1, 'F');

      y += 9.5;
    });
    y += 3;
  }

  // --- Key Smart Insights ---
  ensureSpace(34);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Key Insights', margin, y);
  y += 4;

  const insightLines: string[] = [
    `Daily Average Spend: ${formatBDT(analytics.averageDailySpendMinor, { asciiCurrency: true })}/day (across ${analytics.elapsedDays} elapsed day${analytics.elapsedDays === 1 ? '' : 's'}).`,
    analytics.highestCategory
      ? `Highest Category: ${analytics.highestCategory.label} at ${formatBDT(analytics.highestCategory.amountMinor, { asciiCurrency: true })} (${Math.round(analytics.highestCategory.percentage)}% of monthly spend).`
      : 'Highest Category: No expenses logged yet.',
    analytics.busiestDay
      ? `Busiest Spending Day: ${formatReadableDate(analytics.busiestDay.dateStr)} (${formatBDT(analytics.busiestDay.expenseMinor, { asciiCurrency: true })}).`
      : 'Busiest Spending Day: No expenses logged yet.',
    analytics.mostUsedPaymentMethod
      ? `Most Used Payment Method: ${PAYMENT_METHOD_META[analytics.mostUsedPaymentMethod.method].label} (${analytics.mostUsedPaymentMethod.count} transactions).`
      : 'Most Used Payment Method: None recorded.',
  ];

  if (analytics.comparison.available) {
    const pctText =
      analytics.comparison.deltaPct !== null
        ? `${analytics.comparison.deltaPct >= 0 ? '+' : ''}${Math.round(analytics.comparison.deltaPct)}%`
        : 'New activity';
    insightLines.push(
      `Month-over-Month (${safeAscii(analytics.comparison.periodLabel)}): ${pctText} (${formatBDT(analytics.comparison.previousPeriodMinor, { asciiCurrency: true })} -> ${formatBDT(analytics.comparison.currentPeriodMinor, { asciiCurrency: true })}).`
    );
  }

  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(191, 219, 254);
  const boxHeight = insightLines.length * 5.4 + 6;
  doc.roundedRect(margin, y, contentWidth, boxHeight, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(30, 41, 59);
  insightLines.forEach((line, i) => {
    doc.text(`-  ${safeAscii(line)}`, margin + 4, y + 5.5 + i * 5.4);
  });

  y += boxHeight + 8;

  // --- Transaction History Table ---
  ensureSpace(24);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Transaction History (${monthTransactions.length})`, margin, y);
  y += 4.5;

  const drawTableHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentWidth, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    doc.text('DATE & TIME', margin + 2, y + 4.7);
    doc.text('CATEGORY', margin + 38, y + 4.7);
    doc.text('METHOD', margin + 74, y + 4.7);
    doc.text('NOTE', margin + 98, y + 4.7);
    doc.text('AMOUNT', pageWidth - margin - 2, y + 4.7, { align: 'right' });
    y += 8.2;
  };

  if (monthTransactions.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('No transactions recorded during this month.', margin, y + 3);
  } else {
    drawTableHeader();
    const sorted = [...monthTransactions].sort((a, b) => b.occurredAt - a.occurredAt);

    sorted.forEach((tx, index) => {
      if (y > pageHeight - 20) {
        doc.addPage();
        y = 18;
        drawTableHeader();
      }

      if (index % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y - 3.6, contentWidth, 6.4, 'F');
      }

      const catLabel = CATEGORY_META[tx.categoryId]?.shortLabel || 'Others';
      const pmLabel = PAYMENT_METHOD_META[tx.paymentMethod]?.label || 'Cash';
      const noteClean = safeAscii(tx.note || '-');
      const shortNote = noteClean.length > 34 ? `${noteClean.slice(0, 32)}..` : noteClean;
      const amtSigned =
        tx.type === 'income'
          ? `+${formatBDT(tx.amountMinor, { asciiCurrency: true })}`
          : `-${formatBDT(tx.amountMinor, { asciiCurrency: true })}`;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(51, 65, 85);
      doc.text(`${tx.transactionDate} ${formatTime12h(tx.transactionTime)}`, margin + 2, y);
      doc.text(catLabel, margin + 38, y);
      doc.text(pmLabel, margin + 74, y);
      doc.text(shortNote, margin + 98, y);

      doc.setFont('helvetica', 'bold');
      if (tx.type === 'income') {
        doc.setTextColor(16, 185, 129);
      } else {
        doc.setTextColor(15, 23, 42);
      }
      doc.text(amtSigned, pageWidth - margin - 2, y, { align: 'right' });

      y += 6.4;
    });
  }

  // --- Footer Pagination ---
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text('Academic X Student Spending Tracker', margin, pageHeight - 8);
    doc.text(`Page ${p} of ${pageCount}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
  }

  void saveJsPdfDoc(doc, fileName);
  return fileName;
}
