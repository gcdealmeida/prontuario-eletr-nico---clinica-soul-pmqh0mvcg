/* Frequência de Atendimentos do profissional: funções puras sobre as presenças
   já carregadas (sem I/O). Atendimento realizado = presença que não está
   cancelada nem justificada. Datas em YYYY-MM-DD (fuso do Brasil vem de
   getHojeBrasilYMD). */
import type { PresencaRecord } from '@/types/database'

const NAO_REALIZADOS: string[] = ['Cancelado', 'Justificado']
const MESES_CURTOS = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
]

export type PresetPeriodo =
  | 'semana'
  | 'mes'
  | 'mes_anterior'
  | '7d'
  | '30d'
  | '90d'
  | 'personalizado'

export const ROTULOS_PERIODO: Record<PresetPeriodo, string> = {
  semana: 'Semana atual',
  mes: 'Mês atual',
  mes_anterior: 'Mês anterior',
  '7d': 'Últimos 7 dias',
  '30d': 'Últimos 30 dias',
  '90d': 'Últimos 90 dias',
  personalizado: 'Personalizado',
}

export interface PeriodoFrequencia {
  inicio: string
  fim: string
  valido: boolean
}

export interface ResumoAtendimentos {
  total: number
  pessoas: number
  servicos: { nome: string; total: number }[]
}

export interface PessoaContagem {
  chave: string
  nome: string
  total: number
}

export interface SerieComparativa {
  pontos: { rotulo: string; quantidade: number }[]
  /** Média dos meses anteriores (sem o mês corrente), no mesmo dia do mês. */
  media: number
  /** Atendimentos do mês corrente até hoje. */
  atual: number
  diaDoMes: number
  mesesComparados: number
}

const pad = (n: number) => String(n).padStart(2, '0')

export function ymdDe(dataAtendimento?: string): string {
  return (dataAtendimento || '').slice(0, 10)
}

export function ymdAddDias(ymd: string, dias: number): string {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + dias)).toISOString().slice(0, 10)
}

/** Soma meses a uma data, usando o dia alvo (ou o último dia do mês, se ele não existir). */
export function ymdAddMeses(ymd: string, meses: number, diaAlvo = 1): string {
  const [y, m] = ymd.split('-').map(Number)
  const ref = new Date(Date.UTC(y, m - 1 + meses, 1))
  const ano = ref.getUTCFullYear()
  const mes = ref.getUTCMonth()
  const ultimoDia = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate()
  return `${ano}-${pad(mes + 1)}-${pad(Math.min(diaAlvo, ultimoDia))}`
}

export function ymdInicioMes(ymd: string): string {
  return `${ymd.slice(0, 7)}-01`
}

export function ymdFimMes(ymd: string): string {
  const [y, m] = ymd.split('-').map(Number)
  const ultimoDia = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return `${ymd.slice(0, 7)}-${pad(ultimoDia)}`
}

/** Segunda-feira da semana de `ymd`. */
export function ymdInicioSemana(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number)
  const diaSemana = new Date(Date.UTC(y, m - 1, d)).getUTCDay() // 0 = domingo
  return ymdAddDias(ymd, -((diaSemana + 6) % 7))
}

export function periodoFrequencia(
  preset: PresetPeriodo,
  hoje: string,
  personalizado: { inicio: string; fim: string },
): PeriodoFrequencia {
  let inicio = hoje
  let fim = hoje
  switch (preset) {
    case 'semana':
      inicio = ymdInicioSemana(hoje)
      break
    case 'mes':
      inicio = ymdInicioMes(hoje)
      break
    case 'mes_anterior':
      inicio = ymdAddMeses(ymdInicioMes(hoje), -1)
      fim = ymdFimMes(inicio)
      break
    case '7d':
      inicio = ymdAddDias(hoje, -6)
      break
    case '30d':
      inicio = ymdAddDias(hoje, -29)
      break
    case '90d':
      inicio = ymdAddDias(hoje, -89)
      break
    case 'personalizado':
      inicio = personalizado.inicio
      fim = personalizado.fim > hoje ? hoje : personalizado.fim
      break
  }
  return { inicio, fim, valido: !!inicio && !!fim && inicio <= fim }
}

/** Atendimentos realizados (não cancelados nem justificados) com data entre inicio e fim. */
export function realizadosEntre(
  lista: PresencaRecord[],
  inicio: string,
  fim: string,
): PresencaRecord[] {
  return lista.filter((p) => {
    const dia = ymdDe(p.data_atendimento)
    return dia >= inicio && dia <= fim && !NAO_REALIZADOS.includes(p.status ?? '')
  })
}

export function nomeServico(p: PresencaRecord): string {
  return p.servico || p.area_servico || 'Serviço não informado'
}

export function nomePessoa(p: PresencaRecord): string {
  return p.paciente_nome || p.expand?.paciente_id?.nome || 'Paciente não informado'
}

export function ordenarAtendimentos(lista: PresencaRecord[]): PresencaRecord[] {
  return lista
    .slice()
    .sort(
      (a, b) =>
        ymdDe(b.data_atendimento).localeCompare(ymdDe(a.data_atendimento)) ||
        (b.horario || '').localeCompare(a.horario || ''),
    )
}

export function resumoAtendimentos(lista: PresencaRecord[]): ResumoAtendimentos {
  const porServico = new Map<string, number>()
  for (const p of lista) {
    const s = nomeServico(p)
    porServico.set(s, (porServico.get(s) || 0) + 1)
  }
  const servicos = [...porServico]
    .map(([nome, total]) => ({ nome, total }))
    .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'))
  const pessoas = new Set(lista.map((p) => p.paciente_id || nomePessoa(p))).size
  return { total: lista.length, pessoas, servicos }
}

/** Quantas vezes cada pessoa foi atendida, do maior para o menor. */
export function contagemPorPessoa(lista: PresencaRecord[]): PessoaContagem[] {
  const mapa = new Map<string, PessoaContagem>()
  for (const p of lista) {
    const chave = p.paciente_id || nomePessoa(p)
    const atual = mapa.get(chave)
    if (atual) atual.total += 1
    else mapa.set(chave, { chave, nome: nomePessoa(p), total: 1 })
  }
  return [...mapa.values()].sort(
    (a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'),
  )
}

export function rotuloMes(ymd: string): string {
  const m = Number(ymd.slice(5, 7))
  return `${MESES_CURTOS[m - 1]}/${ymd.slice(2, 4)}`
}

export function formatarDataCurta(ymd: string): string {
  return `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`
}

/**
 * Série mês a mês: para cada um dos últimos `meses` (incluindo o atual), conta
 * os atendimentos realizados até o mesmo dia de hoje. A média compara os meses
 * anteriores ao atual.
 */
export function serieComparativa(
  lista: PresencaRecord[],
  hoje: string,
  meses: number,
): SerieComparativa {
  const inicioMesHoje = ymdInicioMes(hoje)
  const diaDoMes = Number(hoje.slice(8, 10))
  const pontos: { rotulo: string; quantidade: number }[] = []
  for (let k = meses - 1; k >= 0; k--) {
    const inicio = ymdAddMeses(inicioMesHoje, -k)
    const fim = ymdAddMeses(inicioMesHoje, -k, diaDoMes)
    pontos.push({
      rotulo: rotuloMes(inicio),
      quantidade: realizadosEntre(lista, inicio, fim).length,
    })
  }
  const anteriores = pontos.slice(0, -1).map((p) => p.quantidade)
  const media = anteriores.length
    ? Math.round((anteriores.reduce((a, b) => a + b, 0) / anteriores.length) * 10) / 10
    : 0
  return {
    pontos,
    media,
    atual: pontos[pontos.length - 1].quantidade,
    diaDoMes,
    mesesComparados: anteriores.length,
  }
}

const atendimentos = (n: number) => `${n} ${n === 1 ? 'atendimento' : 'atendimentos'}`

/** Texto automático: o profissional está acima ou abaixo dos últimos meses? */
export function insightComparativo(s: SerieComparativa): string {
  const n = s.mesesComparados
  if (n === 0) return 'Ainda não há meses anteriores para comparar nesta janela.'
  const ate = `Até o dia ${s.diaDoMes}`
  if (s.media === 0) {
    return s.atual > 0
      ? `${ate} você já realizou ${atendimentos(s.atual)}, acima da média zero dos últimos ${n} meses.`
      : `${ate} nenhum atendimento foi realizado, e a média dos últimos ${n} meses também é zero.`
  }
  const pct = Math.round(((s.atual - s.media) / s.media) * 100)
  const base = `${ate} você realizou ${atendimentos(s.atual)}, contra uma média de ${s.media} nos últimos ${n} meses`
  if (Math.abs(pct) <= 5) return `${base}: está na média (variação de ${pct}%).`
  return `${base}: ${Math.abs(pct)}% ${pct > 0 ? 'acima' : 'abaixo'} da média.`
}
