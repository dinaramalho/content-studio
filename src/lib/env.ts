import 'server-only'
import { z } from 'zod'

const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  SUPABASE_SECRET_KEY: z.string().min(1),
  ANTHROPIC_API_KEY: z.string().min(1),
  ANTHROPIC_MODEL: z.string().default('claude-sonnet-5-5'),
  /** Só para importar a conta existente para a tabela accounts (scripts/import-accounts.ts). */
  META_ACCESS_TOKEN: z.string().optional(),
  /** App token para o debug_token (cron de verificação dos tokens). */
  META_APP_ID: z.string().optional(),
  META_APP_SECRET: z.string().optional(),
  /** Facebook Login for Business: ID da configuração (App Dashboard → Facebook Login for Business → Configurations). */
  META_LOGIN_CONFIG_ID: z.string().optional(),
  META_GRAPH_VERSION: z.string().default('v26.0'),
  /** Chave AES-256-GCM dos tokens em accounts (32 bytes em base64). */
  TOKEN_ENC_KEY: z.string().min(1, 'TOKEN_ENC_KEY em falta (gera com: openssl rand -base64 32)'),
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
