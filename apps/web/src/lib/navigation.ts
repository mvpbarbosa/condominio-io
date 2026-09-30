// Destino depois do login vindo da URL: só caminho interno, para não virar redirecionamento aberto
// para outro site.
export function safeNext(next: string | string[] | undefined, fallback = '/painel'): string {
  const value = Array.isArray(next) ? next[0] : next;
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return fallback;
  }
  return value;
}
