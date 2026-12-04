import { access } from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { INTENTS, loadSkills, SKILL_SETS, SKILLS_DIR, stripFrontmatter } from '@/lib/ai/skills'

describe('skills', () => {
  it('todos os ficheiros referidos existem', async () => {
    for (const intent of INTENTS) {
      for (const s of SKILL_SETS[intent]) {
        for (const f of s.files) await expect(access(path.join(SKILLS_DIR, f))).resolves.toBeUndefined()
      }
    }
  })

  it('remove o frontmatter YAML', () => {
    expect(stripFrontmatter('---\nname: x\ndescription: y\n---\n# Título\ntexto')).toBe('# Título\ntexto')
    expect(stripFrontmatter('# Sem frontmatter')).toBe('# Sem frontmatter')
  })

  for (const intent of INTENTS) {
    it(`${intent}: junta os playbooks, sem frontmatter, dentro do orçamento`, async () => {
      const { text, skills } = await loadSkills(intent)
      expect(skills.length).toBeGreaterThan(0)
      expect(text).toMatch(/Playbooks de referência/)
      expect(text).not.toMatch(/^name: /m)
      for (const s of SKILL_SETS[intent]) for (const f of s.files) expect(text).toContain(`file="${f}"`)
      // ~4 caracteres por token: mantém cada conjunto abaixo de ~35k tokens.
      expect(text.length).toBeLessThan(140_000)
    })
  }
})
