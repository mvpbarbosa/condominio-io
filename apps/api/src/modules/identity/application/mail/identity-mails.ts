import type { MailMessage } from '../../../../shared/application/mail-sender';

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

// Nome vem do cadastro, digitado por outra pessoa: no HTML ele entra escapado.
function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);
}

function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? fullName;
}

function layout(paragraphs: string[], link: { href: string; label: string }): string {
  const body = paragraphs.map((text) => `<p style="margin:0 0 16px">${text}</p>`).join('');
  return (
    '<div style="font-family:Arial,sans-serif;font-size:15px;color:#1f2933;max-width:520px">' +
    `${body}<p style="margin:24px 0"><a href="${link.href}" style="background:#0f766e;color:#ffffff;` +
    `padding:12px 20px;border-radius:8px;text-decoration:none">${link.label}</a></p>` +
    `<p style="margin:0;font-size:13px;color:#52606d">Se o botão não abrir, copie o endereço: ${link.href}</p>` +
    '</div>'
  );
}

export function invitationMail(input: {
  to: string;
  fullName: string;
  link: string;
  ttlHours: number;
}): MailMessage {
  const name = firstName(input.fullName);
  return {
    to: input.to,
    subject: 'Seu convite para o Condomín.io',
    text:
      `Olá, ${name}.\n\nVocê foi convidado(a) para o Condomín.io. Para entrar, defina sua senha ` +
      `neste link, que vale por ${input.ttlHours} horas:\n\n${input.link}\n\nSe você não esperava ` +
      'este convite, ignore este email.',
    html: layout(
      [
        `Olá, ${escapeHtml(name)}.`,
        `Você foi convidado(a) para o Condomín.io. Para entrar, defina sua senha pelo link abaixo, que vale por ${input.ttlHours} horas.`,
        'Se você não esperava este convite, ignore este email.',
      ],
      { href: input.link, label: 'Definir minha senha' },
    ),
  };
}

export function passwordResetMail(input: {
  to: string;
  fullName: string;
  link: string;
  ttlMinutes: number;
}): MailMessage {
  const name = firstName(input.fullName);
  return {
    to: input.to,
    subject: 'Redefinir sua senha do Condomín.io',
    text:
      `Olá, ${name}.\n\nRecebemos um pedido para redefinir a sua senha. Para criar uma senha nova, ` +
      `use este link, que vale por ${input.ttlMinutes} minutos e funciona uma vez:\n\n${input.link}` +
      '\n\nSe não foi você, ignore este email: a sua senha continua a mesma.',
    html: layout(
      [
        `Olá, ${escapeHtml(name)}.`,
        `Recebemos um pedido para redefinir a sua senha. O link abaixo vale por ${input.ttlMinutes} minutos e funciona uma vez.`,
        'Se não foi você, ignore este email: a sua senha continua a mesma.',
      ],
      { href: input.link, label: 'Criar senha nova' },
    ),
  };
}
