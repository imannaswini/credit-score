export interface NavLinkItem {
  label: string;
  href: string;
  isExternal?: boolean;
}

export type StatusTone = 'neutral' | 'forest' | 'success' | 'warning' | 'danger';

export interface FeaturePillar {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  highlights: string[];
  iconName: 'shield' | 'brain' | 'fileCheck' | 'scale' | 'sliders' | 'history';
}

export interface WorkflowStage {
  step: string;
  title: string;
  owner: string;
  description: string;
}

export interface ShapDriverSample {
  feature: string;
  impact: number;
  direction: 'favorable' | 'risk';
  formattedValue: string;
}
