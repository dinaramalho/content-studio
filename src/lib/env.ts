import 'server-only'
import { z } from 'zod'

const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  SUPABASE_SECRET_KEY: z.string().min(1),
  ANTHROPIC_API_KEY: z.string().min(1),
  ANTHROPIC_MODEL: z.string().default('claude-sonnet-5-5'),
  /** Só para publicar pela API (PUBLISH_MODE=api). Na publicação manual não é preciso. */
  META_ACCESS_TOKEN: z.string().optional(),
  /** manual (por omissão): a pessoa publica e marca como publicado. api: o cron publica pela Meta. */
  PUBLISH_MODE: z.enum(['manual', 'api']).default('manual'),
  META_GRAPH_VERSION: z.string().default('v25.0'),
  META_IG_METRICS: z.string().default('reach,likes,comments,saved,shares,total_interactions'),
  CRON_SECRET: z.string().min(24, 'CRON_SECRET deve ter pelo menos 24 caracteres'),
  ALLOWED_EMAILS: z.string().default(''),
})

export type Env = z.infer<typeof schema>

let cached: Env | undefined

/** Lê e valida as variáveis de ambiente do servidor (falha cedo e com mensagem clara). */
export function env(): Env {
  if (cached) return cached
  const parsed = schema.safeParse(process.env)
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
    throw new Error(`Variáveis de ambiente em falta ou inválidas — ${issues}`)
  }
  cached = parsed.data
  return cached
}

export function allowedEmails(): string[] {
  return env()
    .ALLOWED_EMAILS.split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
}
