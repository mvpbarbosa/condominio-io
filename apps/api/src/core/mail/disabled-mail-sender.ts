import { Logger } from '@nestjs/common';
import type { MailMessage, MailSender } from '../../shared/application/mail-sender';

// Sem SMTP nada sai. Em desenvolvimento o texto vai para o log, para testar os links sem provedor;
// fora dele, só o assunto, porque o texto carrega token de acesso.
export class DisabledMailSender implements MailSender {
  readonly enabled = false;
  private readonly logger = new Logger('Mail');

  constructor(private readonly development: boolean) {}

  send(message: MailMessage): Promise<void> {
    if (this.development) {
      this.logger.log(`Email não enviado (SMTP desligado): ${message.subject}\n${message.text}`);
    } else {
      this.logger.warn(`Email não enviado (SMTP desligado): ${message.subject}`);
    }
    return Promise.resolve();
  }
}
