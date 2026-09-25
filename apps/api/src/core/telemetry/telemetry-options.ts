export interface TelemetryOptions {
  enabled: boolean;
  serviceName: string;
  endpoint?: string;
  metricsIntervalMs: number;
}

export const DEFAULT_SERVICE_NAME = 'condominio-api';
export const DEFAULT_METRICS_INTERVAL_MS = 60_000;

// Lido de process.env, e não do ConfigService: o SDK precisa iniciar antes do NestJS para
// instrumentar os módulos. A validação equivalente fica em core/config/env.validation.ts.
export function readTelemetryOptions(env: NodeJS.ProcessEnv): TelemetryOptions {
  const endpoint = env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim().replace(/\/+$/, '');
  const serviceName = env.OTEL_SERVICE_NAME?.trim();
  const interval = Number(env.OTEL_METRICS_INTERVAL_MS);

  return {
    enabled: env.OTEL_ENABLED === 'true' && Boolean(endpoint),
    serviceName: serviceName && serviceName.length > 0 ? serviceName : DEFAULT_SERVICE_NAME,
    endpoint: endpoint && endpoint.length > 0 ? endpoint : undefined,
    metricsIntervalMs:
      Number.isFinite(interval) && interval > 0 ? interval : DEFAULT_METRICS_INTERVAL_MS,
  };
}
