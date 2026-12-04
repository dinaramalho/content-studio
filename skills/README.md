# Skills

Playbooks de marketing usados de duas formas:

1. **Pela app** (`src/lib/ai/skills.ts`): ao gerar um conteúdo, a app junta ao pedido ao Claude os ficheiros certos
   conforme a intenção — *orgânico* ou *pago*. Os ficheiros vão num bloco de sistema em cache (prompt caching),
   por isso o custo repetido é baixo. Cada conteúdo guarda que skills foram usadas.
2. **Pelo Claude Code**: `.claude/skills` aponta para esta pasta, por isso as mesmas skills ficam disponíveis
   quando trabalhas no projeto com o Claude Code.

| Intenção | Ficheiros usados na geração |
|---|---|
| Orgânico | `social/SKILL.md`, `social/references/carousel-frameworks.md`, `social/references/platform-limits.md`, `copywriting/references/ai-tells.md` |
| Pago | `ad-creative/SKILL.md`, `ad-creative/references/{hook-system,meta-creative-formats,platform-specs}.md`, `ads/references/{meta-andromeda-playbook,ad-copy-templates}.md`, `copywriting/references/ai-tells.md` |

Para mudar o que entra em cada intenção, edita `SKILL_SETS` em `src/lib/ai/skills.ts`.

## Origem e licença

`social`, `copywriting`, `ad-creative` e `ads` vêm de [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills)
(commit `68882ca`, 1 dez 2026), licença MIT — ver `LICENSE-marketingskills`. Pastas `evals` removidas.

Para atualizar: copia de novo as pastas desse repositório e confirma que os ficheiros referidos em `SKILL_SETS` ainda existem
(`npm test` verifica isso).
