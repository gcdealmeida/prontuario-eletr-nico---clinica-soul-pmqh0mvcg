/**
 * Exportação da Frequência de Atendimentos (/frequencia) em Excel e PDF:
 * uma linha por atendimento realizado, EM ORDEM POR DATA DE ATENDIMENTO
 * (mais antiga primeiro), com as colunas pedidas:
 * Nº | Data | Horário | Paciente | Serviço | Profissional que Atendeu
 * - Excel: SheetJS (xlsx) — já usada no projeto;
 * - PDF: jsPDF (já usada no projeto) — A4 retrato, cabeçalho com clínica,
 *   escopo do profissional e período.
 * Os dados chegam da própria tela (o que está sendo visualizado é o que se exporta).
 */
import * as XLSX from 'xlsx'
import { jsPDF } from 'jspdf'
import { formatDataPTBR } from '@/lib/constants'
import {
  nomePessoa,
  nomeServico,
  ymdDe,
  type PresetPeriodo,
  ROTULOS_PERIODO,
} from '@/lib/frequenciaAtendimentos'
import type { PresencaRecord } from '@/types/database'

export interface LinhaAtendimentoExport {
  dataYmd: string // YYYY-MM-DD de data_atendimento
  horario?: string // HH:mm quando existir
  paciente: string
  servico: string
  profissional: string
}

export interface MetaExportAtendimentos {
  /** Rótulo do escopo: nome do profissional ou "Todos os profissionais". */
  escopo: string
  preset: PresetPeriodo
  inicio: string
  fim: string
}

function linhaDePresenca(p: PresencaRecord): LinhaAtendimentoExport {
  return {
    dataYmd: ymdDe(p.data_atendimento),
    horario: p.horario ? p.horario.slice(0, 5) : '',
    paciente: nomePessoa(p),
    servico: nomeServico(p),
    profissional:
      p.profissional_nome ||
      p.expand?.profissional_id?.name ||
      p.expand?.profissional_id?.email ||
      'Profissional não informado',
  }
}

/** Ordem por data de atendimento (crescente), desempate por horário e paciente. */
export function ordenarParaExport(linhas: LinhaAtendimentoExport[]): LinhaAtendimentoExport[] {
  return [...linhas].sort(
    (a, b) =>
      a.dataYmd.localeCompare(b.dataYmd) ||
      (a.horario || '').localeCompare(b.horario || '') ||
      a.paciente.localeCompare(b.paciente, 'pt-BR'),
  )
}

export function linhasDePresencas(lista: PresencaRecord[]): LinhaAtendimentoExport[] {
  return lista.map(linhaDePresenca)
}

function rotuloPeriodo(meta: MetaExportAtendimentos): string {
  if (meta.preset === 'personalizado') {
    return `${formatDataPTBR(meta.inicio)} a ${formatDataPTBR(meta.fim)}`
  }
  return `${ROTULOS_PERIODO[meta.preset]} (${formatDataPTBR(meta.inicio)} a ${formatDataPTBR(meta.fim)})`
}

function nomeArquivo(escopo: string, ext: 'xlsx' | 'pdf'): string {
  const slug = escopo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
  return `frequencia-atendimentos-${slug || 'geral'}.${ext}`
}

const COLUNAS = [
  'Nº',
  'Data',
  'Horário',
  'Paciente',
  'Serviço',
  'Profissional que Atendeu',
] as const

export function exportarAtendimentosExcel(
  lista: PresencaRecord[],
  meta: MetaExportAtendimentos,
): void {
  const linhas = ordenarParaExport(linhasDePresencas(lista))
  const aoa: (string | number)[][] = [
    [`Frequência de Atendimentos — ${meta.escopo}`],
    [`Período: ${rotuloPeriodo(meta)}`],
    [...COLUNAS],
    ...linhas.map((l, i) => [
      i + 1,
      formatDataPTBR(l.dataYmd),
      l.horario || '',
      l.paciente,
      l.servico,
      l.profissional,
    ]),
  ]
  const ws = XLSX.utils.aoa_to_sheet(aoa)
  ws['!cols'] = [
    { wch: 5 }, // Nº
    { wch: 12 }, // Data
    { wch: 9 }, // Horário
    { wch: 34 }, // Paciente
    { wch: 28 }, // Serviço
    { wch: 30 }, // Profissional
  ]
  ws['!freeze'] = { xSplit: 0, ySplit: 3 }
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 5 } },
  ]

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Frequência')
  XLSX.writeFile(wb, nomeArquivo(meta.escopo, 'xlsx'))
}

// Larguras em mm (A4 retrato: 210mm − 2×10 de margem = 190mm úteis).
const LARGURAS_PDF = [10, 20, 14, 58, 46, 42]

export function exportarAtendimentosPdf(
  lista: PresencaRecord[],
  meta: MetaExportAtendimentos,
): void {
  const linhas = ordenarParaExport(linhasDePresencas(lista))
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const margemX = 10

  // Cabeçalho do documento
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text('Clínica SOUL', margemX, 14)
  doc.setFontSize(11)
  doc.text('Frequência de Atendimentos', margemX, 20)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.text(`Profissional: ${meta.escopo}`, margemX, 25)
  doc.text(
    `Período: ${rotuloPeriodo(meta)} · ${linhas.length} atendimento${linhas.length === 1 ? '' : 's'}`,
    margemX,
    30,
  )

  const colX: number[] = []
  let x = margemX
  for (const w of LARGURAS_PDF) {
    colX.push(x)
    x += w
  }
  const larguraTabela = x - margemX

  let y = 37
  const desenharCabecalho = () => {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    COLUNAS.forEach((c, i) => doc.text(c, colX[i] + 1, y))
    y += 1.5
    doc.line(margemX, y, margemX + larguraTabela, y)
    y += 4.5
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
  }
  desenharCabecalho()

  const truncar = (t: string, max: number) => (t.length > max ? `${t.slice(0, max - 1)}…` : t)

  linhas.forEach((l, i) => {
    if (y > 280) {
      doc.addPage()
      y = 15
      desenharCabecalho()
    }
    const celulas: string[] = [
      String(i + 1),
      formatDataPTBR(l.dataYmd),
      l.horario || '',
      truncar(l.paciente, 36),
      truncar(l.servico, 28),
      truncar(l.profissional, 26),
    ]
    celulas.forEach((v, ci) => doc.text(v, colX[ci] + 1, y))
    y += 1.2
    doc.setDrawColor(230)
    doc.line(margemX, y, margemX + larguraTabela, y)
    y += 4.2
  })

  doc.save(nomeArquivo(meta.escopo, 'pdf'))
}
