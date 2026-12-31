export type Currency = 'USD' | 'VES' | 'USDT' | 'EUR';
export type AccountType = 'CASH' | 'BANK' | 'WALLET' | 'CARD';
export type CategoryType = 'EXPENSE' | 'INCOME';
export type ContactType = 'PERSON' | 'COMPANY';
export type TransactionType = 'EXPENSE' | 'INCOME' | 'TRANSFER';
export type RateSource = 'BCV_USD' | 'BCV_EUR' | 'USDT_REF' | 'MANUAL';

export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string | null;
  displayCurrency: Currency;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: Currency;
  initialBalance: number;
  currentBalance?: number;
  bankCode?: string | null;
  bankName?: string | null;
  accountLast4?: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  icon?: string | null;
  color?: string | null;
}

export interface ExchangeRate {
  id: string;
  rateDate: string;
  baseCurrency: Currency;
  targetCurrency: Currency;
  rate: number;
  source: RateSource;
}

export interface LatestRates {
  bcvUsd: ExchangeRate | null;
  previousBcvUsd?: ExchangeRate | null;
  bcvUsdChangePercent?: number;
  bcvEur: ExchangeRate | null;
  usdtRef: ExchangeRate | null;
}

export interface Contact {
  id: string;
  name: string;
  type: ContactType;
  documentId?: string | null;
  phone?: string | null;
  email?: string | null;
  notes?: string | null;
  transactionsCount?: number;
  totalPaidUsd?: number;
  totalReceivedUsd?: number;
}

export interface TransactionItem {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  originalAmount: number;
  originalCurrency: Currency;
  destinationAmount?: number | null;
  destinationCurrency?: Currency | null;
  exchangeRateUsed: number;
  rateSource: RateSource;
  amountUsd: number;
  amountVes: number;
  transactionDate: string;
  description?: string | null;
  reference?: string | null;
  receiptId?: string | null;
  createdViaAi: boolean;
  account?: Account | null;
  destinationAccount?: Account | null;
  contact?: Contact | null;
  category?: Category | null;
  categories?: Category[];
  items?: TransactionItem[];
}

export interface TransactionsSummary {
  initialBalanceUsd?: number;
  initialBalanceVes?: number;
  totalIncomeUsd: number;
  totalExpenseUsd: number;
  netUsd: number;
  historicalNetUsd?: number;
  netUsdChange?: number;
  netUsdChangePercent?: number;
  totalIncomeVes: number;
  totalExpenseVes: number;
  netVes: number;
  historicalNetVes?: number;
  netVesChange?: number;
  netVesChangePercent?: number;
  currentBcvRate?: number;
  bcvChangePercent?: number;
}

export interface TransactionsResponse {
  data: Transaction[];
  total: number;
  page: number;
  limit: number;
  summary: TransactionsSummary;
}

export interface ContactDetail extends Contact {
  transactions: Transaction[];
}

export interface ExtractedReceiptItem {
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface ScanReceiptResponse {
  receipt: {
    id: string;
    fileUrl: string;
    mimeType: string;
    status: string;
    aiConfidence: number;
  };
  extracted: {
    type: TransactionType;
    merchantName: string | null;
    merchantType: ContactType;
    amount: number;
    currency: Currency;
    transactionDate: string;
    description: string;
    reference?: string | null;
    counterpartyDocumentId?: string | null;
    counterpartyPhone?: string | null;
    originBankCode?: string | null;
    originAccountLast4?: string | null;
    suggestedCategoryName: string | null;
    confidence: number;
    items: ExtractedReceiptItem[];
  };
  matchedAccountId?: string | null;
  matchedContactId: string | null;
  matchedCategoryId: string | null;
  conversionPreview: {
    exchangeRateUsed: number;
    rateSource: RateSource;
    amountUsd: number;
    amountVes: number;
  } | null;
}

export type DebtDirection = 'I_OWE' | 'OWED_TO_ME';
export type DebtStatus = 'ACTIVE' | 'PAID' | 'OVERDUE' | 'CANCELLED';
export type InstallmentStatus = 'PENDING' | 'PARTIAL' | 'PAID' | 'OVERDUE';

export interface DebtInstallment {
  id: string;
  scheduledDate: string;
  expectedAmount: number;
  paidAmount: number;
  remainingAmount: number;
  debtRemainingAmount?: number;
  allowOverpayment?: boolean;
  status: InstallmentStatus;
  transactionId?: string | null;
}

export interface DebtLoan {
  id: string;
  direction: DebtDirection;
  principalAmount: number;
  currency: Currency;
  amountUsdSnapshot: number;
  status: DebtStatus;
  startDate: string;
  dueDate: string | null;
  allowOverpayment?: boolean;
  notes?: string | null;
  contact: Contact;
  totalPaid: number;
  remainingAmount: number;
  creditBalance?: number;
  progressPercent: number;
  installments: DebtInstallment[];
}

export interface DebtsResponse {
  data: DebtLoan[];
  summary: {
    totalIOweUsd: number;
    totalOwedToMeUsd: number;
    overdueCount: number;
    upcomingCount: number;
  };
}

export interface ScheduleItem {
  id: string;
  debtLoanId: string;
  scheduledDate: string;
  expectedAmount: number;
  paidAmount: number;
  remainingAmount: number;
  debtRemainingAmount?: number;
  allowOverpayment?: boolean;
  status: InstallmentStatus;
  currency: Currency;
  direction: DebtDirection;
  contact: Contact;
  notes?: string | null;
}

export interface AnalyticsResponse {
  months: number;
  monthlySeries: Array<{
    month: string;
    incomeUsd: number;
    expenseUsd: number;
    netUsd: number;
  }>;
  expensesByCategory: Array<{
    categoryId: string | null;
    name: string;
    color: string;
    totalUsd: number;
    percentage: number;
  }>;
  totalExpensesUsd: number;
}
