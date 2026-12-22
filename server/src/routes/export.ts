import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { AppData } from '../types';
import { exportToExcel } from '../services/excelExporter';
import { DATA_DIR } from '../config';

const router = Router();

/**
 * Get the data file path for a specific user
 */
function getDataFilePath(username?: string): string {
  if (username) {
    const safeUsername = username.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
    return path.join(DATA_DIR, `appdata_${safeUsername}.json`);
  }
  return path.join(DATA_DIR, 'appdata.json');
}

/**
 * Get username from session
 */
function getUsername(req: Request): string | undefined {
  return (req.session as any)?.user?.name;
}

function migrateDataForExport(raw: any): AppData {
  // Migrate old Expense format
  if (raw.expenses && raw.expenses.length > 0 && !raw.expenses[0].amounts) {
    raw.expenses = raw.expenses.map((e: any) => ({
      name: e.name,
      amounts: {
        period1: e.amountPeriod1 || 0,
        period2: e.amountPeriod2 || 0,
      },
      source: e.source || 'salary',
    }));
  }
  if (!raw.expensePeriods) {
    raw.expensePeriods = [
      { id: 'period1', name: 'Period 1' },
      { id: 'period2', name: 'Period 2' },
    ];
  }
  if (!raw.activePeriodId) {
    raw.activePeriodId = raw.expensePeriods[raw.expensePeriods.length - 1]?.id || 'period2';
  }
  if (raw.indiaExpenses) {
    raw.indiaExpenses = raw.indiaExpenses.map((e: any) => ({
      ...e,
      source: e.source || 'salary',
    }));
  }
  // Ensure todos array
  if (!raw.todos) {
    raw.todos = [];
  }
  // Ensure personalInfo and credentials arrays
  if (!raw.personalInfo) {
    raw.personalInfo = [];
  }
  if (!raw.credentials) {
    raw.credentials = [];
  }
  // Ensure fitnessEntries
  if (!raw.fitnessEntries) {
    raw.fitnessEntries = [];
  }
  // Ensure appName
  if (raw.settings && !raw.settings.appName) {
    raw.settings.appName = 'Olai';
  }
  // Ensure customCostCategories
  if (raw.settings?.configDropdowns && !raw.settings.configDropdowns.customCostCategories) {
    raw.settings.configDropdowns.customCostCategories = [];
  }
  // Ensure availableInIndiaINR
  if (raw.constructionSummary && raw.constructionSummary.availableInIndiaINR === undefined) {
    raw.constructionSummary.availableInIndiaINR = 0;
  }
  // Migrate EMI paid field
  if (raw.emiSchedule) {
    const now = new Date();
    const cutoffDate = new Date(now.getFullYear(), now.getMonth(), 1); // earlier months count as paid
    raw.emiSchedule = raw.emiSchedule.map((e: any) => ({
      ...e,
      paid: e.paid !== undefined ? e.paid : (new Date(e.month) < cutoffDate),
    }));
  }
  return raw as AppData;
}

router.get('/', async (req: Request, res: Response) => {
  try {
    const username = getUsername(req);
    const dataFile = getDataFilePath(username);

    if (!fs.existsSync(dataFile)) {
      res.status(404).json({ error: 'No data to export.' });
      return;
    }

    const raw = JSON.parse(fs.readFileSync(dataFile, 'utf-8'));
    const data = migrateDataForExport(raw);
    const buffer = await exportToExcel(data);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    const appName = (data.settings?.appName || 'Olai').replace(/[^a-zA-Z0-9_ ]/g, '').replace(/\s+/g, '_');
    res.setHeader('Content-Disposition', `attachment; filename=${appName}_Export.xlsx`);
    res.send(buffer);
  } catch (err) {
    console.error('[export] Export failed:', err);
    res.status(500).json({ error: 'Export failed.' });
  }
});

export default router;
