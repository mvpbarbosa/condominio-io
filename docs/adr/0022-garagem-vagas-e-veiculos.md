# ADR-0022: Garagem: vagas e veículos

- Status: aceita
- Data: 2026-09-30
- Contexto: `docs/01-domain-model.md` (seções 2.4 e 6), `docs/04-api.md`, ADR-0011, ADR-0012,
  ADR-0019

## Contexto

A fase 5 do plano é a garagem. As regras de origem são: vagas podem ser ligadas a unidades
(RN-026), moradores cadastram veículos para unidades com vínculo válido (RN-027), não há limite fixo
de veículos por unidade (RN-028), e moradores não veem dados de outros moradores sem permissão
(RN-022). docs/04 já previa `POST` e `GET /units/:unitId/vehicles` com `vehicle.create` "do dono do
vínculo ou admin". As vagas não tinham rota.

## Decisões

### 1. Vaga é estrutura do condomínio

A vaga segue as permissões de bloco e unidade: `condominium.manage` cria e troca a unidade dela, e
`unit.read` lista. Uma chave nova de permissão obrigaria a reescrever os papéis de todo condomínio
existente para dar o mesmo acesso que essas duas já dão. O identificador é normalizado em
maiúsculas, como o da unidade, e é único no condomínio. A vaga pode ficar sem unidade, e `PATCH`
com `unitId: null` a devolve ao condomínio.

### 2. Veículo segue o vínculo aberto

Morador cadastra, lista e remove veículo só nas unidades em que tem vínculo aberto, pela mesma
consulta de vínculo que a reserva usa. Fora delas, a resposta é 403 `VEHICLE_UNIT_NOT_ALLOWED`,
igual à reserva para unidade sem vínculo. O "admin" de docs/04 é quem tem `resident.update`: quem
gere moradores gere os veículos das unidades. Por padrão, síndico e administrador.

A mesma placa não se repete na mesma unidade, pelo índice `vehicles [unit_id, plate]`, mas pode estar
em outra unidade, porque carro compartilhado entre duas unidades existe.

### 3. Remover veículo apaga o cadastro, e a auditoria guarda que ele existiu

Veículo vendido sai do cadastro da unidade. Nenhuma regra pede histórico de veículos, ao contrário
dos vínculos com unidade (RN-068). A trilha de auditoria registra o cadastro e a remoção, com a
placa, e isso basta para responder "este carro já esteve aqui".

## Alternativas consideradas

- **Permissão `parking.manage`**: separaria quem cuida da garagem, mas o MVP não tem esse perfil e a
  chave nova exigiria reescrever os papéis de todos os condomínios.
- **Placa única no condomínio inteiro**: recusaria o carro compartilhado entre unidades, que existe.
- **Remoção lógica do veículo**: guardaria histórico que nenhuma regra pede; a auditoria já registra.

## Consequências

- Novas rotas de vaga e a rota de remoção de veículo (docs/04).
- Migration `20260930150000_parking`: placa única por unidade, `updated_at` e índice por unidade na
  vaga.
- Cobertura: unitário do domínio e dos use cases; integração dos dois índices, da listagem e da
  remoção; E2E-17.
