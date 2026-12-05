// Sincronização dos aniversários dos pacientes para o Google Calendar do
// PRÓPRIO usuário logado (app connectors, modo "conta de cada usuário").
// Cada profissional escreve na própria agenda com o token dele — nada aqui
// usa a conta do builder. Idempotente: cada evento carrega o id do paciente
// em extendedProperties.private, e um evento existente com a mesma data de
// nascimento nunca é recriado.
import pb from '@/lib/pocketbase/client'
import type { PacienteRecord } from '@/types/database'
import { execute } from '@/lib/skipConnectors'
import { MARCA_ORIGEM_APP, MARCA_ANIVERSARIOS } from '@/lib/googleAgendaConnector'

export interface PacienteAniversario {
  id: string
  nome: string
  data_nascimento: string
}

export interface ResultadoSincronizacaoAniversarios {
  criados: number
  atualizados: number
  total: number
  erros: string[]
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

const ehBissexto = (ano: number) => (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0

/** 'YYYY-MM-DD 00:00:00.000Z' → 'YYYY-MM-DD'; '' quando não há data válida. */
export function dataNascimentoIso(valor: string | undefined): string {
  const n = (valor || '').slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(n) ? n : ''
}

/** Data (YYYY-MM-DD) da próxima ocorrência do aniversário, no ano corrente. */
export function dataProximoAniversario(nascimento: string): string {
  const ano = new Date().getFullYear()
  let md = nascimento.slice(5, 10)
  // 29/02 vira 28/02 em anos não bissextos (convenção do Google Calendar).
  if (md === '02-29' && !ehBissexto(ano)) md = '02-28'
  return `${ano}-${md}`
}

function diaSeguinte(data: string): string {
  const d = new Date(`${data}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

/** Extrai a lista de eventos de uma resposta (às vezes embrulhada em camadas). */
function extrairItens(valor: unknown, depth = 0): Record<string, unknown>[] {
  if (depth > 4 || valor == null) return []
  if (Array.isArray(valor)) {
    for (const el of valor) {
      const r = extrairItens(el, depth + 1)
      if (r.length > 0) return r
    }
    return []
  }
  if (isRecord(valor)) {
    if (Array.isArray(valor.items)) return valor.items as Record<string, unknown>[]
    for (const chave of ['response_data', 'data', 'result']) {
      if (chave in valor) {
        const r = extrairItens(valor[chave], depth + 1)
        if (r.length > 0) return r
      }
    }
  }
  return []
}

function extrairPageToken(valor: unknown, depth = 0): string | undefined {
  if (depth > 4 || !isRecord(valor)) return undefined
  for (const chave of ['nextPageToken', 'next_page_token', 'pageToken', 'page_token']) {
    const v = valor[chave]
    if (typeof v === 'string' && v) return v
  }
  for (const v of Object.values(valor)) {
    const r = extrairPageToken(v, depth + 1)
    if (r) return r
  }
  return undefined
}

function extrairIdEvento(valor: unknown, depth = 0): string | null {
  if (depth > 4 || !isRecord(valor)) return null
  for (const chave of ['id', 'event_id', 'eventId']) {
    const v = valor[chave]
    if (typeof v === 'string' && v) return v
  }
  for (const v of Object.values(valor)) {
    const r = extrairIdEvento(v, depth + 1)
    if (r) return r
  }
  return null
}

interface MarcadorEvento {
  eventId: string
  pacienteId: string
  nascimento: string
}

/** Eventos de aniversário já criados na agenda do usuário, por id de paciente. */
async function listarMarcados(): Promise<Map<string, MarcadorEvento>> {
  const mapa = new Map<string, MarcadorEvento>()
  let pageToken: string | undefined

  for (let pagina = 0; pagina < 5; pagina++) {
    const res = await execute('GOOGLECALENDAR_EVENTS_LIST', {
      calendarId: 'primary',
      privateExtendedProperty: [`origem_app=${MARCA_ANIVERSARIOS}`],
      maxResults: 500,
      showDeleted: false,
      ...(pageToken ? { pageToken } : {}),
    })

    // Fallback: se o Google/connector recusar o filtro de propriedade privada,
    // pagina a agenda inteira e filtra localmente pelo marcador.
    let itens: Record<string, unknown>[]
    if (res.successful) {
      itens = extrairItens(res.data)
    } else {
      const semFiltro = await execute('GOOGLECALENDAR_EVENTS_LIST', {
        calendarId: 'primary',
        maxResults: 500,
        showDeleted: false,
        ...(pageToken ? { pageToken } : {}),
      })
      if (!semFiltro.successful) {
        throw new Error(mensagemAmigavel(semFiltro.error))
      }
      itens = extrairItens(semFiltro.data).filter((item) => {
        const privadas = item.extendedProperties ?? item.extended_properties
        return (
          isRecord(privadas) &&
          isRecord(privadas.private) &&
          privadas.private.origem_app === MARCA_ANIVERSARIOS
        )
      })
    }

    for (const item of itens) {
      if (item.status === 'cancelled') continue
      const privadas = item.extendedProperties ?? item.extended_properties
      if (!isRecord(privadas) || !isRecord(privadas.private)) continue
      const p = privadas.private
      const pacienteId = typeof p.paciente_id === 'string' ? p.paciente_id : ''
      const nascimento = typeof p.nascimento === 'string' ? p.nascimento : ''
      const eventId =
        typeof item.id === 'string' && item.id
          ? item.id
          : typeof item.event_id === 'string'
            ? item.event_id
            : ''
      if (!pacienteId || !eventId) continue
      mapa.set(pacienteId, { eventId, pacienteId, nascimento })
    }

    pageToken = extrairPageToken(res.data)
    if (!pageToken) break
  }
  return mapa
}

async function criarEventoAniversario(paciente: PacienteAniversario): Promise<void> {
  const inicio = dataProximoAniversario(dataNascimentoIso(paciente.data_nascimento))
  const anoNascimento = dataNascimentoIso(paciente.data_nascimento).slice(0, 4)
  const res = await execute('GOOGLECALENDAR_CREATE_EVENT', {
    summary: `🎂 Aniversário — ${paciente.nome}`,
    description: `Aniversário do paciente ${paciente.nome} (nascido em ${inicio.slice(8, 10)}/${inicio.slice(5, 7)}/${anoNascimento}). Evento anual criado automaticamente pela Agenda Clínica Soul.`,
    start_date: inicio,
    end_date: diaSeguinte(inicio),
    recurrence: ['RRULE:FREQ=YEARLY'],
    transparency: 'transparent',
    send_updates: 'none',
    create_meeting_room: false,
    extended_properties: {
      private: {
        origem_app: MARCA_ORIGEM_APP,
        tipo: MARCA_ANIVERSARIOS,
        paciente_id: paciente.id,
        nascimento: dataNascimentoIso(paciente.data_nascimento),
      },
    },
  })
  if (!res.successful) throw new Error(mensagemAmigavel(res.error))
  if (!extrairIdEvento(res.data)) {
    throw new Error('O Google criou o evento, mas a resposta não pôde ser confirmada.')
  }
}

/**
 * Cria/atualiza na agenda Google do usuário logado um evento anual (dia
 * inteiro) para o aniversário de cada paciente informado. Nunca duplica:
 * pacientes com evento idêntico já existente são ignorados; mudança de
 * nascimento recria o evento com a data correta.
 */
export async function sincronizarAniversariosGoogle(
  pacientes?: PacienteAniversario[],
): Promise<ResultadoSincronizacaoAniversarios> {
  // Sem lista explícita: sincroniza TODOS os pacientes com nascimento
  // preenchido (ativos e inativos — "independente se atende ou não atende").
  const lista: PacienteAniversario[] = pacientes ?? (await listarPacientesComNascimento())
  const alvo = lista
    .map((p) => ({ ...p, data_nascimento: dataNascimentoIso(p.data_nascimento) }))
    .filter((p) => p.data_nascimento)

  const marcados = await listarMarcados()
  let criados = 0
  let atualizados = 0
  const erros: string[] = []

  for (const paciente of alvo) {
    const existente = marcados.get(paciente.id)
    try {
      if (existente && existente.nascimento === paciente.data_nascimento) continue

      if (existente) {
        // Nascimento alterado: remove o evento antigo antes de recriar.
        const del = await execute('GOOGLECALENDAR_DELETE_EVENT', {
          event_id: existente.eventId,
          calendar_id: 'primary',
        })
        if (!del.successful) {
          throw new Error('Não foi possível atualizar o evento existente deste paciente.')
        }
        await criarEventoAniversario(paciente)
        atualizados++
      } else {
        await criarEventoAniversario(paciente)
        criados++
      }
    } catch (e: unknown) {
      erros.push(`${paciente.nome}: ${e instanceof Error ? e.message : 'falha ao criar o evento.'}`)
    }
  }

  return { criados, atualizados, total: alvo.length, erros }
}

/** Pacientes (todos os perfis podem ler pacientes) com nascimento preenchido. */
async function listarPacientesComNascimento(): Promise<PacienteAniversario[]> {
  const itens: PacienteAniversario[] = []
  let page = 1
  for (;;) {
    const res = await pb.collection('pacientes').getList<PacienteRecord>(page, 200, {
      filter: "data_nascimento != ''",
      fields: 'id,nome,data_nascimento',
      sort: 'nome',
    })
    for (const it of res.items) {
      itens.push({ id: it.id, nome: it.nome || 'Paciente', data_nascimento: it.data_nascimento })
    }
    if (page >= res.totalPages) break
    page++
  }
  return itens
}

/**
 * Gatilho automático (fire-and-forget): após criar um paciente ou salvar uma
 * data de nascimento (nova ou editada), cria/atualiza o evento anual do
 * aniversário na agenda Google do usuário logado, SE ele tiver o Google
 * Calendar conectado. Nunca lança e nunca bloqueia o salvamento do paciente:
 * falha de sincronização é registrada no console para diagnóstico.
 */
export async function gatilhoAniversarioPosSalvar(paciente: {
  id: string
  nome?: string
  data_nascimento?: string
}): Promise<void> {
  const nascimento = dataNascimentoIso(paciente.data_nascimento)
  if (!nascimento) return
  try {
    const res = await sincronizarAniversariosGoogle([
      { id: paciente.id, nome: paciente.nome || 'Paciente', data_nascimento: nascimento },
    ])
    if (res.erros.length > 0) {
      console.warn('[Aniversarios] Falha ao sincronizar aniversário no Google:', res.erros)
    }
  } catch (e: unknown) {
    console.warn('[Aniversarios] Falha ao sincronizar aniversário no Google:', e)
  }
}

/** Erros brutos do Google viram mensagens que o usuário entende. */
function mensagemAmigavel(erro: string | null): string {
  const t = (erro || '').toLowerCase()
  if (t.includes('403') || t.includes('forbidden') || t.includes('permiss')) {
    return 'O Google negou o acesso à sua agenda. Desconecte e conecte novamente a conta para renovar as permissões.'
  }
  if (t.includes('401') || t.includes('unauthorized') || t.includes('expired')) {
    return 'A conexão com o Google expirou. Reconecte sua conta no cartão de integração.'
  }
  return erro || 'Não foi possível falar com o Google Agenda agora. Tente novamente em instantes.'
}
