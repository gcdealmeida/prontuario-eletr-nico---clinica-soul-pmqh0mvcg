// Integração com o Google Agenda do PRÓPRIO usuário logado (app connectors,
// modo "conta de cada usuário"). Nada de OAuth manual ou segredos aqui: a
// conexão e o consentimento são feitos pelo ConnectorButton / skipConnectors.
import { execute, listConnectors } from '@/lib/skipConnectors'

export const TOOLKIT_GOOGLE_CALENDAR = 'googlecalendar'

// Marcador gravado nos eventos criados pelo app (extendedProperties.private),
// para que a importação não exiba em duplicidade o que o próprio app criou.
export const MARCA_ORIGEM_APP = 'soul_agenda'

// Marcador dos eventos de ANIVERSÁRIO criados pela sincronização de
// aniversários (extendedProperties.private.tipo), para idempotência.
export const MARCA_ANIVERSARIOS = 'soul_aniversario'

export interface EventoGoogleAgenda {
  id: string
  titulo: string
  inicio: Date
  fim: Date
  diaInteiro: boolean
  local?: string
  descricao?: string
}

export interface EstadoConexaoGoogle {
  conectado: boolean
  email?: string
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

/** Estado da conexão do usuário logado com o Google Calendar. */
export async function getEstadoConexaoGoogle(): Promise<EstadoConexaoGoogle> {
  const estados = await listConnectors()
  const estado = estados.find((c) => c.toolkit === TOOLKIT_GOOGLE_CALENDAR)
  if (!estado || estado.status !== 'connected') return { conectado: false }

  try {
    // Nenhum tool do toolkit devolve o e-mail da conta; procuramos o e-mail do
    // organizador em um evento qualquer da agenda primária para exibi-lo.
    const res = await execute('GOOGLECALENDAR_EVENTS_LIST', {
      calendarId: 'primary',
      timeMin: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString(),
      timeMax: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
      maxResults: 1,
      singleEvents: true,
    })
    if (res.successful) {
      const email = procurarEmail(res.data, 0)
      if (email) return { conectado: true, email }
    }
  } catch {
    // A conta está conectada; só não conseguimos exibir o e-mail.
  }
  return { conectado: true }
}

/** Atalho barato (sem chamada ao Google) para saber se há conta conectada. */
export async function estaConectado(): Promise<boolean> {
  try {
    const estados = await listConnectors()
    return estados.some((c) => c.toolkit === TOOLKIT_GOOGLE_CALENDAR && c.status === 'connected')
  } catch {
    return false
  }
}

/**
 * Procura um endereço de e-mail em uma resposta aninhada do conector
 * (ex.: organizer de um evento), respeitando uma profundidade máxima.
 */
function procurarEmail(valor: unknown, depth: number): string | undefined {
  if (depth > 4) return undefined
  if (typeof valor === 'string') {
    return valor.includes('@') && valor.includes('.') && !valor.includes(' ') ? valor : undefined
  }
  if (Array.isArray(valor)) {
    for (const item of valor) {
      const e = procurarEmail(item, depth + 1)
      if (e) return e
    }
    return undefined
  }
  if (isRecord(valor)) {
    for (const chave of ['email', 'Email', 'account_email', 'user_email', 'emailAddress']) {
      const v = valor[chave]
      if (typeof v === 'string' && v.includes('@')) return v
    }
    for (const v of Object.values(valor)) {
      const e = procurarEmail(v, depth + 1)
      if (e) return e
    }
  }
  return undefined
}

/**
 * Compromissos da agenda principal do Google do usuário dentro do intervalo.
 * Lança erro com mensagem amigável quando o Google nega o acesso.
 */
export async function listarEventosGoogle(inicio: Date, fim: Date): Promise<EventoGoogleAgenda[]> {
  const res = await execute('GOOGLECALENDAR_EVENTS_LIST', {
    calendarId: 'primary',
    timeMin: inicio.toISOString(),
    timeMax: fim.toISOString(),
    singleEvents: true,
    orderBy: 'startTime',
    maxResults: 250,
    timeZone: 'America/Sao_Paulo',
  })
  if (!res.successful) throw new Error(mensagemAmigavel(res.error))

  const itens = extrairItensEvento(res.data, 0)
  const eventos: EventoGoogleAgenda[] = []
  for (const item of itens) {
    const evento = paraEventoGoogle(item)
    if (evento) eventos.push(evento)
  }
  return eventos
}

/**
 * Cria um evento na agenda principal do Google do usuário. Retorna o id do
 * evento criado; lança erro com mensagem amigável quando falha.
 */
export async function criarEventoGoogle(evento: {
  titulo: string
  descricao?: string
  inicio: Date
  fim: Date
}): Promise<string> {
  const res = await execute('GOOGLECALENDAR_CREATE_EVENT', {
    summary: evento.titulo,
    description: evento.descricao,
    start_datetime: evento.inicio.toISOString(),
    end_datetime: evento.fim.toISOString(),
    send_updates: 'none',
    extended_properties: { private: { origem_app: MARCA_ORIGEM_APP } },
    event_duration_minutes: Math.max(
      5,
      Math.round((evento.fim.getTime() - evento.inicio.getTime()) / 60000),
    ),
  })
  if (!res.successful) throw new Error(mensagemAmigavel(res.error))

  const id = extrairIdEvento(res.data, 0)
  if (!id) throw new Error('O Google criou o evento, mas a resposta não pôde ser confirmada.')
  return id
}

/** Resultado do espelhamento de uma consulta do app no Google Agenda. */
export interface ResultadoEspelhamento {
  ok: boolean
  /** Id do evento criado/atualizado no Google (para vincular à consulta). */
  google_event_id?: string
  /** Sem conta conectada: silencioso, não é um erro para o usuário. */
  semConexao?: boolean
  erro?: string
}

/**
 * Cria o compromisso correspondente a uma consulta agendada no app na agenda
 * Google do usuário logado. Nunca lança: quem chama decide como avisar.
 */
export interface DadosEventoConsulta {
  titulo: string
  descricao?: string
  inicio: Date
  fim: Date
}

export async function espelharConsultaNoGoogle(
  dados: DadosEventoConsulta,
): Promise<ResultadoEspelhamento> {
  try {
    if (!(await estaConectado())) return { ok: false, semConexao: true }
    const id = await criarEventoGoogle(dados)
    return { ok: true, google_event_id: id }
  } catch (e: unknown) {
    return {
      ok: false,
      erro: e instanceof Error ? e.message : 'Falha ao criar o compromisso no Google Agenda.',
    }
  }
}

/**
 * Atualiza o compromisso espelhado de uma consulta que já tem vínculo
 * (google_event_uid) — título, descrição, horário e duração. Nunca lança.
 */
export async function espelharEdicaoConsultaNoGoogle(
  eventId: string,
  dados: DadosEventoConsulta,
): Promise<ResultadoEspelhamento> {
  try {
    if (!(await estaConectado())) return { ok: false, semConexao: true }
    const res = await execute('GOOGLECALENDAR_UPDATE_EVENT', {
      event_id: eventId,
      calendar_id: 'primary',
      summary: dados.titulo,
      description: dados.descricao,
      start_datetime: dados.inicio.toISOString(),
      end_datetime: dados.fim.toISOString(),
      send_updates: 'none',
    })
    if (!res.successful) throw new Error(mensagemAmigavel(res.error))
    return { ok: true, google_event_id: eventId }
  } catch (e: unknown) {
    return {
      ok: false,
      erro: e instanceof Error ? e.message : 'Falha ao atualizar o compromisso no Google Agenda.',
    }
  }
}

// ---------------------------------------------------------------------------
// Normalização das respostas do conector (formato documentado às vezes vem
// embrulhado em camadas: data → response_data → items).
// ---------------------------------------------------------------------------

const pareceEvento = (v: unknown): boolean => {
  if (!isRecord(v)) return false
  const inicio = v.start ?? v.start_datetime
  return typeof inicio === 'string' || isRecord(inicio)
}

function extrairItensEvento(valor: unknown, depth: number): Record<string, unknown>[] {
  if (depth > 5) return []
  if (Array.isArray(valor)) {
    const itens = valor.filter(pareceEvento)
    if (itens.length > 0) return itens as Record<string, unknown>[]
    for (const elemento of valor) {
      const r = extrairItensEvento(elemento, depth + 1)
      if (r.length > 0) return r
    }
    return []
  }
  if (isRecord(valor)) {
    if (pareceEvento(valor)) return [valor]
    for (const chave of ['items', 'events', 'response_data', 'data', 'event_data', 'result']) {
      if (chave in valor) {
        const r = extrairItensEvento(valor[chave], depth + 1)
        if (r.length > 0) return r
      }
    }
    for (const v of Object.values(valor)) {
      const r = extrairItensEvento(v, depth + 1)
      if (r.length > 0) return r
    }
  }
  return []
}

function lerData(valor: unknown): Date | null {
  if (typeof valor === 'string') {
    const d = new Date(valor)
    return isNaN(d.getTime()) ? null : d
  }
  if (isRecord(valor)) {
    const dt = valor.dateTime ?? valor.datetime ?? valor.date_time
    if (typeof dt === 'string') {
      const d = new Date(dt)
      if (!isNaN(d.getTime())) return d
    }
    const dia = valor.date
    if (typeof dia === 'string') {
      const d = new Date(`${dia}T00:00:00`)
      if (!isNaN(d.getTime())) return d
    }
  }
  return null
}

function paraEventoGoogle(item: Record<string, unknown>): EventoGoogleAgenda | null {
  if (item.status === 'cancelled') return null

  // Não exibir em duplicidade o evento que o próprio app criou.
  const propriedades = item.extendedProperties ?? item.extended_properties
  if (isRecord(propriedades)) {
    const privadas = propriedades.private ?? propriedades.privado
    if (isRecord(privadas) && privadas.origem_app === MARCA_ORIGEM_APP) return null
  }

  const id =
    typeof item.id === 'string' && item.id
      ? item.id
      : typeof item.event_id === 'string' && item.event_id
        ? item.event_id
        : null
  if (!id) return null

  const inicioBruto = item.start ?? item.start_datetime
  const inicio = lerData(inicioBruto)
  if (!inicio) return null

  const fimBruto = item.end ?? item.end_datetime
  const fim = lerData(fimBruto) ?? new Date(inicio.getTime() + 60 * 60 * 1000)

  const diaInteiro = isRecord(inicioBruto) && typeof inicioBruto.date === 'string'

  return {
    id,
    titulo: typeof item.summary === 'string' && item.summary ? item.summary : 'Compromisso',
    inicio,
    fim,
    diaInteiro,
    local: typeof item.location === 'string' && item.location ? item.location : undefined,
    descricao:
      typeof item.description === 'string' && item.description ? item.description : undefined,
  }
}

function extrairIdEvento(valor: unknown, depth: number): string | null {
  if (depth > 5) return null
  if (isRecord(valor)) {
    for (const chave of ['id', 'event_id', 'eventId']) {
      const v = valor[chave]
      if (typeof v === 'string' && v) return v
    }
    for (const v of Object.values(valor)) {
      const r = extrairIdEvento(v, depth + 1)
      if (r) return r
    }
  }
  return null
}

/** Erros brutos do Google viram mensagens que o usuário entende. */
function mensagemAmigavel(erro: string | null): string {
  const t = (erro || '').toLowerCase()
  if (t.includes('403') || t.includes('forbidden') || t.includes('permiss')) {
    return 'O Google negou o acesso à sua agenda. Desconecte e conecte novamente a conta para renovar as permissões.'
  }
  if (
    t.includes('401') ||
    t.includes('unauthorized') ||
    t.includes('expired') ||
    (t.includes('invalid') && t.includes('token'))
  ) {
    return 'A conexão com o Google expirou. Reconecte sua conta no cartão "Integração com Google Agenda".'
  }
  if (t.includes('404') || t.includes('not found')) {
    return 'Não encontramos a agenda principal dessa conta Google.'
  }
  return erro || 'Não foi possível falar com o Google Agenda agora. Tente novamente em instantes.'
}
