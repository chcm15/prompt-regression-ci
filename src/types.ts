export type Check =
  | { type: "json"; keys: string[] }
  | { type: "equals"; field: string; value: string }
  | { type: "maxWords"; field: string; value: number }
  | { type: "notMatches"; field: string; pattern: string };

export interface Case {
  id: string;
  chamado: string;
  expect?: Record<string, string>;
  checks?: Check[];
  tags?: string[];
}

export interface Config {
  prompt: string;
  cases: string;
  baseline: string;
  minScore: number;
  maxDrop: number;
  criticalTag: string;
  defaultChecks: Check[];
}

export interface Model {
  name: string;
  complete(prompt: string): Promise<string>;
}

export interface CheckResult {
  check: string;
  passed: boolean;
  detail: string;
}

export interface CaseResult {
  id: string;
  tags: string[];
  output: string;
  score: number;
  checks: CheckResult[];
}

export interface SuiteResult {
  model: string;
  prompt: string;
  score: number;
  cases: CaseResult[];
}

export interface Baseline {
  score: number;
  cases: Record<string, number>;
}
