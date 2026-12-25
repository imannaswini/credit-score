import React from 'react';
import { Check } from 'lucide-react';

export interface StepDefinition {
  id: number;
  label: string;
  shortLabel: string;
}

interface StepIndicatorProps {
  steps: StepDefinition[];
  currentStep: number;
}

export const StepIndicator: React.FC<StepIndicatorProps> = ({ steps, currentStep }) => {
  return (
    <nav aria-label="Employee onboarding steps" className="pb-6 border-b border-[#ECEAE2]">
      <ol className="grid grid-cols-5 gap-2">
        {steps.map((step) => {
          const isDone = step.id < currentStep;
          const isCurrent = step.id === currentStep;

          return (
            <li key={step.id} className="flex flex-col items-start gap-2">
              <div className="w-full flex items-center gap-2">
                <span
                  className={`h-6 w-6 rounded-full text-xs font-semibold flex items-center justify-center shrink-0 border transition-colors ${
                    isDone
                      ? 'bg-[#14452F] border-[#14452F] text-white'
                      : isCurrent
                      ? 'bg-[#E7F0EB] border-[#14452F] text-[#14452F]'
                      : 'bg-[#FAF9F5] border-[#E2DFD5] text-[#7E8C85]'
                  }`}
                >
                  {isDone ? <Check className="h-3.5 w-3.5" /> : step.id}
                </span>
                <div
                  className={`h-0.5 flex-1 rounded-full ${
                    isDone ? 'bg-[#14452F]' : 'bg-[#ECEAE2]'
                  }`}
                />
              </div>
              <span
                className={`text-[11px] leading-tight font-medium hidden sm:block ${
                  isCurrent
                    ? 'text-[#111C17] font-semibold'
                    : isDone
                    ? 'text-[#14452F]'
                    : 'text-[#7E8C85]'
                }`}
              >
                {step.label}
              </span>
              <span
                className={`text-[10px] leading-tight font-medium sm:hidden ${
                  isCurrent ? 'text-[#111C17] font-semibold' : 'text-[#7E8C85]'
                }`}
              >
                {step.shortLabel}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
