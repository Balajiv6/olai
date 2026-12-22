import { Router, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { parseSavingsPlan, parseLoanCalculation } from '../services/excelParser';
import { readWorkbook, ReadWorkbook } from '../services/xlsxIO';
import { AppData, Income, IndiaExpense, ConstructionTransaction, TodoItem } from '../types';
import { DATA_DIR } from '../config';

const router = Router();

/**
 * Uploads are parsed in memory and never written to disk. Only .xlsx files up to 5 MB are accepted.
 * Parsing uses exceljs (formulas are never evaluated) and is limited to authenticated users,
 * size-capped input, a zip-signature check and a row cap (MAX_SHEET_ROWS).
 */
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 2 },
  fileFilter: (_req, file, cb) => {
    if (path.extname(file.originalname).toLowerCase() === '.xlsx') cb(null, true);
    else cb(new Error('FILE_TYPE_NOT_ALLOWED'));
  },
});

/** An .xlsx file is a zip archive: it must start with the "PK" signature. */
function looksLikeXlsx(buf: Buffer): boolean {
  return buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
}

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

function readAppData(username?: string): AppData | null {
  const dataFile = getDataFilePath(username);
  try {
    if (fs.existsSync(dataFile)) {
      return JSON.parse(fs.readFileSync(dataFile, 'utf-8'));
    }
  } catch {
    // ignore
  }
  return null;
}

function writeAppData(data: AppData, username?: string): void {
  const dataFile = getDataFilePath(username);
  const dir = path.dirname(dataFile);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(dataFile, JSON.stringify(data, null, 2));
}

function getDefaultAppData(): AppData {
  return {
    income: [],
    totalIncome: 0,
    expenses: [],
    expensePeriods: [
      { id: 'period1', name: 'Period 1' },
      { id: 'period2', name: 'Period 2' },
    ],
    activePeriodId: 'period2',
    savingsGoals: [],
    savingsStatus: [],
    indiaExpenses: [],
    loanTransactions: [],
    homeLoan: {} as any,
    constructionTransactions: [],
    constructionSummary: {} as any,
    emiSchedule: [],
    actualExpenses: [],
    todos: [],
    personalInfo: [],
    credentials: [],
    fitnessEntries: [],
    notes: [],
    workoutPlans: [],
    settings: {
      eurToInrRate: 95,
      displayCurrency: 'EUR',
      appName: 'Olai',
      users: [],
      configDropdowns: {
        expenseCategories: [],
        todoCategories: [],
        personalInfoTypes: ['Bank info', 'ID card', 'Other'],
        credentialTypes: ['Bank', 'EB', 'WIFI', 'Utilities', 'Debit Card', 'Credit Card', 'Other'],
        fitnessFields: [],
        customCostCategories: [],
        noteCategories: [],
        benefitTypes: ['Food Card', 'Transport Allowance', 'Medical Benefits', 'Housing Allowance', 'Child Care'],        familyMembers: [],      },
    },
  };
}

// Parse human-readable sheets from an exported Excel file and overlay onto appData
function parseHumanReadableSheets(wb: ReadWorkbook, appData: AppData): AppData {
  const data = { ...appData };

  // Income sheet
  if (wb.SheetNames.includes('Income')) {
    const rows = wb.sheet('Income')!.toJson<any>();
    if (rows.length > 0) {
      data.income = rows.map((r: any) => {
        const foodCardAmount = Number(r['Food Card']) || 0;
        const benefits = foodCardAmount > 0 
          ? [{ type: 'Food Card', amount: foodCardAmount }] 
          : [];
        
        return {
          name: r.Name || '',
          salary: Number(r.Salary) || 0,
          benefits,
        };
      });
      data.totalIncome = data.income.reduce((s, i) => s + i.salary + (i.benefits?.reduce((sb, b) => sb + b.amount, 0) || 0), 0);
    }
  }

  // India Expenses sheet
  if (wb.SheetNames.includes('India Expenses')) {
    const rows = wb.sheet('India Expenses')!.toJson<any>();
    if (rows.length > 0) {
      data.indiaExpenses = rows.map((r: any) => ({
        name: r.Name || '',
        amount: Number(r['Amount (INR)']) || 0,
        source: (r.Source || 'salary') as IndiaExpense['source'],
      }));
    }
  }

  // Savings Goals sheet
  if (wb.SheetNames.includes('Savings Goals')) {
    const rows = wb.sheet('Savings Goals')!.toJson<any>();
    if (rows.length > 0) {
      // Update existing goals by title or create new ones
      rows.forEach((r: any) => {
        const existing = data.savingsGoals.find(g => g.title === r.Title);
        if (existing) {
          existing.targetAmount = Number(r['Target Amount']) || existing.targetAmount;
          existing.priority = Number(r.Priority) ?? existing.priority;
          existing.isAchieved = r['Is Achieved'] === 'Yes';
          existing.amountSavedSoFar = Number(r['Amount Saved']) ?? existing.amountSavedSoFar;
          existing.remainingAmount = Number(r.Remaining) ?? existing.remainingAmount;
          existing.currency = (r.Currency || existing.currency) as 'EUR' | 'INR';
        }
      });
    }
  }

  // Transactions sheet
  if (wb.SheetNames.includes('Transactions')) {
    const rows = wb.sheet('Transactions')!.toJson<any>();
    if (rows.length > 0) {
      data.constructionTransactions = rows.map((r: any) => ({
        type: r.Type || '',
        amount: Number(r.Amount) || 0,
        date: r.Date ? String(r.Date) : '',
        status: (r.Status || 'Yet to be paid') as ConstructionTransaction['status'],
      }));
    }
  }

  // Home Loan / Loans sheet (accept both names for backward compatibility)
  const loanSheetName = wb.SheetNames.find(n => n === 'Home Loan' || n === 'Loans');
  if (loanSheetName) {
    const rows = wb.sheet(loanSheetName)!.toJson<any>();
    if (rows.length > 0 && data.homeLoan) {
      const genericFields: Record<string, string> = {
        'Loan Sanctioned': 'loanSanctioned',
        'Interest Rate': 'interestRate',
        'Loan Tenure (months)': 'loanTenureMonths',
        'EMI (INR)': 'emiAmount',
      };
      const propertyFields: Record<string, string> = {
        'EMI (EUR)': 'emiInEuro',
        'Total Cost For Plot': 'totalCostForPlot',
        'Total Construction Cost': 'totalConstructionCost',
        'Total Interior Cost': 'totalInteriorCost',
        'Total Project Cost': 'totalProjectCost',
      };
      if (!data.homeLoan.propertyLoan) data.homeLoan.propertyLoan = {};
      rows.forEach((r: any) => {
        const genericKey = genericFields[r.Field];
        if (genericKey && r.Value !== undefined) {
          (data.homeLoan as any)[genericKey] = Number(r.Value) || 0;
        }
        const propKey = propertyFields[r.Field];
        if (propKey && r.Value !== undefined) {
          (data.homeLoan!.propertyLoan as any)[propKey] = Number(r.Value) || 0;
        }
      });
    }
  }

  // Settings sheet
  if (wb.SheetNames.includes('Settings')) {
    const rows = wb.sheet('Settings')!.toJson<any>();
    if (rows.length > 0) {
      rows.forEach((r: any) => {
        if (r.Field === 'EUR to INR Rate' && r.Value) {
          data.settings.eurToInrRate = Number(r.Value) || data.settings.eurToInrRate;
        }
        if (r.Field === 'Display Currency' && r.Value) {
          data.settings.displayCurrency = r.Value as 'EUR' | 'INR';
        }
      });
    }
  }

  // TODO sheet
  if (wb.SheetNames.includes('TODO')) {
    const rows = wb.sheet('TODO')!.toJson<any>();
    if (rows.length > 0) {
      data.todos = rows.map((r: any) => ({
        id: Math.random().toString(36).substring(2, 10),
        name: r.Name || '',
        priority: (r.Priority || 'medium') as TodoItem['priority'],
        status: (r.Status || 'yet to start') as TodoItem['status'],
        isAppointment: false,
      }));
    }
  }

  // Fitness sheet
  if (wb.SheetNames.includes('Fitness')) {
    const rows = wb.sheet('Fitness')!.toJson<any>();
    if (rows.length > 0) {
      data.fitnessEntries = rows.map((r: any) => ({
        id: Math.random().toString(36).substring(2, 10),
        person: r.Person || '',
        date: r.Date ? String(r.Date) : new Date().toISOString(),
        height: r['Height (cm)'] ? Number(r['Height (cm)']) : undefined,
        weight: r['Weight (kg)'] ? Number(r['Weight (kg)']) : undefined,
        bmi: r.BMI ? Number(r.BMI) : undefined,
        customFields: [],
      }));
    }
  }

  // Actual Expenses sheet
  if (wb.SheetNames.includes('Actual Expenses')) {
    const rows = wb.sheet('Actual Expenses')!.toJson<any>();
    if (rows.length > 0) {
      data.actualExpenses = rows.map((r: any) => ({
        name: r.Name || '',
        planned: Number(r.Planned) || 0,
        actual: r.Actual !== '' && r.Actual !== undefined ? Number(r.Actual) : null,
        month: r.Month || '',
      }));
    }
  }

  return data;
}

router.post('/', (req: Request, res: Response, next) => {
  upload.array('files', 2)(req, res, (err: any) => {
    if (err) {
      if (err.message === 'FILE_TYPE_NOT_ALLOWED') {
        res.status(415).json({ error: 'Only .xlsx files are accepted.' });
        return;
      }
      next(err);
      return;
    }
    void handleUpload(req, res);
  });
});

async function handleUpload(req: Request, res: Response): Promise<void> {
  try {
    const files = req.files as Express.Multer.File[];
    if (!files || files.length === 0) {
      res.status(400).json({ error: 'No files uploaded.' });
      return;
    }

    const username = getUsername(req);
    let appData = readAppData(username) || getDefaultAppData();

    for (const file of files) {
      const buffer = file.buffer;
      if (!looksLikeXlsx(buffer)) {
        res.status(415).json({ error: 'Only .xlsx files are accepted.' });
        return;
      }
      const name = file.originalname.toLowerCase();

      // Check if this is a re-imported exported file (has _AppData sheet)
      try {
        const wb = await readWorkbook(buffer);
        if (wb.SheetNames.includes('_AppData')) {
          const rows = wb.sheet('_AppData')!.toJson<{ part: number; data: string }>();
          if (rows.length > 0 && rows[0].data) {
            // Reassemble chunked JSON (sorted by part number)
            const jsonStr = rows
              .sort((a, b) => a.part - b.part)
              .map(r => r.data)
              .join('');
            const restored = JSON.parse(jsonStr) as AppData;
            appData = { ...appData, ...restored };
          }
          // Also parse human-readable sheets to pick up user edits
          appData = parseHumanReadableSheets(wb, appData);
          continue;
        }
      } catch {
        // Not an exported file, continue with normal parsing
      }

      if (name.includes('savings') || name.includes('saving')) {
        const parsed = await parseSavingsPlan(buffer);
        appData = { ...appData, ...parsed };
      } else if (name.includes('loan')) {
        const parsed = await parseLoanCalculation(buffer);
        appData = { ...appData, ...parsed };
      } else {
        // Try to detect by sheet names
        try {
          const parsed = await parseSavingsPlan(buffer);
          appData = { ...appData, ...parsed };
        } catch {
          const parsed = await parseLoanCalculation(buffer);
          appData = { ...appData, ...parsed };
        }
      }
    }

    // Preserve settings
    if (!appData.settings) {
      appData.settings = {
        eurToInrRate: 95,
        displayCurrency: 'EUR',
        appName: 'Olai',
        users: [],
        configDropdowns: {
          expenseCategories: [],
          todoCategories: [],
          personalInfoTypes: ['Bank info', 'ID card', 'Other'],
          credentialTypes: ['Bank', 'EB', 'WIFI', 'Utilities', 'Debit Card', 'Credit Card', 'Other'],
          fitnessFields: [],
          customCostCategories: [],
          noteCategories: [],
          benefitTypes: [],
          familyMembers: [],
        },
      };
    }

    writeAppData(appData, username);
    res.json({ success: true, data: appData });
  } catch (err) {
    console.error('[upload] Failed to parse Excel files:', err);
    res.status(500).json({ error: 'Failed to parse Excel files.' });
  }
}

export default router;
