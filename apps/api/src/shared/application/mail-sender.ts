export const MAIL_SENDER = Symbol('MailSender');

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

// Email da plataforma (ADR-0028). Quem envia não conhece o provedor: com SMTP configurado a mensagem
// sai de verdade; sem ele, `enabled` é falso e a mensagem não sai.
export interface MailSender {
  readonly enabled: boolean;
  send(message: MailMessage): Promise<void>;
}
