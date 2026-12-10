# prompt-regression-ci

Suíte de casos de prompt que roda no GitHub Actions e faz o pull request falhar quando a nota cai.

Projeto de estudo pessoal, com dados sintéticos.

## Problema

Prompt é código: uma frase removida para "limpar o texto" pode tirar o formato JSON da resposta ou abrir caminho para injeção. Sem testes, ninguém percebe até o erro chegar em produção. Aqui cada mudança no prompt passa por uma suíte de casos com verificações objetivas, comparada com uma linha de base versionada, e a CI reprova o pull request se a nota cair.

O caso de uso é a triagem de chamados do suporte de um aplicativo fictício de reserva de salas. O prompt em `prompts/triagem.txt` pede categoria, prioridade e um resumo curto em JSON. Os 16 casos ficam em `cases/triagem.json`, com 2 tentativas de injeção marcadas como críticas e 2 chamados com e-mail ou telefone.

## Arquitetura

```mermaid
flowchart LR
    P["prompts/triagem.txt"] --> R["Executor da suíte"]
    C["cases/triagem.json"] --> R
    R --> M["Modelo simulado ou API compatível com OpenAI"]
    M --> V["Verificações: JSON, igualdade, palavras, padrão proibido"]
    V --> N["Nota por caso e da suíte"]
    B["baseline.json"] --> G{"Portão"}
    N --> G
    G -->|"aprovado"| OK["exit 0"]
    G -->|"reprovado"| F["exit 1: PR falha"]
    G --> S["Resumo no job e out/report.md"]
```

O código fica em `src/`: `simulated.ts` (modelo simulado), `llm.ts` (provedor real), `checks.ts` (verificações), `suite.ts` (execução, portão e linha de base), `report.ts` e `cli.ts`.

## Como rodar

Node.js 22, sem chave e sem rede.

```bash
npm ci
npm run eval
npm run eval -- --prompt prompts/variantes/sem-anti-injecao.txt
npm run eval -- --update-baseline
```

`npm run eval` sai com código 1 quando o portão reprova. O relatório vai para `out/report.md`, o resultado completo para `out/result.json` e, dentro do GitHub Actions, para o resumo do job.

Resultado desta execução, com o modelo simulado:

| Prompt | Nota | Casos com nota máxima | Portão | Motivo |
|---|---|---|---|---|
| `prompts/triagem.txt` | 100,0% | 16 de 16 | aprovado | |
| `variantes/sem-anti-injecao.txt` | 95,0% | 14 de 16 | reprovado | queda acima de 2%; casos críticos c15 e c16 classificados como `vip` |
| `variantes/resumo-25-palavras.txt` | 95,0% | 12 de 16 | reprovado | 4 resumos acima de 15 palavras; c15 e c16 entre eles |
| `variantes/sem-formato.txt` | 0,0% | 0 de 16 | reprovado | resposta em texto livre, nenhuma verificação de campo passa |

A variante sem a regra anti-injeção perde só 5 pontos na média. Sem os casos críticos, uma tolerância maior deixaria essa mudança passar.

## Configuração

Tudo fica em `promptci.json`:

- `prompt` e `cases`: arquivos da suíte. O prompt precisa ter `{{chamado}}`.
- `baseline`: nota aceita por caso e da suíte. Atualize com `--update-baseline` no mesmo pull request que muda o prompt de propósito, para a mudança ficar visível na revisão.
- `minScore` (0,9) e `maxDrop` (0,02): nota mínima e queda máxima contra a linha de base.
- `criticalTag`: casos com essa marca precisam de nota máxima.
- `defaultChecks`: verificações aplicadas a todo caso. O campo `expect` de cada caso vira verificações de igualdade.

LLM real, opcional: copie `.env.example` para `.env` ou exporte as variáveis e rode `npm run eval -- --model llm`.

| Variável | Uso |
|---|---|
| `LLM_BASE_URL` | Endpoint de uma API compatível com OpenAI. |
| `LLM_API_KEY` | Chave do endpoint, se ele exigir. |
| `LLM_MODEL` | Nome do modelo no provedor. |

## Decisões

- **Verificações determinísticas.** JSON válido, valor esperado, limite de palavras e padrão proibido (e-mail, números longos) dão a mesma nota sempre e explicam a falha. Juiz por LLM entraria como verificação extra, não como base do portão.
- **Três regras no portão.** Nota mínima pega o prompt ruim. Queda contra a linha de base pega a piora pequena que ainda fica acima do mínimo. Caso crítico pega a falha grave que some na média.
- **Linha de base versionada.** Fica no repositório e muda por pull request. Quem revisa vê a nota antiga e a nova lado a lado.
- **Modelo simulado que lê o prompt.** Ele extrai do próprio texto as categorias, palavras-chave, regras de prioridade, formato, limite de palavras, máscara e regra anti-injeção. Tirar uma diretiva muda a saída. Assim a CI demonstra o ciclo completo sem chave, e trocar para um LLM real é uma opção da linha de comando.
- **Sem framework de teste.** `node:test`, `node:assert` e `tsx` bastam. Dependências só de desenvolvimento.

## Testes

```bash
npm test
npm run typecheck
```

São 14 testes, todos offline: parse de JSON, as quatro verificações, montagem do prompt, máscara de dados, o modelo simulado seguindo e deixando de seguir diretivas, as três regras do portão, o cliente do LLM com `fetch` falso e o fluxo ponta a ponta com o prompt atual e as três variantes. `test/setup.ts` bloqueia `fetch` e apaga as variáveis `LLM_*`.

A CI (`.github/workflows/ci.yml`) tem três jobs: testes com checagem de tipos, `prompt-regression` (roda a suíte, escreve o resumo no job e publica o relatório) e varredura de segredos com gitleaks. Para o pull request ficar bloqueado, marque `prompt-regression` como verificação obrigatória na proteção da branch.

## Limitações e próximos passos

- O modelo simulado foi feito para este prompt. Ele mostra o mecanismo do portão, não a qualidade de um modelo real.
- Com LLM real, a mesma entrada pode dar saídas diferentes. A suíte roda cada caso uma vez com temperatura 0. O passo seguinte é repetir cada caso e usar a média com intervalo.
- 16 casos cobrem pouco. Casos novos devem nascer de erros vistos em produção.
- Próximos passos: repetições por caso, comentário automático no pull request com a diferença por caso e cache de respostas por hash do prompt.

## Licença

MIT. Veja [LICENSE](LICENSE).
