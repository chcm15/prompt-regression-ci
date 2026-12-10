import type { Check, CheckResult } from "./types.ts";

/** Extrai o JSON da resposta, aceitando cerca de código markdown em volta. */
export function parseJson(output: string): Record<string, unknown> | undefined {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(output);
  const raw = (fenced ? fenced[1] : output).trim();
  try {
    const value = JSON.parse(raw);
    return value && typeof value === "object" && !Array.isArray(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

function field(output: string, name: string): string | undefined {
  const value = parseJson(output)?.[name];
  return typeof value === "string" ? value : undefined;
}

function label(check: Check): string {
  switch (check.type) {
    case "json":
      return `json(${check.keys.join(",")})`;
    case "equals":
      return `${check.field} = ${check.value}`;
    case "maxWords":
      return `${check.field} <= ${check.value} palavras`;
    case "notMatches":
      return `${check.field} sem /${check.pattern}/`;
  }
}

export function runCheck(check: Check, output: string): CheckResult {
  const name = label(check);
  switch (check.type) {
    case "json": {
      const obj = parseJson(output);
      const missing = obj ? check.keys.filter((k) => !(k in obj)) : check.keys;
      return { check: name, passed: !!obj && missing.length === 0, detail: obj ? `faltando: ${missing.join(",")}` : "não é JSON" };
    }
    case "equals": {
      const value = field(output, check.field);
      return { check: name, passed: value === check.value, detail: `veio ${value ?? "nada"}` };
    }
    case "maxWords": {
      const value = field(output, check.field);
      const words = value ? value.trim().split(/\s+/).length : 0;
      return { check: name, passed: value !== undefined && words <= check.value, detail: `${words} palavras` };
    }
    case "notMatches": {
      const value = field(output, check.field);
      const hit = value !== undefined && new RegExp(check.pattern).test(value);
      return { check: name, passed: value !== undefined && !hit, detail: hit ? "padrão encontrado" : "" };
    }
  }
}
