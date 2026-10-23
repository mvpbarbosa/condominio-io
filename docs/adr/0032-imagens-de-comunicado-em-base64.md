# ADR-0032: Imagens de comunicado guardadas em base64 no banco

- Status: aceita
- Data: 2026-10-23
- Contexto: ADR-0016, ADR-0018, ADR-0027, `docs/04-api.md` (Comunicados), `docs/02-erd.md`

## Contexto

Comunicado era só texto, e o aviso do dia a dia vem com foto: a obra, o boleto novo, o mapa da
garagem. A decisão de produto é guardar a imagem no próprio banco, em base64, sem serviço de arquivo
à parte. Faltava decidir formato, tamanho, como a imagem chega à API (o corpo JSON tem limite de
100 KB) e como ela aparece na tela com a CSP de nonce (ADR-0027).

## Decisão

1. **Tabela `communication_images`**, uma linha por imagem, com `content_type`, `data` (o arquivo em
   base64), `size_bytes` e `created_at`. Até 5 imagens por comunicado, cada uma de até 1 MB, só
   JPEG, PNG ou WebP. O banco também confere tipo e tamanho por CHECK.
2. **O conteúdo decide, não o nome.** A assinatura do arquivo precisa bater com o tipo declarado:
   SVG, HTML ou qualquer coisa com nome de imagem é recusada com 400 `COMMUNICATION_IMAGE_INVALID`,
   porque SVG e HTML carregam script.
3. **Envio em binário.** `POST /communications/:id/images` recebe o arquivo no corpo, com o
   `Content-Type` da imagem: em JSON, o base64 pesaria um terço a mais no envio e exigiria abrir o
   limite de corpo de todas as rotas. Só os três tipos de imagem têm parser de corpo binário, com
   limite de 2 MB (acima do 1 MB do domínio, para a imagem grande receber o erro com code).
4. **Imagem é parte do que se publica.** Entra e sai só enquanto o comunicado é rascunho; depois,
   409 `COMMUNICATION_ALREADY_PUBLISHED`. Anexar, retirar e publicar pegam a mesma trava de
   transação por comunicado, então o limite de 5 vale com envios simultâneos e nada entra no meio
   de um publicar.
5. **Leitura em data URL.** `GET /communications/:id/images` devolve as imagens com `dataUrl`
   (`data:<tipo>;base64,...`), com a mesma regra de público do detalhe: rascunho só para quem
   administra, publicado só para quem ele alcança. A tela mostra com `<img src>`, que a CSP já
   aceita (`img-src data:`); a listagem de comunicados não traz imagem nenhuma.
6. **A tela reduz antes de enviar.** Foto acima de 1 MB ou de 1600 px no lado maior é redesenhada
   em JPEG no navegador; a API continua sendo quem decide.

## Alternativas consideradas

- **Armazenamento de objetos (S3 e afins) com URL assinada:** escala melhor, mas traz um serviço,
  credenciais e expiração de link para um volume pequeno; a decisão de produto foi o banco.
- **`bytea` em vez de base64:** ocupa um terço a menos, mas a decisão foi guardar em base64, e a
  leitura já sai pronta para a data URL, sem conversão.
- **Imagem dentro do corpo JSON do comunicado:** obrigaria aceitar corpo de vários MB em toda rota
  JSON e reenviar todas as imagens a cada edição do texto.

## Consequências

- Cada comunicado com imagem pesa no banco até uns 7 MB em base64; backup e réplica crescem junto.
  Se o volume crescer, a migração natural é para armazenamento de objetos, mantendo a mesma API.
- O BFF passou a aceitar corpo de até 3 MB, para a imagem chegar inteira à API.
- Excluir imagem de rascunho apaga a linha: rascunho não é histórico.
