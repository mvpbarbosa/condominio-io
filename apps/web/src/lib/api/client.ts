// Mensagens por code da API (docs/04). A API responde em inglês para quem integra; a tela fala com o
// morador, então a tradução fica aqui, e code desconhecido cai na mensagem genérica.
const MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: 'Email ou senha incorretos.',
  CURRENT_PASSWORD_INVALID: 'A senha atual não confere.',
  TENANT_ACCESS_BLOCKED: 'O acesso da sua administradora está suspenso. Fale com o suporte.',
  SESSION_INVALID: 'Sua sessão terminou. Entre de novo.',
  SESSION_REUSE_DETECTED: 'Sua sessão foi encerrada por segurança. Entre de novo.',
  INVITATION_INVALID: 'Este convite não é válido ou já foi usado.',
  INVITATION_EXPIRED: 'Este convite venceu. Peça um novo a quem convidou você.',
  PASSWORD_RESET_INVALID: 'Este link não vale mais: ele vence e funciona uma vez só. Peça um novo.',
  MEMBERSHIP_REQUIRED: 'Você não tem acesso a este condomínio.',
  FORBIDDEN: 'Você não tem permissão para esta ação.',
  VALIDATION_ERROR: 'Confira os dados informados.',
  RESERVATION_CONFLICT: 'Este horário acabou de ser reservado. Escolha outro.',
  RESERVATION_POLICY_VIOLATION: 'A reserva não atende às regras do espaço.',
  RESERVATION_UNIT_NOT_ALLOWED: 'Você só reserva para unidades em que mora ou é proprietário.',
  RESERVATION_EXPIRED: 'A reserva pendente venceu antes da aprovação.',
  RESERVATION_INVALID_TRANSITION: 'A reserva já mudou de situação. Atualize a página.',
  RESERVATION_NOT_OWNED: 'Só quem pediu a reserva pode cancelá-la.',
  VEHICLE_ALREADY_REGISTERED: 'Este veículo já está cadastrado na unidade.',
  VEHICLE_UNIT_NOT_ALLOWED: 'Você só cadastra veículos nas suas unidades.',
  ADMINISTRATIVE_CAPACITY_REQUIRED:
    'O condomínio precisa manter alguém que administre os papéis. Promova outra pessoa antes.',
  ROLE_ASSIGNMENT_FORBIDDEN: 'Só quem administra papéis pode convidar já com um papel.',
  ROLE_NOT_FOUND: 'Um dos papéis escolhidos não existe mais. Atualize a página.',
  ROLE_NAME_TAKEN: 'Já existe um papel com este nome.',
  SYSTEM_ROLE_IMMUTABLE: 'Papel padrão do sistema não pode ser alterado.',
  MEMBER_NOT_FOUND: 'Esta pessoa não é mais membro do condomínio. Atualize a página.',
  SPACE_NAME_TAKEN: 'Já existe um espaço com este nome.',
  SPACE_NOT_FOUND: 'Este espaço não existe mais. Atualize a página.',
  SPACE_INACTIVE: 'Este espaço está desativado e não recebe reservas.',
  SPACE_BLOCK_CONFLICT:
    'Há reservas ativas nesse período. Cancele essas reservas antes de bloquear o espaço.',
  BLOCK_NAME_TAKEN: 'Já existe um bloco com este nome.',
  BLOCK_NOT_FOUND: 'Este bloco não existe mais. Atualize a página.',
  UNIT_IDENTIFIER_TAKEN: 'Já existe uma unidade com esta identificação neste bloco.',
  UNIT_BLOCK_REQUIRED: 'Este condomínio tem blocos: escolha o bloco da unidade.',
  PASSWORD_RESET_NOT_ALLOWED:
    'Esta pessoa não tem acesso ativo com senha: quem ainda não aceitou o convite entra pelo convite.',
  UNIT_IN_USE:
    'A unidade já tem histórico (moradores, reservas, veículos, vaga ou comunicados) e não pode ser excluída.',
  COMMUNICATION_IMAGE_INVALID: 'A imagem não foi aceita: use JPEG, PNG ou WebP de até 1 MB.',
  COMMUNICATION_IMAGE_LIMIT: 'O comunicado já tem o máximo de 5 imagens.',
  COMMUNICATION_IMAGE_NOT_FOUND: 'Esta imagem já foi retirada. Atualize a página.',
  INVITATION_CPF_MISMATCH: 'Este email já tem um convite pendente com outro CPF.',
  PERSON_ALREADY_HAS_ACCESS: 'A pessoa com este CPF já tem acesso ao app, com outro email.',
  UNIT_NOT_FOUND: 'Esta unidade não existe mais. Atualize a página.',
  PARKING_SPACE_IDENTIFIER_TAKEN: 'Já existe uma vaga com esta identificação.',
  PARKING_SPACE_NOT_FOUND: 'Esta vaga não existe mais. Atualize a página.',
  PERSON_UNIT_CONFLICT:
    'Esta pessoa já mora em outra unidade. Encerre aquele vínculo ou vincule como proprietário.',
  PERSON_UNIT_DUPLICATED: 'Esta pessoa já tem este vínculo com a unidade.',
  PERSON_UNIT_NOT_FOUND: 'Este vínculo já não está aberto. Atualize a página.',
  PERSON_UNIT_ALREADY_ENDED: 'Este vínculo já foi encerrado.',
  RESIDENT_NOT_FOUND: 'Esta pessoa não foi encontrada. Atualize a página.',
  REQUEST_ALREADY_REVIEWED: 'Este pedido já foi analisado. Atualize a página.',
  REQUEST_NOT_FOUND: 'Este pedido não existe mais. Atualize a página.',
  EMAIL_ALREADY_REGISTERED: 'Este email já tem acesso à plataforma.',
  PLAN_NAME_TAKEN: 'Já existe um plano com este nome.',
  PLAN_NOT_FOUND: 'Este plano não existe mais. Atualize a página.',
  SUBSCRIPTION_ALREADY_OPEN: 'Este cliente já tem uma assinatura aberta.',
  SUBSCRIPTION_INVALID_TRANSITION: 'A assinatura não pode ir para essa situação a partir da atual.',
  SUBSCRIPTION_NOT_FOUND: 'Esta assinatura não existe mais. Atualize a página.',
  PLATFORM_TENANT_IMMUTABLE: 'A conta da administração da plataforma não pode ser alterada.',
  TENANT_NOT_FOUND: 'Este cliente não existe mais. Atualize a página.',
  TENANT_NOT_ACTIVE: 'O cliente não está ativo.',
  TENANT_CANCELLED: 'O cliente foi cancelado e não volta a ser ativado.',
  TENANT_INVALID_TRANSITION: 'O cliente não pode ir para essa situação a partir da atual.',
  CONDOMINIUM_DOCUMENT_TAKEN: 'Já existe um condomínio com este CNPJ.',
  CONDOMINIUM_NOT_FOUND: 'Este condomínio não existe mais. Atualize a página.',
  CONDOMINIUM_CONTEXT_MISSING: 'Escolha um condomínio para continuar.',
  CONDOMINIUM_CONTEXT_MISMATCH: 'Você não tem acesso a este condomínio.',
  TENANT_MISMATCH: 'Você não tem acesso a este condomínio.',
  USER_BLOCKED: 'Este acesso está bloqueado. Fale com a administração do condomínio.',
  USER_NOT_ACTIVE: 'Este acesso não está ativo. Fale com a administração do condomínio.',
  ROLE_PERMISSION_SCOPE: 'Uma das permissões escolhidas não vale para este tipo de papel.',
  COMMUNICATION_NOT_FOUND: 'Este comunicado não existe mais. Atualize a página.',
  COMMUNICATION_ALREADY_PUBLISHED: 'Este comunicado já foi publicado. Atualize a página.',
  AUDIENCE_TARGET_NOT_FOUND: 'Um dos destinos escolhidos não existe mais. Atualize a página.',
  NOTIFICATION_NOT_FOUND: 'Esta notificação não existe mais. Atualize a página.',
  RESERVATION_NOT_FOUND: 'Esta reserva não existe mais. Atualize a página.',
  VEHICLE_NOT_FOUND: 'Este veículo não está mais cadastrado. Atualize a página.',
  UNAUTHORIZED: 'Sua sessão terminou. Entre de novo.',
  NOT_FOUND: 'Não encontramos o que você procurou. Atualize a página.',
  CONFLICT: 'Os dados mudaram enquanto você editava. Atualize a página.',
  PAYLOAD_TOO_LARGE: 'O conteúdo enviado é grande demais.',
  TOO_MANY_REQUESTS: 'Muitas tentativas em pouco tempo. Aguarde um minuto e tente de novo.',
  SERVICE_UNAVAILABLE: 'O serviço está indisponível agora. Tente de novo em instantes.',
  API_UNAVAILABLE: 'Não foi possível falar com o servidor agora. Tente de novo em instantes.',
  NETWORK_ERROR: 'Sem conexão com o servidor. Confira sua internet e tente de novo.',
};

// Campo citado em details de VALIDATION_ERROR (docs/04), para a mensagem dizer o que corrigir.
const FIELD_LABELS: Record<string, string> = {
  fullName: 'nome',
  name: 'nome',
  legalName: 'razão social',
  email: 'email',
  cpf: 'CPF',
  phone: 'telefone',
  document: 'CNPJ',
  'address.street': 'rua',
  'address.number': 'número',
  'address.district': 'bairro',
  'address.city': 'cidade',
  'address.state': 'UF',
  'address.zipCode': 'CEP',
  plate: 'placa',
  identifier: 'identificação',
  price: 'preço',
  fee: 'taxa',
  title: 'título',
  body: 'texto',
  reason: 'motivo',
};

const FALLBACK_MESSAGE = 'Não foi possível concluir. Tente de novo em instantes.';

function fieldOf(violation: unknown): string | undefined {
  const field = (violation as { field?: unknown } | null)?.field;
  return typeof field === 'string' ? field : undefined;
}

// Só aponta os campos quando conhece todos; um campo sem nome na tela deixaria a lista incompleta.
function validationMessage(details: unknown): string | undefined {
  if (!Array.isArray(details) || details.length === 0) return undefined;
  const labels = [...new Set(details.map((item) => FIELD_LABELS[fieldOf(item) ?? '']))];
  if (labels.some((label) => !label)) return undefined;
  if (labels.length === 1) return `Confira o campo ${labels[0]}.`;
  return `Confira os campos ${labels.slice(0, -1).join(', ')} e ${labels.at(-1)}.`;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly details?: unknown,
  ) {
    super(
      (code === 'VALIDATION_ERROR' ? validationMessage(details) : undefined) ??
        MESSAGES[code] ??
        FALLBACK_MESSAGE,
    );
    this.name = 'ApiError';
  }
}

// Falha que pode passar sozinha: sem resposta ou erro do servidor. 4xx é resposta definitiva.
export function isTransient(error: unknown): boolean {
  return !(error instanceof ApiError) || error.status === 0 || error.status >= 500;
}

export function messageFor(code: string): string {
  return MESSAGES[code] ?? FALLBACK_MESSAGE;
}

export function errorMessage(error: unknown, fallback = FALLBACK_MESSAGE): string {
  return error instanceof ApiError ? error.message : fallback;
}

interface ErrorEnvelope {
  code?: unknown;
  details?: unknown;
}

export async function toApiError(response: Response): Promise<ApiError> {
  const envelope = (await response.json().catch(() => ({}))) as ErrorEnvelope;
  const code = typeof envelope.code === 'string' ? envelope.code : 'UNKNOWN';
  return new ApiError(response.status, code, envelope.details);
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  // Arquivo enviado como está, com o próprio tipo no Content-Type (imagem de comunicado).
  rawBody?: Blob;
  condominiumId?: string;
  query?: Record<string, string | number | boolean | undefined>;
}

// Sem resposta nenhuma (rede caiu, servidor do Next parado) o fetch rejeita sem status; vira
// ApiError com status 0 para a tela tratar como as outras falhas.
async function send(input: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(input, { ...init, credentials: 'same-origin' });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR');
  }
}

// Toda chamada autenticada passa pelo proxy do próprio Next, que guarda os tokens (ADR-0023).
export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined) search.set(key, String(value));
  }
  const suffix = search.size > 0 ? `?${search.toString()}` : '';
  const response = await send(`/api/proxy/${path.replace(/^\//, '')}${suffix}`, {
    method: options.method ?? 'GET',
    headers: {
      ...(options.rawBody
        ? { 'content-type': options.rawBody.type }
        : options.body === undefined
          ? {}
          : { 'content-type': 'application/json' }),
      ...(options.condominiumId ? { 'x-condominium-id': options.condominiumId } : {}),
    },
    body:
      options.rawBody ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
  });
  if (!response.ok) throw await toApiError(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export async function sessionRequest(
  path:
    | '/api/session'
    | '/api/session/invitation'
    | '/api/session/password-reset'
    | '/api/session/password-reset/confirm',
  method: 'POST' | 'DELETE',
  body?: unknown,
): Promise<void> {
  const response = await send(path, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw await toApiError(response);
}
