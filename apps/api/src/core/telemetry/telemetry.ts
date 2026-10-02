import type { IncomingMessage } from 'node:http';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { ATTR_SERVICE_NAME } from '@opentelemetry/semantic-conventions';
import { SanitizingSpanExporter } from './sanitizing-span-exporter';
import { readTelemetryOptions } from './telemetry-options';

export function startTelemetry(env: NodeJS.ProcessEnv = process.env): NodeSDK | undefined {
  const options = readTelemetryOptions(env);
  if (!options.enabled || !options.endpoint) return undefined;

  const sdk = new NodeSDK({
    resource: resourceFromAttributes({ [ATTR_SERVICE_NAME]: options.serviceName }),
    traceExporter: new SanitizingSpanExporter(
      new OTLPTraceExporter({ url: `${options.endpoint}/v1/traces` }),
    ),
    metricReader: new PeriodicExportingMetricReader({
      exporter: new OTLPMetricExporter({ url: `${options.endpoint}/v1/metrics` }),
      exportIntervalMillis: options.metricsIntervalMs,
    }),
    instrumentations: [
      getNodeAutoInstrumentations({
        '@opentelemetry/instrumentation-fs': { enabled: false },
        // O mixin de logs ja injeta traceId e spanId, e funciona tambem com a telemetria desligada.
        '@opentelemetry/instrumentation-pino': { enabled: false },
        '@opentelemetry/instrumentation-http': {
          ignoreIncomingRequestHook: (request: IncomingMessage) =>
            request.url?.startsWith('/health/') ?? false,
        },
      }),
    ],
  });

  sdk.start();
  return sdk;
}
