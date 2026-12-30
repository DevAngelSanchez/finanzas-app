import { useQuery, type QueryClient } from '@tanstack/react-query';
import { apiRequest } from './api';
import type {
  Account,
  AnalyticsResponse,
  Category,
  Contact,
  DebtsResponse,
  ExchangeRate,
  LatestRates,
  ScheduleItem,
  TransactionsResponse,
} from '../types';

export const queryKeys = {
  accounts: ['accounts'] as const,
  categories: ['categories'] as const,
  contacts: (filters: { type?: string; search?: string } = {}) => ['contacts', filters] as const,
  transactions: (params = '') => ['transactions', params] as const,
  analytics: (months = 6) => ['analytics', months] as const,
  debts: (direction = '') => ['debts', direction] as const,
  debtSchedule: ['debts', 'schedule'] as const,
  latestRates: ['rates', 'latest'] as const,
  ratesHistory: ['rates', 'history'] as const,
};

export function useAccountsQuery() {
  return useQuery({
    queryKey: queryKeys.accounts,
    queryFn: () => apiRequest<Account[]>('/accounts'),
  });
}

export function useCategoriesQuery() {
  return useQuery({
    queryKey: queryKeys.categories,
    queryFn: () => apiRequest<Category[]>('/categories'),
  });
}

export function useContactsQuery(filters: { type?: string; search?: string } = {}) {
  const params = new URLSearchParams();
  if (filters.type) params.set('type', filters.type);
  if (filters.search?.trim()) params.set('search', filters.search.trim());
  const qs = params.toString();

  return useQuery({
    queryKey: queryKeys.contacts(filters),
    queryFn: () => apiRequest<Contact[]>(qs ? `/contacts?${qs}` : '/contacts'),
  });
}

export function useLatestRatesQuery() {
  return useQuery({
    queryKey: queryKeys.latestRates,
    queryFn: () => apiRequest<LatestRates>('/exchange-rates/latest'),
  });
}

export function useRatesHistoryQuery() {
  return useQuery({
    queryKey: queryKeys.ratesHistory,
    queryFn: () => apiRequest<ExchangeRate[]>('/exchange-rates?limit=50'),
  });
}

export function useTransactionsQuery(queryString = 'limit=100') {
  return useQuery({
    queryKey: queryKeys.transactions(queryString),
    queryFn: () =>
      apiRequest<TransactionsResponse>(
        queryString ? `/transactions?${queryString}` : '/transactions',
      ),
  });
}

export function useAnalyticsQuery(months = 6) {
  return useQuery({
    queryKey: queryKeys.analytics(months),
    queryFn: () => apiRequest<AnalyticsResponse>(`/transactions/analytics?months=${months}`),
  });
}

export function useDebtsQuery(direction = '') {
  const qs = direction ? `?direction=${encodeURIComponent(direction)}` : '';
  return useQuery({
    queryKey: queryKeys.debts(direction),
    queryFn: () => apiRequest<DebtsResponse>(`/debts${qs}`),
  });
}

export function useDebtScheduleQuery() {
  return useQuery({
    queryKey: queryKeys.debtSchedule,
    queryFn: () => apiRequest<ScheduleItem[]>('/debts/schedule'),
  });
}

export async function invalidateAfterTransactionChange(qc: QueryClient) {
  await Promise.all([
    qc.invalidateQueries({ queryKey: ['transactions'] }),
    qc.invalidateQueries({ queryKey: ['analytics'] }),
    qc.invalidateQueries({ queryKey: ['contacts'] }),
    qc.invalidateQueries({ queryKey: ['accounts'] }),
  ]);
}

export async function invalidateAfterAccountChange(qc: QueryClient) {
  await Promise.all([
    qc.invalidateQueries({ queryKey: ['accounts'] }),
    qc.invalidateQueries({ queryKey: ['transactions'] }),
    qc.invalidateQueries({ queryKey: ['analytics'] }),
  ]);
}

export async function invalidateAfterCategoryChange(qc: QueryClient) {
  await Promise.all([
    qc.invalidateQueries({ queryKey: ['categories'] }),
    qc.invalidateQueries({ queryKey: ['transactions'] }),
    qc.invalidateQueries({ queryKey: ['analytics'] }),
  ]);
}

export async function invalidateAfterContactChange(qc: QueryClient) {
  await Promise.all([
    qc.invalidateQueries({ queryKey: ['contacts'] }),
    qc.invalidateQueries({ queryKey: ['transactions'] }),
    qc.invalidateQueries({ queryKey: ['debts'] }),
  ]);
}

export async function invalidateAfterDebtChange(qc: QueryClient) {
  await Promise.all([
    qc.invalidateQueries({ queryKey: ['debts'] }),
    qc.invalidateQueries({ queryKey: ['transactions'] }),
    qc.invalidateQueries({ queryKey: ['analytics'] }),
    qc.invalidateQueries({ queryKey: ['accounts'] }),
  ]);
}

export async function invalidateAfterRateChange(qc: QueryClient) {
  await Promise.all([
    qc.invalidateQueries({ queryKey: ['rates'] }),
    qc.invalidateQueries({ queryKey: ['transactions'] }),
    qc.invalidateQueries({ queryKey: ['analytics'] }),
  ]);
}
