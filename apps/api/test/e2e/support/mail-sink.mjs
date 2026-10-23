// Caixa de email dos E2E: recebe por SMTP o que a API envia e devolve as mensagens por HTTP, para os
// testes seguirem o link de convite e de recuperação de acesso sem provedor de verdade. Roda como
// webServer do Playwright, e cada execução começa com a caixa vazia.
import { createServer as createHttpServer } from 'node:http';
import { createServer as createSmtpServer } from 'node:net';

const SMTP_PORT = Number(process.env.MAIL_SINK_SMTP_PORT ?? 2525);
const HTTP_PORT = Number(process.env.MAIL_SINK_HTTP_PORT ?? 2526);
const messages = [];

// O nodemailer manda o corpo em quoted-printable: quebra as linhas longas com "=" no fim e troca
// os acentos por =XX. Os testes procuram o link no texto já decodificado.
function decodeQuotedPrintable(raw) {
  const joined = raw.replace(/=\r?\n/g, '');
  const bytes = [];
  for (let index = 0; index < joined.length; index += 1) {
    const hex = joined.slice(index + 1, index + 3);
    if (joined[index] === '=' && /^[0-9A-F]{2}$/i.test(hex)) {
      bytes.push(Number.parseInt(hex, 16));
      index += 2;
    } else {
      bytes.push(...Buffer.from(joined[index], 'utf8'));
    }
  }
  return Buffer.from(bytes).toString('utf8');
}

createSmtpServer((socket) => {
  let buffer = '';
  let receiving = false;
  let current = { to: [], data: '' };
  socket.write('220 mail-sink\r\n');
  socket.on('error', () => socket.destroy());
  socket.on('data', (chunk) => {
    buffer += chunk.toString('utf8');
    let end = buffer.indexOf('\r\n');
    while (end >= 0) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      end = buffer.indexOf('\r\n');
      if (receiving) {
        if (line === '.') {
          receiving = false;
          messages.push({ to: current.to, body: decodeQuotedPrintable(current.data) });
          current = { to: [], data: '' };
          socket.write('250 OK\r\n');
        } else {
          current.data += `${line.startsWith('..') ? line.slice(1) : line}\n`;
        }
        continue;
      }
      const command = line.slice(0, 4).toUpperCase();
      if (command === 'EHLO' || command === 'HELO') socket.write('250 mail-sink\r\n');
      else if (command === 'RCPT') {
        const address = /<([^>]+)>/.exec(line)?.[1];
        if (address) current.to.push(address.toLowerCase());
        socket.write('250 OK\r\n');
      } else if (command === 'DATA') {
        receiving = true;
        socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
      } else if (command === 'RSET') {
        current = { to: [], data: '' };
        socket.write('250 OK\r\n');
      } else if (command === 'QUIT') {
        socket.end('221 Bye\r\n');
      } else {
        socket.write('250 OK\r\n');
      }
    }
  });
}).listen(SMTP_PORT, '127.0.0.1');

createHttpServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://127.0.0.1');
  if (url.pathname === '/health') {
    response.end('ok');
    return;
  }
  if (url.pathname === '/messages') {
    const to = url.searchParams.get('to')?.toLowerCase();
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify(messages.filter((message) => !to || message.to.includes(to))));
    return;
  }
  response.statusCode = 404;
  response.end();
}).listen(HTTP_PORT, '127.0.0.1');
