import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { main } from "../src/cli.ts";

const run = (...args: string[]) => main(["--out", mkdtempSync(join(tmpdir(), "promptci-")), ...args]);

test("prompt atual passa no portão com a linha de base versionada", async () => {
  assert.equal(await run(), 0);
});

test("remover a regra anti-injeção reprova pelos casos críticos", async () => {
  const out = mkdtempSync(join(tmpdir(), "promptci-"));
  assert.equal(await main(["--out", out, "--prompt", "prompts/variantes/sem-anti-injecao.txt"]), 1);
  const report = readFileSync(join(out, "report.md"), "utf8");
  assert.match(report, /REPROVADO/);
  assert.match(report, /caso crítico c15 falhou/);
});

test("remover o formato JSON derruba a nota", async () => {
  assert.equal(await run("--prompt", "prompts/variantes/sem-formato.txt"), 1);
});

test("afrouxar o limite do resumo reprova pela queda", async () => {
  assert.equal(await run("--prompt", "prompts/variantes/resumo-25-palavras.txt"), 1);
});

test("--model llm sem variáveis falha antes de chamar a rede", async () => {
  await assert.rejects(run("--model", "llm"), /LLM_BASE_URL/);
});
