import { describe, expect, it } from 'vitest';
import {
  DEFAULT_METRICS_INTERVAL_MS,
  DEFAULT_SERVICE_NAME,
  readTelemetryOptions,
} from './telemetry-options';

const ENABLED = { OTEL_ENABLED: 'true', OTEL_EXPORTER_OTLP_ENDPOINT: 'http://localhost:4318' };

describe('readTelemetryOptions', () => {
  it('fica desabilitado por padrão', () => {
    expect(readTelemetryOptions({})).toEqual({
      enabled: false,
      serviceName: DEFAULT_SERVICE_NAME,
      endpoint: undefined,
      metricsIntervalMs: DEFAULT_METRICS_INTERVAL_MS,
    });
  });

  it('habilita quando OTEL_ENABLED e endpoint estão presentes', () => {
    expect(readTelemetryOptions(ENABLED)).toMatchObject({
      enabled: true,
      endpoint: 'http://localhost:4318',
    });
  });

  it('não habilita sem endpoint, mesmo com OTEL_ENABLED', () => {
    expect(readTelemetryOptions({ OTEL_ENABLED: 'true' }).enabled).toBe(false);
  });

  it('não habilita quando OTEL_ENABLED não é true', () => {
    expect(readTelemetryOptions({ ...ENABLED, OTEL_ENABLED: 'false' }).enabled).toBe(false);
  });

  it('remove a barra final do endpoint', () => {
    expect(
      readTelemetryOptions({ ...ENABLED, OTEL_EXPORTER_OTLP_ENDPOINT: 'http://collector:4318/' })
        .endpoint,
    ).toBe('http://collector:4318');
  });

  it('usa o nome de serviço informado', () => {
    expect(
      readTelemetryOptions({ ...ENABLED, OTEL_SERVICE_NAME: 'condominio-api-staging' }).serviceName,
    ).toBe('condominio-api-staging');
  });

  it.each(['', '0', 'abc'])('ignora intervalo de métricas inválido (%j)', (value) => {
    expect(
      readTelemetryOptions({ ...ENABLED, OTEL_METRICS_INTERVAL_MS: value }).metricsIntervalMs,
    ).toBe(DEFAULT_METRICS_INTERVAL_MS);
  });

  it('aceita intervalo de métricas válido', () => {
    expect(
      readTelemetryOptions({ ...ENABLED, OTEL_METRICS_INTERVAL_MS: '15000' }).metricsIntervalMs,
    ).toBe(15_000);
  });
});
