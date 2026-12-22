/**
 * Centralized validation utilities
 * All validation rules based on approved requirements
 */

export interface ValidationResult {
  isValid: boolean;
  error?: string;
}

/**
 * Validates that a string contains only letters and spaces (no numbers)
 */
export const validateTextOnly = (value: string): boolean => {
  return /^[a-zA-Z\s]+$/.test(value);
};

/**
 * Free-text titles (task, appointment, note): unicode letters/marks, digits, spaces and common punctuation.
 * Rejects control characters and angle brackets so no markup can be entered.
 */
export const validateTitleText = (value: string): boolean => {
  return /^[\p{L}\p{M}\p{Nd}\s.,!?'\u2019:;/&#()@+%-]+$/u.test(value) && !/[\p{Cc}<>]/u.test(value);
};

/**
 * Validates that a string contains only alphanumeric characters
 */
export const validateAlphanumeric = (value: string): boolean => {
  return /^[a-zA-Z0-9]+$/.test(value);
};

/**
 * Validates email format
 */
export const validateEmail = (email: string): boolean => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

/**
 * Validates phone number (10-15 digits with optional + and spaces)
 */
export const validatePhone = (phone: string): boolean => {
  const cleanPhone = phone.replace(/[\s+]/g, '');
  return /^\d{10,15}$/.test(cleanPhone);
};

/**
 * Validates IFSC code format (4 letters + 7 digits) or generic routing code
 */
export const validateIFSC = (code: string): boolean => {
  // Indian IFSC format
  if (/^[A-Z]{4}\d{7}$/.test(code)) return true;
  // Generic routing code (8-15 alphanumeric)
  if (/^[A-Z0-9]{8,15}$/.test(code.toUpperCase())) return true;
  return false;
};

// ============================================================
// AUTHENTICATION & ONBOARDING
// ============================================================

export const validateName = (name: string): ValidationResult => {
  const trimmed = name.trim();
  if (!trimmed) {
    return { isValid: false, error: 'Name is required' };
  }
  if (trimmed.length < 2 || trimmed.length > 100) {
    return { isValid: false, error: 'Name must be 2-100 characters' };
  }
  if (!validateTextOnly(trimmed)) {
    return { isValid: false, error: 'Name must contain only letters and spaces' };
  }
  return { isValid: true };
};

export const validateRegionName = (name: string, required: boolean = true): ValidationResult => {
  const trimmed = name.trim();
  if (!trimmed && required) {
    return { isValid: false, error: 'Region name is required' };
  }
  if (trimmed && (trimmed.length < 2 || trimmed.length > 50)) {
    return { isValid: false, error: 'Region name must be 2-50 characters' };
  }
  return { isValid: true };
};

export const validatePIN = (pin: string): ValidationResult => {
  if (!pin || pin.length !== 4) {
    return { isValid: false, error: 'PIN must be exactly 4 digits' };
  }
  if (!/^\d{4}$/.test(pin)) {
    return { isValid: false, error: 'PIN must contain only numbers' };
  }
  return { isValid: true };
};

// ============================================================
// EXPENSES MODULE
// ============================================================

export const validateIncomeName = (name: string): ValidationResult => {
  const trimmed = name.trim();
  if (!trimmed) {
    return { isValid: false, error: 'Income name is required' };
  }
  if (trimmed.length < 2 || trimmed.length > 100) {
    return { isValid: false, error: 'Income name must be 2-100 characters' };
  }
  if (!validateTextOnly(trimmed)) {
    return { isValid: false, error: 'Income name must contain only letters and spaces' };
  }
  return { isValid: true };
};

export const validateSalaryAmount = (amount: number): ValidationResult => {
  if (amount === undefined || amount === null) {
    return { isValid: false, error: 'Salary amount is required' };
  }
  if (amount < 0 || amount > 1000000) {
    return { isValid: false, error: 'Salary must be between 0-1,000,000' };
  }
  if (!Number.isInteger(amount)) {
    return { isValid: false, error: 'Salary must be a whole number (no decimals)' };
  }
  return { isValid: true };
};

export const validateBenefitAmount = (amount: number): ValidationResult => {
  if (amount < 0 || amount > 100000) {
    return { isValid: false, error: 'Benefit amount must be between 0-100,000' };
  }
  if (!Number.isInteger(amount)) {
    return { isValid: false, error: 'Benefit amount must be a whole number (no decimals)' };
  }
  return { isValid: true };
};

/**
 * `existingNames` are the other expense names; a trimmed, case-insensitive match is rejected as a duplicate.
 * When renaming, pass `currentName` so the expense does not clash with itself.
 */
export const validateExpenseName = (name: string, existingNames: string[] = [], currentName: string | null = null): ValidationResult => {
  const trimmed = name.trim();
  if (!trimmed) {
    return { isValid: false, error: 'Expense name is required' };
  }
  if (trimmed.length < 2 || trimmed.length > 100) {
    return { isValid: false, error: 'Expense name must be 2-100 characters' };
  }
  const key = trimmed.toLowerCase();
  const self = currentName === null ? null : currentName.trim().toLowerCase();
  if (existingNames.some((n) => { const k = n.trim().toLowerCase(); return k === key && k !== self; })) {
    return { isValid: false, error: 'An expense with this name already exists' };
  }
  return { isValid: true };
};

export const validateExpenseAmount = (amount: number): ValidationResult => {
  if (amount === undefined || amount === null) {
    return { isValid: false, error: 'Amount is required' };
  }
  if (amount < 0 || amount > 1000000) {
    return { isValid: false, error: 'Amount must be between 0-1,000,000' };
  }
  // Allow up to 2 decimal places
  if (Math.round(amount * 100) !== amount * 100) {
    return { isValid: false, error: 'Amount can have maximum 2 decimal places' };
  }
  return { isValid: true };
};

// ============================================================
// LOANS MODULE
// ============================================================

export const validateLoanName = (name: string): ValidationResult => {
  const trimmed = name.trim();
  if (!trimmed) {
    return { isValid: false, error: 'Loan name is required' };
  }
  if (trimmed.length < 2 || trimmed.length > 100) {
    return { isValid: false, error: 'Loan name must be 2-100 characters' };
  }
  if (!validateTextOnly(trimmed)) {
    return { isValid: false, error: 'Loan name must contain only letters and spaces' };
  }
  return { isValid: true };
};

export const validatePrincipalAmount = (amount: number): ValidationResult => {
  if (amount === undefined || amount === null) {
    return { isValid: false, error: 'Principal amount is required' };
  }
  if (amount < 1 || amount > 100000000) {
    return { isValid: false, error: 'Principal must be between 1-100,000,000' };
  }
  if (Math.round(amount * 100) !== amount * 100) {
    return { isValid: false, error: 'Principal can have maximum 2 decimal places' };
  }
  return { isValid: true };
};

export const validateInterestRate = (rate: number): ValidationResult => {
  if (rate === undefined || rate === null) {
    return { isValid: false, error: 'Interest rate is required' };
  }
  if (rate < 1 || rate > 20) {
    return { isValid: false, error: 'Interest rate must be between 1-20%' };
  }
  if (Math.round(rate * 100) !== rate * 100) {
    return { isValid: false, error: 'Interest rate can have maximum 2 decimal places' };
  }
  return { isValid: true };
};

export const validateTenure = (months: number): ValidationResult => {
  if (months === undefined || months === null) {
    return { isValid: false, error: 'Tenure is required' };
  }
  if (months < 1 || months > 600) {
    return { isValid: false, error: 'Tenure must be between 1-600 months' };
  }
  if (!Number.isInteger(months)) {
    return { isValid: false, error: 'Tenure must be a whole number' };
  }
  return { isValid: true };
};

export const validateLoanStartDate = (date: Date | string): ValidationResult => {
  const dateObj = typeof date === 'string' ? new Date(date) : date;
  if (!dateObj || isNaN(dateObj.getTime())) {
    return { isValid: false, error: 'Invalid start date' };
  }
  const fiveYearsFromNow = new Date();
  fiveYearsFromNow.setFullYear(fiveYearsFromNow.getFullYear() + 5);
  if (dateObj > fiveYearsFromNow) {
    return { isValid: false, error: 'Start date cannot be more than 5 years in the future' };
  }
  return { isValid: true };
};

export const validateTransactionAmount = (amount: number, maxBalance?: number): ValidationResult => {
  if (amount === undefined || amount === null) {
    return { isValid: false, error: 'Transaction amount is required' };
  }
  if (amount < 0.01) {
    return { isValid: false, error: 'Amount must be at least 0.01' };
  }
  if (maxBalance !== undefined && amount > maxBalance) {
    return { isValid: false, error: 'Amount cannot exceed loan balance' };
  }
  return { isValid: true };
};

export const validateTransactionDate = (date: Date | string, loanStartDate?: Date | string): ValidationResult => {
  const dateObj = typeof date === 'string' ? new Date(date) : date;
  if (!dateObj || isNaN(dateObj.getTime())) {
    return { isValid: false, error: 'Invalid transaction date' };
  }
  if (loanStartDate) {
    const startObj = typeof loanStartDate === 'string' ? new Date(loanStartDate) : loanStartDate;
    if (dateObj < startObj) {
      return { isValid: false, error: 'Date cannot be before loan start date' };
    }
  }
  return { isValid: true };
};

export const validateInvestmentName = (name: string): ValidationResult => {
  const trimmed = name.trim();
  if (!trimmed) {
    return { isValid: false, error: 'Investment name is required' };
  }
  if (trimmed.length < 2 || trimmed.length > 100) {
    return { isValid: false, error: 'Investment name must be 2-100 characters' };
  }
  return { isValid: true };
};

export const validateInvestmentAmount = (amount: number): ValidationResult => {
  if (amount === undefined || amount === null) {
    return { isValid: false, error: 'Investment amount is required' };
  }
  if (amount < 1 || amount > 100000000) {
    return { isValid: false, error: 'Investment amount must be between 1-100,000,000' };
  }
  if (Math.round(amount * 100) !== amount * 100) {
    return { isValid: false, error: 'Amount can have maximum 2 decimal places' };
  }
  return { isValid: true };
};

// ============================================================
// SAVINGS GOALS MODULE
// ============================================================

export const validateGoalName = (name: string): ValidationResult => {
  const trimmed = name.trim();
  if (!trimmed) {
    return { isValid: false, error: 'Goal name is required' };
  }
  if (trimmed.length < 2 || trimmed.length > 100) {
    return { isValid: false, error: 'Goal name must be 2-100 characters' };
  }
  if (!validateTextOnly(trimmed)) {
    return { isValid: false, error: 'Goal name must contain only letters and spaces' };
  }
  return { isValid: true };
};

export const validateTargetAmount = (amount: number): ValidationResult => {
  if (amount === undefined || amount === null) {
    return { isValid: false, error: 'Target amount is required' };
  }
  if (amount < 1 || amount > 100000000) {
    return { isValid: false, error: 'Target must be between 1-100,000,000' };
  }
  if (Math.round(amount * 100) !== amount * 100) {
    return { isValid: false, error: 'Target can have maximum 2 decimal places' };
  }
  return { isValid: true };
};

export const validateSavedAmount = (saved: number, target: number): ValidationResult => {
  if (saved < 0) {
    return { isValid: false, error: 'Saved amount cannot be negative' };
  }
  if (saved > target) {
    return { isValid: false, error: 'Saved amount cannot exceed target' };
  }
  if (Math.round(saved * 100) !== saved * 100) {
    return { isValid: false, error: 'Saved amount can have maximum 2 decimal places' };
  }
  return { isValid: true };
};

export const validateFutureDate = (date: Date | string, required: boolean = false): ValidationResult => {
  if (!date && !required) {
    return { isValid: true };
  }
  const dateObj = typeof date === 'string' ? new Date(date) : date;
  if (!dateObj || isNaN(dateObj.getTime())) {
    return { isValid: false, error: 'Invalid date' };
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (dateObj < today) {
    return { isValid: false, error: 'Target date must be in the future' };
  }
  return { isValid: true };
};

// ============================================================
// TODO & APPOINTMENTS MODULE
// ============================================================

export const validateTaskName = (name: string): ValidationResult => {
  const trimmed = name.trim();
  if (!trimmed) {
    return { isValid: false, error: 'Task name is required' };
  }
  if (trimmed.length < 2 || trimmed.length > 200) {
    return { isValid: false, error: 'Task name must be 2-200 characters' };
  }
  if (!validateTitleText(trimmed)) {
    return { isValid: false, error: 'Task name contains invalid characters' };
  }
  return { isValid: true };
};

export const validateCategory = (category: string): ValidationResult => {
  if (category && category.length > 50) {
    return { isValid: false, error: 'Category must be maximum 50 characters' };
  }
  if (category && !validateTextOnly(category)) {
    return { isValid: false, error: 'Category must contain only letters and spaces' };
  }
  return { isValid: true };
};

export const validateAppointmentTitle = (title: string): ValidationResult => {
  const trimmed = title.trim();
  if (!trimmed) {
    return { isValid: false, error: 'Title is required' };
  }
  if (trimmed.length < 2 || trimmed.length > 200) {
    return { isValid: false, error: 'Title must be 2-200 characters' };
  }
  if (!validateTitleText(trimmed)) {
    return { isValid: false, error: 'Title contains invalid characters' };
  }
  return { isValid: true };
};

export const validateAppointmentLocation = (location: string): ValidationResult => {
  const trimmed = location.trim();
  if (!trimmed) {
    return { isValid: false, error: 'Location is required' };
  }
  if (trimmed.length > 200) {
    return { isValid: false, error: 'Location must be maximum 200 characters' };
  }
  return { isValid: true };
};

export const validateAppointmentDate = (date: Date | string): ValidationResult => {
  const dateObj = typeof date === 'string' ? new Date(date) : date;
  if (!dateObj || isNaN(dateObj.getTime())) {
    return { isValid: false, error: 'Invalid appointment date' };
  }
  const oneYearAgo = new Date();
  oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
  if (dateObj < oneYearAgo) {
    return { isValid: false, error: 'Appointment date cannot be older than 1 year' };
  }
  return { isValid: true };
};

/**
 * Combined date + time validation for appointments.
 * Both date and time are required.
 */
export const validateAppointmentDateTime = (date: string | undefined, time: string | undefined): ValidationResult => {
  if (!date) {
    return { isValid: false, error: 'Appointment date is required' };
  }
  const dateResult = validateAppointmentDate(date);
  if (!dateResult.isValid) return dateResult;
  if (!time) {
    return { isValid: false, error: 'Appointment time is required' };
  }
  return validateTime(time);
};

export const validateTime = (time: string): ValidationResult => {
  if (!time) {
    return { isValid: false, error: 'Time is required' };
  }
  // HH:mm format
  if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(time)) {
    return { isValid: false, error: 'Invalid time format (use HH:mm)' };
  }
  return { isValid: true };
};

/** Optional task due date (YYYY-MM-DD, a real calendar day) and optional HH:mm time (time needs a date). */
export const validateTaskDue = (date: string | undefined, time: string | undefined): ValidationResult => {
  if (!date && !time) return { isValid: true };
  if (!date) return { isValid: false, error: 'A due time needs a due date' };
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const real = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toISOString().slice(0, 10) === date;
  if (!real) return { isValid: false, error: 'Invalid due date (use YYYY-MM-DD)' };
  return time ? validateTime(time) : { isValid: true };
};

// ============================================================
// FITNESS MODULE
// ============================================================

export const validateWeight = (weight: number): ValidationResult => {
  if (weight < 1 || weight > 500) {
    return { isValid: false, error: 'Weight must be between 1-500 kg' };
  }
  if (Math.round(weight * 10) !== weight * 10) {
    return { isValid: false, error: 'Weight can have maximum 1 decimal place' };
  }
  return { isValid: true };
};

export const validateHeight = (height: number): ValidationResult => {
  if (height < 50 || height > 300) {
    return { isValid: false, error: 'Height must be between 50-300 cm' };
  }
  if (!Number.isInteger(height)) {
    return { isValid: false, error: 'Height must be a whole number' };
  }
  return { isValid: true };
};

export const validateSteps = (steps: number): ValidationResult => {
  if (steps < 0 || steps > 200000) {
    return { isValid: false, error: 'Steps must be between 0-200,000' };
  }
  if (!Number.isInteger(steps)) {
    return { isValid: false, error: 'Steps must be a whole number' };
  }
  return { isValid: true };
};

export const validateCustomFieldValue = (value: string): ValidationResult => {
  if (value && value.length > 100) {
    return { isValid: false, error: 'Value must be maximum 100 characters' };
  }
  return { isValid: true };
};

export const validateNotFutureDate = (date: Date | string): ValidationResult => {
  const dateObj = typeof date === 'string' ? new Date(date) : date;
  if (!dateObj || isNaN(dateObj.getTime())) {
    return { isValid: false, error: 'Invalid date' };
  }
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  if (dateObj > today) {
    return { isValid: false, error: 'Date cannot be in the future' };
  }
  return { isValid: true };
};

// ============================================================
// PERSONAL INFO MODULE
// ============================================================

export const validateBankName = (name: string): ValidationResult => {
  const trimmed = name.trim();
  if (!trimmed) {
    return { isValid: false, error: 'Bank name is required' };
  }
  if (trimmed.length < 2 || trimmed.length > 100) {
    return { isValid: false, error: 'Bank name must be 2-100 characters' };
  }
  if (!validateTextOnly(trimmed)) {
    return { isValid: false, error: 'Bank name must contain only letters and spaces' };
  }
  return { isValid: true };
};

export const validateNameAsPerBank = (name: string): ValidationResult => {
  const trimmed = name.trim();
  if (trimmed && (trimmed.length < 2 || trimmed.length > 100)) {
    return { isValid: false, error: 'Name must be 2-100 characters' };
  }
  if (trimmed && !validateTextOnly(trimmed)) {
    return { isValid: false, error: 'Name must contain only letters and spaces' };
  }
  return { isValid: true };
};

export const validateAccountNumber = (number: string): ValidationResult => {
  const trimmed = number.trim();
  if (!trimmed) {
    return { isValid: false, error: 'Account number is required' };
  }
  if (trimmed.length < 5 || trimmed.length > 30) {
    return { isValid: false, error: 'Account number must be 5-30 characters' };
  }
  if (!validateAlphanumeric(trimmed)) {
    return { isValid: false, error: 'Account number must be alphanumeric' };
  }
  return { isValid: true };
};

export const validateIFSCCode = (code: string): ValidationResult => {
  const trimmed = code.trim().toUpperCase();
  if (!trimmed) {
    return { isValid: false, error: 'IFSC/Routing code is required' };
  }
  if (!validateIFSC(trimmed)) {
    return { isValid: false, error: 'Invalid IFSC/routing code format' };
  }
  return { isValid: true };
};

export const validateBranchName = (name: string): ValidationResult => {
  if (name && name.length > 200) {
    return { isValid: false, error: 'Branch name must be maximum 200 characters' };
  }
  if (name && !validateTextOnly(name)) {
    return { isValid: false, error: 'Branch name must contain only letters and spaces' };
  }
  return { isValid: true };
};

export const validatePolicyNumber = (number: string): ValidationResult => {
  const trimmed = number.trim();
  if (!trimmed) {
    return { isValid: false, error: 'Policy number is required' };
  }
  if (trimmed.length > 50) {
    return { isValid: false, error: 'Policy number must be maximum 50 characters' };
  }
  if (!/^[a-zA-Z0-9]+$/.test(trimmed)) {
    return { isValid: false, error: 'Policy number must be alphanumeric' };
  }
  return { isValid: true };
};

export const validatePremiumAmount = (amount: number): ValidationResult => {
  if (amount === undefined || amount === null) {
    return { isValid: false, error: 'Premium amount is required' };
  }
  if (amount < 0 || amount > 10000000) {
    return { isValid: false, error: 'Premium must be between 0-10,000,000' };
  }
  if (Math.round(amount * 100) !== amount * 100) {
    return { isValid: false, error: 'Premium can have maximum 2 decimal places' };
  }
  return { isValid: true };
};

export const validateProviderName = (name: string): ValidationResult => {
  const trimmed = name.trim();
  if (!trimmed) {
    return { isValid: false, error: 'Provider name is required' };
  }
  if (trimmed.length < 2 || trimmed.length > 100) {
    return { isValid: false, error: 'Provider name must be 2-100 characters' };
  }
  return { isValid: true };
};

export const validatePlatformName = (name: string): ValidationResult => {
  const trimmed = name.trim();
  if (!trimmed) {
    return { isValid: false, error: 'Platform name is required' };
  }
  if (trimmed.length < 2 || trimmed.length > 100) {
    return { isValid: false, error: 'Platform name must be 2-100 characters' };
  }
  return { isValid: true };
};

export const validateUsername = (username: string): ValidationResult => {
  const trimmed = username.trim();
  if (!trimmed) {
    return { isValid: false, error: 'Username is required' };
  }
  if (trimmed.length > 100) {
    return { isValid: false, error: 'Username must be maximum 100 characters' };
  }
  return { isValid: true };
};

export const validateEmailOptional = (email: string): ValidationResult => {
  if (!email || !email.trim()) {
    return { isValid: true };
  }
  if (!validateEmail(email.trim())) {
    return { isValid: false, error: 'Invalid email format' };
  }
  return { isValid: true };
};

// ============================================================
// NOTES MODULE
// ============================================================

export const validateNoteTitle = (title: string): ValidationResult => {
  const trimmed = title.trim();
  if (!trimmed) {
    return { isValid: false, error: 'Title is required' };
  }
  if (trimmed.length < 2 || trimmed.length > 200) {
    return { isValid: false, error: 'Title must be 2-200 characters' };
  }
  if (!validateTitleText(trimmed)) {
    return { isValid: false, error: 'Title contains invalid characters' };
  }
  return { isValid: true };
};

export const validateNoteContent = (content: string): ValidationResult => {
  const trimmed = content.trim();
  if (!trimmed) {
    return { isValid: false, error: 'Note content is required' };
  }
  if (trimmed.length > 50000) {
    return { isValid: false, error: 'Content must be maximum 50,000 characters' };
  }
  return { isValid: true };
};

export const validateNoteTags = (tags: string[]): ValidationResult => {
  if (tags.length > 10) {
    return { isValid: false, error: 'Maximum 10 tags allowed' };
  }
  for (const tag of tags) {
    if (tag.length > 30) {
      return { isValid: false, error: 'Each tag must be maximum 30 characters' };
    }
  }
  return { isValid: true };
};

// ============================================================
// SETTINGS/PROFILE MODULE
// ============================================================

export const validateFullName = (name: string): ValidationResult => {
  const trimmed = name.trim();
  if (!trimmed) {
    return { isValid: false, error: 'Full name is required' };
  }
  if (trimmed.length < 2 || trimmed.length > 100) {
    return { isValid: false, error: 'Full name must be 2-100 characters' };
  }
  if (!validateTextOnly(trimmed)) {
    return { isValid: false, error: 'Full name must contain only letters and spaces' };
  }
  return { isValid: true };
};

export const validateEmailRequired = (email: string): ValidationResult => {
  const trimmed = email.trim();
  if (!trimmed) {
    return { isValid: false, error: 'Email is required' };
  }
  if (!validateEmail(trimmed)) {
    return { isValid: false, error: 'Invalid email address' };
  }
  return { isValid: true };
};

export const validatePhoneNumber = (phone: string): ValidationResult => {
  const trimmed = phone.trim();
  if (!trimmed) {
    return { isValid: true }; // Optional
  }
  if (!validatePhone(trimmed)) {
    return { isValid: false, error: 'Invalid phone number (10-15 digits)' };
  }
  return { isValid: true };
};
