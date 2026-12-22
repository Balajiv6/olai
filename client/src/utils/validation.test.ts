import { describe, it, expect } from 'vitest';
import {
  validateTextOnly,
  validateAlphanumeric,
  validateEmail,
  validatePhone,
  validateIFSC,
  validateName,
  validateRegionName,
  validatePIN,
  validateIncomeName,
  validateSalaryAmount,
  validateBenefitAmount,
  validateExpenseName,
  validateExpenseAmount,
  validateLoanName,
  validatePrincipalAmount,
  validateInterestRate,
  validateTenure,
  validateLoanStartDate,
  validateTransactionAmount,
  validateTransactionDate,
  validateInvestmentName,
  validateInvestmentAmount,
  validateGoalName,
  validateTargetAmount,
  validateSavedAmount,
  validateFutureDate,
  validateTaskName,
  validateCategory,
  validateAppointmentTitle,
  validateAppointmentLocation,
  validateAppointmentDate,
  validateAppointmentDateTime,
  validateTime,
  validateWeight,
  validateHeight,
  validateSteps,
  validateCustomFieldValue,
  validateNotFutureDate,
  validateBankName,
  validateNameAsPerBank,
  validateAccountNumber,
  validateIFSCCode,
  validateBranchName,
  validatePolicyNumber,
  validateFullName,
  validateEmailRequired,
  validatePhoneNumber,
  validateNoteTitle,
  validateNoteContent,
  validateNoteTags,
} from './validation';

// ============================================================
// PRIMITIVE VALIDATORS
// ============================================================

describe('validateTextOnly', () => {
  it('accepts letters only', () => expect(validateTextOnly('Hello')).toBe(true));
  it('accepts letters with spaces', () => expect(validateTextOnly('Hello World')).toBe(true));
  it('rejects numbers', () => expect(validateTextOnly('Hello1')).toBe(false));
  it('rejects special characters', () => expect(validateTextOnly('Hello!')).toBe(false));
  it('rejects empty string', () => expect(validateTextOnly('')).toBe(false));
});

describe('validateAlphanumeric', () => {
  it('accepts letters and numbers', () => expect(validateAlphanumeric('abc123')).toBe(true));
  it('rejects spaces', () => expect(validateAlphanumeric('abc 123')).toBe(false));
  it('rejects special characters', () => expect(validateAlphanumeric('abc!')).toBe(false));
  it('accepts uppercase', () => expect(validateAlphanumeric('ABC123')).toBe(true));
});

describe('validateEmail', () => {
  it('accepts valid email', () => expect(validateEmail('test@example.com')).toBe(true));
  it('accepts email with subdomain', () => expect(validateEmail('user@mail.co.uk')).toBe(true));
  it('rejects missing @', () => expect(validateEmail('testexample.com')).toBe(false));
  it('rejects missing domain', () => expect(validateEmail('test@')).toBe(false));
  it('rejects spaces', () => expect(validateEmail('test @example.com')).toBe(false));
});

describe('validatePhone', () => {
  it('accepts 10-digit number', () => expect(validatePhone('1234567890')).toBe(true));
  it('accepts 15-digit number', () => expect(validatePhone('123456789012345')).toBe(true));
  it('accepts number with + prefix', () => expect(validatePhone('+32 456 789 012')).toBe(true));
  it('rejects 9-digit number', () => expect(validatePhone('123456789')).toBe(false));
  it('rejects letters', () => expect(validatePhone('1234abc789')).toBe(false));
});

describe('validateIFSC', () => {
  it('accepts valid IFSC code', () => expect(validateIFSC('SBIN0001234')).toBe(true));
  it('accepts generic routing code', () => expect(validateIFSC('ABCD1234')).toBe(true));
  it('rejects too short code', () => expect(validateIFSC('AB12')).toBe(false));
});

// ============================================================
// AUTH & ONBOARDING
// ============================================================

describe('validateName', () => {
  it('accepts valid name', () => expect(validateName('John Doe').isValid).toBe(true));
  it('rejects empty name', () => {
    const r = validateName('');
    expect(r.isValid).toBe(false);
    expect(r.error).toBe('Name is required');
  });
  it('rejects too short name', () => {
    const r = validateName('A');
    expect(r.isValid).toBe(false);
    expect(r.error).toBe('Name must be 2-100 characters');
  });
  it('rejects name with numbers', () => {
    const r = validateName('John123');
    expect(r.isValid).toBe(false);
    expect(r.error).toBe('Name must contain only letters and spaces');
  });
  it('rejects name over 100 chars', () => {
    const r = validateName('A'.repeat(101));
    expect(r.isValid).toBe(false);
  });
});

describe('validateRegionName', () => {
  it('accepts valid region name', () => expect(validateRegionName('Belgium').isValid).toBe(true));
  it('rejects empty when required', () => {
    const r = validateRegionName('', true);
    expect(r.isValid).toBe(false);
  });
  it('accepts empty when not required', () => {
    const r = validateRegionName('', false);
    expect(r.isValid).toBe(true);
  });
  it('rejects too short', () => {
    const r = validateRegionName('A');
    expect(r.isValid).toBe(false);
  });
  it('rejects over 50 chars', () => {
    const r = validateRegionName('A'.repeat(51));
    expect(r.isValid).toBe(false);
  });
});

describe('validatePIN', () => {
  it('accepts valid 4-digit PIN', () => expect(validatePIN('1234').isValid).toBe(true));
  it('rejects PIN with less than 4 digits', () => {
    const r = validatePIN('123');
    expect(r.isValid).toBe(false);
    expect(r.error).toBe('PIN must be exactly 4 digits');
  });
  it('rejects PIN with more than 4 digits', () => {
    expect(validatePIN('12345').isValid).toBe(false);
  });
  it('rejects PIN with letters', () => {
    const r = validatePIN('12ab');
    expect(r.isValid).toBe(false);
    expect(r.error).toBe('PIN must contain only numbers');
  });
  it('rejects empty string', () => {
    expect(validatePIN('').isValid).toBe(false);
  });
});

// ============================================================
// EXPENSES MODULE
// ============================================================

describe('validateIncomeName', () => {
  it('accepts valid income name', () => expect(validateIncomeName('Salary').isValid).toBe(true));
  it('rejects empty', () => expect(validateIncomeName('').isValid).toBe(false));
  it('rejects single char', () => expect(validateIncomeName('A').isValid).toBe(false));
  it('rejects name with numbers', () => {
    const r = validateIncomeName('Salary123');
    expect(r.isValid).toBe(false);
  });
  it('rejects name over 100 chars', () => {
    expect(validateIncomeName('A'.repeat(101)).isValid).toBe(false);
  });
});

describe('validateSalaryAmount', () => {
  it('accepts valid salary', () => expect(validateSalaryAmount(5000).isValid).toBe(true));
  it('accepts zero', () => expect(validateSalaryAmount(0).isValid).toBe(true));
  it('rejects negative', () => expect(validateSalaryAmount(-1).isValid).toBe(false));
  it('rejects over 1,000,000', () => expect(validateSalaryAmount(1000001).isValid).toBe(false));
  it('rejects decimal', () => {
    const r = validateSalaryAmount(5000.5);
    expect(r.isValid).toBe(false);
    expect(r.error).toContain('whole number');
  });
});

describe('validateBenefitAmount', () => {
  it('accepts valid benefit amount', () => expect(validateBenefitAmount(500).isValid).toBe(true));
  it('accepts zero', () => expect(validateBenefitAmount(0).isValid).toBe(true));
  it('rejects negative', () => expect(validateBenefitAmount(-1).isValid).toBe(false));
  it('rejects over 100,000', () => expect(validateBenefitAmount(100001).isValid).toBe(false));
  it('rejects decimal', () => expect(validateBenefitAmount(100.5).isValid).toBe(false));
});

describe('validateExpenseName', () => {
  it('accepts valid expense name', () => expect(validateExpenseName('Rent').isValid).toBe(true));
  it('accepts name with numbers (unlike income)', () =>
    expect(validateExpenseName('Bill 42').isValid).toBe(true));
  it('rejects empty', () => expect(validateExpenseName('').isValid).toBe(false));
  it('rejects single char', () => expect(validateExpenseName('R').isValid).toBe(false));
  it('rejects over 100 chars', () => expect(validateExpenseName('R'.repeat(101)).isValid).toBe(false));
  it('rejects a duplicate ignoring case and surrounding spaces', () => {
    expect(validateExpenseName('  rent ', ['Rent', 'Food']).isValid).toBe(false);
    expect(validateExpenseName('Gas', ['Rent', 'Food']).isValid).toBe(true);
  });
  it('allows keeping its own name when editing but not renaming onto another', () => {
    expect(validateExpenseName('Rent', ['Rent', 'Food'], 'Rent').isValid).toBe(true);
    expect(validateExpenseName('RENT', ['Rent', 'Food'], 'Rent').isValid).toBe(true);
    expect(validateExpenseName('food', ['Rent', 'Food'], 'Rent').isValid).toBe(false);
  });
});

describe('validateExpenseAmount', () => {
  it('accepts valid amount', () => expect(validateExpenseAmount(50.5).isValid).toBe(true));
  it('accepts zero', () => expect(validateExpenseAmount(0).isValid).toBe(true));
  it('rejects negative', () => expect(validateExpenseAmount(-1).isValid).toBe(false));
  it('rejects over 1,000,000', () => expect(validateExpenseAmount(1000001).isValid).toBe(false));
  it('rejects more than 2 decimal places', () => {
    expect(validateExpenseAmount(10.123).isValid).toBe(false);
  });
});

// ============================================================
// LOANS MODULE
// ============================================================

describe('validateLoanName', () => {
  it('accepts valid loan name', () => expect(validateLoanName('Home Loan').isValid).toBe(true));
  it('rejects empty', () => expect(validateLoanName('').isValid).toBe(false));
  it('rejects name with numbers', () => expect(validateLoanName('Loan 1').isValid).toBe(false));
  it('rejects single char', () => expect(validateLoanName('L').isValid).toBe(false));
  it('rejects over 100 chars', () => expect(validateLoanName('A'.repeat(101)).isValid).toBe(false));
});

describe('validatePrincipalAmount', () => {
  it('accepts valid principal', () => expect(validatePrincipalAmount(200000).isValid).toBe(true));
  it('rejects zero', () => expect(validatePrincipalAmount(0).isValid).toBe(false));
  it('rejects negative', () => expect(validatePrincipalAmount(-1).isValid).toBe(false));
  it('rejects over 100,000,000', () =>
    expect(validatePrincipalAmount(100000001).isValid).toBe(false));
  it('rejects more than 2 decimal places', () =>
    expect(validatePrincipalAmount(1000.123).isValid).toBe(false));
  it('accepts 2 decimal places', () =>
    expect(validatePrincipalAmount(1000.50).isValid).toBe(true));
});

describe('validateInterestRate', () => {
  it('accepts valid rate', () => expect(validateInterestRate(8.5).isValid).toBe(true));
  it('accepts minimum (1)', () => expect(validateInterestRate(1).isValid).toBe(true));
  it('accepts maximum (20)', () => expect(validateInterestRate(20).isValid).toBe(true));
  it('rejects zero', () => expect(validateInterestRate(0).isValid).toBe(false));
  it('rejects over 20', () => expect(validateInterestRate(21).isValid).toBe(false));
  it('rejects more than 2 decimal places', () =>
    expect(validateInterestRate(8.505).isValid).toBe(false));
});

describe('validateTenure', () => {
  it('accepts valid tenure', () => expect(validateTenure(240).isValid).toBe(true));
  it('accepts minimum (1)', () => expect(validateTenure(1).isValid).toBe(true));
  it('accepts maximum (600)', () => expect(validateTenure(600).isValid).toBe(true));
  it('rejects zero', () => expect(validateTenure(0).isValid).toBe(false));
  it('rejects over 600', () => expect(validateTenure(601).isValid).toBe(false));
  it('rejects decimal', () => expect(validateTenure(10.5).isValid).toBe(false));
});

describe('validateLoanStartDate', () => {
  it('accepts recent date', () => {
    const r = validateLoanStartDate(new Date('2025-01-01'));
    expect(r.isValid).toBe(true);
  });
  it('rejects invalid date string', () => {
    const r = validateLoanStartDate('not-a-date');
    expect(r.isValid).toBe(false);
  });
  it('rejects date more than 5 years in the future', () => {
    const future = new Date();
    future.setFullYear(future.getFullYear() + 6);
    const r = validateLoanStartDate(future);
    expect(r.isValid).toBe(false);
  });
  it('accepts date 4 years in future', () => {
    const future = new Date();
    future.setFullYear(future.getFullYear() + 4);
    expect(validateLoanStartDate(future).isValid).toBe(true);
  });
});

describe('validateTransactionAmount', () => {
  it('accepts valid amount', () => expect(validateTransactionAmount(1000).isValid).toBe(true));
  it('rejects zero', () => expect(validateTransactionAmount(0).isValid).toBe(false));
  it('rejects negative', () => expect(validateTransactionAmount(-1).isValid).toBe(false));
  it('rejects amount exceeding max balance', () => {
    const r = validateTransactionAmount(5000, 4000);
    expect(r.isValid).toBe(false);
    expect(r.error).toContain('balance');
  });
  it('accepts amount equal to max balance', () => {
    expect(validateTransactionAmount(4000, 4000).isValid).toBe(true);
  });
});

describe('validateTransactionDate', () => {
  it('accepts valid date after loan start', () => {
    const r = validateTransactionDate('2026-03-01', '2025-01-01');
    expect(r.isValid).toBe(true);
  });
  it('rejects invalid date', () => {
    expect(validateTransactionDate('not-a-date').isValid).toBe(false);
  });
  it('rejects date before loan start', () => {
    const r = validateTransactionDate('2024-01-01', '2025-01-01');
    expect(r.isValid).toBe(false);
  });
  it('accepts when no loan start date provided', () => {
    expect(validateTransactionDate('2026-03-01').isValid).toBe(true);
  });
});

// ============================================================
// SAVINGS GOALS MODULE
// ============================================================

describe('validateGoalName', () => {
  it('accepts valid goal name', () =>
    expect(validateGoalName('New Car').isValid).toBe(true));
  it('rejects empty', () => expect(validateGoalName('').isValid).toBe(false));
  it('rejects name with numbers', () =>
    expect(validateGoalName('Goal 1').isValid).toBe(false));
  it('rejects single char', () => expect(validateGoalName('A').isValid).toBe(false));
});

describe('validateTargetAmount', () => {
  it('accepts valid target', () => expect(validateTargetAmount(10000).isValid).toBe(true));
  it('rejects zero', () => expect(validateTargetAmount(0).isValid).toBe(false));
  it('rejects negative', () => expect(validateTargetAmount(-1).isValid).toBe(false));
  it('rejects over 100,000,000', () => expect(validateTargetAmount(100000001).isValid).toBe(false));
  it('accepts 2 decimal places', () => expect(validateTargetAmount(100.50).isValid).toBe(true));
  it('rejects more than 2 decimal places', () =>
    expect(validateTargetAmount(100.555).isValid).toBe(false));
});

describe('validateSavedAmount', () => {
  it('accepts valid saved amount', () => expect(validateSavedAmount(5000, 10000).isValid).toBe(true));
  it('accepts zero', () => expect(validateSavedAmount(0, 10000).isValid).toBe(true));
  it('rejects negative', () => expect(validateSavedAmount(-1, 10000).isValid).toBe(false));
  it('rejects saved > target', () => {
    const r = validateSavedAmount(10001, 10000);
    expect(r.isValid).toBe(false);
    expect(r.error).toContain('exceed target');
  });
  it('accepts saved equal to target', () =>
    expect(validateSavedAmount(10000, 10000).isValid).toBe(true));
  it('rejects more than 2 decimal places', () =>
    expect(validateSavedAmount(100.555, 10000).isValid).toBe(false));
});

describe('validateFutureDate', () => {
  it('accepts future date', () => {
    const future = new Date();
    future.setFullYear(future.getFullYear() + 1);
    expect(validateFutureDate(future).isValid).toBe(true);
  });
  it('accepts empty when not required', () =>
    expect(validateFutureDate('', false).isValid).toBe(true));
  it('rejects past date', () => {
    const past = new Date('2020-01-01');
    expect(validateFutureDate(past).isValid).toBe(false);
  });
  it('rejects invalid date', () =>
    expect(validateFutureDate('not-a-date').isValid).toBe(false));
});

// ============================================================
// TODO & APPOINTMENTS MODULE
// ============================================================

describe('validateTaskName', () => {
  it('accepts valid task name', () =>
    expect(validateTaskName('Buy groceries').isValid).toBe(true));
  it('rejects empty', () => expect(validateTaskName('').isValid).toBe(false));
  it('rejects single char', () => expect(validateTaskName('A').isValid).toBe(false));
  it('accepts digits and punctuation (voice titles)', () => {
    ['Task 1', 'Call school at 5', 'Pick up order #12, bring ID', "Mom's gift: 50% off (a+b) & c/d @home - ok; yes!?.", 'स्कूल को कॉल करें 5', 'Café déjà vu'].forEach((v) =>
      expect(validateTaskName(v).isValid).toBe(true));
  });
  it('rejects whitespace-only, angle brackets and control characters', () => {
    ['   ', 'a<b>c', '<script>x</script>', 'Bad\u0000name', 'Tab\tbreak\u0007'].forEach((v) =>
      expect(validateTaskName(v).isValid).toBe(false));
  });
  it('rejects disallowed symbols', () => expect(validateTaskName('Buy $ {x} [y] = z').isValid).toBe(false));
  it('rejects over 200 chars', () =>
    expect(validateTaskName('A'.repeat(201)).isValid).toBe(false));
});

describe('validateCategory', () => {
  it('accepts valid category', () => expect(validateCategory('Work').isValid).toBe(true));
  it('accepts empty category (optional)', () =>
    expect(validateCategory('').isValid).toBe(true));
  it('rejects over 50 chars', () =>
    expect(validateCategory('A'.repeat(51)).isValid).toBe(false));
  it('rejects category with numbers', () =>
    expect(validateCategory('Work 1').isValid).toBe(false));
});

describe('validateAppointmentTitle', () => {
  it('accepts valid title', () =>
    expect(validateAppointmentTitle('Doctor visit').isValid).toBe(true));
  it('rejects empty', () => expect(validateAppointmentTitle('').isValid).toBe(false));
  it('rejects single char', () => expect(validateAppointmentTitle('A').isValid).toBe(false));
  it('accepts digits and punctuation', () => {
    expect(validateAppointmentTitle('Meeting 1').isValid).toBe(true);
    expect(validateAppointmentTitle('Dentist @ 10:30, Dr. O\'Neil (Brussels)').isValid).toBe(true);
  });
  it('rejects whitespace-only, angle brackets and control characters', () => {
    ['   ', 'a<b', 'x>y', 'Bad\u0000title'].forEach((v) => expect(validateAppointmentTitle(v).isValid).toBe(false));
  });
  it('rejects over 200 chars', () => expect(validateAppointmentTitle('A'.repeat(201)).isValid).toBe(false));
});

describe('validateAppointmentLocation', () => {
  it('accepts valid location', () =>
    expect(validateAppointmentLocation('Brussels').isValid).toBe(true));
  it('rejects empty', () => expect(validateAppointmentLocation('').isValid).toBe(false));
  it('rejects over 200 chars', () =>
    expect(validateAppointmentLocation('A'.repeat(201)).isValid).toBe(false));
});

describe('validateAppointmentDate', () => {
  it('accepts today\'s date', () => {
    expect(validateAppointmentDate(new Date()).isValid).toBe(true);
  });
  it('accepts future date', () => {
    const future = new Date();
    future.setMonth(future.getMonth() + 3);
    expect(validateAppointmentDate(future).isValid).toBe(true);
  });
  it('rejects invalid date', () =>
    expect(validateAppointmentDate('not-a-date').isValid).toBe(false));
  it('rejects date older than 1 year', () => {
    const old = new Date();
    old.setFullYear(old.getFullYear() - 2);
    expect(validateAppointmentDate(old).isValid).toBe(false);
  });
});

describe('validateAppointmentDateTime', () => {
  it('accepts valid date and time', () => {
    const future = new Date();
    future.setMonth(future.getMonth() + 1);
    const r = validateAppointmentDateTime(future.toISOString(), '10:30');
    expect(r.isValid).toBe(true);
  });
  it('rejects missing date', () =>
    expect(validateAppointmentDateTime(undefined, '10:30').isValid).toBe(false));
  it('rejects missing time', () => {
    const future = new Date();
    future.setMonth(future.getMonth() + 1);
    expect(validateAppointmentDateTime(future.toISOString(), undefined).isValid).toBe(false);
  });
  it('rejects invalid time format', () => {
    const future = new Date();
    future.setMonth(future.getMonth() + 1);
    expect(validateAppointmentDateTime(future.toISOString(), '25:00').isValid).toBe(false);
  });
});

describe('validateTime', () => {
  it('accepts valid time HH:mm', () => expect(validateTime('10:30').isValid).toBe(true));
  it('accepts edge times', () => {
    expect(validateTime('00:00').isValid).toBe(true);
    expect(validateTime('23:59').isValid).toBe(true);
  });
  it('rejects empty', () => expect(validateTime('').isValid).toBe(false));
  it('rejects invalid hour', () => expect(validateTime('25:00').isValid).toBe(false));
  it('rejects invalid minutes', () => expect(validateTime('10:60').isValid).toBe(false));
  it('rejects non-HH:mm format', () => expect(validateTime('10h30').isValid).toBe(false));
});

// ============================================================
// FITNESS MODULE
// ============================================================

describe('validateWeight', () => {
  it('accepts valid weight', () => expect(validateWeight(75.5).isValid).toBe(true));
  it('accepts minimum (1)', () => expect(validateWeight(1).isValid).toBe(true));
  it('accepts maximum (500)', () => expect(validateWeight(500).isValid).toBe(true));
  it('rejects zero', () => expect(validateWeight(0).isValid).toBe(false));
  it('rejects over 500', () => expect(validateWeight(501).isValid).toBe(false));
  it('rejects more than 1 decimal place', () =>
    expect(validateWeight(75.55).isValid).toBe(false));
});

describe('validateHeight', () => {
  it('accepts valid height', () => expect(validateHeight(175).isValid).toBe(true));
  it('accepts minimum (50)', () => expect(validateHeight(50).isValid).toBe(true));
  it('accepts maximum (300)', () => expect(validateHeight(300).isValid).toBe(true));
  it('rejects below 50', () => expect(validateHeight(49).isValid).toBe(false));
  it('rejects over 300', () => expect(validateHeight(301).isValid).toBe(false));
  it('rejects decimal', () => expect(validateHeight(175.5).isValid).toBe(false));
});

describe('validateSteps', () => {
  it('accepts valid steps', () => expect(validateSteps(10000).isValid).toBe(true));
  it('accepts zero', () => expect(validateSteps(0).isValid).toBe(true));
  it('rejects negative', () => expect(validateSteps(-1).isValid).toBe(false));
  it('rejects over 200,000', () => expect(validateSteps(200001).isValid).toBe(false));
  it('rejects decimal', () => expect(validateSteps(100.5).isValid).toBe(false));
});

describe('validateCustomFieldValue', () => {
  it('accepts valid value', () =>
    expect(validateCustomFieldValue('some value').isValid).toBe(true));
  it('accepts empty value', () =>
    expect(validateCustomFieldValue('').isValid).toBe(true));
  it('rejects over 100 chars', () =>
    expect(validateCustomFieldValue('A'.repeat(101)).isValid).toBe(false));
});

describe('validateNotFutureDate', () => {
  it('accepts today', () => expect(validateNotFutureDate(new Date()).isValid).toBe(true));
  it('accepts past date', () =>
    expect(validateNotFutureDate(new Date('2020-01-01')).isValid).toBe(true));
  it('rejects future date', () => {
    const future = new Date();
    future.setDate(future.getDate() + 2);
    expect(validateNotFutureDate(future).isValid).toBe(false);
  });
  it('rejects invalid date', () =>
    expect(validateNotFutureDate('not-a-date').isValid).toBe(false));
});

// ============================================================
// PERSONAL INFO MODULE
// ============================================================

describe('validateBankName', () => {
  it('accepts valid bank name', () =>
    expect(validateBankName('ING Belgium').isValid).toBe(true));
  it('rejects empty', () => expect(validateBankName('').isValid).toBe(false));
  it('rejects name with numbers', () =>
    expect(validateBankName('Bank 1').isValid).toBe(false));
  it('rejects over 100 chars', () =>
    expect(validateBankName('A'.repeat(101)).isValid).toBe(false));
});

describe('validateNameAsPerBank', () => {
  it('accepts empty (optional)', () =>
    expect(validateNameAsPerBank('').isValid).toBe(true));
  it('accepts valid name', () =>
    expect(validateNameAsPerBank('John Doe').isValid).toBe(true));
  it('rejects single char', () =>
    expect(validateNameAsPerBank('A').isValid).toBe(false));
  it('rejects name with numbers', () =>
    expect(validateNameAsPerBank('John 1').isValid).toBe(false));
});

describe('validateAccountNumber', () => {
  it('accepts valid account number', () =>
    expect(validateAccountNumber('BE12345678').isValid).toBe(true));
  it('rejects empty', () => expect(validateAccountNumber('').isValid).toBe(false));
  it('rejects too short (< 5)', () =>
    expect(validateAccountNumber('1234').isValid).toBe(false));
  it('rejects over 30 chars', () =>
    expect(validateAccountNumber('A'.repeat(31)).isValid).toBe(false));
  it('rejects non-alphanumeric', () =>
    expect(validateAccountNumber('BE-123456').isValid).toBe(false));
});

describe('validateIFSCCode', () => {
  it('accepts valid IFSC', () =>
    expect(validateIFSCCode('SBIN0001234').isValid).toBe(true));
  it('rejects empty', () => expect(validateIFSCCode('').isValid).toBe(false));
  it('rejects invalid format', () =>
    expect(validateIFSCCode('1234').isValid).toBe(false));
});

describe('validateBranchName', () => {
  it('accepts valid branch name', () =>
    expect(validateBranchName('Main Branch').isValid).toBe(true));
  it('accepts empty (optional)', () =>
    expect(validateBranchName('').isValid).toBe(true));
  it('rejects over 200 chars', () =>
    expect(validateBranchName('A'.repeat(201)).isValid).toBe(false));
  it('rejects branch with numbers', () =>
    expect(validateBranchName('Branch 1').isValid).toBe(false));
});

describe('validatePolicyNumber', () => {
  it('accepts valid policy number', () =>
    expect(validatePolicyNumber('POL123456').isValid).toBe(true));
  it('rejects empty', () => expect(validatePolicyNumber('').isValid).toBe(false));
  it('rejects over 50 chars', () =>
    expect(validatePolicyNumber('A'.repeat(51)).isValid).toBe(false));
  it('rejects special characters', () =>
    expect(validatePolicyNumber('POL-123').isValid).toBe(false));
});

describe('validateInvestmentName', () => {
  it('accepts valid investment name', () =>
    expect(validateInvestmentName('ETF Portfolio').isValid).toBe(true));
  it('rejects empty', () =>
    expect(validateInvestmentName('').isValid).toBe(false));
  it('rejects single char', () =>
    expect(validateInvestmentName('E').isValid).toBe(false));
  it('rejects over 100 chars', () =>
    expect(validateInvestmentName('A'.repeat(101)).isValid).toBe(false));
});

describe('validateInvestmentAmount', () => {
  it('accepts valid amount', () =>
    expect(validateInvestmentAmount(5000).isValid).toBe(true));
  it('rejects zero', () => expect(validateInvestmentAmount(0).isValid).toBe(false));
  it('rejects negative', () => expect(validateInvestmentAmount(-1).isValid).toBe(false));
  it('rejects over 100,000,000', () =>
    expect(validateInvestmentAmount(100000001).isValid).toBe(false));
  it('rejects more than 2 decimal places', () =>
    expect(validateInvestmentAmount(100.555).isValid).toBe(false));
});

describe('validateFullName', () => {
  it('returns valid for a proper full name', () =>
    expect(validateFullName('John Smith').isValid).toBe(true));
  it('returns invalid for empty string', () =>
    expect(validateFullName('').isValid).toBe(false));
  it('returns invalid for single character', () =>
    expect(validateFullName('A').isValid).toBe(false));
  it('returns invalid for name exceeding 100 chars', () =>
    expect(validateFullName('A '.repeat(51)).isValid).toBe(false));
  it('returns invalid for name with numbers', () =>
    expect(validateFullName('John123').isValid).toBe(false));
});

describe('validateEmailRequired', () => {
  it('returns valid for a proper email', () =>
    expect(validateEmailRequired('user@example.com').isValid).toBe(true));
  it('returns invalid for empty string', () =>
    expect(validateEmailRequired('').isValid).toBe(false));
  it('returns invalid for malformed email', () =>
    expect(validateEmailRequired('not-an-email').isValid).toBe(false));
});

describe('validatePhoneNumber', () => {
  it('returns valid for empty string (optional field)', () =>
    expect(validatePhoneNumber('').isValid).toBe(true));
  it('returns valid for a proper phone number', () =>
    expect(validatePhoneNumber('0467891234').isValid).toBe(true));
  it('returns invalid for too-short number', () =>
    expect(validatePhoneNumber('123').isValid).toBe(false));
});

describe('validateNoteTitle', () => {
  it('returns valid for a proper title', () =>
    expect(validateNoteTitle('Meeting Notes').isValid).toBe(true));
  it('returns invalid for empty string', () =>
    expect(validateNoteTitle('').isValid).toBe(false));
  it('returns invalid for single character', () =>
    expect(validateNoteTitle('A').isValid).toBe(false));
  it('returns invalid for title exceeding 200 chars', () =>
    expect(validateNoteTitle('A '.repeat(101)).isValid).toBe(false));
  it('accepts digits and punctuation', () => {
    expect(validateNoteTitle('Note123').isValid).toBe(true);
    expect(validateNoteTitle('Wifi password: on the fridge #2 (home)').isValid).toBe(true);
  });
  it('rejects whitespace-only, angle brackets and control characters', () => {
    ['   ', '<b>bold</b>', 'Bad\u0001title'].forEach((v) => expect(validateNoteTitle(v).isValid).toBe(false));
  });
});

describe('validateNoteContent', () => {
  it('returns valid for non-empty content', () =>
    expect(validateNoteContent('Some note content').isValid).toBe(true));
  it('returns invalid for empty content', () =>
    expect(validateNoteContent('').isValid).toBe(false));
  it('returns invalid for content exceeding 50000 chars', () =>
    expect(validateNoteContent('A'.repeat(50001)).isValid).toBe(false));
});

describe('validateNoteTags', () => {
  it('returns valid for empty tag array', () =>
    expect(validateNoteTags([]).isValid).toBe(true));
  it('returns valid for tags within limits', () =>
    expect(validateNoteTags(['tag1', 'tag2']).isValid).toBe(true));
  it('returns invalid for more than 10 tags', () =>
    expect(validateNoteTags(Array.from({ length: 11 }, (_, i) => `tag${i}`)).isValid).toBe(false));
  it('returns invalid if any tag exceeds 30 chars', () =>
    expect(validateNoteTags(['A'.repeat(31)]).isValid).toBe(false));
});
