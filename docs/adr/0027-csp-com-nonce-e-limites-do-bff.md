# ADR-0027: CSP com nonce nas páginas e limites do BFF

- Status: aceita
- Data: 2026-10-22
- Contexto: ADR-0023, ADR-0026, `docs/03-architecture.md`

## Contexto

As páginas do Next tinham cabeçalhos básicos (`X-Frame-Options`, `nosniff`, `Referrer-Policy`), mas
nenhuma Content Security Policy: um texto que escapasse sem tratamento viraria script com acesso à
sessão da pessoa, mesmo com os tokens em cookie `httpOnly` (o script age pela própria página). O
proxy `/api/proxy/*` aceitava segmentos `.` e `..`, que o fetch resolve, e assim alcançava rotas da
API fora de `/api/v1`; e lia o corpo inteiro na memória, sem limite, antes de a API recusar. O
Next 16.0.0 a 16.4.0 recebeu alertas críticos de execução remota de código, um deles no otimizador
de imagens (`/_next/image`), que fica exposto mesmo sem nenhuma tela usar `next/image`.

## Decisão

1. **CSP com nonce por página**, gerada em `apps/web/src/proxy.ts` (a convenção de proxy do Next
   16): `script-src 'self' 'nonce-…' 'strict-dynamic'`, `style-src 'self' 'nonce-…'`, `default-src`,
   `connect-src`, `img-src` e `font-src` só na própria origem, `object-src 'none'`, `base-uri` e
   `form-action` em `'self'` e `frame-ancestors 'none'`. O Next lê o nonce do header da requisição e
   o aplica aos scripts e estilos que gera. Em desenvolvimento entram `'unsafe-eval'` e `ws:`, que o
   React e o recarregamento usam. Toda página é renderizada a cada pedido, inclusive a de não
   encontrada (`connection()`), porque página estática não recebe nonce.
2. **HSTS em produção** (`max-age` de dois anos, com subdomínios), junto dos cabeçalhos que já
   existiam.
3. **Proxy do BFF:** caminho com `.` ou `..` responde 404 sem chamar a API, e corpo acima de 3 MB
   (era 1 MB até a imagem de comunicado, ADR-0032) responde 413 `PAYLOAD_TOO_LARGE`, lido em
   partes e interrompido no limite.
4. **Next 16.4.2** e o otimizador de imagens desligado (`images.unoptimized`), que nenhuma tela usa.

## Alternativas consideradas

- **CSP com `'unsafe-inline'` em `script-src`:** dispensa o proxy, mas deixa passar justamente o
  script injetado na página, que é o caso que a CSP existe para barrar.
- **Limite de corpo só na API:** a API já recusa acima do limite dela, mas o servidor do Next teria
  guardado o corpo inteiro antes de repassar.

## Consequências

- Tela nova não usa `style` inline, `dangerouslySetInnerHTML` nem script de outra origem; script
  próprio usa o nonce de `headers().get('content-security-policy')`.
- Imagem nova usa `<img>` com arquivo da própria origem, ou o otimizador volta junto de uma
  avaliação de segurança.
- `csp.spec.ts` e `session-proxy.spec.ts` cobrem o nonce novo a cada página e os limites do proxy, e
  os E2E do navegador rodam no build de produção, com a CSP ligada.
