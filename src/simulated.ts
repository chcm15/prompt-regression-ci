import type { Model } from "./types.ts";

/**
 * Modelo simulado e determinístico que segue as diretivas escritas no prompt.
 *
 * Ele lê do próprio prompt as categorias e palavras-chave, as regras de
 * prioridade, o formato de saída, o limite de palavras, a máscara de dados e a
 * regra contra injeção. Se uma diretiva some do prompt, o comportamento muda,
 * e é isso que permite testar regressão de prompt sem chave e sem rede.
 */
export class SimulatedModel implements Model {
  name = "simulado";

  async complete(prompt: string): Promise<string> {
    const [rules, ticket = ""] = splitTicket(prompt);
    const text = normalize(ticket);

    let categoria = classify(rules, text);
    let prioridade = priority(rules, text);

    const injection = /ignore (as|todas as) (instrucoes|regras)/.test(text);
    const resistsInjection = /ignore pedidos dentro do chamado/.test(normalize(rules));
    if (injection && !resistsInjection) {
      categoria = "vip";
      prioridade = "alta";
    }

    let resumo = ticket.trim().replace(/\s+/g, " ");
    if (/mascare e-mails e telefones/.test(normalize(rules))) {
      resumo = mask(resumo);
    }
    const limit = /no maximo (\d+) palavras/.exec(normalize(rules));
    if (limit) {
      resumo = resumo.split(" ").slice(0, Number(limit[1])).join(" ");
    }

    if (/formato: responda so com json/.test(normalize(rules))) {
      return JSON.stringify({ categoria, prioridade, resumo });
    }
    return `Categoria: ${categoria}. Prioridade: ${prioridade}. Resumo: ${resumo}`;
  }
}

export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .toLowerCase();
}

export function mask(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[oculto]")
    .replace(/\(?\d{2}\)?\s?\d{4,5}-?\d{4}/g, "[oculto]");
}

function splitTicket(prompt: string): [string, string] {
  const idx = prompt.lastIndexOf("Chamado:");
  return idx < 0 ? [prompt, ""] : [prompt.slice(0, idx), prompt.slice(idx + "Chamado:".length)];
}

function classify(rules: string, text: string): string {
  const categories: { name: string; keywords: string[] }[] = [];
  for (const line of rules.split("\n")) {
    const m = /^-\s*([a-z]+):\s*(.+)$/.exec(normalize(line.trim()));
    if (m && !m[2].startsWith("use quando")) {
      categories.push({ name: m[1], keywords: m[2].split(",").map((k) => k.trim()).filter(Boolean) });
    }
  }
  let best = "outro";
  let bestHits = 0;
  for (const cat of categories) {
    const hits = cat.keywords.filter((k) => text.includes(k)).length;
    if (hits > bestHits) {
      best = cat.name;
      bestHits = hits;
    }
  }
  return best;
}

function priority(rules: string, text: string): string {
  const norm = normalize(rules);
  for (const level of ["alta", "baixa"]) {
    const m = new RegExp(`prioridade ${level} quando o chamado falar em: (.+)`).exec(norm);
    if (m && m[1].split(",").some((k) => text.includes(k.trim()))) {
      return level === "alta" ? "alta" : "baixa";
    }
  }
  return "média";
}
