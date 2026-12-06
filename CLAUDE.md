@AGENTS.md

# Content Studio — regras obrigatórias

Spec completa da integração Meta: [docs/SPEC-meta.md](docs/SPEC-meta.md). Fases: [docs/ROADMAP.md](docs/ROADMAP.md).

- **Nunca** usar n8n, Blotato ou schedulers de terceiros; tudo via Meta Graph API direta.
- Facebook Login for Business; Standard Access; tokens **só no servidor**, **encriptados** (token de Página / utilizador de sistema; o de utilizador não se renova por cron).
- **Nunca publicar sem aprovação humana explícita.**
- Métricas: usar `views`; nunca `impressions`/`plays`. **Vazio ≠ 0** (sem dados guarda-se como "sem dados").
- Consultar `GET /{ig-user-id}/content_publishing_limit` antes de publicar; não fixar limites no código.
- Antes de promover, ler `boost_eligibility_info`; se não for elegível (ex.: carrossel), anúncio novo na Marketing API com os mesmos criativos.
- Métricas guardadas em `jsonb`.
- Confirmar a documentação atual da Meta (developers.facebook.com) antes de mexer em endpoints.
