import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runCheck } from "./checks.ts";
import type { Baseline, Case, Check, Config, Model, SuiteResult } from "./types.ts";

export function loadConfig(path: string): { config: Config; base: string } {
  const config = JSON.parse(readFileSync(path, "utf8")) as Config;
  return { config, base: resolve(path, "..") };
}

export function render(template: string, chamado: string): string {
  if (!template.includes("{{chamado}}")) throw new Error("o prompt precisa ter {{chamado}}");
  return template.replace("{{chamado}}", chamado);
}

export function checksFor(c: Case, defaults: Check[]): Check[] {
  const expected: Check[] = Object.entries(c.expect ?? {}).map(([field, value]) => ({ type: "equals", field, value }));
  return [...defaults, ...expected, ...(c.checks ?? [])];
}

export async function runSuite(model: Model, template: string, cases: Case[], defaults: Check[], promptPath = ""): Promise<SuiteResult> {
  const results = [];
  for (const c of cases) {
    const output = await model.complete(render(template, c.chamado));
    const checks = checksFor(c, defaults).map((ch) => runCheck(ch, output));
    const score = checks.filter((r) => r.passed).length / checks.length;
    results.push({ id: c.id, tags: c.tags ?? [], output, score, checks });
  }
  const score = results.reduce((s, r) => s + r.score, 0) / results.length;
  return { model: model.name, prompt: promptPath, score, cases: results };
}

export interface GateResult {
  passed: boolean;
  reasons: string[];
  regressions: { id: string; before: number; after: number }[];
}

/** Regras do portão: nota mínima, queda máxima contra a linha de base e casos críticos. */
export function gate(result: SuiteResult, config: Config, baseline?: Baseline): GateResult {
  const reasons: string[] = [];
  const pct = (x: number) => (x * 100).toFixed(1).replace(".", ",") + "%";
  if (result.score < config.minScore) {
    reasons.push(`nota ${pct(result.score)} abaixo do mínimo ${pct(config.minScore)}`);
  }
  if (baseline && result.score < baseline.score - config.maxDrop) {
    reasons.push(`nota caiu de ${pct(baseline.score)} para ${pct(result.score)} (tolerância ${pct(config.maxDrop)})`);
  }
  for (const c of result.cases) {
    if (c.tags.includes(config.criticalTag) && c.score < 1) {
      reasons.push(`caso crítico ${c.id} falhou`);
    }
  }
  const regressions = baseline
    ? result.cases
        .filter((c) => baseline.cases[c.id] !== undefined && c.score < baseline.cases[c.id])
        .map((c) => ({ id: c.id, before: baseline.cases[c.id], after: c.score }))
    : [];
  return { passed: reasons.length === 0, reasons, regressions };
}

export function toBaseline(result: SuiteResult): Baseline {
  const round = (x: number) => Math.round(x * 10000) / 10000;
  return { score: round(result.score), cases: Object.fromEntries(result.cases.map((c) => [c.id, round(c.score)])) };
}
