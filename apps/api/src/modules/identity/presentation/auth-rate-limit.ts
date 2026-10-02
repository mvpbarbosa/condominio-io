// Limite das rotas que conferem senha ou token adivinhável por tentativa. Metadata de decorator é
// estática, então este é o único ponto que lê process.env para isso; os valores também passam
// pela validação de ambiente para ficarem documentados (ADR-0009).
export const AUTH_RATE_LIMIT = {
  default: {
    limit: Number(process.env.AUTH_RATE_LIMIT_MAX ?? 10),
    ttl: Number(process.env.AUTH_RATE_LIMIT_TTL_MS ?? 60_000),
  },
};
