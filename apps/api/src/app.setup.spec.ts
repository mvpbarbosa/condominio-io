import type { INestApplication } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { configureApp } from './app.setup';
import type { AppConfigService } from './core/config/app-config';

function setup(trustProxy: string[]) {
  const express = { set: vi.fn() };
  const useBodyParser = vi.fn();
  const app = {
    setGlobalPrefix: vi.fn(),
    use: vi.fn(),
    enableCors: vi.fn(),
    enableShutdownHooks: vi.fn(),
    useBodyParser,
    getHttpAdapter: () => ({ getInstance: () => express }),
  } as unknown as INestApplication;
  const values: Record<string, unknown> = {
    NODE_ENV: 'test',
    CORS_ORIGINS: ['http://localhost:3001'],
    TRUST_PROXY: trustProxy,
  };
  const config = { get: (key: string) => values[key] } as unknown as AppConfigService;
  configureApp(app, config);
  return { express, useBodyParser };
}

function appWith(trustProxy: string[]) {
  return setup(trustProxy).express;
}

describe('configureApp', () => {
  it('confia no X-Forwarded-For só da rede configurada, para o limite por IP valer por usuário', () => {
    expect(appWith(['loopback']).set).toHaveBeenCalledWith('trust proxy', ['loopback']);
  });

  it('sem proxy configurado, o header é ignorado e vale o IP da conexão', () => {
    expect(appWith([]).set).not.toHaveBeenCalled();
  });

  it('só os tipos de imagem têm corpo binário, com limite acima do 1 MB do domínio', () => {
    expect(setup([]).useBodyParser).toHaveBeenCalledWith('raw', {
      type: ['image/jpeg', 'image/png', 'image/webp'],
      limit: '2mb',
    });
  });
});
