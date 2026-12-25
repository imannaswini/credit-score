import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, UserPlus } from 'lucide-react';
import { Alert, Button } from '../../components/ui';
import { WorkspaceShell } from '../../components/dashboard/WorkspaceShell';
import { CustomerDirectoryTable } from '../../components/customers/CustomerDirectoryTable';
import { CustomerProfileView } from '../../components/customers/CustomerProfileView';
import { CustomerRegistrationModal } from '../../components/customers/CustomerRegistrationModal';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useAuth } from '../../context/AuthContext';
import {
  CustomerSegment,
  CustomerSourceType,
  NewCustomerFormValues,
  SyntheticRiskSegment,
} from '../../types/customer';

export const CustomerManagementPage: React.FC = () => {
  const {
    dataset,
    notifications,
    markAllNotificationsRead,
    customers,
    customersTotal,
    customersPage,
    customersPageSize,
    customersTotalPages,
    customerQuery,
    setCustomerQuery,
    updateCustomerFilters,
    customersLoading,
    customersError,
    reloadCustomers,
    addCustomer,
  } = useWorkspace();
  const { employee: authEmployee } = useAuth();

  const [selectedId, setSelectedId] = useState<string | null>(
    customers[0]?.id ?? null
  );
  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [successBanner, setSuccessBanner] = useState('');

  useEffect(() => {
    if (!customers.some((c) => c.id === selectedId)) {
      setSelectedId(customers[0]?.id ?? null);
    }
  }, [customers, selectedId]);

  const selectedCustomer =
    customers.find((c) => c.id === selectedId) ?? customers[0] ?? null;

  const handleSearchChange = useCallback(
    (search: string) => updateCustomerFilters({ search }),
    [updateCustomerFilters]
  );

  const handleSegmentFilterChange = useCallback(
    (segment: '' | CustomerSegment) => updateCustomerFilters({ segment }),
    [updateCustomerFilters]
  );

  const handleRiskSegmentFilterChange = useCallback(
    (riskSegment: '' | SyntheticRiskSegment) => updateCustomerFilters({ riskSegment }),
    [updateCustomerFilters]
  );

  const handleSourceTypeFilterChange = useCallback(
    (sourceType: '' | CustomerSourceType) => updateCustomerFilters({ sourceType }),
    [updateCustomerFilters]
  );

  const handlePageChange = useCallback(
    (page: number) => setCustomerQuery((prev) => ({ ...prev, page })),
    [setCustomerQuery]
  );

  const handlePageSizeChange = useCallback(
    (pageSize: number) => updateCustomerFilters({ pageSize }),
    [updateCustomerFilters]
  );

  const handleResetFilters = useCallback(
    () =>
      updateCustomerFilters({
        search: '',
        segment: '',
        riskSegment: '',
        sourceType: '',
      }),
    [updateCustomerFilters]
  );

  const handleRegisterCustomer = async (values: NewCustomerFormValues) => {
    const created = await addCustomer(values);
    setSelectedId(created.id);
    setSuccessBanner(
      `Customer "${created.fullName}" (${created.id}) persisted to MongoDB under bank "${created.bankId}".`
    );
    return created;
  };

  return (
    <WorkspaceShell
      dataset={dataset}
      notifications={notifications}
      onMarkAllRead={markAllNotificationsRead}
      pageTitle="Customer Management"
    >
      <div className="max-w-7xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <Button
            variant="secondary"
            onClick={() => void reloadCustomers()}
            disabled={customersLoading}
          >
            <RefreshCw className={`h-4 w-4 ${customersLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          <Button
            variant="primary"
            onClick={() => setRegistrationOpen(true)}
          >
            <UserPlus className="h-4 w-4" />
            <span>Register New Customer</span>
          </Button>
        </div>

        {customersError && (
          <Alert tone="error" title="Unable to Load Customers">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{customersError}</span>
              <Button variant="secondary" onClick={() => void reloadCustomers()}>
                Retry
              </Button>
            </div>
          </Alert>
        )}

        {successBanner && (
          <Alert tone="success" title="Customer Record Persisted">
            {successBanner}
          </Alert>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4">
            <CustomerDirectoryTable
              customers={customers}
              total={customersTotal}
              page={customersPage}
              pageSize={customersPageSize}
              totalPages={customersTotalPages}
              isLoading={customersLoading}
              search={customerQuery.search}
              segmentFilter={customerQuery.segment}
              riskSegmentFilter={customerQuery.riskSegment}
              sourceTypeFilter={customerQuery.sourceType}
              selectedCustomerId={selectedCustomer?.id ?? null}
              onSelectCustomer={(customer) => setSelectedId(customer.id)}
              onOpenRegistration={() => setRegistrationOpen(true)}
              onSearchChange={handleSearchChange}
              onSegmentFilterChange={handleSegmentFilterChange}
              onRiskSegmentFilterChange={handleRiskSegmentFilterChange}
              onSourceTypeFilterChange={handleSourceTypeFilterChange}
              onPageChange={handlePageChange}
              onPageSizeChange={handlePageSizeChange}
              onResetFilters={handleResetFilters}
            />
          </div>

          <div className="lg:col-span-8">
            <CustomerProfileView customer={selectedCustomer} />
          </div>
        </div>
      </div>

      <CustomerRegistrationModal
        isOpen={registrationOpen}
        bankName={dataset?.bankName ?? ''}
        employeeId={authEmployee?.employee_id || dataset?.employee.employeeId || ''}
        onClose={() => setRegistrationOpen(false)}
        onSubmitCustomer={handleRegisterCustomer}
      />
    </WorkspaceShell>
  );
};
