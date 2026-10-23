import { describe, expect, it } from 'vitest';
import {
  DEVELOPMENT_CPF_HASH_SECRET,
  DEVELOPMENT_JWT_ACCESS_SECRET,
  NodeEnv,
  validateEnv,
} from './env.validation';

const REQUIRED = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
};

// Configuração mínima que passa em produção. Cada teste sobrescreve só o campo que investiga,
// então exigir um segredo novo em produção não derruba os testes dos outros campos.
const PRODUCTION = {
  ...REQUIRED,
  NODE_ENV: 'production',
  CORS_ORIGINS: 'https://app.condominio.io',
  CPF_HASH_SECRET: 'segredo-de-cpf-de-producao',
  JWT_ACCESS_SECRET: 'segredo-de-jwt-de-producao-bem-longo',
  APP_URL: 'https://app.condominio.io',
};

describe('validateEnv', () => {
  it('aplica os valores padrão', () => {
    const env = validateEnv({ ...REQUIRED });

    expect(env).toMatchObject({
      NODE_ENV: NodeEnv.Development,
      PORT: 3000,
      LOG_LEVEL: 'info',
      CORS_ORIGINS: [],
      RATE_LIMIT_TTL_MS: 60_000,
      RATE_LIMIT_MAX: 100,
      SWAGGER_ENABLED: true,
      OTEL_ENABLED: false,
      OTEL_SERVICE_NAME: 'condominio-api',
      OTEL_METRICS_INTERVAL_MS: 60_000,
      CPF_HASH_SECRET: DEVELOPMENT_CPF_HASH_SECRET,
      JWT_ACCESS_SECRET: DEVELOPMENT_JWT_ACCESS_SECRET,
      ACCESS_TOKEN_TTL_SECONDS: 900,
      REFRESH_TOKEN_TTL_DAYS: 30,
      INVITATION_TTL_HOURS: 72,
      RESERVATION_PENDING_TTL_MINUTES: 1440,
      JOBS_ENABLED: true,
      APP_URL: 'http://localhost:3001',
      SMTP_PORT: 587,
      SMTP_SECURE: false,
      PASSWORD_RESET_TTL_MINUTES: 60,
      RESERVATION_MAINTENANCE_INTERVAL_MS: 60_000,
    });
  });

  it('converte os tipos recebidos como string', () => {
    const env = validateEnv({
      ...REQUIRED,
      PORT: '8080',
      CORS_ORIGINS: 'https://app.condominio.io, https://admin.condominio.io',
      RATE_LIMIT_MAX: '10',
      SWAGGER_ENABLED: 'false',
      ACCESS_TOKEN_TTL_SECONDS: '600',
      REFRESH_TOKEN_TTL_DAYS: '7',
      JOBS_ENABLED: 'false',
      RESERVATION_MAINTENANCE_INTERVAL_MS: '1000',
    });

    expect(env.PORT).toBe(8080);
    expect(env.CORS_ORIGINS).toEqual(['https://app.condominio.io', 'https://admin.condominio.io']);
    expect(env.RATE_LIMIT_MAX).toBe(10);
    expect(env.SWAGGER_ENABLED).toBe(false);
    expect(env.ACCESS_TOKEN_TTL_SECONDS).toBe(600);
    expect(env.REFRESH_TOKEN_TTL_DAYS).toBe(7);
    expect(env.JOBS_ENABLED).toBe(false);
    expect(env.RESERVATION_MAINTENANCE_INTERVAL_MS).toBe(1000);
  });

  it.each(['DATABASE_URL', 'REDIS_URL'])('rejeita configuração sem %s', (key) => {
    const raw: Record<string, unknown> = { ...REQUIRED };
    delete raw[key];

    expect(() => validateEnv(raw)).toThrow(key);
  });

  it('rejeita porta inválida sem expor o valor recebido', () => {
    expect(() => validateEnv({ ...REQUIRED, PORT: 'segredo-123' })).toThrow(
      /^(?!.*segredo-123).*PORT/,
    );
  });

  it('rejeita nível de log desconhecido', () => {
    expect(() => validateEnv({ ...REQUIRED, LOG_LEVEL: 'verbose' })).toThrow('LOG_LEVEL');
  });

  describe('produção', () => {
    it('desabilita o Swagger por padrão', () => {
      expect(validateEnv({ ...PRODUCTION }).SWAGGER_ENABLED).toBe(false);
    });

    it('aceita a configuração mínima válida', () => {
      const env = validateEnv({ ...PRODUCTION });

      expect(env.CPF_HASH_SECRET).toBe('segredo-de-cpf-de-producao');
      expect(env.JWT_ACCESS_SECRET).toBe('segredo-de-jwt-de-producao-bem-longo');
    });

    it('exige APP_URL em https, porque os links dos emails apontam para ele', () => {
      expect(() => validateEnv({ ...PRODUCTION, APP_URL: 'http://app.condominio.io' })).toThrow(
        'APP_URL must use https',
      );
    });

    it('rejeita CORS com *', () => {
      expect(() => validateEnv({ ...PRODUCTION, CORS_ORIGINS: '*' })).toThrow('CORS_ORIGINS');
    });

    it('recusa o segredo de CPF de desenvolvimento', () => {
      expect(() =>
        validateEnv({ ...PRODUCTION, CPF_HASH_SECRET: DEVELOPMENT_CPF_HASH_SECRET }),
      ).toThrow('CPF_HASH_SECRET');
    });

    it('recusa o segredo de JWT de desenvolvimento', () => {
      expect(() =>
        validateEnv({ ...PRODUCTION, JWT_ACCESS_SECRET: DEVELOPMENT_JWT_ACCESS_SECRET }),
      ).toThrow('JWT_ACCESS_SECRET');
    });
  });

  it('permite CORS com * fora de produção', () => {
    expect(validateEnv({ ...REQUIRED, CORS_ORIGINS: '*' }).CORS_ORIGINS).toEqual(['*']);
  });

  it('exige endpoint OTLP quando a telemetria é habilitada', () => {
    expect(() => validateEnv({ ...REQUIRED, OTEL_ENABLED: 'true' })).toThrow(
      'OTEL_EXPORTER_OTLP_ENDPOINT',
    );
  });

  it('aceita telemetria habilitada com endpoint', () => {
    const env = validateEnv({
      ...REQUIRED,
      OTEL_ENABLED: 'true',
      OTEL_EXPORTER_OTLP_ENDPOINT: 'http://localhost:4318',
    });

    expect(env.OTEL_ENABLED).toBe(true);
    expect(env.OTEL_EXPORTER_OTLP_ENDPOINT).toBe('http://localhost:4318');
  });

  it('rejeita endpoint OTLP inválido', () => {
    expect(() =>
      validateEnv({ ...REQUIRED, OTEL_EXPORTER_OTLP_ENDPOINT: 'localhost:4318' }),
    ).toThrow('OTEL_EXPORTER_OTLP_ENDPOINT');
  });

  it('rejeita segredo de CPF curto demais', () => {
    expect(() => validateEnv({ ...REQUIRED, CPF_HASH_SECRET: 'curto' })).toThrow('CPF_HASH_SECRET');
  });

  it('rejeita segredo de JWT curto demais', () => {
    expect(() => validateEnv({ ...REQUIRED, JWT_ACCESS_SECRET: 'curto' })).toThrow(
      'JWT_ACCESS_SECRET',
    );
  });

  it.each([
    ['ACCESS_TOKEN_TTL_SECONDS', '10'],
    ['ACCESS_TOKEN_TTL_SECONDS', '7200'],
    ['REFRESH_TOKEN_TTL_DAYS', '0'],
    ['REFRESH_TOKEN_TTL_DAYS', '400'],
  ])('rejeita %s fora do intervalo (%s)', (key, value) => {
    expect(() => validateEnv({ ...REQUIRED, [key]: value })).toThrow(key);
  });

  it('usuário e senha do SMTP vão juntos', () => {
    expect(() =>
      validateEnv({ ...REQUIRED, SMTP_HOST: 'smtp.exemplo.com', SMTP_USER: 'conta' }),
    ).toThrow('SMTP_USER and SMTP_PASSWORD go together');
    expect(
      validateEnv({
        ...REQUIRED,
        SMTP_HOST: 'smtp.exemplo.com',
        SMTP_PORT: '465',
        SMTP_SECURE: 'true',
        SMTP_USER: 'conta',
        SMTP_PASSWORD: 'senha-senha-smtp',
      }),
    ).toMatchObject({ SMTP_PORT: 465, SMTP_SECURE: true });
  });
});
