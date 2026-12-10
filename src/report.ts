import type { GateResult } from "./suite.ts";
import type { Baseline, SuiteResult } from "./types.ts";

const pct = (x: number) => (x * 100).toFixed(1).replace(".", ",") + "%";

export function markdown(result: SuiteResult, gate: GateResult, baseline?: Baseline): string {
  const lines = [
    `## Regressão de prompt: ${gate.passed ? "aprovado" : "REPROVADO"}`,
    "",
    `Prompt: \`${result.prompt}\`. Modelo: \`${result.model}\`. Casos: ${result.cases.length}.`,
    "",
    "| Medida | Valor |",
    "|---|---|",
    `| Nota | ${pct(result.score)} |`,
    `| Linha de base | ${baseline ? pct(baseline.score) : "sem linha de base"} |`,
    `| Casos com nota máxima | ${result.cases.filter((c) => c.score === 1).length} de ${result.cases.length} |`,
  ];
  if (gate.reasons.length) {
    lines.push("", "Motivos da reprovação:", "", ...gate.reasons.map((r) => `- ${r}`));
  }
  if (gate.regressions.length) {
    lines.push("", "Casos que pioraram:", "", "| Caso | Antes | Depois |", "|---|---|---|");
    for (const r of gate.regressions) lines.push(`| ${r.id} | ${pct(r.before)} | ${pct(r.after)} |`);
  }
  const failed = result.cases.flatMap((c) => c.checks.filter((k) => !k.passed).map((k) => `- ${c.id}: ${k.check} (${k.detail})`));
  if (failed.length) {
    lines.push("", "<details><summary>Verificações que falharam</summary>", "", ...failed, "", "</details>");
  }
  return lines.join("\n") + "\n";
}
