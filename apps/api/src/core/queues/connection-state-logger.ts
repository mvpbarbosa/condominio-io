import type { Logger } from '@nestjs/common';

interface ReconnectingClient {
  on(event: string, listener: () => void): unknown;
}

// Uma linha quando a conexão cai e uma quando volta, nunca uma por tentativa de reconexão. A volta
// vem do ready do cliente Redis, porque o ready de fila e worker do BullMQ só dispara na criação
// (ADR-0015).
export class ConnectionStateLogger {
  private unavailable = false;

  constructor(
    private readonly logger: Logger,
    private readonly label: string,
  ) {}

  down(error: NodeJS.ErrnoException): void {
    if (this.unavailable) return;
    this.unavailable = true;
    this.logger.warn(`${this.label} unavailable: ${error.code ?? (error.message || error.name)}`);
  }

  watch(client: Promise<ReconnectingClient>): void {
    void client.then(
      (connected) =>
        connected.on('ready', () => {
          if (!this.unavailable) return;
          this.unavailable = false;
          this.logger.log(`${this.label} connection restored`);
        }),
      () => undefined,
    );
  }
}
