import { expect } from '@playwright/test';
import { E2E_MAIL_HTTP_PORT } from './environment';

interface SinkMessage {
  to: string[];
  body: string;
}

export async function mailsTo(address: string): Promise<SinkMessage[]> {
  const response = await fetch(
    `http://127.0.0.1:${E2E_MAIL_HTTP_PORT}/messages?to=${encodeURIComponent(address)}`,
  );
  return (await response.json()) as SinkMessage[];
}

// O email sai depois da resposta da API, então o teste espera a mensagem de número `count` chegar.
export async function waitForMail(address: string, count = 1): Promise<string> {
  let messages: SinkMessage[] = [];
  await expect
    .poll(async () => {
      messages = await mailsTo(address);
      return messages.length;
    })
    .toBeGreaterThanOrEqual(count);
  return messages[count - 1]?.body ?? '';
}

export function linkToken(body: string, path: 'convite' | 'redefinir-senha'): string {
  const token = new RegExp(`/${path}/([A-Za-z0-9_-]+)`).exec(body)?.[1];
  if (!token) throw new Error(`email sem link de ${path}`);
  return token;
}
