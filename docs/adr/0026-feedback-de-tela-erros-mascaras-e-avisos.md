# ADR-0026: Feedback de tela: erros, máscaras e avisos

- Status: aceita
- Data: 2026-10-19
- Contexto: ADR-0007, ADR-0023, `docs/04-api.md` (Erros)

## Contexto

As telas tratavam só a resposta de erro da API. Quando a API não respondia, o proxy do Next
devolvia 500 sem corpo, e a renovação que falhava por isso apagava os cookies, derrubando a sessão
de quem só pegou a API reiniciando. Lista que não carregava aparecia como vazia ("nenhum morador"),
e a maior parte das ações não dizia que tinha dado certo. Os campos com formato (CPF, CNPJ, CEP,
telefone, placa e valores) aceitavam qualquer texto, e o erro só voltava da API, genérico, depois do
envio.

## Decisão

1. **API fora do ar é um erro com code próprio.** O BFF responde 503 `API_UNAVAILABLE` quando a
   chamada à API não tem resposta, no proxy e nas rotas de sessão. Renovação que falha por 5xx não
   apaga os cookies: só a recusa da API (4xx) encerra a sessão. No navegador, fetch sem resposta
   vira `ApiError` com status 0 e code `NETWORK_ERROR`.
2. **Só falha passageira é repetida.** A consulta tenta de novo, até duas vezes, quando não houve
   resposta ou a API respondeu 5xx (`isTransient`); 4xx é resposta definitiva.
3. **Mensagem por code, e por campo na validação.** `lib/api/client.ts` traduz todos os codes que a
   API devolve. `VALIDATION_ERROR` com `details` aponta os campos ("Confira os campos CPF e CEP.")
   quando a tela conhece todos; com um campo desconhecido, fica a mensagem geral.
4. **Carregando, falhou e vazio são estados diferentes.** Falha ao carregar mostra a mensagem com
   "Tentar de novo" (`RetryAlert`), e a lista sem linha diz se está carregando, se falhou ou se está
   vazia de fato (`ListStatus`). Falha inesperada de renderização cai em `app/(app)/error.tsx`, com
   o menu no lugar, e endereço que não existe em `app/not-found.tsx`.
5. **Ação que grava avisa quando dá certo.** A mutation declara `meta.success`, um texto ou uma
   função das variáveis, e o `MutationCache` mostra o aviso (toast) ao terminar. Quem já mostra um
   resultado na própria tela, como o link de convite, não declara aviso. Botão de ação em andamento
   mostra o indicador e não aceita outro clique (`loading`). Ação que tira algo ou não se desfaz
   (remover veículo, suspender, cancelar reserva, publicar comunicado) pede confirmação num modal:
   `useConfirm()` abre o `<dialog>` nativo, que prende o foco e volta com Esc, com um título que diz
   o que vai acontecer e o botão de confirmar repetindo a ação ("Suspender", "Cancelar reserva"),
   nunca um "Sim" solto ao lado da linha.
6. **Campo com formato tem máscara e é validado antes do envio.** `MaskedInput` com as máscaras de
   `lib/masks.ts` mostra o valor formatado e mantém o cursor de quem corrige no meio. A tela manda
   só os dígitos (a API aceita com ou sem máscara) e confere CPF e CNPJ pelo dígito verificador, UF,
   CEP de 8 dígitos, telefone com DDD e placa antiga ou Mercosul, com as mesmas regras dos value
   objects da API. Valor em reais é preenchido pela direita ("14990" vira "149,90") e vai para a
   API como texto decimal com ponto. A API continua sendo quem decide; a tela só antecipa o erro.

## Alternativas consideradas

- **Biblioteca de máscara (react-imask e afins):** resolve o cursor, mas traz dependência para seis
  formatos fixos que cabem em funções puras testadas.
- **Aviso de sucesso chamado em cada tela:** espalharia a mesma linha por todas as telas; com
  `meta.success` a mensagem fica junto da mutation, e a tela que precisa de outra coisa não declara.
- **Valor em reais digitado livre, com vírgula ou ponto:** o ponto é ambíguo entre milhar e
  decimal, e apagar um dígito de "1.234" viraria "1,23".

## Consequências

- Campo novo com formato usa `MaskedInput` e uma máscara de `lib/masks.ts`, e manda só os dígitos.
- Mutation nova que grava declara `meta.success`, salvo quando a tela já mostra o resultado.
- Lista nova usa `ListStatus` e `RetryAlert`, para falha não parecer lista vazia.
- Unidade aparece com o bloco em todas as listas de escolha, porque o mesmo número existe em blocos
  diferentes; quem administra reservas e veículos vê todas as unidades, não só as 100 primeiras.
