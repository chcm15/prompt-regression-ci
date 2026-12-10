import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { OpenAICompatModel } from "./llm.ts";
import { markdown } from "./report.ts";
import { SimulatedModel } from "./simulated.ts";
import { gate, loadConfig, runSuite, toBaseline } from "./suite.ts";
import type { Baseline, Case } from "./types.ts";

export async function main(argv: string[]): Promise<number> {
  const { values } = parseArgs({
    args: argv,
    options: {
      config: { type: "string", default: "promptci.json" },
      prompt: { type: "string" },
      model: { type: "string", default: "simulado" },
      out: { type: "string", default: "out" },
      "update-baseline": { type: "boolean", default: false },
    },
  });
  const { config, base } = loadConfig(values.config!);
  const promptPath = values.prompt ? resolve(values.prompt) : resolve(base, config.prompt);
  const template = readFileSync(promptPath, "utf8");
  const cases = JSON.parse(readFileSync(resolve(base, config.cases), "utf8")) as Case[];
  const model = values.model === "llm" ? OpenAICompatModel.fromEnv() : new SimulatedModel();

  const result = await runSuite(model, template, cases, config.defaultChecks, relative(base, promptPath).replaceAll("\\", "/"));
  const baselinePath = resolve(base, config.baseline);
  const baseline = existsSync(baselinePath) ? (JSON.parse(readFileSync(baselinePath, "utf8")) as Baseline) : undefined;
  const verdict = gate(result, config, values["update-baseline"] ? undefined : baseline);
  const report = markdown(result, verdict, baseline);

  mkdirSync(values.out!, { recursive: true });
  writeFileSync(resolve(values.out!, "report.md"), report);
  writeFileSync(resolve(values.out!, "result.json"), JSON.stringify(result, null, 2));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
  process.stdout.write(report);

  if (values["update-baseline"]) {
    if (!verdict.passed) {
      process.stderr.write("linha de base não atualizada: a suíte não passa nas regras mínimas\n");
      return 1;
    }
    writeFileSync(baselinePath, JSON.stringify(toBaseline(result), null, 2) + "\n");
    process.stdout.write(`linha de base gravada em ${config.baseline}\n`);
  }
  return verdict.passed ? 0 : 1;
}

const isEntry = process.argv[1] && resolve(process.argv[1]).endsWith("cli.ts");
if (isEntry) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err: unknown) => {
      process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
      process.exit(2);
    },
  );
}
