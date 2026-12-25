import { CustomerRecord } from '../types/customer';

/**
 * Legacy mock array cleared: Customer Management loads persistent, bank-scoped records
 * directly from MongoDB (`GET /api/customers`), separate from ML training datasets.
 */
export const INITIAL_CUSTOMERS: CustomerRecord[] = [];
