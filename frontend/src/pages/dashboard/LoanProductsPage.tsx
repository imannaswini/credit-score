import React, { useEffect, useMemo, useState } from 'react';
import { WorkspaceShell } from '../../components/dashboard/WorkspaceShell';
import { LoanProductCatalogue } from '../../components/loanProducts/LoanProductCatalogue';
import { LoanProductDetailsPanel } from '../../components/loanProducts/LoanProductDetailsPanel';
import { PolicyEvaluationPanel } from '../../components/loanProducts/PolicyEvaluationPanel';
import { useWorkspace } from '../../context/WorkspaceContext';
import { LOAN_PRODUCTS_DATA } from '../../data/loanProductsMockData';

export const LoanProductsPage: React.FC = () => {
  const {
    bankId,
    dataset,
    notifications,
    markAllNotificationsRead,
    customers,
  } = useWorkspace();

  const bankProducts = useMemo(
    () => LOAN_PRODUCTS_DATA.filter((p) => p.bankId === bankId),
    [bankId]
  );

  const [selectedProductId, setSelectedProductId] = useState<string>(
    bankProducts[0]?.id ?? ''
  );

  useEffect(() => {
    if (!bankProducts.some((p) => p.id === selectedProductId)) {
      setSelectedProductId(bankProducts[0]?.id ?? '');
    }
  }, [bankProducts, selectedProductId]);

  const activeProduct =
    bankProducts.find((p) => p.id === selectedProductId) ?? bankProducts[0] ?? null;

  return (
    <WorkspaceShell
      dataset={dataset}
      notifications={notifications}
      onMarkAllRead={markAllNotificationsRead}
      pageTitle="Loan Products & Policies"
      pageSubtitle={
        dataset
          ? `${dataset.bankName} — Institutional lending catalogue, eligibility thresholds, and policy checks`
          : undefined
      }
    >
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4">
          <LoanProductCatalogue
            products={bankProducts}
            selectedProductId={activeProduct?.id ?? null}
            onSelectProduct={(p) => setSelectedProductId(p.id)}
          />
        </div>

        <div className="lg:col-span-8 space-y-6">
          {activeProduct && (
            <>
              <LoanProductDetailsPanel product={activeProduct} />
              <PolicyEvaluationPanel product={activeProduct} customers={customers} />
            </>
          )}
        </div>
      </div>
    </WorkspaceShell>
  );
};
