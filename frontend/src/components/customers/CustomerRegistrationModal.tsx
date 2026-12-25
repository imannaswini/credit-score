import React, { useState } from 'react';
import { ShieldCheck, UserPlus, X } from 'lucide-react';
import { Alert, Button, Input, Select } from '../ui';
import { formatCustomerApiError, validateCustomerRegistrationForm } from '../../api';
import { CustomerRecord, CustomerSegment, NewCustomerFormValues } from '../../types/customer';

interface CustomerRegistrationModalProps {
  isOpen: boolean;
  bankName: string;
  employeeId: string;
  onClose: () => void;
  onSubmitCustomer: (values: NewCustomerFormValues) => Promise<CustomerRecord>;
}

const INITIAL_VALUES: NewCustomerFormValues = {
  fullName: '',
  segment: 'Retail Salaried',
  age: '',
  panNumber: '',
  aadhaarLast4: '',
  accountNumber: '',
  city: '',
  phone: '',
  email: '',
  employerOrEntity: '',
  employmentYears: '',
  relationshipYears: '',
  monthlyIncomeInr: '',
  existingMonthlyDebtInr: '',
  declaredAssetsInr: '',
  liquidSavingsInr: '',
  bureauScore: '',
};

const SEGMENT_OPTIONS: Array<{ value: CustomerSegment; label: string }> = [
  { value: 'Retail Salaried', label: 'Retail Salaried' },
  { value: 'Self-Employed Professional', label: 'Self-Employed Professional' },
  { value: 'MSME / Corporate', label: 'MSME / Corporate' },
];

export const CustomerRegistrationModal: React.FC<CustomerRegistrationModalProps> = ({
  isOpen,
  bankName,
  employeeId,
  onClose,
  onSubmitCustomer,
}) => {
  const [values, setValues] = useState<NewCustomerFormValues>(INITIAL_VALUES);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  if (!isOpen) return null;

  const update = (field: keyof NewCustomerFormValues, val: string) => {
    setValues((prev) => ({ ...prev, [field]: val }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const validate = () => {
    const errs = validateCustomerRegistrationForm(values);
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setSubmitError('');
    if (!validate()) return;
    setIsSaving(true);
    try {
      await onSubmitCustomer(values);
      setValues(INITIAL_VALUES);
      setErrors({});
      onClose();
    } catch (error) {
      setSubmitError(formatCustomerApiError(error));
    } finally {
      setIsSaving(false);
    }
  };

  const handleFillSample = () => {
    setErrors({});
    setValues({
      fullName: 'Priya Venkatesh',
      segment: 'Retail Salaried',
      age: '33',
      panNumber: 'DMKPV4829N',
      aadhaarLast4: '8820',
      accountNumber: '00291040008142',
      city: 'Bengaluru',
      phone: '+91 98450 22319',
      email: 'priya.venkatesh@example.in',
      employerOrEntity: 'Infosys Finacle Systems',
      employmentYears: '6.5',
      relationshipYears: '4',
      monthlyIncomeInr: '175000',
      existingMonthlyDebtInr: '24000',
      declaredAssetsInr: '5800000',
      liquidSavingsInr: '940000',
      bureauScore: '768',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white border border-[#E2DFD5] rounded-2xl shadow-xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 bg-[#FAF9F5] border-b border-[#E2DFD5] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#E7F0EB] border border-[#CFE0D7] flex items-center justify-center">
              <UserPlus className="h-4.5 w-4.5 text-[#14452F]" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#111C17]">
                Employee-Operated Customer Registration
              </h2>
              <p className="text-[11px] text-[#5A6962]">
                {bankName} &bull; Entered by Officer {employeeId}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleFillSample}
              className="text-xs font-semibold text-[#14452F] hover:underline cursor-pointer"
            >
              Fill sample applicant
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#5A6962] hover:text-[#111C17] hover:bg-[#ECEAE2] cursor-pointer"
              aria-label="Close registration modal"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5" noValidate>
          {submitError && (
            <Alert tone="error" title="Customer Registration Failed">
              {submitError}
            </Alert>
          )}
          <Alert tone="info">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              Customers do not receive AVENOR accounts or portal access. Only masked
              identifiers are stored for underwriting.
            </span>
          </Alert>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#5A6962]">
              1. Identity &amp; Profile
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <Input
                label="Full Name / Business Entity"
                value={values.fullName}
                onChange={(e) => update('fullName', e.target.value)}
                error={errors.fullName}
                required
              />
              <Select
                label="Customer Segment"
                value={values.segment}
                onChange={(e) => update('segment', e.target.value)}
                options={SEGMENT_OPTIONS}
                required
              />
              <Input
                label="Age"
                type="number"
                value={values.age}
                onChange={(e) => update('age', e.target.value)}
                error={errors.age}
                required
              />
              <Input
                label="PAN Number"
                placeholder="ABCDE1234F"
                value={values.panNumber}
                onChange={(e) => update('panNumber', e.target.value.toUpperCase())}
                error={errors.panNumber}
                required
              />
              <Input
                label="Aadhaar Last 4 Digits"
                placeholder="4821"
                maxLength={4}
                value={values.aadhaarLast4}
                onChange={(e) => update('aadhaarLast4', e.target.value.replace(/\D/g, ''))}
                error={errors.aadhaarLast4}
                required
              />
              <Input
                label="Bank Account Number"
                placeholder="00291040008142"
                value={values.accountNumber}
                onChange={(e) => update('accountNumber', e.target.value)}
                error={errors.accountNumber}
                required
              />
              <Input
                label="Employer / Business Name"
                value={values.employerOrEntity}
                onChange={(e) => update('employerOrEntity', e.target.value)}
                error={errors.employerOrEntity}
                required
              />
              <Input
                label="City"
                value={values.city}
                onChange={(e) => update('city', e.target.value)}
                error={errors.city}
                required
              />
              <Input
                label="Email Address"
                type="email"
                value={values.email}
                onChange={(e) => update('email', e.target.value)}
                error={errors.email}
                required
              />
              <Input
                label="Phone Number (Optional)"
                type="tel"
                placeholder="+91 98450 22319"
                value={values.phone}
                onChange={(e) => update('phone', e.target.value)}
                error={errors.phone}
              />
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-[#ECEAE2]">
            <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#5A6962]">
              2. Financial Information &amp; Bureau Snapshot
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <Input
                label="Monthly Net Income (₹)"
                type="number"
                value={values.monthlyIncomeInr}
                onChange={(e) => update('monthlyIncomeInr', e.target.value)}
                error={errors.monthlyIncomeInr}
                required
              />
              <Input
                label="Existing Monthly Debt (₹)"
                type="number"
                value={values.existingMonthlyDebtInr}
                onChange={(e) => update('existingMonthlyDebtInr', e.target.value)}
                error={errors.existingMonthlyDebtInr}
                required
              />
              <Input
                label="CIBIL Bureau Score"
                type="number"
                placeholder="300–900"
                value={values.bureauScore}
                onChange={(e) => update('bureauScore', e.target.value)}
                error={errors.bureauScore}
                required
              />
              <Input
                label="Declared Total Assets (₹, Optional)"
                type="number"
                value={values.declaredAssetsInr}
                onChange={(e) => update('declaredAssetsInr', e.target.value)}
                error={errors.declaredAssetsInr}
              />
              <Input
                label="Liquid Savings (₹, Optional)"
                type="number"
                value={values.liquidSavingsInr}
                onChange={(e) => update('liquidSavingsInr', e.target.value)}
                error={errors.liquidSavingsInr}
              />
              <Input
                label="Employment Tenure (Years)"
                type="number"
                step="0.5"
                value={values.employmentYears}
                onChange={(e) => update('employmentYears', e.target.value)}
                error={errors.employmentYears}
                required
              />
              <Input
                label="Bank Relationship (Years)"
                type="number"
                step="0.5"
                value={values.relationshipYears}
                onChange={(e) => update('relationshipYears', e.target.value)}
                error={errors.relationshipYears}
                required
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#ECEAE2]">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={isSaving}>
              Save Customer Record
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
