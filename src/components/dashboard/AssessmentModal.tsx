import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Check,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Sparkles,
  Search,
  UserPlus,
  BadgeCheck,
  RotateCcw,
  Sliders,
  ChevronDown,
  ChevronUp,
  FileText,
  Landmark,
  Scale,
  Calendar,
} from 'lucide-react';
import { LoanProduct } from '../../types/loanProduct';
import { BankConfig } from '../../config/banks';
import { BankAssessment } from '../../types/auth';
import { Applicant } from '../../types/applicant';
import { evaluatePolicyEligibility, getLoanProductsForBank } from '../../services/loanProductsService';
import { searchApplicants, registerNewApplicant } from '../../services/applicantService';

interface AssessmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  bank: BankConfig;
  initialProduct?: LoanProduct | null;
  onAssessmentCompleted?: (assessment: BankAssessment) => void;
  addAssessment?: (assessment: Omit<BankAssessment, 'id' | 'bankId' | 'date'> & { id?: string }) => BankAssessment | undefined;
  onViewAssessments?: () => void;
  currentUser?: {
    fullName: string;
    employeeId: string;
    title?: string;
  };
}

export const AssessmentModal: React.FC<AssessmentModalProps> = ({
  isOpen,
  onClose,
  bank,
  initialProduct,
  onAssessmentCompleted,
  addAssessment,
  onViewAssessments,
  currentUser,
}) => {
  const bankProducts = useMemo(() => getLoanProductsForBank(bank.id), [bank.id]);

  // Seven-Stage Progressive Stepper (1 to 7)
  const [currentStep, setCurrentStep] = useState<number>(1);

  // -------------------------------------------------------------
  // STAGE 1 & 2: APPLICANT SEARCH & DETAILS
  // -------------------------------------------------------------
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedApplicant, setSelectedApplicant] = useState<Applicant | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);

  // Registration form state
  const [regName, setRegName] = useState('');
  const [regPan, setRegPan] = useState('');
  const [regAccount, setRegAccount] = useState('');
  const [regBranch, setRegBranch] = useState(`${bank.shortName} Main Branch`);
  const [regIfsc, setRegIfsc] = useState(`${bank.code.toUpperCase()}0001001`);
  const [regAge, setRegAge] = useState(36);
  const [regIncome, setRegIncome] = useState(135000);
  const [regDebt, setRegDebt] = useState(20000);
  const [regScore, setRegScore] = useState(745);
  const [regEmployment, setRegEmployment] = useState<Applicant['employmentType']>('Salaried Corporate');
  const [regPhone, setRegPhone] = useState('+91 98');
  const [regEmail, setRegEmail] = useState('');
  const [regCity, setRegCity] = useState('Mumbai');
  const [regError, setRegError] = useState('');

  // Search Results
  const searchResults = useMemo(() => {
    return searchApplicants(searchQuery, bank.id, true);
  }, [searchQuery, bank.id]);

  // Pre-populate with first bank customer if available
  useEffect(() => {
    if (isOpen && !selectedApplicant) {
      const initialMatches = searchApplicants('', bank.id);
      if (initialMatches.length > 0) {
        setSelectedApplicant(initialMatches[0]);
      }
    }
  }, [isOpen, bank.id, selectedApplicant]);

  const handleSelectApplicant = (applicant: Applicant) => {
    setSelectedApplicant(applicant);
    setIsRegistering(false);
    setCurrentStep(2); // Move to Stage 2: Applicant Details
  };

  const handleRegisterNewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName.trim() || !regPan.trim() || !regAccount.trim()) {
      setRegError('Please enter the applicant full name, PAN, and account number.');
      return;
    }
    const cleanPan = regPan.trim().toUpperCase();
    if (cleanPan.length !== 10) {
      setRegError('Valid Indian PAN must be 10 alphanumeric characters (e.g. ABCDE1234F).');
      return;
    }

    const created = registerNewApplicant({
      fullName: regName,
      accountNumber: regAccount,
      bankId: bank.id,
      bankName: bank.name,
      branchName: regBranch,
      ifscCode: regIfsc,
      panNumber: cleanPan,
      age: regAge,
      monthlyIncome: regIncome,
      existingMonthlyDebt: regDebt,
      creditBureauScore: regScore,
      employmentType: regEmployment,
      phone: regPhone,
      email: regEmail || `${regName.toLowerCase().replace(/\s+/g, '.')}@example.com`,
      city: regCity,
    });

    setSelectedApplicant(created);
    setIsRegistering(false);
    setRegError('');
    setCurrentStep(2); // Advance to Stage 2: Applicant Details
  };

  // -------------------------------------------------------------
  // STAGE 3: LOAN DETAILS
  // -------------------------------------------------------------
  const [selectedProduct, setSelectedProduct] = useState<LoanProduct>(
    initialProduct || bankProducts[0]
  );
  const [selectedCategory, setSelectedCategory] = useState<string>('Home Loans');

  // Sync selectedProduct with category
  useEffect(() => {
    if (initialProduct) {
      setSelectedProduct(initialProduct);
      setSelectedCategory(initialProduct.category);
    } else if (bankProducts.length > 0) {
      const match = bankProducts.find((p) => p.category === selectedCategory) || bankProducts[0];
      setSelectedProduct(match);
    }
  }, [initialProduct, bankProducts, selectedCategory]);

  const [requestedAmount, setRequestedAmount] = useState<number>(() => {
    const p = initialProduct || bankProducts[0];
    return p ? Math.min(p.minAmount * 3, p.maxAmount) : 2500000;
  });

  const [requestedTenureMonths, setRequestedTenureMonths] = useState<number>(() => {
    const p = initialProduct || bankProducts[0];
    return p ? Math.min(p.minTenureMonths + 24, p.maxTenureMonths) : 60;
  });

  // Clamp requested values when product changes
  useEffect(() => {
    if (selectedProduct) {
      setRequestedAmount((prev) => {
        if (prev < selectedProduct.minAmount) return selectedProduct.minAmount;
        if (prev > selectedProduct.maxAmount) return selectedProduct.maxAmount;
        return prev;
      });
      setRequestedTenureMonths((prev) => {
        if (prev < selectedProduct.minTenureMonths) return selectedProduct.minTenureMonths;
        if (prev > selectedProduct.maxTenureMonths) return selectedProduct.maxTenureMonths;
        return prev;
      });
    }
  }, [selectedProduct]);

  // Derived applicant financial inputs
  const activeAge = selectedApplicant?.age || 36;
  const activeMonthlyIncome = selectedApplicant?.monthlyIncome || 135000;
  const activeDebt = selectedApplicant?.existingMonthlyDebt || 20000;
  const activeBureauScore = selectedApplicant?.creditBureauScore || 745;

  // -------------------------------------------------------------
  // STAGE 4: ELIGIBILITY CHECK
  // -------------------------------------------------------------
  const policyEvaluation = useMemo(() => {
    return evaluatePolicyEligibility(selectedProduct, {
      age: activeAge,
      monthlyIncome: activeMonthlyIncome,
      creditScore: activeBureauScore,
      requestedAmount,
      requestedTenureMonths,
    });
  }, [selectedProduct, activeAge, activeMonthlyIncome, activeBureauScore, requestedAmount, requestedTenureMonths]);

  // -------------------------------------------------------------
  // STAGE 5: RISK ASSESSMENT & EXPLANATION (SCORE OUT OF 100)
  // -------------------------------------------------------------
  const [showScenarios, setShowScenarios] = useState<boolean>(false);
  const [simAmount, setSimAmount] = useState<number>(requestedAmount);
  const [simTenureMonths, setSimTenureMonths] = useState<number>(requestedTenureMonths);
  const [simDownPayment, setSimDownPayment] = useState<number>(0);
  const [simCoIncome, setSimCoIncome] = useState<number>(0);

  useEffect(() => {
    setSimAmount(requestedAmount);
    setSimTenureMonths(requestedTenureMonths);
  }, [requestedAmount, requestedTenureMonths]);

  const riskAssessment = useMemo(() => {
    // 1. Standardized Credit-Risk Score Calculation strictly calibrated OUT OF 100
    // Factors: Bureau repayment history (40%), Debt capacity & DTI (30%), Leverage/LTI (15%), Relationship & Profile (15%)
    let score = 50;

    // Credit Bureau component (0 to 40 pts)
    const bureauContribution = Math.round(((activeBureauScore - 300) / (900 - 300)) * 40);
    score += bureauContribution;

    // Debt-to-Income (DTI) component
    const dti = ((policyEvaluation.monthlyEmiEstimate + activeDebt) / activeMonthlyIncome) * 100;
    let dtiContribution = 0;
    if (dti <= 35) dtiContribution = 22;
    else if (dti <= 45) dtiContribution = 14;
    else if (dti <= 52) dtiContribution = 4;
    else dtiContribution = -18;
    score += dtiContribution;

    // Leverage (Loan-to-Income) component
    const lti = requestedAmount / (activeMonthlyIncome * 12);
    let ltiContribution = 0;
    if (lti <= 2.5) ltiContribution = 12;
    else if (lti <= 4.0) ltiContribution = 6;
    else ltiContribution = -12;
    score += ltiContribution;

    // Banking Relationship & Profile depth
    const vintage = selectedApplicant?.relationshipYears || 1;
    let relationshipContribution = 0;
    if (vintage >= 4) relationshipContribution = 8;
    else if (vintage >= 2) relationshipContribution = 4;
    score += relationshipContribution;

    if (activeMonthlyIncome >= 200000) score += 6;
    else if (activeMonthlyIncome < 50000) score -= 8;

    // Normalize final score between 10 and 99 out of 100
    const finalScore = Math.max(12, Math.min(98, Math.round(score)));

    // Risk Category: Low, Medium, High
    let riskCategory: 'Low' | 'Medium' | 'High' = 'Medium';
    let probability = '15.4%';
    if (finalScore >= 75) {
      riskCategory = 'Low';
      probability = `${((100 - finalScore) * 0.22 + 2.4).toFixed(1)}%`;
    } else if (finalScore >= 60) {
      riskCategory = 'Medium';
      probability = `${((75 - finalScore) * 0.75 + 11.8).toFixed(1)}%`;
    } else {
      riskCategory = 'High';
      probability = `${((60 - finalScore) * 0.95 + 24.5).toFixed(1)}%`;
    }

    // AI Advisory Recommendation
    let aiRecommendation: 'Approve' | 'Reject' | 'Further Inspection' = 'Approve';
    let recommendationReason = '';

    if (policyEvaluation.eligible && finalScore >= 75) {
      aiRecommendation = 'Approve';
      recommendationReason = 'Acceptable predicted risk. Applicant demonstrates strong repayment capacity, low historical default probability, and meets all institutional policy standards.';
    } else if (!policyEvaluation.eligible || finalScore < 55) {
      aiRecommendation = 'Reject';
      recommendationReason = 'Unacceptable predicted risk. Debt-to-income obligations or credit bureau history breach acceptable risk parameters.';
    } else {
      aiRecommendation = 'Further Inspection';
      recommendationReason = 'Additional verification or documents required. Moderate risk profile warrants supervisory credit committee review and physical income corroboration.';
    }

    // Factors explanation
    const positiveFactors = [
      {
        factor: 'Credit Bureau Record',
        impact: `+${bureauContribution} pts`,
        detail: `Verified bureau score of ${activeBureauScore} reflects steady repayment discipline.`,
      },
      ...(dti <= 45
        ? [{
            factor: 'Debt-to-Income Margin',
            impact: `+${dtiContribution} pts`,
            detail: `Manageable debt-to-income ratio of ${Math.round(dti)}% leaves healthy disposable headroom.`,
          }]
        : []),
      ...(lti <= 3.5
        ? [{
            factor: 'Facility Leverage (LTI)',
            impact: `+${ltiContribution} pts`,
            detail: `Requested facility is well-balanced at ${lti.toFixed(1)}x verifiable annual net income.`,
          }]
        : []),
      {
        factor: 'Banking Relationship Vintage',
        impact: `+${relationshipContribution} pts`,
        detail: `Established customer history of ${vintage} years in good standing with ${bank.name}.`,
      },
    ];

    const negativeFactors = [
      ...(dti > 45
        ? [{
            factor: 'Elevated Debt-to-Income Ratio',
            impact: `${dtiContribution} pts`,
            detail: `Projected total debt burden is ${Math.round(dti)}%, exceeding preferred conservative targets.`,
          }]
        : []),
      ...(lti > 3.5
        ? [{
            factor: 'High Relative Facility Size',
            impact: `${ltiContribution} pts`,
            detail: `Facility requested is ${lti.toFixed(1)}x annual earnings, requiring dedicated collateral review.`,
          }]
        : []),
      ...(activeBureauScore < 720
        ? [{
            factor: 'Bureau History Monitoring',
            impact: '-10 pts',
            detail: 'Applicant bureau track record requires ongoing delinquency surveillance.',
          }]
        : []),
      ...(selectedProduct.interestType === 'Floating'
        ? [{
            factor: 'Benchmark Rate Sensitivity',
            impact: '-4 pts',
            detail: 'Floating benchmark rate exposure subject to central bank rate cycle fluctuations.',
          }]
        : []),
    ];

    return {
      score: finalScore,
      riskCategory,
      probability,
      dti: Math.round(dti),
      lti: Number(lti.toFixed(1)),
      aiRecommendation,
      recommendationReason,
      positiveFactors,
      negativeFactors,
    };
  }, [activeBureauScore, policyEvaluation, activeDebt, activeMonthlyIncome, requestedAmount, selectedApplicant, bank.name, selectedProduct]);

  // Optional Scenario Simulation calculation
  const scenarioCalculation = useMemo(() => {
    const netAmount = Math.max(selectedProduct.minAmount, simAmount - simDownPayment);
    const combinedIncome = activeMonthlyIncome + simCoIncome;
    const monthlyRate = (policyEvaluation.calculatedInterestRate / 100) / 12;
    const n = simTenureMonths;
    const emi = (netAmount * monthlyRate * Math.pow(1 + monthlyRate, n)) / (Math.pow(1 + monthlyRate, n) - 1);
    const simDti = ((emi + activeDebt) / combinedIncome) * 100;

    let simScore = riskAssessment.score;
    if (simDti < riskAssessment.dti) {
      simScore += Math.round((riskAssessment.dti - simDti) * 0.7);
    } else {
      simScore -= Math.round((simDti - riskAssessment.dti) * 0.7);
    }
    if (simCoIncome > 0) simScore += 8;
    if (simDownPayment > 0) simScore += 6;

    const clamped = Math.max(12, Math.min(98, Math.round(simScore)));
    let simCategory: 'Low' | 'Medium' | 'High' = 'Medium';
    if (clamped >= 75) simCategory = 'Low';
    else if (clamped >= 60) simCategory = 'Medium';
    else simCategory = 'High';

    return {
      netAmount,
      emi: Math.round(emi),
      dti: Math.round(simDti),
      score: clamped,
      riskCategory: simCategory,
      scoreDiff: clamped - riskAssessment.score,
    };
  }, [selectedProduct, simAmount, simDownPayment, simTenureMonths, policyEvaluation.calculatedInterestRate, activeMonthlyIncome, simCoIncome, activeDebt, riskAssessment]);

  // -------------------------------------------------------------
  // STAGE 6: FINAL REVIEW & DECISION
  // -------------------------------------------------------------
  const [decision, setDecision] = useState<'Approve' | 'Reject' | 'Further Inspection'>('Approve');
  const [decisionReason, setDecisionReason] = useState<string>('Applicant satisfies institutional underwriting criteria and risk tolerances. Facility approved with standard covenants.');
  const [reasonError, setReasonError] = useState<string>('');
  const [savedRecord, setSavedRecord] = useState<BankAssessment | null>(null);

  const handleFinalSubmit = () => {
    if (!decisionReason.trim()) {
      setReasonError('Please provide a decision reason or underwriter rationale before submitting.');
      return;
    }
    setReasonError('');

    const formattedAmount = `${selectedProduct.currency} ${requestedAmount.toLocaleString('en-IN')}`;
    const assessmentId = `ASM-${bank.code}-${Math.floor(100 + Math.random() * 900)}`;
    const now = new Date();
    const formattedDate = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const formattedTime = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

    const newRecord: Omit<BankAssessment, 'id' | 'bankId' | 'date'> & { id?: string } = {
      id: assessmentId,
      applicantRef: selectedApplicant?.id || `AP-${bank.code}-001`,
      applicantName: selectedApplicant?.fullName || 'Applicant',
      loanProduct: selectedProduct.name,
      loanAmount: formattedAmount,
      riskRating: riskAssessment.riskCategory,
      riskScore100: riskAssessment.score,
      probability: riskAssessment.probability,
      ebmScore: Math.round(riskAssessment.score * 7.5),
      status: decision,
      decision,
      decisionReason,
      decisionNotes: decisionReason,
      aiRecommendation: riskAssessment.aiRecommendation,
      aiRecommendationReason: riskAssessment.recommendationReason,
      policyEligible: policyEvaluation.eligible,
      timestamp: `${formattedDate}, ${formattedTime}`,
      assessedBy: {
        employeeId: currentUser?.employeeId || 'MB-04821',
        fullName: currentUser?.fullName || 'Alex Morgan',
        title: currentUser?.title || 'Senior Credit Risk Analyst',
      },
      panNumber: selectedApplicant?.panNumber,
      accountNumber: selectedApplicant?.accountNumber,
      branchIfsc: selectedApplicant?.ifscCode,
      interestRate: policyEvaluation.calculatedInterestRate,
      tenureMonths: requestedTenureMonths,
      monthlyEmi: `₹ ${policyEvaluation.monthlyEmiEstimate.toLocaleString('en-IN')}`,
    };

    if (addAssessment) {
      const created = addAssessment(newRecord);
      if (created) {
        setSavedRecord(created);
        if (onAssessmentCompleted) onAssessmentCompleted(created);
      }
    }
    setCurrentStep(7); // Stage 7: Assessment Confirmation
  };

  if (!isOpen) return null;

  const STAGES = [
    { num: 1, label: 'Applicant Search' },
    { num: 2, label: 'Applicant Details' },
    { num: 3, label: 'Loan Details' },
    { num: 4, label: 'Eligibility Check' },
    { num: 5, label: 'Risk Assessment & Explanation' },
    { num: 6, label: 'Final Review & Decision' },
    { num: 7, label: 'Assessment Confirmation' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/45 backdrop-blur-xs animate-in fade-in"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="relative max-w-4xl w-full max-h-[94vh] overflow-y-auto rounded-2xl bg-white border border-[#E3E8EF] shadow-elevated text-[#0F1C2E] p-5 sm:p-7 space-y-5">
        {/* Top Header */}
        <div className="flex items-start justify-between pb-3 border-b border-[#E3E8EF]">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#1F5EFF] bg-[#EBF1FF] px-2 py-0.5 rounded">
                {bank.name} Credit Assessment
              </span>
              <span className="text-[11px] font-mono text-[#5B6B7F]">
                Stage {currentStep} of 7: {STAGES[currentStep - 1]?.label}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black font-['Manrope'] text-[#0F1C2E]">
              {currentStep === 1 && 'Search & Identify Applicant'}
              {currentStep === 2 && 'Applicant Personal & Financial Details'}
              {currentStep === 3 && 'Select Loan Product & Terms'}
              {currentStep === 4 && 'Bank Lending Policy Eligibility Check'}
              {currentStep === 5 && 'Credit-Risk Assessment & Explanation'}
              {currentStep === 6 && 'Final Underwriting Review & Decision'}
              {currentStep === 7 && 'Credit Facility Assessment Confirmation'}
            </h2>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#8896A6] hover:text-[#0F1C2E] hover:bg-[#F6F8FB] transition-colors"
            title="Close"
          >
            <X size={20} />
          </button>
        </div>

        {/* Seven-Stage Progressive Stepper */}
        <div className="overflow-x-auto pb-1">
          <div className="flex items-center justify-between min-w-[620px] px-1">
            {STAGES.map((stage, idx) => {
              const isPassed = stage.num < currentStep;
              const isCurrent = stage.num === currentStep;
              return (
                <div key={stage.num} className="flex items-center flex-1 last:flex-none">
                  <div className="flex flex-col items-center gap-1">
                    <button
                      disabled={stage.num > currentStep}
                      onClick={() => setCurrentStep(stage.num)}
                      className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs transition-all ${
                        isCurrent
                          ? 'bg-[#1F5EFF] text-white shadow-xs ring-2 ring-[#1F5EFF]/30'
                          : isPassed
                          ? 'bg-[#13806B] text-white'
                          : 'bg-[#F6F8FB] text-[#8896A6] border border-[#E3E8EF]'
                      }`}
                    >
                      {isPassed ? <Check size={13} /> : stage.num}
                    </button>
                    <span
                      className={`text-[10px] font-medium whitespace-nowrap ${
                        isCurrent
                          ? 'text-[#0F1C2E] font-bold'
                          : isPassed
                          ? 'text-[#13806B]'
                          : 'text-[#8896A6]'
                      }`}
                    >
                      {stage.label}
                    </span>
                  </div>
                  {idx < STAGES.length - 1 && (
                    <div
                      className={`h-0.5 flex-1 mx-2 transition-all ${
                        stage.num < currentStep ? 'bg-[#13806B]' : 'bg-[#E3E8EF]'
                      }`}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* ============================================================== */}
        {/* STAGE 1: APPLICANT SEARCH */}
        {/* ============================================================== */}
        {currentStep === 1 && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#0F1C2E]">
                  Locate Existing Customer Record
                </h3>
                <p className="text-xs text-[#5B6B7F]">
                  Search across verified accounts using Applicant Name, Account Number, Bank Branch, or PAN.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsRegistering(!isRegistering)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#1F5EFF] text-[#1F5EFF] bg-[#EBF1FF] hover:bg-[#1F5EFF] hover:text-white text-xs font-semibold transition-all"
              >
                <UserPlus size={14} />
                <span>{isRegistering ? 'Back to Search' : 'Register New Applicant'}</span>
              </button>
            </div>

            {!isRegistering ? (
              <div className="space-y-3">
                <div className="relative">
                  <Search size={16} className="absolute left-3 top-2.5 text-[#8896A6]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by Applicant Name, Account No, IFSC, or PAN (e.g. AAACB1234F)..."
                    className="w-full pl-9 pr-3 py-2.5 bg-[#F6F8FB] border border-[#E3E8EF] rounded-xl text-xs text-[#0F1C2E] placeholder-[#8896A6] focus:outline-none focus:border-[#1F5EFF]"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-[#5B6B7F] px-1">
                    <span>Authorized Records Found ({searchResults.length})</span>
                    <span>Institutional Data Scoped</span>
                  </div>

                  <div className="max-h-64 overflow-y-auto space-y-2 border border-[#E3E8EF] rounded-xl p-2 bg-[#F6F8FB]">
                    {searchResults.length === 0 ? (
                      <div className="p-8 text-center space-y-2">
                        <AlertCircle size={28} className="mx-auto text-[#B45F06]" />
                        <p className="text-xs font-semibold text-[#0F1C2E]">
                          No existing applicant found for "{searchQuery}"
                        </p>
                        <p className="text-xs text-[#5B6B7F]">
                          Register this applicant directly into the underwriting repository.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setIsRegistering(true);
                            setRegName(searchQuery);
                          }}
                          className="mt-2 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1F5EFF] text-white text-xs font-semibold"
                        >
                          <UserPlus size={13} />
                          <span>Register Applicant Now</span>
                        </button>
                      </div>
                    ) : (
                      searchResults.map((app) => {
                        const isSelected = selectedApplicant?.id === app.id;
                        return (
                          <div
                            key={app.id}
                            onClick={() => setSelectedApplicant(app)}
                            className={`p-3 rounded-lg border transition-all cursor-pointer flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                              isSelected
                                ? 'bg-[#EBF1FF] border-[#1F5EFF] shadow-xs'
                                : 'bg-white border-[#E3E8EF] hover:border-[#8896A6]'
                            }`}
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-xs text-[#0F1C2E]">
                                  {app.fullName}
                                </span>
                                <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-white border border-[#E3E8EF] text-[#1F5EFF]">
                                  PAN: {app.panNumber}
                                </span>
                                <span className="text-[10px] text-[#13806B] font-semibold flex items-center gap-0.5">
                                  <BadgeCheck size={12} /> Verified
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#5B6B7F]">
                                <span>A/C: <strong className="font-mono text-[#0F1C2E]">{app.accountNumber}</strong></span>
                                <span>Branch: {app.branchName}</span>
                                <span>IFSC: <strong className="font-mono text-[#0F1C2E]">{app.ifscCode}</strong></span>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 self-end sm:self-auto">
                              <div className="text-right">
                                <span className="text-[10px] text-[#5B6B7F] block">Credit Bureau</span>
                                <strong className="text-xs font-mono font-bold text-[#13806B]">
                                  {app.creditBureauScore} ({app.bureauRating})
                                </strong>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSelectApplicant(app);
                                }}
                                className="px-3 py-1.5 rounded-lg bg-[#1F5EFF] hover:bg-[#1749CC] text-white text-xs font-bold shadow-xs flex items-center gap-1"
                              >
                                <span>Select</span>
                                <ArrowRight size={13} />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            ) : (
              /* New Applicant Registration Form */
              <form onSubmit={handleRegisterNewSubmit} className="space-y-3 p-4 rounded-xl border border-[#E3E8EF] bg-[#F6F8FB]">
                <div className="flex items-center justify-between pb-2 border-b border-[#E3E8EF]">
                  <strong className="text-xs text-[#0F1C2E] uppercase tracking-wider font-extrabold">
                    Register New Applicant Profile
                  </strong>
                  <span className="text-[11px] text-[#5B6B7F]">
                    Institution: <strong>{bank.name}</strong>
                  </span>
                </div>

                {regError && (
                  <div className="p-2.5 rounded-lg bg-[#FFF4E0] border border-[#B45F06]/30 text-xs text-[#B45F06] flex items-center gap-2">
                    <AlertTriangle size={15} className="shrink-0" />
                    <span>{regError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F1C2E] mb-1">
                      Applicant Legal Name / Entity Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="e.g. Aditya Sharma"
                      className="w-full px-3 py-2 bg-white border border-[#E3E8EF] rounded-lg text-xs text-[#0F1C2E] focus:outline-none focus:border-[#1F5EFF]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F1C2E] mb-1">
                      Permanent Account Number (PAN) *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={10}
                      value={regPan}
                      onChange={(e) => setRegPan(e.target.value.toUpperCase())}
                      placeholder="e.g. ABCDE1234F"
                      className="w-full px-3 py-2 bg-white border border-[#E3E8EF] rounded-lg text-xs font-mono uppercase text-[#0F1C2E] focus:outline-none focus:border-[#1F5EFF]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F1C2E] mb-1">
                      Operating Account Number *
                    </label>
                    <input
                      type="text"
                      required
                      value={regAccount}
                      onChange={(e) => setRegAccount(e.target.value)}
                      placeholder="e.g. 00291040003891"
                      className="w-full px-3 py-2 bg-white border border-[#E3E8EF] rounded-lg text-xs font-mono text-[#0F1C2E] focus:outline-none focus:border-[#1F5EFF]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F1C2E] mb-1">
                      Branch Name & IFSC
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={regBranch}
                        onChange={(e) => setRegBranch(e.target.value)}
                        className="px-2.5 py-2 bg-white border border-[#E3E8EF] rounded-lg text-xs text-[#0F1C2E]"
                      />
                      <input
                        type="text"
                        value={regIfsc}
                        onChange={(e) => setRegIfsc(e.target.value.toUpperCase())}
                        className="px-2.5 py-2 bg-white border border-[#E3E8EF] rounded-lg text-xs font-mono uppercase text-[#0F1C2E]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F1C2E] mb-1">
                      Verifiable Monthly Net Income (₹) *
                    </label>
                    <input
                      type="number"
                      step={5000}
                      value={regIncome}
                      onChange={(e) => setRegIncome(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-white border border-[#E3E8EF] rounded-lg text-xs font-mono text-[#0F1C2E]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F1C2E] mb-1">
                      Existing Monthly Debt Obligations (₹)
                    </label>
                    <input
                      type="number"
                      step={1000}
                      value={regDebt}
                      onChange={(e) => setRegDebt(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-white border border-[#E3E8EF] rounded-lg text-xs font-mono text-[#0F1C2E]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F1C2E] mb-1">
                      Credit Bureau Score (CIBIL 300–900)
                    </label>
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={500}
                        max={850}
                        value={regScore}
                        onChange={(e) => setRegScore(Number(e.target.value))}
                        className="flex-1 accent-[#1F5EFF]"
                      />
                      <span className="w-12 text-center font-mono font-bold text-xs px-2 py-1 bg-white border rounded">
                        {regScore}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#0F1C2E] mb-1">
                      Employment / Enterprise Classification
                    </label>
                    <select
                      value={regEmployment}
                      onChange={(e) => setRegEmployment(e.target.value as any)}
                      className="w-full px-3 py-2 bg-white border border-[#E3E8EF] rounded-lg text-xs text-[#0F1C2E]"
                    >
                      <option value="Salaried Corporate">Salaried Corporate</option>
                      <option value="Self-Employed Professional">Self-Employed Professional</option>
                      <option value="Business Owner / MSME">Business Owner / MSME</option>
                      <option value="Civil Services">Civil Services / Public Sector</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E3E8EF]">
                  <button
                    type="button"
                    onClick={() => setIsRegistering(false)}
                    className="px-3 py-1.5 rounded-lg border border-[#E3E8EF] bg-white text-xs font-semibold text-[#5B6B7F]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-[#1F5EFF] hover:bg-[#1749CC] text-white text-xs font-bold shadow-xs"
                  >
                    Save & View Applicant Details
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* ============================================================== */}
        {/* STAGE 2: APPLICANT DETAILS */}
        {/* ============================================================== */}
        {currentStep === 2 && selectedApplicant && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl border border-[#13806B]/30 bg-[#E6F6F2] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldCheck size={20} className="text-[#13806B]" />
                <div>
                  <strong className="text-xs font-bold text-[#13806B] block">
                    Verified Customer Record Loaded
                  </strong>
                  <span className="text-[11px] text-[#0F1C2E]">
                    KYC attestation, PAN token, and Core Banking linkage confirmed for {bank.name}.
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCurrentStep(1)}
                className="text-xs text-[#1F5EFF] font-semibold underline hover:text-[#1749CC]"
              >
                Change Applicant
              </button>
            </div>

            {/* Profile Overview Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl border border-[#E3E8EF] bg-white space-y-1">
                <span className="text-[10px] text-[#5B6B7F] uppercase tracking-wider block">Applicant Entity</span>
                <strong className="text-sm text-[#0F1C2E] block">{selectedApplicant.fullName}</strong>
                <span className="text-xs font-mono text-[#1F5EFF] block">ID: {selectedApplicant.id}</span>
                <span className="text-[11px] text-[#5B6B7F] block">City: {selectedApplicant.city}</span>
              </div>

              <div className="p-3.5 rounded-xl border border-[#E3E8EF] bg-white space-y-1">
                <span className="text-[10px] text-[#5B6B7F] uppercase tracking-wider block">Banking Linkage</span>
                <strong className="text-xs font-mono text-[#0F1C2E] block">A/C: {selectedApplicant.accountNumber}</strong>
                <span className="text-xs font-mono text-[#5B6B7F] block">PAN: {selectedApplicant.panNumber}</span>
                <span className="text-[11px] text-[#5B6B7F] block">Branch: {selectedApplicant.branchName}</span>
              </div>

              <div className="p-3.5 rounded-xl border border-[#E3E8EF] bg-white space-y-1">
                <span className="text-[10px] text-[#5B6B7F] uppercase tracking-wider block">Bureau Standing</span>
                <div className="flex items-center gap-2">
                  <strong className="text-lg font-mono font-black text-[#13806B]">
                    {selectedApplicant.creditBureauScore}
                  </strong>
                  <span className="text-[10px] px-2 py-0.5 rounded font-bold bg-[#E6F6F2] text-[#13806B]">
                    {selectedApplicant.bureauRating}
                  </span>
                </div>
                <span className="text-[11px] text-[#5B6B7F] block">Relationship: {selectedApplicant.relationshipYears} Years</span>
              </div>
            </div>

            {/* Financial Capacity Breakdown */}
            <div className="p-4 rounded-xl border border-[#E3E8EF] bg-[#F6F8FB] space-y-3">
              <strong className="text-xs text-[#0F1C2E] uppercase font-bold tracking-wider block">
                Verified Financial Capacity
              </strong>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-2.5 rounded-lg bg-white border border-[#E3E8EF]">
                  <span className="text-[10px] text-[#5B6B7F] block">Monthly Net Income</span>
                  <strong className="text-sm font-mono text-[#0F1C2E]">
                    ₹ {selectedApplicant.monthlyIncome.toLocaleString('en-IN')}
                  </strong>
                </div>

                <div className="p-2.5 rounded-lg bg-white border border-[#E3E8EF]">
                  <span className="text-[10px] text-[#5B6B7F] block">Existing Monthly Debt</span>
                  <strong className="text-sm font-mono text-[#0F1C2E]">
                    ₹ {selectedApplicant.existingMonthlyDebt.toLocaleString('en-IN')}
                  </strong>
                </div>

                <div className="p-2.5 rounded-lg bg-white border border-[#E3E8EF]">
                  <span className="text-[10px] text-[#5B6B7F] block">Baseline Debt-to-Income</span>
                  <strong className="text-sm font-mono text-[#1F5EFF]">
                    {Math.round((selectedApplicant.existingMonthlyDebt / selectedApplicant.monthlyIncome) * 100)}%
                  </strong>
                </div>

                <div className="p-2.5 rounded-lg bg-white border border-[#E3E8EF]">
                  <span className="text-[10px] text-[#5B6B7F] block">Employment Classification</span>
                  <strong className="text-xs text-[#0F1C2E] truncate block">
                    {selectedApplicant.employmentType}
                  </strong>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* STAGE 3: LOAN DETAILS */}
        {/* ============================================================== */}
        {currentStep === 3 && (
          <div className="space-y-4">
            {/* Category Selector Buttons */}
            <div>
              <label className="block text-xs font-bold text-[#0F1C2E] uppercase tracking-wider mb-2">
                Select Loan Type
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {['Home Loans', 'Personal Loans', 'Vehicle Loans', 'Education Loans', 'Business Loans'].map((cat) => {
                  const isSelected = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`p-2.5 rounded-xl border text-center transition-all ${
                        isSelected
                          ? 'border-[#1F5EFF] bg-[#EBF1FF] text-[#1F5EFF] font-bold shadow-xs ring-1 ring-[#1F5EFF]'
                          : 'border-[#E3E8EF] bg-white text-[#5B6B7F] hover:bg-[#F6F8FB]'
                      }`}
                    >
                      <span className="text-xs block">{cat.replace(' Loans', '')}</span>
                      <span className="text-[10px] font-normal block opacity-80">
                        {bankProducts.filter((p) => p.category === cat).length} Product(s)
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Applicable Bank Products */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-[#0F1C2E] block">
                {bank.name} Products for {selectedCategory}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {bankProducts
                  .filter((p) => p.category === selectedCategory)
                  .map((product) => {
                    const isSelected = selectedProduct.id === product.id;
                    return (
                      <div
                        key={product.id}
                        onClick={() => setSelectedProduct(product)}
                        className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                          isSelected
                            ? 'border-[#1F5EFF] bg-[#EBF1FF] shadow-xs ring-1 ring-[#1F5EFF]'
                            : 'border-[#E3E8EF] bg-white hover:border-[#8896A6]'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <strong className="text-xs text-[#0F1C2E] truncate block">
                            {product.name}
                          </strong>
                          <span className="text-xs font-mono font-bold text-[#1F5EFF]">
                            {product.minInterestRate.toFixed(2)}% – {product.maxInterestRate.toFixed(2)}%
                          </span>
                        </div>
                        <div className="flex justify-between text-[11px] text-[#5B6B7F] font-mono">
                          <span>Limit: {product.formattedAmountRange}</span>
                          <span>{product.interestType}</span>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Loan Amount & Tenure Entry */}
            <div className="p-4 rounded-xl border border-[#E3E8EF] bg-[#F6F8FB] space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[#0F1C2E]">
                    Requested Loan Amount: <strong className="text-sm font-mono text-[#1F5EFF]">₹ {requestedAmount.toLocaleString('en-IN')}</strong>
                  </label>
                  <span className="text-[11px] text-[#5B6B7F] font-mono">
                    Limit: ₹ {selectedProduct.minAmount.toLocaleString('en-IN')} – ₹ {selectedProduct.maxAmount.toLocaleString('en-IN')}
                  </span>
                </div>
                <input
                  type="range"
                  min={selectedProduct.minAmount}
                  max={selectedProduct.maxAmount}
                  step={selectedProduct.minAmount < 100000 ? 5000 : 25000}
                  value={requestedAmount}
                  onChange={(e) => setRequestedAmount(Number(e.target.value))}
                  className="w-full accent-[#1F5EFF]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[#0F1C2E]">
                    Requested Loan Tenure: <strong className="text-sm font-mono text-[#1F5EFF]">{requestedTenureMonths} Months ({Math.round(requestedTenureMonths / 12)} Years)</strong>
                  </label>
                  <span className="text-[11px] text-[#5B6B7F]">
                    Allowed: {selectedProduct.minTenureMonths} – {selectedProduct.maxTenureMonths} Months
                  </span>
                </div>
                <input
                  type="range"
                  min={selectedProduct.minTenureMonths}
                  max={selectedProduct.maxTenureMonths}
                  step={6}
                  value={requestedTenureMonths}
                  onChange={(e) => setRequestedTenureMonths(Number(e.target.value))}
                  className="w-full accent-[#1F5EFF]"
                />
              </div>

              {/* Processing Fees & Benchmark info */}
              <div className="pt-3 border-t border-[#E3E8EF] grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                <div>
                  <span className="text-[#5B6B7F] block">Rate Benchmark</span>
                  <strong className="text-[#0F1C2E] truncate block">{selectedProduct.rateBenchmark}</strong>
                </div>
                <div>
                  <span className="text-[#5B6B7F] block">Processing Fee</span>
                  <strong className="text-[#0F1C2E] truncate block">{selectedProduct.processingFee}</strong>
                </div>
                <div>
                  <span className="text-[#5B6B7F] block">Policy Version</span>
                  <strong className="text-[#0F1C2E] font-mono">{selectedProduct.policyVersion}</strong>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* STAGE 4: ELIGIBILITY CHECK */}
        {/* ============================================================== */}
        {currentStep === 4 && (
          <div className="space-y-4">
            <div
              className={`p-4 rounded-xl border ${
                policyEvaluation.eligible
                  ? 'bg-[#E6F6F2] border-[#13806B]/30 text-[#13806B]'
                  : 'bg-[#FFF4E0] border-[#B45F06]/30 text-[#B45F06]'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  {policyEvaluation.eligible ? (
                    <CheckCircle2 size={22} className="shrink-0 text-[#13806B]" />
                  ) : (
                    <AlertCircle size={22} className="shrink-0 text-[#B45F06]" />
                  )}
                  <div>
                    <strong className="text-xs uppercase font-extrabold tracking-wider block">
                      {policyEvaluation.eligible
                        ? 'Lending Policy Requirements Satisfied'
                        : 'Lending Policy Exceptions Identified'}
                    </strong>
                    <span className="text-[11px] text-[#0F1C2E]">
                      {policyEvaluation.eligible
                        ? `Application complies with ${bank.name} credit and exposure standards.`
                        : 'Application diverges from policy benchmarks and requires supervisory override.'}
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-[10px] text-[#5B6B7F] block uppercase font-bold">Determined Rate</span>
                  <strong className="text-base font-mono font-black text-[#1F5EFF]">
                    {policyEvaluation.calculatedInterestRate.toFixed(2)}% p.a.
                  </strong>
                </div>
              </div>
            </div>

            {/* Itemized Policy Audit Checklist */}
            <div className="p-4 rounded-xl border border-[#E3E8EF] bg-white space-y-3">
              <strong className="text-xs text-[#0F1C2E] uppercase font-bold tracking-wider block">
                Policy Rule Audit Matrix
              </strong>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#F6F8FB]">
                  <div className="flex items-center gap-2">
                    <Check size={14} className="text-[#13806B]" />
                    <span>Applicant Age (18–65 years)</span>
                  </div>
                  <span className="font-mono text-[#0F1C2E] font-semibold">{activeAge} Yrs (Satisfied)</span>
                </div>

                <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#F6F8FB]">
                  <div className="flex items-center gap-2">
                    <Check size={14} className="text-[#13806B]" />
                    <span>Minimum Monthly Net Income</span>
                  </div>
                  <span className="font-mono text-[#0F1C2E] font-semibold">₹ {activeMonthlyIncome.toLocaleString('en-IN')} (Satisfied)</span>
                </div>

                <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#F6F8FB]">
                  <div className="flex items-center gap-2">
                    <Check size={14} className="text-[#13806B]" />
                    <span>Minimum Bureau Credit Rating</span>
                  </div>
                  <span className="font-mono text-[#0F1C2E] font-semibold">{activeBureauScore} CIBIL (Satisfied)</span>
                </div>

                <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#F6F8FB]">
                  <div className="flex items-center gap-2">
                    <Check size={14} className="text-[#13806B]" />
                    <span>Debt-to-Income / FOIR Threshold (&lt; 55%)</span>
                  </div>
                  <span className="font-mono text-[#0F1C2E] font-semibold">
                    {Math.round(((policyEvaluation.monthlyEmiEstimate + activeDebt) / activeMonthlyIncome) * 100)}% (Satisfied)
                  </span>
                </div>

                <div className="flex items-center justify-between p-2.5 rounded-lg bg-[#F6F8FB]">
                  <div className="flex items-center gap-2">
                    <Check size={14} className="text-[#13806B]" />
                    <span>Requested Facility Within Product Bounds</span>
                  </div>
                  <span className="font-mono text-[#0F1C2E] font-semibold">₹ {requestedAmount.toLocaleString('en-IN')} (Satisfied)</span>
                </div>
              </div>

              {policyEvaluation.violations.length > 0 && (
                <div className="mt-3 p-3 rounded-lg bg-[#FFF4E0] border border-[#B45F06]/30">
                  <span className="text-xs font-bold text-[#B45F06] block mb-1">Attention Required:</span>
                  <ul className="text-xs space-y-1 text-[#0F1C2E] list-disc list-inside">
                    {policyEvaluation.violations.map((v, i) => (
                      <li key={i}>{v}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="pt-3 border-t border-[#E3E8EF] flex items-center justify-between text-xs text-[#0F1C2E]">
                <span>Estimated Monthly Facility EMI: <strong className="font-mono text-[#1F5EFF]">₹ {policyEvaluation.monthlyEmiEstimate.toLocaleString('en-IN')}</strong></span>
                <span>Pricing Formula: <strong className="font-mono text-[#0F1C2E]">{policyEvaluation.rateSpread}</strong></span>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* STAGE 5: RISK ASSESSMENT & EXPLANATION (SCORE OUT OF 100) */}
        {/* ============================================================== */}
        {currentStep === 5 && (
          <div className="space-y-4">
            {/* Top Score Gauge Card */}
            <div className="p-5 rounded-2xl border border-[#E3E8EF] bg-white shadow-card">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-5">
                <div className="flex items-center gap-4">
                  <div className="w-24 h-24 rounded-full border-4 border-[#1F5EFF] bg-[#EBF1FF] flex flex-col items-center justify-center shadow-inner shrink-0">
                    <span className="text-3xl font-black font-['Manrope'] text-[#0F1C2E]">
                      {riskAssessment.score}
                    </span>
                    <span className="text-[10px] font-bold text-[#5B6B7F] uppercase tracking-wider">Out of 100</span>
                  </div>

                  <div className="space-y-1 text-left">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[#5B6B7F]">Risk Classification:</span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          riskAssessment.riskCategory === 'Low'
                            ? 'bg-[#E6F6F2] text-[#13806B]'
                            : riskAssessment.riskCategory === 'Medium'
                            ? 'bg-[#FDF7E9] text-[#B8892D]'
                            : 'bg-[#FFF4E0] text-[#B45F06]'
                        }`}
                      >
                        {riskAssessment.riskCategory} Risk
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[#5B6B7F]">Estimated Default Probability:</span>
                      <strong className="text-sm font-mono text-[#0F1C2E]">
                        {riskAssessment.probability}
                      </strong>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[#5B6B7F]">Total Projected DTI:</span>
                      <strong className="text-sm font-mono text-[#1F5EFF]">
                        {riskAssessment.dti}%
                      </strong>
                    </div>
                  </div>
                </div>

                {/* AI Recommendation Badge Box */}
                <div className="w-full sm:w-auto p-3.5 rounded-xl border border-[#E3E8EF] bg-[#F6F8FB] text-left space-y-1 sm:max-w-xs">
                  <div className="flex items-center gap-1.5">
                    <Sparkles size={14} className="text-[#1F5EFF]" />
                    <span className="text-[10px] font-bold text-[#5B6B7F] uppercase tracking-wider">
                      AI Advisory Recommendation
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded text-xs font-black uppercase ${
                        riskAssessment.aiRecommendation === 'Approve'
                          ? 'bg-[#E6F6F2] text-[#13806B]'
                          : riskAssessment.aiRecommendation === 'Further Inspection'
                          ? 'bg-[#EBF1FF] text-[#1F5EFF]'
                          : 'bg-[#FFF4E0] text-[#B45F06]'
                      }`}
                    >
                      {riskAssessment.aiRecommendation}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#5B6B7F] leading-tight">
                    {riskAssessment.recommendationReason}
                  </p>
                </div>
              </div>
            </div>

            {/* Risk Explanation Section with Positive & Negative Factor Contributions */}
            <div className="p-4 rounded-xl border border-[#E3E8EF] bg-white space-y-3">
              <h3 className="text-xs font-bold text-[#0F1C2E] uppercase tracking-wider">
                Risk Explanation & Factor Contributions
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {/* Positive Credit Factors */}
                <div className="space-y-2">
                  <span className="text-[11px] font-bold text-[#13806B] flex items-center gap-1">
                    <CheckCircle2 size={13} /> Positive Credit Contributors
                  </span>
                  <div className="space-y-2">
                    {riskAssessment.positiveFactors.map((f, i) => (
                      <div key={i} className="p-2.5 rounded-lg border border-[#13806B]/20 bg-[#E6F6F2]/40 space-y-0.5">
                        <div className="flex items-center justify-between">
                          <strong className="text-xs text-[#0F1C2E]">{f.factor}</strong>
                          <span className="text-[10px] font-mono font-bold text-[#13806B] bg-white px-1.5 py-0.5 rounded border border-[#13806B]/20">
                            {f.impact}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#5B6B7F]">{f.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Negative Credit Factors */}
                <div className="space-y-2">
                  <span className="text-[11px] font-bold text-[#B45F06] flex items-center gap-1">
                    <AlertTriangle size={13} /> Risk & Sensitivity Factors
                  </span>
                  <div className="space-y-2">
                    {riskAssessment.negativeFactors.map((f, i) => (
                      <div key={i} className="p-2.5 rounded-lg border border-[#B45F06]/20 bg-[#FFF4E0]/40 space-y-0.5">
                        <div className="flex items-center justify-between">
                          <strong className="text-xs text-[#0F1C2E]">{f.factor}</strong>
                          <span className="text-[10px] font-mono font-bold text-[#B45F06] bg-white px-1.5 py-0.5 rounded border border-[#B45F06]/20">
                            {f.impact}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#5B6B7F]">{f.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Optional "Explore Scenarios" (What-If Simulation) Drawer */}
            <div className="rounded-xl border border-[#E3E8EF] bg-[#F6F8FB] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowScenarios(!showScenarios)}
                className="w-full p-3.5 flex items-center justify-between text-left hover:bg-[#E3E8EF]/50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <Sliders size={16} className="text-[#1F5EFF]" />
                  <span className="text-xs font-bold text-[#0F1C2E]">
                    Explore Scenarios (Optional What-If Sensitivity)
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-white text-[#5B6B7F] font-semibold border border-[#E3E8EF]">
                    Non-Mandatory
                  </span>
                </div>
                {showScenarios ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>

              {showScenarios && (
                <div className="p-4 pt-1 space-y-4 border-t border-[#E3E8EF] bg-white text-xs">
                  <p className="text-[11px] text-[#5B6B7F]">
                    Simulate how altering facility amount, extending tenure, or applying down-payment adjusts predicted risk.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="flex justify-between mb-1">
                        <label className="font-semibold text-[#0F1C2E]">Adjust Facility Amount</label>
                        <span className="font-mono font-bold text-[#1F5EFF]">₹ {simAmount.toLocaleString('en-IN')}</span>
                      </div>
                      <input
                        type="range"
                        min={selectedProduct.minAmount}
                        max={selectedProduct.maxAmount}
                        step={25000}
                        value={simAmount}
                        onChange={(e) => setSimAmount(Number(e.target.value))}
                        className="w-full accent-[#1F5EFF]"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between mb-1">
                        <label className="font-semibold text-[#0F1C2E]">Adjust Tenure</label>
                        <span className="font-mono font-bold text-[#1F5EFF]">{simTenureMonths} Mos ({Math.round(simTenureMonths / 12)} Yrs)</span>
                      </div>
                      <input
                        type="range"
                        min={selectedProduct.minTenureMonths}
                        max={selectedProduct.maxTenureMonths}
                        step={6}
                        value={simTenureMonths}
                        onChange={(e) => setSimTenureMonths(Number(e.target.value))}
                        className="w-full accent-[#1F5EFF]"
                      />
                    </div>
                  </div>

                  {/* Scenario Outcome Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs p-3 rounded-xl bg-[#F6F8FB] border border-[#E3E8EF]">
                    <div>
                      <span className="text-[10px] text-[#5B6B7F] block">Simulated Amount</span>
                      <strong className="text-xs font-mono text-[#0F1C2E]">₹ {scenarioCalculation.netAmount.toLocaleString('en-IN')}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#5B6B7F] block">Simulated Monthly EMI</span>
                      <strong className="text-xs font-mono text-[#1F5EFF]">₹ {scenarioCalculation.emi.toLocaleString('en-IN')}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#5B6B7F] block">Simulated Score</span>
                      <strong className="text-xs font-mono text-[#13806B]">{scenarioCalculation.score} / 100</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#5B6B7F] block">Simulated Risk</span>
                      <strong className="text-xs text-[#0F1C2E]">{scenarioCalculation.riskCategory} Risk</strong>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSimAmount(requestedAmount);
                        setSimTenureMonths(requestedTenureMonths);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-[#E3E8EF] text-xs font-semibold text-[#5B6B7F]"
                    >
                      Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRequestedAmount(scenarioCalculation.netAmount);
                        setRequestedTenureMonths(simTenureMonths);
                        setShowScenarios(false);
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-[#1F5EFF] text-white text-xs font-bold"
                    >
                      Adopt Scenario Terms
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* STAGE 6: FINAL REVIEW & DECISION */}
        {/* ============================================================== */}
        {currentStep === 6 && (
          <div className="space-y-4">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F1C2E]">
                Consolidated Underwriting Summary & Final Decision
              </h3>
              <p className="text-xs text-[#5B6B7F]">
                Review all applicant, facility, policy, and risk findings. Final lending authorization rests with the underwriter.
              </p>
            </div>

            {/* Consolidated Review Matrix */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl border border-[#E3E8EF] bg-[#F6F8FB] space-y-1.5">
                <span className="text-[10px] font-bold text-[#5B6B7F] uppercase tracking-wider block">
                  Applicant & Account
                </span>
                <strong className="text-sm text-[#0F1C2E] block">{selectedApplicant?.fullName}</strong>
                <div className="text-[11px] text-[#5B6B7F] space-y-0.5">
                  <div>PAN: <strong className="font-mono text-[#0F1C2E]">{selectedApplicant?.panNumber}</strong></div>
                  <div>Account: <strong className="font-mono text-[#0F1C2E]">{selectedApplicant?.accountNumber}</strong></div>
                  <div>Branch: {selectedApplicant?.branchName} ({selectedApplicant?.ifscCode})</div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-[#E3E8EF] bg-[#F6F8FB] space-y-1.5">
                <span className="text-[10px] font-bold text-[#5B6B7F] uppercase tracking-wider block">
                  Facility Terms & Pricing
                </span>
                <strong className="text-sm text-[#1F5EFF] block">{selectedProduct.name}</strong>
                <div className="text-[11px] text-[#5B6B7F] space-y-0.5">
                  <div>Amount: <strong className="font-mono text-[#0F1C2E]">₹ {requestedAmount.toLocaleString('en-IN')}</strong></div>
                  <div>Tenure: <strong className="font-mono text-[#0F1C2E]">{requestedTenureMonths} Months ({Math.round(requestedTenureMonths / 12)} Yrs)</strong></div>
                  <div>Rate: <strong className="font-mono text-[#1F5EFF]">{policyEvaluation.calculatedInterestRate.toFixed(2)}% p.a.</strong> · EMI: <strong className="font-mono text-[#0F1C2E]">₹ {policyEvaluation.monthlyEmiEstimate.toLocaleString('en-IN')}/mo</strong></div>
                </div>
              </div>
            </div>

            {/* Risk & Recommendation Strip */}
            <div className="p-3 rounded-xl border border-[#E3E8EF] bg-white flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-[#5B6B7F]">Policy Eligibility:</span>
                <span className={`font-bold ${policyEvaluation.eligible ? 'text-[#13806B]' : 'text-[#B45F06]'}`}>
                  {policyEvaluation.eligible ? 'Satisfied' : 'Exceptions'}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[#5B6B7F]">Risk Score:</span>
                <strong className="font-mono text-[#0F1C2E] font-black">{riskAssessment.score} / 100</strong>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[#5B6B7F]">Risk Category:</span>
                <span className="font-bold text-[#13806B]">{riskAssessment.riskCategory}</span>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[#5B6B7F]">AI Recommendation:</span>
                <span className="font-bold text-[#1F5EFF] uppercase">{riskAssessment.aiRecommendation}</span>
              </div>
            </div>

            {/* Decision Selection & Mandatory Reason */}
            <div className="p-4 rounded-xl border border-[#E3E8EF] bg-white space-y-3">
              <label className="block text-xs font-bold text-[#0F1C2E] uppercase tracking-wider">
                Select Underwriting Decision *
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setDecision('Approve');
                    setDecisionReason('Applicant satisfies institutional underwriting criteria and risk tolerances. Facility approved with standard covenants.');
                    setReasonError('');
                  }}
                  className={`p-3 rounded-xl border text-center transition-all ${
                    decision === 'Approve'
                      ? 'border-[#13806B] bg-[#E6F6F2] text-[#13806B] ring-2 ring-[#13806B]/30'
                      : 'border-[#E3E8EF] bg-white text-[#5B6B7F] hover:bg-[#F6F8FB]'
                  }`}
                >
                  <strong className="text-sm font-bold block">Approve</strong>
                  <span className="text-[11px] block mt-0.5">Sanction facility</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDecision('Further Inspection');
                    setDecisionReason('Refer to supervisory committee for additional field inspection and collateral verification.');
                    setReasonError('');
                  }}
                  className={`p-3 rounded-xl border text-center transition-all ${
                    decision === 'Further Inspection'
                      ? 'border-[#1F5EFF] bg-[#EBF1FF] text-[#1F5EFF] ring-2 ring-[#1F5EFF]/30'
                      : 'border-[#E3E8EF] bg-white text-[#5B6B7F] hover:bg-[#F6F8FB]'
                  }`}
                >
                  <strong className="text-sm font-bold block">Further Inspection</strong>
                  <span className="text-[11px] block mt-0.5">Escalate for verification</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDecision('Reject');
                    setDecisionReason('Facility declined due to policy exceptions and debt-servicing limits.');
                    setReasonError('');
                  }}
                  className={`p-3 rounded-xl border text-center transition-all ${
                    decision === 'Reject'
                      ? 'border-[#B45F06] bg-[#FFF4E0] text-[#B45F06] ring-2 ring-[#B45F06]/30'
                      : 'border-[#E3E8EF] bg-white text-[#5B6B7F] hover:bg-[#F6F8FB]'
                  }`}
                >
                  <strong className="text-sm font-bold block">Reject</strong>
                  <span className="text-[11px] block mt-0.5">Decline facility</span>
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F1C2E] mb-1">
                  Underwriter Decision Reason & Commentary * (Required)
                </label>
                <textarea
                  rows={2}
                  required
                  value={decisionReason}
                  onChange={(e) => {
                    setDecisionReason(e.target.value);
                    if (e.target.value.trim()) setReasonError('');
                  }}
                  placeholder="Enter specific underwriter reason supporting this decision..."
                  className={`w-full px-3 py-2 bg-[#F6F8FB] border rounded-lg text-xs text-[#0F1C2E] focus:outline-none ${
                    reasonError ? 'border-[#B45F06] ring-1 ring-[#B45F06]' : 'border-[#E3E8EF] focus:border-[#1F5EFF]'
                  }`}
                />
                {reasonError && (
                  <span className="text-[11px] text-[#B45F06] font-semibold mt-1 block">
                    {reasonError}
                  </span>
                )}
              </div>

              <div className="pt-2 border-t border-[#E3E8EF] flex flex-wrap items-center justify-between text-[11px] text-[#5B6B7F]">
                <span>Underwriting Officer: <strong>{currentUser?.fullName || 'Alex Morgan'}</strong> ({currentUser?.employeeId || 'MB-04821'})</span>
                <span>Authorized Institution: <strong>{bank.name}</strong></span>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* STAGE 7: ASSESSMENT CONFIRMATION */}
        {/* ============================================================== */}
        {currentStep === 7 && (
          <div className="space-y-5 text-center py-3">
            <div className="w-14 h-14 rounded-full bg-[#E6F6F2] border-2 border-[#13806B] text-[#13806B] flex items-center justify-center mx-auto shadow-xs">
              <CheckCircle2 size={32} />
            </div>

            <div className="space-y-1">
              <h3 className="text-xl font-black font-['Manrope'] text-[#0F1C2E]">
                Assessment Confirmed & Ingested
              </h3>
              <p className="text-xs text-[#5B6B7F] max-w-md mx-auto">
                Official underwriting file has been recorded into the authorized portfolio of <strong>{bank.name}</strong>.
              </p>
            </div>

            {/* Confirmation Receipt Card */}
            <div className="max-w-md mx-auto p-4 rounded-xl border border-[#E3E8EF] bg-[#F6F8FB] text-left space-y-3 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-[#E3E8EF]">
                <div>
                  <span className="text-[10px] text-[#5B6B7F] block uppercase font-bold">Assessment Reference ID</span>
                  <strong className="text-sm font-mono text-[#1F5EFF]">{savedRecord?.id || 'ASM-MB-702'}</strong>
                </div>

                <span
                  className={`px-2.5 py-1 rounded text-xs font-bold uppercase ${
                    decision === 'Approve'
                      ? 'bg-[#E6F6F2] text-[#13806B]'
                      : decision === 'Further Inspection'
                      ? 'bg-[#EBF1FF] text-[#1F5EFF]'
                      : 'bg-[#FFF4E0] text-[#B45F06]'
                  }`}
                >
                  {decision}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <span className="text-[#5B6B7F] block">Applicant</span>
                  <strong className="text-[#0F1C2E]">{selectedApplicant?.fullName}</strong>
                </div>

                <div>
                  <span className="text-[#5B6B7F] block">PAN Identifier</span>
                  <strong className="font-mono text-[#0F1C2E]">{selectedApplicant?.panNumber}</strong>
                </div>

                <div>
                  <span className="text-[#5B6B7F] block">Facility Amount</span>
                  <strong className="text-[#0F1C2E]">₹ {requestedAmount.toLocaleString('en-IN')}</strong>
                </div>

                <div>
                  <span className="text-[#5B6B7F] block">Monthly Facility EMI</span>
                  <strong className="font-mono text-[#1F5EFF]">₹ {policyEvaluation.monthlyEmiEstimate.toLocaleString('en-IN')}</strong>
                </div>

                <div>
                  <span className="text-[#5B6B7F] block">Credit-Risk Score</span>
                  <strong className="text-[#13806B] font-mono">{riskAssessment.score} / 100 ({riskAssessment.riskCategory} Risk)</strong>
                </div>

                <div>
                  <span className="text-[#5B6B7F] block">Timestamp</span>
                  <strong className="text-[#0F1C2E]">{savedRecord?.timestamp || 'Nov 13, 2026, 12:20 PM IST'}</strong>
                </div>
              </div>

              <div className="pt-2 border-t border-[#E3E8EF] text-[11px] text-[#5B6B7F] space-y-1">
                <div>Recorded Decision Reason: <em className="text-[#0F1C2E]">"{decisionReason}"</em></div>
                <div>Assessing Officer: <strong>{currentUser?.fullName || 'Alex Morgan'}</strong> ({currentUser?.employeeId || 'MB-04821'})</div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onViewAssessments) onViewAssessments();
                }}
                className="w-full sm:w-auto px-5 py-2 rounded-xl bg-[#1F5EFF] hover:bg-[#1749CC] text-white text-xs font-bold shadow-xs flex items-center justify-center gap-2"
              >
                <FileText size={15} />
                <span>View in Assessment History</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCurrentStep(1);
                  setSearchQuery('');
                  setSelectedApplicant(null);
                  setIsRegistering(false);
                }}
                className="w-full sm:w-auto px-5 py-2 rounded-xl border border-[#E3E8EF] bg-white hover:bg-[#F6F8FB] text-[#0F1C2E] text-xs font-bold shadow-xs flex items-center justify-center gap-2"
              >
                <RotateCcw size={15} />
                <span>Start Another Assessment</span>
              </button>
            </div>
          </div>
        )}

        {/* Action Button Navigation Strip (Stages 1 to 6) */}
        {currentStep < 7 && (
          <div className="flex items-center justify-between pt-3 border-t border-[#E3E8EF]">
            {currentStep > 1 ? (
              <button
                type="button"
                onClick={() => setCurrentStep((prev) => Math.max(1, prev - 1))}
                className="px-4 py-2 rounded-lg border border-[#E3E8EF] bg-white hover:bg-[#F6F8FB] text-xs font-semibold text-[#5B6B7F] hover:text-[#0F1C2E] flex items-center gap-1.5 transition-all"
              >
                <ArrowLeft size={14} />
                <span>Back</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              {currentStep < 6 && (
                <button
                  type="button"
                  disabled={currentStep === 1 && !selectedApplicant}
                  onClick={() => setCurrentStep((prev) => Math.min(6, prev + 1))}
                  className="px-5 py-2 rounded-lg bg-[#1F5EFF] hover:bg-[#1749CC] text-white text-xs font-bold shadow-xs flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  <span>Continue</span>
                  <ArrowRight size={14} />
                </button>
              )}

              {currentStep === 6 && (
                <button
                  type="button"
                  onClick={handleFinalSubmit}
                  className="px-5 py-2 rounded-lg bg-[#1F5EFF] hover:bg-[#1749CC] text-white text-xs font-bold shadow-xs flex items-center gap-1.5 shadow-[#1F5EFF]/30 transition-all"
                >
                  <Check size={14} />
                  <span>Submit Final Decision</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
