import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { AppData } from '../types';
import { DATA_DIR } from '../config';
import { normalizeRate } from '../utils/rate';
import { euroSettingsDefaults, migrateToEuroOnly } from '../utils/euroMigration';
import { deleteUserAttachments } from './attachments';
import { checkSessionPin, getUserByName } from './auth';
import { AUTH_FILE, readAuth, writeAuth } from '../services/authStore';

const router = Router();

/**
 * Get the data file path for a specific user
 * Uses per-user data files for isolation
 */
function getDataFilePath(username?: string): string {
  if (username) {
    // Sanitize username for filename
    const safeUsername = username.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
    return path.join(DATA_DIR, `appdata_${safeUsername}.json`);
  }
  // Fallback to default file for backwards compatibility
  return path.join(DATA_DIR, 'appdata.json');
}

/**
 * Get username from session
 */
function getUsername(req: Request): string | undefined {
  return (req.session as any)?.user?.name;
}

function readData(username?: string): Partial<AppData> {
  const dataFile = getDataFilePath(username);
  try {
    if (fs.existsSync(dataFile)) {
      return JSON.parse(fs.readFileSync(dataFile, 'utf-8'));
    }
    // For new users, start with empty data (don't copy from default)
    // Each user gets their own isolated data
    if (username) {
      // Return empty data for new user - will be created on first write
      return {};
    }
    // Fallback: if no username, try default file for backwards compatibility
    const defaultFile = path.join(DATA_DIR, 'appdata.json');
    if (fs.existsSync(defaultFile)) {
      return JSON.parse(fs.readFileSync(defaultFile, 'utf-8'));
    }
  } catch {
    // ignore
  }
  return {};
}

function writeData(data: Partial<AppData>, username?: string): void {
  const dataFile = getDataFilePath(username);
  const dir = path.dirname(dataFile);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(dataFile, JSON.stringify(data, null, 2));
}

function migrateData(raw: any): Partial<AppData> {
  const defaultCredentialTypes = ['Bank', 'EB', 'WIFI', 'Utilities', 'Debit Card', 'Credit Card', 'Other'];

  // Migrate old expense format (amountPeriod1/2 to amounts record)
  if (raw.expenses && raw.expenses.length > 0 && raw.expenses[0].amountPeriod1 !== undefined) {
    raw.expenses = raw.expenses.map((e: any) => ({
      name: e.name,
      amounts: {
        period1: e.amountPeriod1 || 0,
        period2: e.amountPeriod2 || 0,
      },
      source: e.source || 'salary',
    }));
  }

  // Ensure expense source field
  if (raw.expenses) {
    raw.expenses = raw.expenses.map((e: any) => ({
      ...e,
      source: e.source || 'salary',
      amounts: e.amounts || {},
    }));
  }

  // Ensure india expense source field
  if (raw.indiaExpenses) {
    raw.indiaExpenses = raw.indiaExpenses.map((e: any) => ({
      ...e,
      source: e.source || 'salary',
    }));
  }

  // Enforce credential type schema: card types keep PIN/card fields, non-card keep username/password.
  if (raw.credentials && Array.isArray(raw.credentials)) {
    raw.credentials = raw.credentials.map((item: any) => {
      const isCard = item?.type === 'Debit Card' || item?.type === 'Credit Card';
      if (isCard) {
        return {
          ...item,
          username: '',
          password: '',
        };
      }
      return {
        ...item,
        pin: '',
        cardNumber: '',
        cvv: '',
        expiryDate: '',
      };
    });
  }

  // Migrate income foodCard to benefits array
  if (raw.income) {
    raw.income = raw.income.map((inc: any) => {
      // If benefits array doesn't exist but foodCard does, migrate it
      if (!inc.benefits && inc.foodCard !== undefined && inc.foodCard > 0) {
        return {
          ...inc,
          benefits: [{ type: 'Food Card', amount: inc.foodCard }],
        };
      }
      // If benefits doesn't exist, initialize as empty array
      if (!inc.benefits) {
        return { ...inc, benefits: [] };
      }
      return inc;
    });
  }

  // Migrate construction transaction status
  if (raw.constructionTransactions) {
    raw.constructionTransactions = raw.constructionTransactions.map((t: any) => ({
      ...t,
      status: t.status || 'Other',
    }));
  }

  // Ensure EMI paid field
  if (raw.emiSchedule) {
    raw.emiSchedule = raw.emiSchedule.map((e: any) => ({
      ...e,
      paid: e.paid !== undefined ? e.paid : false,
    }));
  }

  // Ensure arrays exist
  if (!raw.todos) raw.todos = [];
  if (!Array.isArray(raw.events)) raw.events = [];
  if (!raw.personalInfo) raw.personalInfo = [];
  if (!raw.credentials) raw.credentials = [];
  if (!raw.actualExpenses) raw.actualExpenses = [];
  if (!raw.budgetLimits) raw.budgetLimits = [];
  if (!raw.budgetAlerts) raw.budgetAlerts = [];
  if (!raw.fitnessEntries) raw.fitnessEntries = [];
  if (!raw.recurringExpenses) raw.recurringExpenses = [];

  // Migrate legacy bank info records to country-aware bank fields.
  if (raw.personalInfo && Array.isArray(raw.personalInfo)) {
    raw.personalInfo = raw.personalInfo.map((item: any) => {
      const isBankInfo = item?.type === 'Bank info' || item?.type === 'Bank Info';
      if (!isBankInfo) return item;

      const routingCode = String(item.bankRoutingCode || item.ifscCode || '').trim().toUpperCase();
      const inferredCountry = String(item.bankCountry || (item.ifscCode ? 'India' : 'Other')).trim();
      const normalizedCountry = inferredCountry.toLowerCase();
      let routingLabel = item.bankRoutingCodeLabel || 'Routing / Bank Code';

      if (normalizedCountry.includes('india')) routingLabel = 'IFSC Code';
      else if (normalizedCountry.includes('belgium')) routingLabel = 'National Bank Code';
      else if (normalizedCountry.includes('united kingdom') || normalizedCountry.includes('uk')) routingLabel = 'Sort Code';
      else if (normalizedCountry.includes('united states') || normalizedCountry.includes('usa')) routingLabel = 'Routing Number';
      else if (normalizedCountry.includes('canada')) routingLabel = 'Transit / Institution Code';

      return {
        ...item,
        bankCountry: inferredCountry || 'Other',
        bankRoutingCodeLabel: routingLabel,
        bankRoutingCode: routingCode,
        ifscCode: routingLabel === 'IFSC Code' ? routingCode : item.ifscCode,
        iban: item.iban ? String(item.iban).trim().toUpperCase() : item.iban,
        swiftBic: item.swiftBic ? String(item.swiftBic).trim().toUpperCase() : item.swiftBic,
      };
    });
  }

  // Migrate todo items to include isAppointment
  if (raw.todos) {
    raw.todos = raw.todos.map((t: any) => ({
      ...t,
      isAppointment: t.isAppointment || false,
    }));
  }

  // Migrate homeLoan to include new EMI calculator fields
  if (raw.homeLoan) {
    if (raw.homeLoan.loanPrincipal === undefined) {
      raw.homeLoan.loanPrincipal = raw.homeLoan.loanSanctioned || 0;
    }
    if (raw.homeLoan.annualInterestRate === undefined) {
      raw.homeLoan.annualInterestRate = raw.homeLoan.interestRate || 0;
    }
    // Rates are stored as decimals (0.09 = 9%); convert percentages left by older data or Excel imports.
    raw.homeLoan.annualInterestRate = normalizeRate(raw.homeLoan.annualInterestRate);
    if (raw.homeLoan.interestRate !== undefined) {
      raw.homeLoan.interestRate = normalizeRate(raw.homeLoan.interestRate);
    }
    if (raw.homeLoan.loanStartDate === undefined) {
      raw.homeLoan.loanStartDate = '';
    }
    if (raw.homeLoan.useCalculatedEMI === undefined) {
      raw.homeLoan.useCalculatedEMI = false;
    }

    // P2-7: migrate flat property fields into propertyLoan sub-object
    const hl = raw.homeLoan;
    if (!hl.propertyLoan && (
      hl.plotAreaSqft !== undefined || hl.plotSubCosts !== undefined || hl.emiInRupees !== undefined
    )) {
      hl.propertyLoan = {
        plotAreaSqft: hl.plotAreaSqft,
        guidedValuePerSqft: hl.guidedValuePerSqft,
        promoterValuePerSqft: hl.promoterValuePerSqft,
        loanConstructionEstimation: hl.loanConstructionEstimation,
        actualConstructionEstimation: hl.actualConstructionEstimation,
        landConstructionSqft: hl.landConstructionSqft,
        additionalLoanAmount: hl.additionalLoanAmount,
        amountForGoldLoan: hl.amountForGoldLoan,
        amountReleasedForPlot: hl.amountReleasedForPlot,
        extraAmountPaidForLand: hl.extraAmountPaidForLand,
        extraCostRegistration: hl.extraCostRegistration,
        totalCostForPlot: hl.totalCostForPlot,
        loanAmountInLock: hl.loanAmountInLock,
        amountPaidFromLoan: hl.amountPaidFromLoan,
        extraCostConstruction: hl.extraCostConstruction,
        amountFromBelgium: hl.amountFromBelgium,
        totalConstructionCost: hl.totalConstructionCost,
        possibleExtraWeatherTail: hl.possibleExtraWeatherTail,
        possibleExtraInterior: hl.possibleExtraInterior,
        totalProjectCost: hl.totalProjectCost,
        emiInRupees: hl.emiInRupees,
        emiInEuro: hl.emiInEuro,
        plotSubCosts: hl.plotSubCosts,
        constructionSubCosts: hl.constructionSubCosts,
        interiorCosts: hl.interiorCosts,
        totalInteriorCost: hl.totalInteriorCost,
      };
      // Populate generic emiAmount from legacy emiInRupees
      if (hl.emiAmount === undefined && hl.emiInRupees !== undefined) {
        hl.emiAmount = hl.emiInRupees;
      }
    }
  }

  // A-6: normalize fitness/workout person to General full name when available.
  const fullName = String(raw?.settings?.userName || '').trim();
  if (fullName) {
    if (Array.isArray(raw.fitnessEntries)) {
      raw.fitnessEntries = raw.fitnessEntries.map((entry: any) => ({ ...entry, person: fullName }));
    }
    if (Array.isArray(raw.workoutPlans)) {
      raw.workoutPlans = raw.workoutPlans.map((plan: any) => ({ ...plan, person: fullName }));
    }
  }

  // Ensure settings exist with all fields
  if (!raw.settings) {
    // Brand-new data: euro only (Belgium), no region setup step.
    raw.settings = {
      ...euroSettingsDefaults(),
      appName: '',
      users: [],
      configDropdowns: {
        expenseCategories: [],
        todoCategories: [],
        personalInfoTypes: ['Bank info', 'ID card', 'Other'],
        credentialTypes: defaultCredentialTypes,
        fitnessFields: [],
        customCostCategories: [],
        benefitTypes: ['Food Card', 'Transport Allowance', 'Medical Benefits', 'Housing Allowance', 'Child Care'],
        familyMembers: ['Self', 'Spouse', 'Child 1', 'Child 2', 'Parent 1'],
      },
    };
  } else {
    // Ensure new settings fields
    if (!raw.settings.users) raw.settings.users = [];
    if (!raw.settings.configDropdowns) {
      raw.settings.configDropdowns = {
        expenseCategories: [],
        todoCategories: [],
        personalInfoTypes: ['Bank info', 'ID card', 'Other'],
        credentialTypes: defaultCredentialTypes,
        fitnessFields: [],
        noteCategories: [],
        customCostCategories: [],
        benefitTypes: ['Food Card', 'Transport Allowance', 'Medical Benefits', 'Housing Allowance', 'Child Care'],
        familyMembers: ['Self', 'Spouse', 'Child 1', 'Child 2', 'Parent 1'],
      };
    } else {
      // Ensure all dropdown fields exist
      const cd = raw.settings.configDropdowns;
      if (!cd.expenseCategories) cd.expenseCategories = [];
      if (!cd.todoCategories) cd.todoCategories = [];
      if (!cd.personalInfoTypes) cd.personalInfoTypes = ['Bank info', 'ID card', 'Other'];
      if (!cd.credentialTypes) {
        cd.credentialTypes = defaultCredentialTypes;
      } else {
        defaultCredentialTypes.forEach((type) => {
          if (!cd.credentialTypes.includes(type)) cd.credentialTypes.push(type);
        });
      }
      if (!cd.fitnessFields) cd.fitnessFields = [];
      if (!cd.noteCategories) cd.noteCategories = [];
      if (!cd.customCostCategories) cd.customCostCategories = [];
      if (!cd.benefitTypes) cd.benefitTypes = ['Food Card', 'Transport Allowance', 'Medical Benefits', 'Housing Allowance', 'Child Care'];
      
      // Auto-detect family members from existing personalInfo and credentials if not set
      if (!cd.familyMembers) {
        const existingMembers = new Set<string>();
        
        // Extract from personalInfo.belongsTo
        if (raw.personalInfo && Array.isArray(raw.personalInfo)) {
          raw.personalInfo.forEach((item: any) => {
            if (item.belongsTo && typeof item.belongsTo === 'string') {
              existingMembers.add(item.belongsTo);
            }
          });
        }
        
        // Extract from credentials.belongsTo
        if (raw.credentials && Array.isArray(raw.credentials)) {
          raw.credentials.forEach((item: any) => {
            if (item.belongsTo && typeof item.belongsTo === 'string') {
              existingMembers.add(item.belongsTo);
            }
          });
        }
        
        // Use detected members if any, otherwise use defaults (limit to max 5)
        cd.familyMembers = existingMembers.size > 0
          ? Array.from(existingMembers).slice(0, 5)
          : ['Self', 'Spouse', 'Child 1', 'Child 2', 'Parent 1'];
      }
    }
  }

  // Euro only: secondary-region data (expenses, goals, loan, rate) is converted once; see utils/euroMigration.ts.
  return migrateToEuroOnly(raw).data;
}

// GET /api/data
router.get('/', (req: Request, res: Response) => {
  const username = getUsername(req);
  const raw = readData(username);
  const data = migrateData(raw);
  res.json(data);
});

// PUT /api/data
router.put('/', (req: Request, res: Response) => {
  const username = getUsername(req);
  const current = readData(username);
  const migrated = migrateData(current);
  // A stale client may still send the secondary-region fields: migrate the merged document again.
  const updated = migrateToEuroOnly({ ...migrated, ...req.body }).data;
  writeData(updated, username);
  res.json({ success: true });
});

// DELETE /api/data: erase everything of this user ("delete all my data"): the data file, attachments, the user
// record (PIN hash, recovery email) and the session. Needs the PIN again, checked here and not only in the UI.
router.delete('/', async (req: Request, res: Response) => {
  const username = getUsername(req);
  const pin = req.body?.pin;
  if (typeof pin !== 'string' || pin.length === 0) {
    res.status(400).json({ error: 'PIN is required.' });
    return;
  }

  const auth = readAuth();
  const user = auth ? getUserByName(auth, username) : null;
  const hash = user?.pinHash ?? auth?.pinHash;
  if (!auth || !hash) {
    res.status(400).json({ error: 'PIN not set up.' });
    return;
  }
  const pinResult = await checkSessionPin(req, res, pin, hash);
  if (pinResult === 'locked') return;
  if (pinResult !== 'ok') {
    res.status(401).json({ error: 'Invalid PIN.' });
    return;
  }

  fs.rmSync(getDataFilePath(username), { force: true });
  deleteUserAttachments(username);

  // Remove the user record. With nobody left the whole auth file goes, so the app starts at first-time setup.
  const sameUser = (name: unknown) => String(name || '').trim().toLowerCase() === String(user?.name || '').trim().toLowerCase();
  const remaining = user ? (auth.users ?? []).filter((u) => !sameUser(u.name)) : [];
  if (remaining.length === 0) {
    fs.rmSync(AUTH_FILE, { force: true });
  } else {
    writeAuth({ ...auth, users: remaining, pinHash: remaining[0].pinHash });
  }

  req.session.destroy((err) => {
    res.clearCookie('connect.sid');
    if (err) {
      res.status(500).json({ error: 'Data erased, but the session could not be closed. Close the browser.' });
      return;
    }
    res.json({ success: true });
  });
});

export default router;
