import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom'
import {
  Printer,
  Edit,
  ArrowLeft,
  Calendar,
  User,
  Activity,
  CheckCircle2,
  FileText,
  Clock,
  Loader2,
  Bell,
  Layers,
  ChevronRight,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { getAvaliacaoById, getCollectionNameByEspecialidade } from '@/services/avaliacoes'
import { getEvolucoesByPaciente } from '@/services/evolucoes'
import { ESPECIALIDADE_COLORS, formatDataPTBR, formatDataHoraPTBR } from '@/lib/constants'
import type { Especialidade, AvaliacaoFisioterapiaRecord, EvolucaoRecord } from '@/types/database'
import { LogoSOUL } from '@/components/LogoSOUL'
import { DocumentoProntuarioInstitucional } from '@/components/DocumentoProntuarioInstitucional'
import { VisualizacaoFisioterapia } from '@/components/fisioterapia/VisualizacaoFisioterapia'
import { VisualizacaoPersonal } from '@/components/personal/VisualizacaoPersonal'
import { SecaoEvolucoes } from '@/components/SecaoEvolucoes'
import { ModalAlertaReavaliacao } from '@/components/ModalAlertaReavaliacao'
import { ModalRelatorioIa } from '@/components/ModalRelatorioIa'
import ModalEmissaoDocumento from '@/components/ModalEmissaoDocumento'
import { ModalResumoEvolucaoIa } from '@/components/ModalResumoEvolucaoIa'
import { ListaAnexosLeitura } from '@/components/prontuario/ListaAnexosLeitura'
import { normalizarAnexos } from '@/services/anexos'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ShieldCheck, Lock, Sparkles } from 'lucide-react'

export default function AvaliacaoDetalhe() {
  const { id } = useParams<{ id: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const espParam = (searchParams.get('esp') || 'Fisioterapia') as Especialidade
  const tabParam = (searchParams.get('tab') || 'avaliacao') as 'avaliacao' | 'evolucoes'
  const navigate = useNavigate()

  const [avaliacao, setAvaliacao] = useState<any>(null)
  const [evolucoesCount, setEvolucoesCount] = useState(0)
  const [listaEvolucoesImpressao, setListaEvolucoesImpressao] = useState<EvolucaoRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [abaAtiva, setAbaAtiva] = useState<'avaliacao' | 'evolucoes'>(tabParam)

  // Modal Alerta
  const [modalAlertaOpen, setModalAlertaOpen] = useState(false)
  const [itemAlertaSugerido, setItemAlertaSugerido] = useState('')

  // Modal Relatório IA
  const [modalRelatorioIaOpen, setModalRelatorioIaOpen] = useState(false)
  // Modal de Emissão de Documentos (atestado, encaminhamento, relatórios)
  const [modalEmissaoDocOpen, setModalEmissaoDocOpen] = useState(false)
  const [modalResumoIaOpen, setModalResumoIaOpen] = useState(false)
  const [modoImpressaoProntuario, setModoImpressaoProntuario] = useState<
    'tudo' | 'somente_avaliacao'
  >('tudo')
  const [preparandoImpressao, setPreparandoImpressao] = useState(false)
  const printTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [anexosProntuario, setAnexosProntuario] = useState<ReturnType<typeof normalizarAnexos>>([])
  // Análises IA de exames salvas no campo JSON `analises_exames_ia` (migration 0080).
  const [analisesExamesIaBruto, setAnalisesExamesIaBruto] = useState<unknown>(null)

  useEffect(() => {
    if (tabParam && (tabParam === 'avaliacao' || tabParam === 'evolucoes')) {
      setAbaAtiva(tabParam)
    }
  }, [tabParam])

  const carregarDados = () => {
    if (!id) return
    setLoading(true)
    const col = getCollectionNameByEspecialidade(espParam)
    getAvaliacaoById(col, id)
      .then((res) => {
        setAvaliacao(res)
        setAnexosProntuario(normalizarAnexos(res?.anexos))
        setAnalisesExamesIaBruto(res?.analises_exames_ia ?? null)
        if (res?.paciente_id) {
          getEvolucoesByPaciente(res.paciente_id)
            .then((evos) => {
              setEvolucoesCount(evos.length)
              setListaEvolucoesImpressao(evos)
            })
            .catch(() => {})
        }
      })
      .catch((err) => {
        console.error('Erro ao carregar prontuário:', err)
      })
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    carregarDados()
  }, [id, espParam])

  const handleTabChange = (novaAba: 'avaliacao' | 'evolucoes') => {
    setAbaAtiva(novaAba)
    const newParams = new URLSearchParams(searchParams)
    newParams.set('tab', novaAba)
    setSearchParams(newParams, { replace: true })
  }

  const handleAbrirAlerta = (sugestao = '') => {
    setItemAlertaSugerido(sugestao || 'Reavaliar paciente')
    setModalAlertaOpen(true)
  }

  const dispararImpressao = (modo: 'tudo' | 'somente_avaliacao') => {
    if (preparandoImpressao) return
    setModoImpressaoProntuario(modo)
    setPreparandoImpressao(true)

    // Aplica classe no body para isolar estritamente o modelo institucional SOUL na impressão
    document.body.classList.add('imprimindo-prontuario-soul')

    const cleanup = () => {
      document.body.classList.remove('imprimindo-prontuario-soul')
      setPreparandoImpressao(false)
      window.removeEventListener('afterprint', cleanup)
      if (printTimeoutRef.current) {
        clearTimeout(printTimeoutRef.current)
        printTimeoutRef.current = null
      }
    }
    window.addEventListener('afterprint', cleanup)

    // Timeout de 150ms + requestAnimationFrame garante renderização no DOM do portal, cálculo de layout e fontes
    setTimeout(() => {
      requestAnimationFrame(() => {
        try {
          window.print()
        } finally {
          printTimeoutRef.current = setTimeout(cleanup, 3000)
        }
      })
    }, 150)
  }

  const handlePrint = () => {
    dispararImpressao('tudo')
  }

  useEffect(() => {
    return () => {
      document.body.classList.remove('imprimindo-prontuario-soul')
      if (printTimeoutRef.current) {
        clearTimeout(printTimeoutRef.current)
      }
    }
  }, [])

  if (loading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-[#C9A46A]" />
        <span className="text-xs text-[#73574A] font-medium">Carregando prontuário...</span>
      </div>
    )
  }

  if (!avaliacao) {
    return (
      <div className="text-center py-24 space-y-4">
        <h2 className="text-xl font-bold text-gray-800">Avaliação não encontrada</h2>
        <Button onClick={() => navigate('/prontuarios')} variant="outline">
          Voltar para Prontuários
        </Button>
      </div>
    )
  }

  const pacNome = avaliacao.expand?.paciente_id?.nome || 'Paciente SOUL'
  const pacCpf = avaliacao.expand?.paciente_id?.cpf
  const espStyle = ESPECIALIDADE_COLORS[espParam] || ESPECIALIDADE_COLORS.Fisioterapia

  return (
    <>
      {/* ======================================================================== */}
      {/* CONTAINER EXCLUSIVO DE IMPRESSÃO / BAIXAR PDF NO MODELO INSTITUCIONAL SOUL */}
      {/* Renderizado diretamente no body via Portal para não sofrer display:none do #root */}
      {/* ======================================================================== */}
      {typeof document !== 'undefined' &&
        document.body &&
        createPortal(
          <div id="container-impressao-prontuario-soul" aria-hidden="true">
            <DocumentoProntuarioInstitucional
              avaliacao={avaliacao}
              especialidade={espParam}
              listaEvolucoes={listaEvolucoesImpressao}
              incluirEvolucoes={modoImpressaoProntuario === 'tudo'}
            />
          </div>,
          document.body,
        )}

      <div className="space-y-6 max-w-4xl mx-auto print:max-w-none print:m-0 print:p-0">
        {/* Top Bar / Breadcrumb (hidden on print) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-2 text-xs text-gray-500">
            <Link to="/prontuarios" className="hover:text-gray-900 transition-colors">
              Prontuários
            </Link>
            <span>/</span>
            <span className="font-semibold text-gray-700">{pacNome}</span>
            <span>/</span>
            <span className="font-bold text-[#8C6527]">{espParam}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* BOTÃO DE EMISSÃO DE DOCUMENTOS (ATESTADO, ENCAMINHAMENTO, RELATÓRIOS) */}
            <Button
              size="sm"
              onClick={() => setModalEmissaoDocOpen(true)}
              className="bg-[#6A402D] hover:bg-[#7B4E36] text-white font-bold rounded-xl h-9 px-4 text-xs flex items-center gap-2 shadow-md transition-all hover:scale-[1.02] active:scale-[0.98]"
              title="Emitir atestado, encaminhamento ou relatórios a partir deste prontuário"
            >
              <FileText className="h-4 w-4" />
              <span className="tracking-wide">Emitir documento</span>
            </Button>

            {/* BOTÃO IA PARA EMISSÃO DE RELATÓRIOS OTIMIZADOS EM DESTAQUE SOUL */}
            <Button
              size="sm"
              onClick={() => setModalRelatorioIaOpen(true)}
              className="bg-gradient-to-r from-[#8C6527] via-[#A87B32] to-[#C9A46A] hover:brightness-110 text-white font-bold rounded-xl h-9 px-4 text-xs flex items-center gap-2 shadow-md border border-amber-300/40 ring-2 ring-amber-400/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
              title="Emitir relatório clínico otimizado com IA (médico, personal, paciente, jurídico)"
            >
              <Sparkles className="h-4 w-4 text-amber-200 animate-pulse" />
              <span className="font-extrabold tracking-wide">RELATÓRIO IA</span>
            </Button>

            {/* BOTÃO ALERTA DE REAVALIAÇÃO EM DESTAQUE SOUL */}
            <Button
              size="sm"
              onClick={() => handleAbrirAlerta('Reavaliar goniometria e força')}
              className="bg-gradient-to-r from-amber-500 via-amber-600 to-amber-700 hover:brightness-105 text-white font-bold rounded-xl h-9 px-3.5 text-xs flex items-center gap-1.5 shadow-md border border-amber-400/40 animate-pulse hover:animate-none"
              title="Agendar lembrete/tarefa na Agenda Clínica (ex: daqui 30 dias)"
            >
              <Bell className="h-4 w-4 fill-white/20" />
              <span>ALERTA</span>
            </Button>

            {/* Ver Perfil / Timeline do Paciente */}
            {avaliacao.paciente_id && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/pacientes/${avaliacao.paciente_id}`)}
                className="rounded-xl h-9 text-xs font-semibold border-gray-200 hover:bg-gray-50 flex items-center gap-1.5"
              >
                <User className="h-3.5 w-3.5 text-gray-600" />
                Ver Paciente
              </Button>
            )}

            {/* Editar Avaliação */}
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                navigate(
                  `/prontuarios/novo?edit=${avaliacao.id}&especialidade=${encodeURIComponent(
                    espParam,
                  )}&paciente=${avaliacao.paciente_id}`,
                )
              }
              className="rounded-xl h-9 text-xs font-semibold border-gray-200 hover:bg-gray-50 flex items-center gap-1.5"
            >
              <Edit className="h-3.5 w-3.5 text-gray-600" />
              Editar
            </Button>

            {/* Menu Dropdown de Impressão / Relatório com 3 Opções */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  disabled={preparandoImpressao}
                  className="bg-[#1E2530] hover:bg-black text-white rounded-xl h-9 text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all"
                  title="Opções de impressão oficial e síntese de prontuário"
                >
                  {preparandoImpressao ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C9A46A]" />
                  ) : (
                    <Printer className="h-3.5 w-3.5" />
                  )}
                  <span>{preparandoImpressao ? 'Preparando...' : 'Baixar PDF / Imprimir'}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-72 p-2 rounded-2xl border-[#E9E1D2] shadow-xl bg-white"
              >
                <DropdownMenuLabel className="text-[11px] font-bold text-[#6A402D] uppercase tracking-wider px-2 py-1">
                  Opções de Impressão SOUL
                </DropdownMenuLabel>
                <DropdownMenuSeparator className="bg-[#E9E1D2]/60" />

                <DropdownMenuItem
                  onClick={() => dispararImpressao('somente_avaliacao')}
                  className="rounded-xl p-2.5 cursor-pointer hover:bg-[#F7F2EC] focus:bg-[#F7F2EC] flex flex-col items-start gap-0.5 group"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-[#1F1B18] group-hover:text-[#6A402D]">
                    <FileText className="h-4 w-4 text-[#8C6527]" />
                    <span>Somente Avaliação Clínica</span>
                  </div>
                  <p className="text-[11px] text-[#5F544F] pl-6 leading-tight">
                    Imprime apenas a avaliação e o plano de cuidado, sem as evoluções SOAP.
                  </p>
                </DropdownMenuItem>

                <DropdownMenuItem
                  onClick={() => dispararImpressao('tudo')}
                  className="rounded-xl p-2.5 cursor-pointer hover:bg-[#F7F2EC] focus:bg-[#F7F2EC] flex flex-col items-start gap-0.5 group"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-[#1F1B18] group-hover:text-[#6A402D]">
                    <Printer className="h-4 w-4 text-[#8C6527]" />
                    <span>Avaliação + Evoluções (Tudo)</span>
                  </div>
                  <p className="text-[11px] text-[#5F544F] pl-6 leading-tight">
                    Documento completo: avaliação inicial e todas as evoluções assinadas em ordem.
                  </p>
                </DropdownMenuItem>

                <DropdownMenuSeparator className="bg-[#E9E1D2]/60" />

                <DropdownMenuItem
                  onClick={() => setModalResumoIaOpen(true)}
                  className="rounded-xl p-2.5 cursor-pointer bg-gradient-to-r from-[#FAF5EE] to-[#F7F2EC] hover:from-[#F4ECE1] hover:to-[#EDE3D4] focus:from-[#F4ECE1] focus:to-[#EDE3D4] flex flex-col items-start gap-0.5 group border border-[#D5AE6F]/40"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-[#6A402D]">
                    <Sparkles className="h-4 w-4 text-[#C9A46A] animate-pulse" />
                    <span>Resumo de Evolução com IA</span>
                    <span className="text-[9px] bg-[#6A402D] text-white px-1.5 py-0.2 rounded-full font-bold ml-auto">
                      NOVO
                    </span>
                  </div>
                  <p className="text-[11px] text-[#5F544F] pl-6 leading-tight">
                    A IA analisa todas as avaliações e sessões SOAP: queixas, início, lesões, EVA e
                    saúde geral.
                  </p>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* SELETOR DE ABAS: AVALIAÇÃO VS EVOLUÇÕES (oculto na impressão) */}
        <div className="bg-white rounded-2xl p-1.5 border border-[#E9E1D2] shadow-xs flex items-center gap-1 print:hidden">
          <button
            type="button"
            onClick={() => handleTabChange('avaliacao')}
            className={`flex-1 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all ${
              abaAtiva === 'avaliacao'
                ? 'bg-[#1E2530] text-white shadow-xs'
                : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
            }`}
          >
            <FileText className="h-4 w-4" />
            <span>Avaliação Clínica (Prontuário Oficial)</span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('evolucoes')}
            className={`flex-1 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all ${
              abaAtiva === 'evolucoes'
                ? 'bg-[#1E2530] text-white shadow-xs'
                : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
            }`}
          >
            <Activity className="h-4 w-4" />
            <span>Evoluções do Paciente (Sessões)</span>
            {evolucoesCount > 0 && (
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                  abaAtiva === 'evolucoes'
                    ? 'bg-[#C9A46A] text-[#33221C]'
                    : 'bg-gray-100 text-gray-700'
                }`}
              >
                {evolucoesCount}
              </span>
            )}
          </button>
        </div>

        {/* ABA 2: EVOLUÇÕES (exibida quando a aba for selecionada) */}
        {abaAtiva === 'evolucoes' && (
          <div className="print:hidden">
            <SecaoEvolucoes
              pacienteId={avaliacao.paciente_id}
              avaliacaoId={avaliacao.id}
              especialidade={espParam}
              pacienteNome={pacNome}
              profissionalPadrao={avaliacao.profissional_responsavel}
              onOpenAlerta={handleAbrirAlerta}
            />
          </div>
        )}

        {/* Main Document Card (sempre renderizado para view da aba 'avaliacao' e SEMPRE renderizado para PRINT) */}
        <div
          className={`bg-white rounded-3xl p-6 sm:p-10 border border-gray-100 shadow-sm space-y-8 print:border-none print:shadow-none print:p-0 ${
            abaAtiva !== 'avaliacao' ? 'hidden print:block' : ''
          }`}
        >
          {/* Cabeçalho Oficial do Prontuário Clínico Oficial:
            Disposição vertical oficial empilhada e centralizada:
            - Símbolo oficial fiel à imagem no topo
            - "CLÍNICA" com as linhas douradas laterais
            - "SOUL" em serifada grande
            - Lótus com linha divisória
            - "SAÚDE E BEM-ESTAR"
            Garantindo imagem original completa, sem cortes, sem distorção e com overflow visível */}
          <div className="pb-6 border-b-2 border-[#E9E1D2] flex flex-col items-center justify-center text-center gap-3 print:pb-4 print:mb-6 overflow-visible">
            <LogoSOUL
              variant="full"
              size="md"
              theme="light"
              className="shrink-0 print:shrink-0 mx-auto overflow-visible"
            />

            <div className="flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-4 mt-1">
              <span className="text-[11px] uppercase tracking-[0.22em] text-[#8C6527] font-bold block leading-tight">
                Prontuário Clínico Oficial
              </span>
              <span className="hidden sm:inline-block text-[#D4B278]">•</span>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FAF5EE] border border-[#E9E1D2] text-[10px] font-semibold text-[#8C6527] uppercase tracking-wider">
                Documento Confidencial
              </div>
              <span className="hidden sm:inline-block text-[#D4B278]">•</span>
              <span className="text-[11px] text-[#73574A]">
                Emitido em {new Date().toLocaleDateString('pt-BR')} às{' '}
                {new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          </div>

          {/* Document Header */}
          <div className="pb-6 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span
                  className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${espStyle.badge}`}
                >
                  {espParam}
                </span>
                <Badge
                  className={
                    avaliacao.status === 'Concluída'
                      ? 'bg-emerald-100 text-emerald-800 text-[10px]'
                      : 'bg-amber-100 text-amber-800 text-[10px]'
                  }
                >
                  {avaliacao.status || 'Rascunho'}
                </Badge>
              </div>
              <h1 className="text-2xl font-black text-gray-900 tracking-tight">{pacNome}</h1>
              {pacCpf && <p className="text-xs text-gray-400 font-mono mt-0.5">CPF: {pacCpf}</p>}
            </div>

            <div className="text-right sm:text-right space-y-1">
              <div className="text-xs text-gray-500 flex items-center justify-start sm:justify-end gap-1">
                <Calendar className="h-3.5 w-3.5 text-gray-400" />
                <span>
                  Data da Avaliação: {formatDataPTBR(avaliacao.data_avaliacao || avaliacao.created)}
                </span>
              </div>
              <div className="text-xs text-gray-500">
                Profissional:{' '}
                <strong>{avaliacao.profissional_responsavel || 'SOUL Clínica'}</strong>
              </div>
            </div>
          </div>

          {/* Content Renderers by Specialty */}
          {espParam === 'Fisioterapia' && (
            <VisualizacaoFisioterapia avaliacao={avaliacao as AvaliacaoFisioterapiaRecord} />
          )}

          {espParam === 'Personal' && <VisualizacaoPersonal avaliacao={avaliacao} />}

          {espParam === 'Nutrição' && (
            <div className="space-y-6">
              <div className="space-y-3">
                <h3 className="text-sm font-bold uppercase tracking-wider text-green-700 bg-green-50/70 p-2 rounded-lg">
                  1. Antropometria & Saúde
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="bg-gray-50 p-3 rounded-xl border border-gray-100">
                    <span className="text-gray-500 block">Peso Atual</span>
                    <span className="text-base font-bold text-gray-900">
                      {avaliacao.peso || '—'} kg
                    </span>
                  </div>
                  <div className="bg-gray-50 p-3 rounded-xl border border-gray-100">
                    <span className="text-gray-500 block">Altura</span>
                    <span className="text-base font-bold text-gray-900">
                      {avaliacao.altura || '—'} m
                    </span>
                  </div>
                  <div className="bg-gray-50 p-3 rounded-xl border border-gray-100">
                    <span className="text-gray-500 block">IMC</span>
                    <span className="text-base font-bold text-green-700">
                      {avaliacao.imc || '—'}
                    </span>
                  </div>
                  <div className="bg-gray-50 p-3 rounded-xl border border-gray-100">
                    <span className="text-gray-500 block">Água</span>
                    <span className="text-base font-bold text-gray-900">
                      {avaliacao.consumo_agua_l || '—'} L/dia
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <h3 className="text-sm font-bold uppercase tracking-wider text-green-700 bg-green-50/70 p-2 rounded-lg">
                  2. Recordatório 24 Horas
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-gray-50 rounded-xl">
                    <span className="font-bold text-gray-700 block">Café da Manhã:</span>
                    <p className="text-gray-900 mt-0.5">{avaliacao.rec_cafe_manha || '—'}</p>
                  </div>
                  <div className="p-3 bg-gray-50 rounded-xl">
                    <span className="font-bold text-gray-700 block">Almoço:</span>
                    <p className="text-gray-900 mt-0.5">{avaliacao.rec_almoco || '—'}</p>
                  </div>
                  <div className="p-3 bg-gray-50 rounded-xl">
                    <span className="font-bold text-gray-700 block">Lanches:</span>
                    <p className="text-gray-900 mt-0.5">{avaliacao.rec_lanches || '—'}</p>
                  </div>
                  <div className="p-3 bg-gray-50 rounded-xl">
                    <span className="font-bold text-gray-700 block">Jantar / Ceia:</span>
                    <p className="text-gray-900 mt-0.5">{avaliacao.rec_jantar || '—'}</p>
                  </div>
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <h3 className="text-sm font-bold uppercase tracking-wider text-green-700 bg-green-50/70 p-2 rounded-lg">
                  3. Plano Alimentar & Metas
                </h3>
                <div className="space-y-3 text-xs">
                  <div>
                    <span className="font-bold text-gray-700 block">Objetivos:</span>
                    <p className="text-gray-900 mt-0.5">{avaliacao.objetivos || '—'}</p>
                  </div>
                  <div>
                    <span className="font-bold text-gray-700 block">
                      Plano Alimentar Prescrito:
                    </span>
                    <p className="text-gray-900 mt-0.5 whitespace-pre-wrap leading-relaxed">
                      {avaliacao.plano_alimentar || '—'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {espParam === 'Médico' && (
            <div className="space-y-6">
              <div className="space-y-3">
                <h3 className="text-sm font-bold uppercase tracking-wider text-purple-700 bg-purple-50/70 p-2 rounded-lg">
                  1. Anamnese Clínica
                </h3>
                <div className="space-y-2 text-xs">
                  <div>
                    <span className="font-bold text-gray-700 block">Queixa Principal:</span>
                    <p className="text-gray-900 mt-0.5">{avaliacao.queixa_principal || '—'}</p>
                  </div>
                  {avaliacao.hda && (
                    <div>
                      <span className="font-bold text-gray-700 block">HDA:</span>
                      <p className="text-gray-900 mt-0.5 whitespace-pre-wrap">{avaliacao.hda}</p>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <span className="font-bold text-gray-700 block">Medicamentos:</span>
                      <p className="text-gray-900 mt-0.5">{avaliacao.medicamentos || '—'}</p>
                    </div>
                    <div>
                      <span className="font-bold text-gray-700 block">Alergias:</span>
                      <p className="text-gray-900 mt-0.5">
                        {avaliacao.alergias || 'Nenhuma relatada'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <h3 className="text-sm font-bold uppercase tracking-wider text-purple-700 bg-purple-50/70 p-2 rounded-lg">
                  2. Exame Físico & Sinais Vitais
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="bg-gray-50 p-3 rounded-xl border border-gray-100">
                    <span className="text-gray-500 block">Pressão Arterial</span>
                    <span className="text-sm font-bold text-gray-900">
                      {avaliacao.pressao_arterial || '—'}
                    </span>
                  </div>
                  <div className="bg-gray-50 p-3 rounded-xl border border-gray-100">
                    <span className="text-gray-500 block">FC</span>
                    <span className="text-sm font-bold text-gray-900">
                      {avaliacao.fc ? `${avaliacao.fc} bpm` : '—'}
                    </span>
                  </div>
                  <div className="bg-gray-50 p-3 rounded-xl border border-gray-100">
                    <span className="text-gray-500 block">FR</span>
                    <span className="text-sm font-bold text-gray-900">
                      {avaliacao.fr ? `${avaliacao.fr} irpm` : '—'}
                    </span>
                  </div>
                  <div className="bg-gray-50 p-3 rounded-xl border border-gray-100">
                    <span className="text-gray-500 block">Temp</span>
                    <span className="text-sm font-bold text-gray-900">
                      {avaliacao.temperatura ? `${avaliacao.temperatura}°C` : '—'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <h3 className="text-sm font-bold uppercase tracking-wider text-purple-700 bg-purple-50/70 p-2 rounded-lg">
                  3. Conduta Terapêutica & Prescrição
                </h3>
                <div className="space-y-3 text-xs">
                  <div>
                    <span className="font-bold text-gray-700 block">Hipótese Diagnóstica:</span>
                    <p className="text-gray-900 mt-0.5 font-medium">
                      {avaliacao.hipotese_diagnostica || '—'}
                    </p>
                  </div>
                  <div>
                    <span className="font-bold text-gray-700 block">Conduta Terapêutica:</span>
                    <p className="text-gray-900 mt-0.5 whitespace-pre-wrap">
                      {avaliacao.conduta_terapeutica || '—'}
                    </p>
                  </div>
                  <div>
                    <span className="font-bold text-gray-700 block">Prescrição Médica:</span>
                    <p className="text-gray-900 mt-0.5 whitespace-pre-wrap leading-relaxed">
                      {avaliacao.prescricao || '—'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Footer Signature (apenas para tela) */}
          <div className="pt-10 border-t border-gray-200 mt-12 flex flex-col sm:flex-row items-center justify-between text-xs text-gray-500 gap-4 print:hidden">
            <div>
              <p className="font-bold text-gray-900">
                {avaliacao.profissional_responsavel || 'Profissional Responsável'}
              </p>
              <p className="text-[11px] text-gray-400">Especialidade: {espParam}</p>
            </div>

            <div className="text-center sm:text-right">
              <div className="w-48 border-b border-gray-400 mb-1" />
              <span className="text-[10px] text-gray-400">Assinatura Digital SOUL Clínica</span>
            </div>
          </div>

          {/* ANEXOS DO PRONTUÁRIO — lista de leitura: abrir / baixar (sem remover aqui;
              a remoção fica no modo de edição em /prontuarios/novo?edit=...) */}
          {anexosProntuario.length > 0 && (
            <div className="print:hidden">
              <ListaAnexosLeitura
                anexosBrutos={anexosProntuario}
                analisesExamesIaBruto={analisesExamesIaBruto}
              />
            </div>
          )}

          {/* VERSÃO DE IMPRESSÃO DIRETA CASO O USUÁRIO USE CTRL+P SEM O BOTÃO */}
          <div className="hidden print:block">
            <DocumentoProntuarioInstitucional
              avaliacao={avaliacao}
              especialidade={espParam}
              listaEvolucoes={listaEvolucoesImpressao}
              incluirEvolucoes={modoImpressaoProntuario === 'tudo'}
            />
          </div>
        </div>

        {/* MODAL ALERTA DE REAVALIAÇÃO */}
        <ModalAlertaReavaliacao
          open={modalAlertaOpen}
          onOpenChange={setModalAlertaOpen}
          pacienteId={avaliacao.paciente_id}
          pacienteNome={pacNome}
          especialidade={espParam}
          itemSugerido={itemAlertaSugerido}
          onSuccess={() => {}}
        />

        {/* MODAL DE EMISSÃO DE RELATÓRIO OTIMIZADO COM IA */}
        <ModalRelatorioIa
          open={modalRelatorioIaOpen}
          onOpenChange={setModalRelatorioIaOpen}
          pacienteId={avaliacao.paciente_id}
          pacienteNome={pacNome}
          pacienteCpf={pacCpf}
          avaliacaoId={avaliacao.id}
          especialidade={espParam}
          dadosProntuario={avaliacao}
          profissionalResponsavel={avaliacao.profissional_responsavel}
        />

        {/* MODAL DE EMISSÃO DE DOCUMENTOS (ATESTADO / ENCAMINHAMENTO / RELATÓRIOS) */}
        <ModalEmissaoDocumento
          open={modalEmissaoDocOpen}
          onOpenChange={setModalEmissaoDocOpen}
          pacienteId={avaliacao.paciente_id}
          pacienteNome={pacNome}
          pacienteCpf={pacCpf}
          avaliacaoId={avaliacao.id}
          especialidade={espParam}
          dadosProntuario={avaliacao}
          profissionalResponsavel={avaliacao.profissional_responsavel}
        />

        {/* MODAL DE RESUMO DE EVOLUÇÃO COM IA (NOVO) */}
        <ModalResumoEvolucaoIa
          open={modalResumoIaOpen}
          onOpenChange={setModalResumoIaOpen}
          pacienteId={avaliacao.paciente_id}
          pacienteNome={pacNome}
          pacienteCpf={pacCpf}
          avaliacaoId={avaliacao.id}
          especialidade={espParam}
          dadosProntuario={avaliacao}
          profissionalResponsavel={avaliacao.profissional_responsavel}
        />
      </div>
    </>
  )
}
