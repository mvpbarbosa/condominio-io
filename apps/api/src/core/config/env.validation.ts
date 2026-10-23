import { plainToInstance, Transform, TransformFnParams } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MinLength,
  Max,
  Min,
  validateSync,
} from 'class-validator';

export enum NodeEnv {
  Development = 'development',
  Test = 'test',
  Production = 'production',
}

export const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

function rawValue({ obj, key }: TransformFnParams): unknown {
  return (obj as Record<string, unknown>)[key];
}

function parseList(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseBoolean(value: unknown): unknown {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}

export const DEVELOPMENT_JWT_ACCESS_SECRET = 'development-jwt-access-secret-change-me';

export const DEVELOPMENT_CPF_HASH_SECRET = 'development-cpf-hash-secret-change-me';

export class EnvironmentVariables {
  @IsEnum(NodeEnv)
  NODE_ENV: NodeEnv = NodeEnv.Development;

  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number = 3000;

  @IsString()
  @IsNotEmpty()
  DATABASE_URL!: string;

  @IsString()
  @IsNotEmpty()
  REDIS_URL!: string;

  @IsIn(LOG_LEVELS)
  LOG_LEVEL: LogLevel = 'info';

  @Transform((params) => parseList(rawValue(params)))
  @IsString({ each: true })
  CORS_ORIGINS: string[] = [];

  // Proxies confiáveis para X-Forwarded-For, na sintaxe do Express (loopback, uniquelocal, 10.0.0.0/8).
  // O BFF do frontend repassa o IP do cliente; sem isso o limite por IP valeria para todos os
  // usuários juntos. Vazio: o IP é o da conexão, e o header é ignorado.
  @Transform((params) => parseList(rawValue(params)))
  @IsString({ each: true })
  TRUST_PROXY: string[] = [];

  // Tipos explícitos: sem eles o metadata emitido é Object e a conversão implícita não ocorre.
  @IsInt()
  @Min(1000)
  RATE_LIMIT_TTL_MS: number = 60_000;

  @IsInt()
  @Min(1)
  RATE_LIMIT_MAX: number = 100;

  @IsInt()
  @Min(1000)
  AUTH_RATE_LIMIT_TTL_MS: number = 60_000;

  @IsInt()
  @Min(1)
  AUTH_RATE_LIMIT_MAX: number = 10;

  @Transform((params) => parseBoolean(rawValue(params)))
  @IsBoolean()
  SWAGGER_ENABLED: boolean = false;

  @Transform((params) => parseBoolean(rawValue(params)))
  @IsBoolean()
  OTEL_ENABLED: boolean = false;

  @IsString()
  @IsNotEmpty()
  OTEL_SERVICE_NAME: string = 'condominio-api';

  @IsOptional()
  @IsUrl({ require_tld: false, require_protocol: true, protocols: ['http', 'https'] })
  OTEL_EXPORTER_OTLP_ENDPOINT?: string;

  @IsInt()
  @Min(1000)
  OTEL_METRICS_INTERVAL_MS: number = 60_000;

  @IsString()
  @MinLength(16)
  CPF_HASH_SECRET: string = DEVELOPMENT_CPF_HASH_SECRET;

  @IsString()
  @MinLength(32)
  JWT_ACCESS_SECRET: string = DEVELOPMENT_JWT_ACCESS_SECRET;

  @IsInt()
  @Min(60)
  @Max(3600)
  ACCESS_TOKEN_TTL_SECONDS: number = 900;

  @IsInt()
  @Min(1)
  @Max(365)
  REFRESH_TOKEN_TTL_DAYS: number = 30;

  @IsInt()
  @Min(1)
  @Max(720)
  INVITATION_TTL_HOURS: number = 72;

  @IsInt()
  @Min(5)
  @Max(10080)
  RESERVATION_PENDING_TTL_MINUTES: number = 1440;

  // Desligar permite separar instâncias que só atendem HTTP das que processam filas.
  @Transform((params) => parseBoolean(rawValue(params)))
  @IsBoolean()
  JOBS_ENABLED: boolean = true;

  @IsInt()
  @Min(1000)
  @Max(3_600_000)
  RESERVATION_MAINTENANCE_INTERVAL_MS: number = 60_000;

  // Endereço do frontend: os links de convite e de recuperação de acesso enviados por email
  // apontam para ele.
  @IsUrl({ require_tld: false, require_protocol: true, protocols: ['http', 'https'] })
  APP_URL: string = 'http://localhost:3001';

  // Sem SMTP_HOST o email fica desligado: o convite segue com o link na tela, e a recuperação de
  // acesso não envia nada (ADR-0028).
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  SMTP_HOST?: string;

  @IsInt()
  @Min(1)
  @Max(65535)
  SMTP_PORT: number = 587;

  @Transform((params) => parseBoolean(rawValue(params)))
  @IsBoolean()
  SMTP_SECURE: boolean = false;

  @IsOptional()
  @IsString()
  SMTP_USER?: string;

  @IsOptional()
  @IsString()
  SMTP_PASSWORD?: string;

  @IsString()
  @IsNotEmpty()
  MAIL_FROM: string = 'Condomín.io <nao-responda@condominio.io>';

  @IsInt()
  @Min(5)
  @Max(1440)
  PASSWORD_RESET_TTL_MINUTES: number = 60;
}

export function validateEnv(raw: Record<string, unknown>): EnvironmentVariables {
  const env = plainToInstance(EnvironmentVariables, raw, {
    enableImplicitConversion: true,
    exposeDefaultValues: true,
  });
  if (raw.SWAGGER_ENABLED === undefined) {
    env.SWAGGER_ENABLED = env.NODE_ENV !== NodeEnv.Production;
  }

  const problems = validateSync(env).flatMap((error) => Object.values(error.constraints ?? {}));
  if (env.NODE_ENV === NodeEnv.Production && env.CORS_ORIGINS.includes('*')) {
    problems.push('CORS_ORIGINS must not contain * in production');
  }
  if (env.OTEL_ENABLED && !env.OTEL_EXPORTER_OTLP_ENDPOINT) {
    problems.push('OTEL_EXPORTER_OTLP_ENDPOINT is required when OTEL_ENABLED is true');
  }
  if (env.NODE_ENV === NodeEnv.Production && env.CPF_HASH_SECRET === DEVELOPMENT_CPF_HASH_SECRET) {
    problems.push('CPF_HASH_SECRET must not use the development value in production');
  }
  if (
    env.NODE_ENV === NodeEnv.Production &&
    env.JWT_ACCESS_SECRET === DEVELOPMENT_JWT_ACCESS_SECRET
  ) {
    problems.push('JWT_ACCESS_SECRET must not use the development value in production');
  }
  if (env.NODE_ENV === NodeEnv.Production && !env.APP_URL.startsWith('https://')) {
    problems.push('APP_URL must use https in production');
  }
  if (Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASSWORD)) {
    problems.push('SMTP_USER and SMTP_PASSWORD go together');
  }
  if (problems.length > 0) {
    throw new Error(`Invalid environment configuration: ${problems.join('; ')}`);
  }
  return env;
}
