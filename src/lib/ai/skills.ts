import { readFile } from 'node:fs/promises'
import path from 'node:path'

/**
 * Skills (playbooks em markdown na pasta /skills) que entram no pedido ao Claude, por intenção.
 * Ver skills/README.md. Os caminhos são relativos a /skills.
 */
export const INTENTS = ['organic', 'paid'] as const
export type Intent = (typeof INTENTS)[number]

export const INTENT_LABEL: Record<Intent, string> = {
  organic: 'Crescer audiência (orgânico)',
  paid: 'Converter (anúncio)',
}

export type SkillRef = { id: string; files: string[] }

export const SKILL_SETS: Record<Intent, SkillRef[]> = {
  organic: [
    {
      id: 'social',
      files: ['social/SKILL.md', 'social/references/carousel-frameworks.md', 'social/references/platform-limits.md'],
    },
    { id: 'copywriting', files: ['copywriting/references/ai-tells.md'] },
  ],
  paid: [
    {
      id: 'ad-creative',
      files: [
        'ad-creative/SKILL.md',
        'ad-creative/references/hook-system.md',
        'ad-creative/references/meta-creative-formats.md',
        'ad-creative/references/platform-specs.md',
      ],
    },
    { id: 'ads', files: ['ads/references/meta-andromeda-playbook.md', 'ads/references/ad-copy-templates.md'] },
    { id: 'copywriting', files: ['copywriting/references/ai-tells.md'] },
  ],
}

export const SKILLS_DIR = path.join(process.cwd(), 'skills')

export function stripFrontmatter(md: string): string {
  return md.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim()
}

const PREAMBLE = `# Playbooks de referência

Os documentos abaixo são playbooks de marketing (em inglês) que deves aplicar como conhecimento especializado.
Foram escritos para um agente com ferramentas e conversa. Aqui não tens ferramentas nem podes fazer perguntas: respondes
de uma vez, no formato pedido. Por isso, ignora tudo o que nesses documentos fale de ler ou escrever ficheiros, correr
comandos, APIs, CLIs, outras skills, perguntar ao utilizador ou entregar relatórios. Usa o resto: princípios, estruturas,
fórmulas de ganchos, limites das plataformas e a lista de "AI tells" a evitar (aplica-a também ao português).
Se um playbook contradisser as regras da marca ou do formato, prevalecem as regras da marca e do formato.`

const cache = new Map<Intent, Promise<{ text: string; skills: string[] }>>()

/** Lê e junta os playbooks de uma intenção num único bloco de texto (em memória depois da 1.ª vez). */
export function loadSkills(intent: Intent, dir = SKILLS_DIR): Promise<{ text: string; skills: string[] }> {
  const key = intent
  const run = async () => {
    const parts: string[] = [PREAMBLE]
    for (const skill of SKILL_SETS[intent]) {
      for (const file of skill.files) {
        const content = stripFrontmatter(await readFile(path.join(dir, file), 'utf8'))
        parts.push(`<playbook skill="${skill.id}" file="${file}">\n${content}\n</playbook>`)
      }
    }
    return { text: parts.join('\n\n'), skills: SKILL_SETS[intent].map((s) => s.id) }
  }
  if (dir !== SKILLS_DIR) return run()
  let p = cache.get(key)
  if (!p) {
    p = run()
    cache.set(key, p)
    p.catch(() => cache.delete(key))
  }
  return p
}
