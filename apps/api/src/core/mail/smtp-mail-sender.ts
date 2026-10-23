import { createTransport, type Transporter } from 'nodemailer';
import type { MailMessage, MailSender } from '../../shared/application/mail-sender';

export interface SmtpOptions {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  password?: string;
  from: string;
}

// SMTP é o que todo provedor de email oferece (SES, SendGrid, Mailgun, o do próprio domínio), então
// trocar de provedor é trocar as variáveis, não o código.
export class SmtpMailSender implements MailSender {
  readonly enabled = true;
  private readonly transport: Transporter;

  constructor(private readonly options: SmtpOptions) {
    this.transport = createTransport({
      host: options.host,
      port: options.port,
      secure: options.secure,
      auth: options.user ? { user: options.user, pass: options.password } : undefined,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
  }

  async send(message: MailMessage): Promise<void> {
    await this.transport.sendMail({ from: this.options.from, ...message });
  }
}
