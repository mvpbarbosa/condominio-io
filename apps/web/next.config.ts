import type { NextConfig } from 'next';

// Cabeçalhos de segurança básicos; a API tem os dela (helmet), e estes cobrem as páginas.
const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  // Em produção o site só existe em HTTPS; o navegador passa a recusar a versão sem TLS. A CSP vem
  // do proxy.ts, que gera o nonce de cada página.
  ...(process.env.NODE_ENV === 'production'
    ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }]
    : []),
];

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Nenhuma tela usa next/image; desligado, o otimizador (/_next/image) não fica exposto como
  // superfície de ataque, onde já houve SSRF e execução remota de código.
  images: { unoptimized: true },
  headers() {
    return Promise.resolve([{ source: '/:path*', headers: securityHeaders }]);
  },
};

export default config;
