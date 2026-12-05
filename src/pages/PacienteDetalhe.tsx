import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { Pencil as PencilIcon } from 'lucide-react'
import {
  ArrowLeft,
  Calendar,
  FileText,
  Clock,
  ChevronDown,
  ChevronUp,
  MapPin,
  Phone,
  Mail,
  Edit,
  Plus,
  Loader2,
  Activity,
  CheckCircle2,
  Info,
  Dumbbell,
  AlertTriangle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { TabsContent } from '@/components/ui/tabs'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { getPacienteById, updatePaciente, formatarEnderecoCompleto } from '@/services/pacientes'
import { getTimelineByPaciente, getAvaliacoesByPaciente } from '@/services/avaliacoes'
import type {
  PacienteRecord,
  TimelineRecord,
  Especialidade,
  StatusPaciente,
} from '@/types/database'
import {
  ESPECIALIDADE_COLORS,
  formatCPF,
  formatTelefone,
  formatDataPTBR,
  formatDataHoraPTBR,
  getInitials,
} from '@/lib/constants'
import { useRealtime } from '@/hooks/use-realtime'
import { useToast } from '@/hooks/use-toast'
import { NovaConsultaModal } from '@/components/NovaConsultaModal'
import { ModalImportarAvaliacaoPlanilha } from '@/components/ModalImportarAvaliacaoPlanilha'
import { ModalMesclarPacientes } from '@/components/ModalMesclarPacientes'
import { ModalAlertaSaida } from '@/components/ModalAlertaSaida'
import { History } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useNavigationBlocker } from '@/hooks/use-navigation-blocker'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { traduzirErroSalvamento } from '@/lib/errosSalvamento'
import { useAuth } from '@/contexts/AuthContext'
import { ativarCadastroPaciente } from '@/services/pacientes'
import { FileSpreadsheet, GitMerge, UserCheck, ShieldCheck, ClipboardList } from 'lucide-react'
import { ModalPerfilPaciente } from '@/components/ModalPerfilPaciente'
import { ModalEditarCadastroInicial } from '@/components/ModalEditarCadastroInicial'

import { EvaBadge } from '@/components/ReguaEva'
import { TrajetoriaEvaGrafico } from '@/components/TrajetoriaEvaGrafico'
import { SecaoEvolucoes } from '@/components/SecaoEvolucoes'

const SECOES_VALIDAS = ['timeline', 'evolucoes', 'programas', 'avaliacoes', 'dados'] as const
type SecaoPrincipal = (typeof SECOES_VALIDAS)[number]

const ITENS_REGUA: { valor: SecaoPrincipal; rotulo: string; icone: LucideIcon }[] = [
  { valor: 'timeline', rotulo: 'Timeline', icone: History },
  { valor: 'evolucoes', rotulo: 'Evoluções', icone: Activity },
  { valor: 'programas', rotulo: 'Programa de Exercícios', icone: Dumbbell },
  { valor: 'avaliacoes', rotulo: 'Avaliações', icone: FileText },
]

/**
 * Snapshot serializado de todos os campos editáveis da aba Dados Pessoais,
 * usado para detectar alterações não salvas (formulário "sujo").
 */
function montarSnapshotDadosPessoais(p: {
  nome?: string
  cpf?: string
  data_nascimento?: string
  telefone?: string
  email?: string
  endereco?: string
  endereco_rua?: string
  endereco_numero?: string
  endereco_complemento?: string
  endereco_bairro?: string
  endereco_cidade?: string
  endereco_estado?: string
  endereco_cep?: string
  observacoes?: string
  status?: string
  origem_como_chegou?: string
  motivo_procura?: string
  limitacoes_incomodo?: string
  tratamentos_anteriores?: string
  resultado_esperado?: string
  diagnostico_medico?: string
  genero?: string
  queixa_dor_onde?: string
  atividade_fisica?: string
  frequencia_semanal?: string
  duracao_treino?: string
  controle_alimentar?: string
  quem_indicou?: string
}): string {
  return [
    p.nome || '',
    p.cpf || '',
    (p.data_nascimento || '').substring(0, 10),
    p.telefone || '',
    p.email || '',
    p.endereco || '',
    p.endereco_rua || '',
    p.endereco_numero || '',
    p.endereco_complemento || '',
    p.endereco_bairro || '',
    p.endereco_cidade || '',
    p.endereco_estado || '',
    p.endereco_cep || '',
    p.observacoes || '',
    p.status || 'Ativo',
    p.origem_como_chegou || '',
    p.motivo_procura || '',
    p.limitacoes_incomodo || '',
    p.tratamentos_anteriores || '',
    p.resultado_esperado || '',
    p.diagnostico_medico || '',
    p.genero || '',
    p.queixa_dor_onde || '',
    p.atividade_fisica || '',
    p.frequencia_semanal || '',
    p.duracao_treino || '',
    p.controle_alimentar || '',
    p.quem_indicou || '',
  ].join('\u241F')
}

export default function PacienteDetalhe() {
  const { id } = useParams<{ id: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const { toast } = useToast()

  // Navegação unificada na régua principal (5 seções). ?tab= é aceito
  // como alias legado de ?secao= para links antigos continuarem funcionando.
  const secaoParam = searchParams.get('secao')
  const tabParamInicial = searchParams.get('tab')
  const secaoInicial: SecaoPrincipal =
    ([secaoParam, tabParamInicial].find(
      (v) => v && (SECOES_VALIDAS as readonly string[]).includes(v),
    ) as SecaoPrincipal | undefined) || 'timeline'
  const [secaoPrincipal, setSecaoPrincipal] = useState<SecaoPrincipal>(secaoInicial)

  const [loading, setLoading] = useState(true)
  const { isAdmin } = useAuth()
  const [mergeModalOpen, setMergeModalOpen] = useState(false)
  const [perfilModalOpen, setPerfilModalOpen] = useState(false)
  const [perfilEdicaoModalOpen, setPerfilEdicaoModalOpen] = useState(false)
  const [edicaoCadastroInicialOpen, setEdicaoCadastroInicialOpen] = useState(false)
  const [paciente, setPaciente] = useState<PacienteRecord | null>(null)
  const [timeline, setTimeline] = useState<TimelineRecord[]>([])
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({})

  // Avaliações agrupadas
  const [avaliacoes, setAvaliacoes] = useState<{
    fisio: any[]
    personal: any[]
    nutri: any[]
    medico: any[]
  }>({ fisio: [], personal: [], nutri: [], medico: [] })

  // Evoluções clínicas do paciente
  const [evolucoesPaciente, setEvolucoesPaciente] = useState<any[]>([])

  // Programas de Exercícios do paciente
  const [programasPaciente, setProgramasPaciente] = useState<any[]>([])

  // Modal Consulta
  const [consultaModalOpen, setConsultaModalOpen] = useState(false)

  // Modal Importar Avaliação
  const [importAvaliacaoModalOpen, setImportAvaliacaoModalOpen] = useState(false)

  // Edit Tab Form
  const [editNome, setEditNome] = useState('')
  const [editCpf, setEditCpf] = useState('')
  const [editDataNasc, setEditDataNasc] = useState('')
  const [editTelefone, setEditTelefone] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editEndereco, setEditEndereco] = useState('')
  const [editRua, setEditRua] = useState('')
  const [editNumero, setEditNumero] = useState('')
  const [editComplemento, setEditComplemento] = useState('')
  const [editBairro, setEditBairro] = useState('')
  const [editCidade, setEditCidade] = useState('')
  const [editEstado, setEditEstado] = useState('')
  const [editCep, setEditCep] = useState('')
  const [loadingCep, setLoadingCep] = useState(false)
  const [cepFeedback, setCepFeedback] = useState<string | null>(null)
  const [editObs, setEditObs] = useState('')
  const [editStatus, setEditStatus] = useState<StatusPaciente>('Ativo')
  const [editOrigem, setEditOrigem] = useState('')
  const [editMotivo, setEditMotivo] = useState('')
  const [editLimitacoes, setEditLimitacoes] = useState('')
  const [editTratamentos, setEditTratamentos] = useState('')
  const [editResultado, setEditResultado] = useState('')
  const [editDiagnostico, setEditDiagnostico] = useState('')
  const [editGenero, setEditGenero] = useState('')
  const [editQueixaDorOnde, setEditQueixaDorOnde] = useState('')
  const [editAtividadeFisica, setEditAtividadeFisica] = useState('')
  const [editFrequenciaSemanal, setEditFrequenciaSemanal] = useState('')
  const [editDuracaoTreino, setEditDuracaoTreino] = useState('')
  const [editControleAlimentar, setEditControleAlimentar] = useState('')
  const [editQuemIndicou, setEditQuemIndicou] = useState('')
  const [savingDados, setSavingDados] = useState(false)
  const [activating, setActivating] = useState(false)
  const [abaPendente, setAbaPendente] = useState<SecaoPrincipal | null>(null)

  // Detecção de alterações não salvas na aba Dados Pessoais
  const dadosIniciaisRef = useRef<string>('')
  const snapshotDadosPessoais = montarSnapshotDadosPessoais({
    nome: editNome,
    cpf: editCpf,
    data_nascimento: editDataNasc,
    telefone: editTelefone,
    email: editEmail,
    endereco: editEndereco,
    endereco_rua: editRua,
    endereco_numero: editNumero,
    endereco_complemento: editComplemento,
    endereco_bairro: editBairro,
    endereco_cidade: editCidade,
    endereco_estado: editEstado,
    endereco_cep: editCep,
    observacoes: editObs,
    status: editStatus,
    origem_como_chegou: editOrigem,
    motivo_procura: editMotivo,
    limitacoes_incomodo: editLimitacoes,
    tratamentos_anteriores: editTratamentos,
    resultado_esperado: editResultado,
    diagnostico_medico: editDiagnostico,
    genero: editGenero,
    queixa_dor_onde: editQueixaDorOnde,
    atividade_fisica: editAtividadeFisica,
    frequencia_semanal: editFrequenciaSemanal,
    duracao_treino: editDuracaoTreino,
    controle_alimentar: editControleAlimentar,
    quem_indicou: editQuemIndicou,
  })
  const dadosPessoaisSujos =
    Boolean(paciente) && !loading && snapshotDadosPessoais !== dadosIniciaisRef.current

  // Bloqueia saída da rota (links internos, fechamento/refresh da aba) com dados não salvos
  const { isBlocked, confirmLeave, cancelLeave } = useNavigationBlocker({
    when: dadosPessoaisSujos && !savingDados,
    message:
      'Você alterou dados do paciente que ainda não foram salvos. Se sair agora, as alterações não salvas serão perdidas. Deseja realmente sair?',
  })

  const trocarSecaoPrincipal = (val: SecaoPrincipal) => {
    setSecaoPrincipal(val)
    const newParams = new URLSearchParams(searchParams)
    newParams.set('secao', val)
    newParams.delete('tab')
    setSearchParams(newParams, { replace: true })
  }

  // Abre o modal de perfil do paciente via clic no nome (visualização apenas leitura).
  // Passo opcional de edição: se dados pessoais foram alterados sem salvar,
  // pede confirmação antes de abrir o formulário de edição.
  const abrirPerfil = () => setPerfilModalOpen(true)

  const abrirEdicaoPerfil = () => {
    if (dadosPessoaisSujos) {
      setAbaPendente('dados')
      setPerfilModalOpen(false)
      return
    }
    setPerfilModalOpen(false)
    setPerfilEdicaoModalOpen(true)
    trocarSecaoPrincipal('dados')
  }

  // Botão EDITAR: abre a janela rápida do formulário de cadastro inicial
  // (pré-cadastro/anamnese preenchido pelo próprio paciente).
  const abrirEdicaoCadastroInicial = () => {
    if (dadosPessoaisSujos) {
      setAbaPendente('dados')
      setPerfilModalOpen(false)
      return
    }
    setPerfilModalOpen(false)
    setEdicaoCadastroInicialOpen(true)
  }

  const aoSalvarCadastroInicial = (atualizado: PacienteRecord) => {
    setPaciente(atualizado)
    sincronizarEstadosDePaciente(atualizado)
    dadosIniciaisRef.current = montarSnapshotDadosPessoais(atualizado)
  }

  const sincronizarEstadosDePaciente = (p: PacienteRecord) => {
    setEditNome(p.nome || '')
    setEditCpf(p.cpf || '')
    setEditDataNasc(p.data_nascimento ? p.data_nascimento.substring(0, 10) : '')
    setEditTelefone(p.telefone || '')
    setEditEmail(p.email || '')
    setEditEndereco(p.endereco || '')
    setEditRua(p.endereco_rua || '')
    setEditNumero(p.endereco_numero || '')
    setEditComplemento(p.endereco_complemento || '')
    setEditBairro(p.endereco_bairro || '')
    setEditCidade(p.endereco_cidade || '')
    setEditEstado(p.endereco_estado || '')
    setEditCep(p.endereco_cep || '')
    setCepFeedback(null)
    setEditObs(p.observacoes || '')
    setEditStatus((p.status || 'Ativo') as StatusPaciente)
    setEditOrigem(p.origem_como_chegou || '')
    setEditMotivo(p.motivo_procura || '')
    setEditLimitacoes(p.limitacoes_incomodo || '')
    setEditTratamentos(p.tratamentos_anteriores || '')
    setEditResultado(p.resultado_esperado || '')
    setEditDiagnostico(p.diagnostico_medico || '')
    setEditGenero(p.genero || '')
    setEditQueixaDorOnde(p.queixa_dor_onde || '')
    setEditAtividadeFisica(p.atividade_fisica || '')
    setEditFrequenciaSemanal(p.frequencia_semanal || '')
    setEditDuracaoTreino(p.duracao_treino || '')
    setEditControleAlimentar(p.controle_alimentar || '')
    setEditQuemIndicou(p.quem_indicou || '')
  }

  const loadData = async () => {
    if (!id) return
    try {
      setLoading(true)
      const p = await getPacienteById(id)
      setPaciente(p)
      sincronizarEstadosDePaciente(p)
      dadosIniciaisRef.current = montarSnapshotDadosPessoais(p)

      // Timeline
      const t = await getTimelineByPaciente(id)
      setTimeline(t)

      // Avaliações
      const avs = await getAvaliacoesByPaciente(id)
      setAvaliacoes(avs)

      // Programas de Exercícios
      try {
        const { getProgramasByPaciente } = await import('@/services/programas')
        const progs = await getProgramasByPaciente(id)
        setProgramasPaciente(progs)
      } catch (errProgs) {
        console.warn('Erro ao carregar programas do paciente:', errProgs)
      }

      // Evoluções
      try {
        const { getEvolucoesByPaciente } = await import('@/services/evolucoes')
        const evos = await getEvolucoesByPaciente(id)
        setEvolucoesPaciente(evos)
      } catch (errEvos) {
        console.warn('Erro ao carregar evoluções do paciente:', errEvos)
      }
    } catch (err) {
      console.error('Erro ao carregar paciente:', err)
      toast({
        title: 'Paciente não encontrado',
        description: 'Não foi possível carregar as informações deste prontuário.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [id])

  // Sincroniza a seção quando a URL muda (?secao=...; ?tab= segue aceito como alias legado).
  useEffect(() => {
    const alvo = [searchParams.get('secao'), searchParams.get('tab')].find(
      (v) => v && (SECOES_VALIDAS as readonly string[]).includes(v),
    ) as SecaoPrincipal | undefined
    if (alvo) {
      setSecaoPrincipal(alvo)
    }
  }, [searchParams])

  // Contadores por seção (badges da régua); Timeline e Evoluções sempre mostram.
  const contagemSecao = (secao: SecaoPrincipal): number | null => {
    switch (secao) {
      case 'timeline':
        return timeline.length
      case 'evolucoes':
        return evolucoesPaciente.length
      case 'programas':
        return programasPaciente.length
      case 'avaliacoes':
        return (
          avaliacoes.fisio.length +
          avaliacoes.personal.length +
          avaliacoes.nutri.length +
          avaliacoes.medico.length
        )
      default:
        return null
    }
  }

  // Realtime timeline e evolucoes
  useRealtime('timeline', () => {
    if (id) {
      getTimelineByPaciente(id)
        .then(setTimeline)
        .catch(() => {})
    }
  })

  useRealtime('evolucoes', () => {
    if (id) {
      import('@/services/evolucoes').then(({ getEvolucoesByPaciente }) => {
        getEvolucoesByPaciente(id)
          .then(setEvolucoesPaciente)
          .catch(() => {})
      })
    }
  })

  const toggleNode = (nodeId: string) => {
    setExpandedNodes((prev) => ({ ...prev, [nodeId]: !prev[nodeId] }))
  }

  const handleAtivarCadastroEIrProntuario = async () => {
    if (!paciente) return
    try {
      setActivating(true)
      await ativarCadastroPaciente(paciente.id)
      setPaciente((prev) => (prev ? { ...prev, status: 'Ativo' } : prev))
      toast({
        title: 'Cadastro ativado com sucesso!',
        description: 'Redirecionando automaticamente para abertura do prontuário...',
      })

      // Verificar se já existe rascunho aberto no servidor para este paciente
      try {
        const { getRascunhoAbertoPorPaciente } = await import('@/services/avaliacoes')
        const rascunhoAberto = await getRascunhoAbertoPorPaciente('Fisioterapia', paciente.id)
        if (rascunhoAberto?.id) {
          navigate(
            `/prontuarios/novo?paciente=${paciente.id}&especialidade=Fisioterapia&edit=${rascunhoAberto.id}`,
          )
          return
        }
      } catch {
        /* intentionally ignored */
      }

      // Redireciona imediatamente para nova avaliação/prontuário com dados do pré-cadastro
      navigate(`/prontuarios/novo?paciente=${paciente.id}&especialidade=Fisioterapia`)
    } catch (err: any) {
      console.error('Erro ativando paciente:', err)
      toast({
        title: 'Erro ao ativar cadastro',
        description: err?.message || 'Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setActivating(false)
    }
  }

  const handleCepChange = async (val: string) => {
    const raw = val.replace(/\D/g, '').slice(0, 8)
    const formatted = raw.length > 5 ? `${raw.slice(0, 5)}-${raw.slice(5)}` : raw
    setEditCep(formatted)
    setCepFeedback(null)

    if (raw.length === 8) {
      setLoadingCep(true)
      try {
        const res = await fetch(`https://viacep.com.br/ws/${raw}/json/`)
        if (res.ok) {
          const data = await res.json()
          if (!data.erro) {
            if (data.logradouro) setEditRua(data.logradouro)
            if (data.bairro) setEditBairro(data.bairro)
            if (data.localidade) setEditCidade(data.localidade)
            if (data.uf) setEditEstado(String(data.uf).toUpperCase())
            setCepFeedback('Endereço localizado pelo CEP!')
          } else {
            setCepFeedback('CEP não localizado.')
          }
        }
      } catch {
        setCepFeedback('Falha ao consultar CEP.')
      } finally {
        setLoadingCep(false)
      }
    }
  }

  const handleSaveDadosPessoais = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!id || !paciente) return

    try {
      setSavingDados(true)
      const enderecoMontado = formatarEnderecoCompleto({
        endereco: editEndereco.trim() || undefined,
        endereco_rua: editRua.trim() || undefined,
        endereco_numero: editNumero.trim() || undefined,
        endereco_complemento: editComplemento.trim() || undefined,
        endereco_bairro: editBairro.trim() || undefined,
        endereco_cidade: editCidade.trim() || undefined,
        endereco_estado: editEstado.trim() ? editEstado.trim().toUpperCase() : undefined,
        endereco_cep: editCep.trim() || undefined,
      })

      const updated = await updatePaciente(id, {
        nome: editNome.trim(),
        cpf: editCpf.trim() || undefined,
        data_nascimento: editDataNasc ? `${editDataNasc} 00:00:00.000Z` : undefined,
        telefone: editTelefone.trim() || undefined,
        email: editEmail.trim() || undefined,
        endereco: enderecoMontado || undefined,
        endereco_rua: editRua.trim() || undefined,
        endereco_numero: editNumero.trim() || undefined,
        endereco_complemento: editComplemento.trim() || undefined,
        endereco_bairro: editBairro.trim() || undefined,
        endereco_cidade: editCidade.trim() || undefined,
        endereco_estado: editEstado.trim() ? editEstado.trim().toUpperCase() : undefined,
        endereco_cep: editCep.trim() || undefined,
        observacoes: editObs.trim() || undefined,
        status: editStatus,
        origem_como_chegou: editOrigem.trim() || undefined,
        motivo_procura: editMotivo.trim() || undefined,
        limitacoes_incomodo: editLimitacoes.trim() || undefined,
        tratamentos_anteriores: editTratamentos.trim() || undefined,
        resultado_esperado: editResultado.trim() || undefined,
        diagnostico_medico: editDiagnostico.trim() || undefined,
        genero: editGenero.trim() || undefined,
        queixa_dor_onde: editQueixaDorOnde.trim() || undefined,
        atividade_fisica: editAtividadeFisica.trim() || undefined,
        frequencia_semanal: editFrequenciaSemanal.trim() || undefined,
        duracao_treino: editDuracaoTreino.trim() || undefined,
        controle_alimentar: editControleAlimentar.trim() || undefined,
        quem_indicou: editQuemIndicou.trim() || undefined,
      })
      // Re-sincroniza os campos com o que o servidor gravou e zera o estado "sujo"
      setPaciente(updated)
      sincronizarEstadosDePaciente(updated)
      dadosIniciaisRef.current = montarSnapshotDadosPessoais(updated)
      toast({
        title: 'Dados salvos com sucesso!',
        description: 'O prontuário do paciente foi atualizado.',
      })
    } catch (err: any) {
      // Em caso de falha, NÃO limpa o formulário: o que foi digitado permanece na tela
      console.error('Erro salvando dados pessoais do paciente:', err)
      toast({
        title: 'Não foi possível salvar os dados',
        description: traduzirErroSalvamento(getErrorMessage(err), 'os dados do paciente'),
        variant: 'destructive',
      })
    } finally {
      setSavingDados(false)
    }
  }

  if (loading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-[#C9A46A]" />
        <span className="text-sm text-[#73574A] font-medium">Carregando prontuário...</span>
      </div>
    )
  }

  if (!paciente) {
    return (
      <div className="text-center py-24 space-y-4">
        <h2 className="text-xl font-bold text-gray-800">Paciente não encontrado</h2>
        <Button onClick={() => navigate('/pacientes')} variant="outline">
          Voltar para lista de pacientes
        </Button>
      </div>
    )
  }

  // Especialidades avaliadas (chips)
  const espAvaliadas: Especialidade[] = []
  if (avaliacoes.fisio.length > 0) espAvaliadas.push('Fisioterapia')
  if (avaliacoes.personal.length > 0) espAvaliadas.push('Personal')
  if (avaliacoes.nutri.length > 0) espAvaliadas.push('Nutrição')
  if (avaliacoes.medico.length > 0) espAvaliadas.push('Médico')

  return (
    <div className="space-y-6">
      {/* Aviso: saída da rota com dados não salvos */}
      <ModalAlertaSaida
        open={isBlocked}
        title="Dados do paciente não salvos"
        description="Você alterou informações no formulário de Dados Pessoais que ainda não foram salvas no servidor. Se sair agora, as alterações não salvas serão perdidas. Deseja realmente sair?"
        confirmText="Sim, sair sem salvar"
        cancelText="Continuar editando"
        onConfirm={confirmLeave}
        onCancel={cancelLeave}
      />

      {/* Aviso: troca de seção com dados não salvos */}
      <ModalAlertaSaida
        open={!!abaPendente}
        title="Dados do paciente não salvos"
        description="Você alterou informações neste formulário que ainda não foram salvas. Trocar de aba agora pode descartar o que foi digitado. Deseja realmente trocar de aba?"
        confirmText="Sim, trocar de aba"
        cancelText="Continuar editando"
        onConfirm={() => {
          const alvo = abaPendente
          setAbaPendente(null)
          if (alvo) trocarSecaoPrincipal(alvo)
        }}
        onCancel={() => setAbaPendente(null)}
      />

      {/* Back button */}
      <div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/pacientes')}
          className="text-xs text-gray-500 hover:text-gray-900 -ml-2 rounded-xl"
        >
          <ArrowLeft className="h-4 w-4 mr-1.5" /> Voltar para Pacientes
        </Button>
      </div>

      {/* Header Block */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-100 shadow-sm relative overflow-hidden">
        <div className="flex flex-col justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
            <Avatar className="h-20 w-20 rounded-2xl bg-gradient-to-tr from-[#C9A46A] to-[#B87355] text-white font-bold text-2xl shadow-md border-2 border-white shrink-0">
              <AvatarFallback className="bg-gradient-to-tr from-[#C9A46A] to-[#B87355] text-[#33221C] font-bold">
                {getInitials(paciente.nome)}
              </AvatarFallback>
            </Avatar>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className={
                    paciente.status === 'Pré-cadastro'
                      ? 'bg-amber-50 text-amber-900 border-amber-300 font-bold text-xs shadow-2xs'
                      : paciente.status === 'Ativo'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 text-xs'
                        : 'bg-gray-100 text-gray-600 border-gray-200 text-xs'
                  }
                >
                  {paciente.status === 'Pré-cadastro' ? '⚡ Pré-cadastro' : paciente.status}
                </Badge>
              </div>

              <button
                type="button"
                onClick={abrirPerfil}
                className="group/nome inline-flex max-w-full items-center gap-1.5 rounded-xl px-2 -mx-2 py-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A46A] focus-visible:ring-offset-2"
                title="Abrir perfil do paciente"
              >
                <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight group-hover/nome:underline group-hover/nome:decoration-[#C9A46A] group-hover/nome:decoration-2 group-hover/nome:underline-offset-4 group-hover/nome:text-[#8C6527] transition-colors">
                  {paciente.nome}
                </h1>
                <PencilIcon
                  className="h-4 w-4 shrink-0 text-[#C9A46A] opacity-0 transition-opacity group-hover/nome:opacity-100"
                  aria-hidden="true"
                />
                <span className="sr-only">(abre o perfil de {paciente.nome})</span>
              </button>

              {/* Specialty Chips */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mr-1">
                  Atendimentos:
                </span>
                {espAvaliadas.length === 0 ? (
                  <span className="text-xs text-gray-400 italic">Nenhuma avaliação realizada</span>
                ) : (
                  espAvaliadas.map((esp) => {
                    const style = ESPECIALIDADE_COLORS[esp]
                    return (
                      <span
                        key={esp}
                        className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${style.badge}`}
                      >
                        {esp}
                      </span>
                    )
                  })
                )}
              </div>
            </div>
          </div>

          {/* Dados pessoais do paciente (CPF, telefone, e-mail, endereço)
              — exibidos acima dos botões de ação */}
          <div className="flex flex-wrap items-center gap-y-1 gap-x-4 text-xs text-gray-600">
            <span className="font-mono">CPF: {formatCPF(paciente.cpf)}</span>
            {paciente.telefone && (
              <span className="flex items-center gap-1">
                <Phone className="h-3 w-3 text-gray-400" />
                {formatTelefone(paciente.telefone)}
              </span>
            )}
            {paciente.email && (
              <span className="flex items-center gap-1">
                <Mail className="h-3 w-3 text-gray-400" />
                {paciente.email}
              </span>
            )}
            {(formatarEnderecoCompleto(paciente) || paciente.endereco) && (
              <span className="flex items-center gap-1">
                <MapPin className="h-3 w-3 text-gray-400" />
                {formatarEnderecoCompleto(paciente) || paciente.endereco}
              </span>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            {paciente.status === 'Pré-cadastro' && (
              <Button
                onClick={handleAtivarCadastroEIrProntuario}
                disabled={activating}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl h-10 px-4 text-xs shadow-sm flex items-center gap-1.5 border border-emerald-500/40"
              >
                {activating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Ativando...
                  </>
                ) : (
                  <>
                    <UserCheck className="h-4 w-4" /> Ativar Cadastro & Abrir Prontuário
                  </>
                )}
              </Button>
            )}

            {isAdmin && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setMergeModalOpen(true)}
                className="rounded-xl h-10 px-3.5 text-xs font-semibold border-purple-300/80 bg-purple-50/70 text-purple-900 hover:bg-purple-100/70 flex items-center gap-1.5 shadow-2xs"
                title="Mesclar este paciente com outro cadastro duplicado (somente Administradores)"
              >
                <GitMerge className="h-4 w-4 text-purple-700" />
                Mesclar Cadastro
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              onClick={() => setImportAvaliacaoModalOpen(true)}
              className="rounded-xl h-10 px-3.5 text-xs font-semibold border-[#C9A46A]/80 bg-[#FAF7F1] text-[#73574A] hover:bg-[#F3EAD9] flex items-center gap-1.5 shadow-2xs"
              title="Importar avaliação e histórico de evolução deste paciente a partir de planilha .xlsx"
            >
              <FileSpreadsheet className="h-4 w-4 text-[#8C6527]" />
              Importar Avaliação (Planilha)
            </Button>

            <Button
              onClick={() => setConsultaModalOpen(true)}
              variant="outline"
              className="rounded-xl h-10 px-3.5 text-xs font-semibold border-gray-200 hover:bg-gray-50 flex items-center gap-1.5"
            >
              <Calendar className="h-4 w-4 text-blue-600" />
              Agendar Consulta
            </Button>
            <Button
              onClick={() => navigate(`/programas/novo?paciente=${paciente.id}`)}
              variant="outline"
              className="rounded-xl h-10 px-3.5 text-xs font-semibold border-[#E9E1D2] hover:bg-[#FAF7F1] text-[#8C6527] flex items-center gap-1.5"
            >
              <Dumbbell className="h-4 w-4" />
              Montar Programa
            </Button>
            <Button
              onClick={async () => {
                try {
                  const { getRascunhoAbertoPorPaciente } = await import('@/services/avaliacoes')
                  const rascunho = await getRascunhoAbertoPorPaciente('Fisioterapia', paciente.id)
                  if (rascunho?.id) {
                    navigate(
                      `/prontuarios/novo?paciente=${paciente.id}&especialidade=Fisioterapia&edit=${rascunho.id}`,
                    )
                    return
                  }
                } catch {
                  /* intentionally ignored */
                }
                navigate(`/prontuarios/novo?paciente=${paciente.id}&especialidade=Fisioterapia`)
              }}
              className="bg-gradient-to-r from-[#C9A46A] via-[#B88E52] to-[#A37839] hover:brightness-105 text-[#33221C] rounded-xl h-10 px-4 text-xs font-semibold shadow-sm flex items-center gap-1.5 border border-[#DFBF8E]/40"
            >
              <Plus className="h-4 w-4 text-[#33221C]" />
              Nova Avaliação
            </Button>
          </div>
        </div>

        {/* Régua de navegação principal (4 seções) — posicionada
           imediatamente após os botões de ação e ANTES dos banners
           de Pré-cadastro / Anamnese Inicial */}
        <div
          className="mt-6 bg-white rounded-2xl p-1.5 border border-[#E3C89A]/60 shadow-xs flex flex-wrap items-center gap-1"
          role="group"
          aria-label="Seção do prontuário"
        >
          {ITENS_REGUA.map(({ valor, rotulo, icone: Icone }) => (
            <button
              key={valor}
              type="button"
              aria-pressed={secaoPrincipal === valor}
              onClick={() => trocarSecaoPrincipal(valor)}
              className={`inline-flex items-center gap-1.5 rounded-xl h-9 px-3 sm:px-4 text-xs sm:text-sm font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A46A] focus-visible:ring-offset-2 ${
                secaoPrincipal === valor
                  ? 'bg-[#1E2530] text-white shadow-xs'
                  : 'text-[#5C4033] hover:bg-[#F3EAD9]'
              }`}
            >
              <Icone className="h-3.5 w-3.5" />
              {rotulo}
              {contagemSecao(valor) > 0 && (
                <span
                  className={`text-[11px] px-2 py-0.5 rounded-full font-bold ${
                    secaoPrincipal === valor
                      ? 'bg-white/20 text-white'
                      : 'bg-[#F0E3CC] text-[#8C6527]'
                  }`}
                >
                  {contagemSecao(valor)}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Banner de Autorização de Ativação para Pacientes em Pré-cadastro */}
        {paciente.status === 'Pré-cadastro' && (
          <div className="mt-6 p-5 rounded-2xl bg-amber-50/90 border-2 border-amber-300 space-y-3.5 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-500 text-white font-bold text-xs">
                    ⚡
                  </span>
                  <h4 className="font-bold text-base text-amber-950">
                    Autorização de Ativação de Cadastro
                  </h4>
                  <Badge
                    variant="outline"
                    className="bg-amber-100 text-amber-900 border-amber-300 text-xs font-bold"
                  >
                    Pendente de Ativação
                  </Badge>
                </div>
                <p className="text-xs text-amber-900/90 leading-relaxed max-w-2xl">
                  Esta paciente preencheu a ficha de pré-avaliação online. Clique em{' '}
                  <strong>"Ativar Cadastro & Abrir Prontuário"</strong> para autorizar o cadastro na
                  clínica e iniciar imediatamente o preenchimento da avaliação com os dados já
                  integrados.
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <Button
                  onClick={handleAtivarCadastroEIrProntuario}
                  disabled={activating}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs h-10 px-5 rounded-xl shadow-md flex items-center gap-2 border border-emerald-500"
                >
                  {activating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Ativando...
                    </>
                  ) : (
                    <>
                      <UserCheck className="h-4 w-4" /> Ativar Cadastro & Abrir Prontuário →
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Banner de Pré-Cadastro / Respostas da Anamnese Inicial */}
        {(paciente.motivo_procura ||
          paciente.origem_como_chegou ||
          paciente.queixa_dor_onde ||
          paciente.atividade_fisica ||
          paciente.ficha_pre_cadastro ||
          paciente.status === 'Pré-cadastro') && (
          <div className="mt-6 p-4 rounded-2xl bg-[#FAF5EE] border border-[#E3C89A]/70 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#C9A46A] text-white font-bold text-xs">
                  ✓
                </span>
                <h4 className="font-bold text-sm text-[#33221C]">
                  Respostas da Anamnese Inicial / Formulário de Cadastro
                </h4>
                {paciente.origem_como_chegou && (
                  <Badge
                    variant="outline"
                    className="text-[11px] bg-white border-[#C9A46A]/50 text-[#8C6527]"
                  >
                    Origem: {paciente.origem_como_chegou}
                  </Badge>
                )}
                {paciente.genero && (
                  <Badge
                    variant="outline"
                    className="text-[11px] bg-white border-gray-200 text-gray-700"
                  >
                    {paciente.genero}
                  </Badge>
                )}
              </div>
              <Button
                size="sm"
                onClick={async () => {
                  try {
                    const { getRascunhoAbertoPorPaciente } = await import('@/services/avaliacoes')
                    const rascunho = await getRascunhoAbertoPorPaciente('Fisioterapia', paciente.id)
                    if (rascunho?.id) {
                      navigate(
                        `/prontuarios/novo?paciente=${paciente.id}&especialidade=Fisioterapia&edit=${rascunho.id}`,
                      )
                      return
                    }
                  } catch {
                    /* intentionally ignored */
                  }
                  navigate(`/prontuarios/novo?paciente=${paciente.id}&especialidade=Fisioterapia`)
                }}
                className="bg-[#C9A46A] hover:bg-[#B88E52] text-[#33221C] font-bold text-xs h-8 px-3 rounded-xl shadow-2xs self-start sm:self-auto"
              >
                Abrir Prontuário com estes Dados →
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs text-[#5C4033] pt-1">
              {paciente.motivo_procura && (
                <div className="p-3 rounded-xl bg-white/90 border border-[#E9E1D2]/80 space-y-1">
                  <span className="font-bold text-[#8C6527] block">Motivo / Queixa Principal:</span>
                  <p className="text-gray-700 leading-relaxed">{paciente.motivo_procura}</p>
                </div>
              )}
              {(paciente.queixa_dor_onde || paciente.limitacoes_incomodo) && (
                <div className="p-3 rounded-xl bg-white/90 border border-[#E9E1D2]/80 space-y-1">
                  <span className="font-bold text-[#8C6527] block">Local da Dor / Limitações:</span>
                  <p className="text-gray-700 leading-relaxed">
                    {paciente.queixa_dor_onde || paciente.limitacoes_incomodo}
                  </p>
                </div>
              )}
              {paciente.atividade_fisica && (
                <div className="p-3 rounded-xl bg-white/90 border border-[#E9E1D2]/80 space-y-1">
                  <span className="font-bold text-[#8C6527] block">
                    Atividade Física Praticada:
                  </span>
                  <p className="text-gray-700 leading-relaxed">
                    {paciente.atividade_fisica}
                    {paciente.frequencia_semanal ? ` (${paciente.frequencia_semanal})` : ''}
                    {paciente.duracao_treino ? ` - ${paciente.duracao_treino}` : ''}
                  </p>
                </div>
              )}
              {paciente.controle_alimentar && (
                <div className="p-3 rounded-xl bg-white/90 border border-[#E9E1D2]/80 space-y-1">
                  <span className="font-bold text-[#8C6527] block">
                    Controle Alimentar / Dieta:
                  </span>
                  <p className="text-gray-700 leading-relaxed">{paciente.controle_alimentar}</p>
                </div>
              )}
              {paciente.quem_indicou && (
                <div className="p-3 rounded-xl bg-white/90 border border-[#E9E1D2]/80 space-y-1">
                  <span className="font-bold text-[#8C6527] block">Indicado por:</span>
                  <p className="text-gray-700 leading-relaxed">{paciente.quem_indicou}</p>
                </div>
              )}
              {paciente.observacoes_formulario && (
                <div className="p-3 rounded-xl bg-white/90 border border-[#E9E1D2]/80 space-y-1">
                  <span className="font-bold text-[#8C6527] block">Observações do Paciente:</span>
                  <p className="text-gray-700 leading-relaxed">{paciente.observacoes_formulario}</p>
                </div>
              )}
              {paciente.tratamentos_anteriores && (
                <div className="p-3 rounded-xl bg-white/90 border border-[#E9E1D2]/80 space-y-1">
                  <span className="font-bold text-[#8C6527] block">Tratamentos Anteriores:</span>
                  <p className="text-gray-700 leading-relaxed">{paciente.tratamentos_anteriores}</p>
                </div>
              )}
              {paciente.resultado_esperado && (
                <div className="p-3 rounded-xl bg-white/90 border border-[#E9E1D2]/80 space-y-1">
                  <span className="font-bold text-[#8C6527] block">Resultado Esperado:</span>
                  <p className="text-gray-700 leading-relaxed">{paciente.resultado_esperado}</p>
                </div>
              )}
              {paciente.diagnostico_medico && (
                <div className="p-3 rounded-xl bg-white/90 border border-[#E9E1D2]/80 space-y-1">
                  <span className="font-bold text-[#8C6527] block">
                    Diagnóstico Médico Informado:
                  </span>
                  <p className="text-gray-700 leading-relaxed">{paciente.diagnostico_medico}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Conteúdo da régua principal */}
      {secaoPrincipal === 'timeline' && (
        <div className="mt-4 bg-white rounded-3xl p-6 sm:p-8 border border-gray-100 shadow-sm">
          <div className="flex items-center justify-between mb-6 pb-4 border-b border-gray-100">
            <div>
              <h2 className="text-lg font-bold text-gray-900">Histórico do Paciente</h2>
              <p className="text-xs text-gray-400">
                Visualização unificada de consultas, avaliações multidisciplinares e notas.
              </p>
            </div>
          </div>

          {timeline.length === 0 ? (
            <div className="text-center py-12 border border-dashed border-gray-200 rounded-2xl bg-gray-50/50">
              <Clock className="h-8 w-8 text-gray-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-gray-600">
                Nenhum evento registrado na timeline.
              </p>
              <p className="text-xs text-gray-400 mt-1">
                Ao agendar uma consulta ou concluir uma avaliação, o registro aparecerá aqui.
              </p>
            </div>
          ) : (
            <div className="relative pl-6 sm:pl-8 space-y-6 before:absolute before:left-3 sm:before:left-4 before:top-3 before:bottom-3 before:w-0.5 before:bg-gray-200">
              {timeline.map((item, index) => {
                const esp = item.especialidade || 'Fisioterapia'
                const colorConfig = ESPECIALIDADE_COLORS[esp] || ESPECIALIDADE_COLORS.Fisioterapia
                const isExpanded = !!expandedNodes[item.id]

                return (
                  <div
                    key={item.id}
                    className="relative group transition-all"
                    style={{ animationDelay: `${index * 80}ms` }}
                  >
                    {/* Timeline Dot with specialty color */}
                    <span
                      className="absolute -left-6 sm:-left-8 top-1.5 h-6 w-6 rounded-full border-4 border-white shadow-sm flex items-center justify-center"
                      style={{ backgroundColor: colorConfig.hex }}
                    />

                    <div
                      onClick={() => toggleNode(item.id)}
                      className="bg-gray-50/60 hover:bg-gray-50 border border-gray-100 hover:border-gray-200 rounded-2xl p-4 transition-all cursor-pointer"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {item.especialidade && (
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${colorConfig.badge}`}
                            >
                              {item.especialidade}
                            </span>
                          )}
                          <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                            {item.tipo}
                          </span>
                          <span className="text-xs text-gray-400">•</span>
                          <span className="text-xs text-gray-500 font-medium">
                            {formatDataHoraPTBR(item.data_evento)}
                          </span>
                        </div>

                        <div className="flex items-center gap-1 text-xs text-gray-400">
                          <span>{isExpanded ? 'Recolher' : 'Ver detalhes'}</span>
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </div>
                      </div>

                      <h3 className="text-sm font-bold text-gray-900 mt-2">{item.titulo}</h3>

                      {/* Excerpt */}
                      {!isExpanded && item.conteudo && (
                        <p className="text-xs text-gray-600 mt-1 line-clamp-2">{item.conteudo}</p>
                      )}

                      {/* Expanded full content */}
                      {isExpanded && item.conteudo && (
                        <div className="mt-3 pt-3 border-t border-gray-200/60 text-xs sm:text-sm text-gray-700 whitespace-pre-wrap leading-relaxed animate-in fade-in duration-200 bg-white p-3.5 rounded-xl border border-gray-100">
                          {item.conteudo}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {secaoPrincipal === 'evolucoes' && (
        <div className="mt-4">
          <SecaoEvolucoes
            pacienteId={paciente.id}
            avaliacaoId=""
            especialidade={
              avaliacoes.fisio[0]?.especialidade ||
              avaliacoes.personal[0]?.especialidade ||
              'Fisioterapia'
            }
            pacienteNome={paciente.nome}
          />
        </div>
      )}

      {/* Conteúdo das seções Programas, Avaliações e Dados Pessoais (navegação pela régua) */}
      {secaoPrincipal === 'programas' && (
        <div className="mt-4">
          <TabsContent value="programas" className="pt-0">
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-100 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-100">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">
                    Programas de Acompanhamento / Periodização
                  </h3>
                  <p className="text-xs text-gray-400">
                    Planejamento de treino fatiado em semanas, objetivos e mensuração de cargas.
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => navigate(`/programas/novo?paciente=${paciente.id}`)}
                  className="bg-gradient-to-r from-[#C9A46A] to-[#B88E52] hover:brightness-105 text-[#33221C] font-bold text-xs rounded-xl h-8 px-3 shadow-2xs flex items-center gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" /> Montar Novo Programa
                </Button>
              </div>

              {programasPaciente.length === 0 ? (
                <div className="text-center py-12 border border-dashed border-gray-200 rounded-2xl bg-gray-50/50 space-y-2">
                  <Dumbbell className="h-8 w-8 text-gray-300 mx-auto" />
                  <p className="text-sm font-semibold text-gray-700">
                    Nenhum programa de periodização montado para este aluno ainda.
                  </p>
                  <p className="text-xs text-gray-400 max-w-sm mx-auto">
                    Crie um programa definindo a duração em semanas, os objetivos com tempo e a
                    grade de treinos.
                  </p>
                  <Button
                    onClick={() => navigate(`/programas/novo?paciente=${paciente.id}`)}
                    className="bg-[#C9A46A] text-[#33221C] font-bold text-xs rounded-xl h-8 px-4 mt-2"
                  >
                    Criar Programa de Exercícios
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {programasPaciente.map((prog) => {
                    const statusCor =
                      prog.status === 'ativo'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : prog.status === 'rascunho'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-gray-100 text-gray-700 border-gray-200'

                    return (
                      <div
                        key={prog.id}
                        onClick={() => navigate(`/programas/${prog.id}`)}
                        className="p-5 rounded-2xl border border-gray-200 hover:border-[#C9A46A] bg-white hover:shadow-xs transition-all cursor-pointer space-y-3 group"
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${statusCor}`}
                          >
                            {prog.status}
                          </span>
                          <span className="text-xs text-[#8C6527] font-semibold group-hover:underline">
                            Abrir Grade →
                          </span>
                        </div>

                        <div>
                          <h4 className="text-sm font-bold text-gray-900 group-hover:text-[#8C6527]">
                            {prog.nome}
                          </h4>
                          <p className="text-xs text-gray-500 mt-0.5">
                            Duração: {prog.total_periodos} {prog.unidade_duracao} • Criado em{' '}
                            {formatDataPTBR(prog.created)}
                          </p>
                        </div>

                        {prog.observacoes && (
                          <p className="text-[11px] text-gray-600 line-clamp-2 bg-gray-50 p-2 rounded-xl">
                            {prog.observacoes}
                          </p>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </TabsContent>
        </div>
      )}
      {secaoPrincipal === 'avaliacoes' && (
        <div className="mt-4">
          <TabsContent value="avaliacoes" className="pt-0 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Fisioterapia */}
              <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600 font-bold text-xs">
                        F
                      </span>
                      <h4 className="font-bold text-gray-900">Fisioterapia</h4>
                    </div>
                    <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                      {avaliacoes.fisio.length} avaliação(ões)
                    </Badge>
                  </div>

                  {avaliacoes.fisio.length === 0 ? (
                    <p className="text-xs text-gray-400 py-4">
                      Nenhuma avaliação de fisioterapia registrada.
                    </p>
                  ) : (
                    <div className="space-y-2 mt-3">
                      {avaliacoes.fisio.map((av) => (
                        <div
                          key={av.id}
                          onClick={() => navigate(`/prontuarios/${av.id}?esp=Fisioterapia`)}
                          className="p-3 rounded-xl border border-gray-100 hover:border-blue-200 bg-gray-50/50 hover:bg-blue-50/30 transition-all cursor-pointer flex items-center justify-between"
                        >
                          <div>
                            <p className="text-xs font-bold text-gray-800">
                              {formatDataPTBR(av.created)}
                            </p>
                            <p className="text-[11px] text-gray-500 truncate max-w-xs">
                              {av.queixa_principal || 'Sem queixa informada'}
                            </p>
                          </div>
                          <Badge
                            className={
                              av.status === 'Concluída'
                                ? 'bg-emerald-100 text-emerald-800 text-[10px]'
                                : 'bg-amber-100 text-amber-800 text-[10px]'
                            }
                          >
                            {av.status}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {(() => {
                  const rascunhoFisio = avaliacoes.fisio.find((a) => a.status === 'Rascunho')
                  return (
                    <div className="mt-4 flex flex-col gap-2">
                      {rascunhoFisio && (
                        <Button
                          onClick={() =>
                            navigate(
                              `/prontuarios/novo?edit=${rascunhoFisio.id}&especialidade=Fisioterapia`,
                            )
                          }
                          className="rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white w-full shadow-xs flex items-center justify-center gap-1.5"
                        >
                          <span>✏️ Continuar Rascunho</span>
                        </Button>
                      )}
                      <Button
                        onClick={() => {
                          if (rascunhoFisio) {
                            navigate(
                              `/prontuarios/novo?edit=${rascunhoFisio.id}&especialidade=Fisioterapia`,
                            )
                          } else {
                            navigate(
                              `/prontuarios/novo?paciente=${paciente.id}&especialidade=Fisioterapia`,
                            )
                          }
                        }}
                        variant="outline"
                        size="sm"
                        className="rounded-xl text-xs font-semibold text-blue-600 border-blue-200 hover:bg-blue-50 w-full"
                      >
                        {rascunhoFisio
                          ? 'Continuar Rascunho Aberto'
                          : '+ Nova Avaliação de Fisioterapia'}
                      </Button>
                    </div>
                  )
                })()}
              </div>

              {/* Personal Trainer */}
              <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-50 text-orange-600 font-bold text-xs">
                        P
                      </span>
                      <h4 className="font-bold text-gray-900">Personal Trainer</h4>
                    </div>
                    <Badge
                      variant="outline"
                      className="bg-orange-50 text-orange-700 border-orange-200"
                    >
                      {avaliacoes.personal.length} avaliação(ões)
                    </Badge>
                  </div>

                  {avaliacoes.personal.length === 0 ? (
                    <p className="text-xs text-gray-400 py-4">
                      Nenhuma avaliação de personal registrada.
                    </p>
                  ) : (
                    <div className="space-y-2 mt-3">
                      {avaliacoes.personal.map((av) => (
                        <div
                          key={av.id}
                          onClick={() => navigate(`/prontuarios/${av.id}?esp=Personal`)}
                          className="p-3 rounded-xl border border-gray-100 hover:border-orange-200 bg-gray-50/50 hover:bg-orange-50/30 transition-all cursor-pointer flex items-center justify-between"
                        >
                          <div>
                            <p className="text-xs font-bold text-gray-800">
                              {formatDataPTBR(av.created)}
                            </p>
                            <p className="text-[11px] text-gray-500 truncate max-w-xs">
                              Objetivo: {av.objetivo_principal || 'Geral'}
                            </p>
                          </div>
                          <Badge
                            className={
                              av.status === 'Concluída'
                                ? 'bg-emerald-100 text-emerald-800 text-[10px]'
                                : 'bg-amber-100 text-amber-800 text-[10px]'
                            }
                          >
                            {av.status}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {(() => {
                  const rascunhoPersonal = avaliacoes.personal.find((a) => a.status === 'Rascunho')
                  return (
                    <div className="mt-4 flex flex-col gap-2">
                      {rascunhoPersonal && (
                        <Button
                          onClick={() =>
                            navigate(
                              `/prontuarios/novo?edit=${rascunhoPersonal.id}&especialidade=Personal`,
                            )
                          }
                          className="rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white w-full shadow-xs flex items-center justify-center gap-1.5"
                        >
                          <span>✏️ Continuar Rascunho</span>
                        </Button>
                      )}
                      <Button
                        onClick={() => {
                          if (rascunhoPersonal) {
                            navigate(
                              `/prontuarios/novo?edit=${rascunhoPersonal.id}&especialidade=Personal`,
                            )
                          } else {
                            navigate(
                              `/prontuarios/novo?paciente=${paciente.id}&especialidade=Personal`,
                            )
                          }
                        }}
                        variant="outline"
                        size="sm"
                        className="rounded-xl text-xs font-semibold text-orange-600 border-orange-200 hover:bg-orange-50 w-full"
                      >
                        {rascunhoPersonal
                          ? 'Continuar Rascunho Aberto'
                          : '+ Nova Avaliação de Personal'}
                      </Button>
                    </div>
                  )
                })()}
              </div>

              {/* Nutrição */}
              <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-green-50 text-green-600 font-bold text-xs">
                        N
                      </span>
                      <h4 className="font-bold text-gray-900">Nutrição</h4>
                    </div>
                    <Badge
                      variant="outline"
                      className="bg-green-50 text-green-700 border-green-200"
                    >
                      {avaliacoes.nutri.length} avaliação(ões)
                    </Badge>
                  </div>

                  {avaliacoes.nutri.length === 0 ? (
                    <p className="text-xs text-gray-400 py-4">
                      Nenhuma avaliação de nutrição registrada.
                    </p>
                  ) : (
                    <div className="space-y-2 mt-3">
                      {avaliacoes.nutri.map((av) => (
                        <div
                          key={av.id}
                          onClick={() => navigate(`/prontuarios/${av.id}?esp=Nutrição`)}
                          className="p-3 rounded-xl border border-gray-100 hover:border-green-200 bg-gray-50/50 hover:bg-green-50/30 transition-all cursor-pointer flex items-center justify-between"
                        >
                          <div>
                            <p className="text-xs font-bold text-gray-800">
                              {formatDataPTBR(av.created)}
                            </p>
                            <p className="text-[11px] text-gray-500 truncate max-w-xs">
                              {av.objetivos || 'Plano nutricional'}
                            </p>
                          </div>
                          <Badge
                            className={
                              av.status === 'Concluída'
                                ? 'bg-emerald-100 text-emerald-800 text-[10px]'
                                : 'bg-amber-100 text-amber-800 text-[10px]'
                            }
                          >
                            {av.status}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {(() => {
                  const rascunhoNutri = avaliacoes.nutri.find((a) => a.status === 'Rascunho')
                  return (
                    <div className="mt-4 flex flex-col gap-2">
                      {rascunhoNutri && (
                        <Button
                          onClick={() =>
                            navigate(
                              `/prontuarios/novo?edit=${rascunhoNutri.id}&especialidade=Nutrição`,
                            )
                          }
                          className="rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white w-full shadow-xs flex items-center justify-center gap-1.5"
                        >
                          <span>✏️ Continuar Rascunho</span>
                        </Button>
                      )}
                      <Button
                        onClick={() => {
                          if (rascunhoNutri) {
                            navigate(
                              `/prontuarios/novo?edit=${rascunhoNutri.id}&especialidade=Nutrição`,
                            )
                          } else {
                            navigate(
                              `/prontuarios/novo?paciente=${paciente.id}&especialidade=Nutrição`,
                            )
                          }
                        }}
                        variant="outline"
                        size="sm"
                        className="rounded-xl text-xs font-semibold text-green-600 border-green-200 hover:bg-green-50 w-full"
                      >
                        {rascunhoNutri
                          ? 'Continuar Rascunho Aberto'
                          : '+ Nova Avaliação de Nutrição'}
                      </Button>
                    </div>
                  )
                })()}
              </div>

              {/* Médico */}
              <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-50 text-purple-600 font-bold text-xs">
                        M
                      </span>
                      <h4 className="font-bold text-gray-900">Médico</h4>
                    </div>
                    <Badge
                      variant="outline"
                      className="bg-purple-50 text-purple-700 border-purple-200"
                    >
                      {avaliacoes.medico.length} avaliação(ões)
                    </Badge>
                  </div>

                  {avaliacoes.medico.length === 0 ? (
                    <p className="text-xs text-gray-400 py-4">
                      Nenhuma avaliação médica registrada.
                    </p>
                  ) : (
                    <div className="space-y-2 mt-3">
                      {avaliacoes.medico.map((av) => (
                        <div
                          key={av.id}
                          onClick={() => navigate(`/prontuarios/${av.id}?esp=Médico`)}
                          className="p-3 rounded-xl border border-gray-100 hover:border-purple-200 bg-gray-50/50 hover:bg-purple-50/30 transition-all cursor-pointer flex items-center justify-between"
                        >
                          <div>
                            <p className="text-xs font-bold text-gray-800">
                              {formatDataPTBR(av.created)}
                            </p>
                            <p className="text-[11px] text-gray-500 truncate max-w-xs">
                              {av.hipotese_diagnostica || av.queixa_principal || 'Consulta clínica'}
                            </p>
                          </div>
                          <Badge
                            className={
                              av.status === 'Concluída'
                                ? 'bg-emerald-100 text-emerald-800 text-[10px]'
                                : 'bg-amber-100 text-amber-800 text-[10px]'
                            }
                          >
                            {av.status}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {(() => {
                  const rascunhoMedico = avaliacoes.medico.find((a) => a.status === 'Rascunho')
                  return (
                    <div className="mt-4 flex flex-col gap-2">
                      {rascunhoMedico && (
                        <Button
                          onClick={() =>
                            navigate(
                              `/prontuarios/novo?edit=${rascunhoMedico.id}&especialidade=Médico`,
                            )
                          }
                          className="rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white w-full shadow-xs flex items-center justify-center gap-1.5"
                        >
                          <span>✏️ Continuar Rascunho</span>
                        </Button>
                      )}
                      <Button
                        onClick={() => {
                          if (rascunhoMedico) {
                            navigate(
                              `/prontuarios/novo?edit=${rascunhoMedico.id}&especialidade=Médico`,
                            )
                          } else {
                            navigate(
                              `/prontuarios/novo?paciente=${paciente.id}&especialidade=Médico`,
                            )
                          }
                        }}
                        variant="outline"
                        size="sm"
                        className="mt-4 rounded-xl text-xs font-semibold text-purple-600 border-purple-200 hover:bg-purple-50 w-full"
                      >
                        {rascunhoMedico ? 'Continuar Rascunho Aberto' : '+ Nova Avaliação Médica'}
                      </Button>
                    </div>
                  )
                })()}
              </div>
            </div>
          </TabsContent>
        </div>
      )}

      {/* DADOS PESSOAIS */}
      {secaoPrincipal === 'dados' && (
        <div className="mt-4">
          <TabsContent value="dados" className="pt-0">
            <div className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-100 shadow-sm max-w-2xl">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-1">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Dados Cadastrais</h3>
                  <p className="text-xs text-gray-400">
                    Atualize as informações cadastrais do paciente.
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={() => setEdicaoCadastroInicialOpen(true)}
                  className="bg-[#1E2530] hover:bg-[#2C3848] text-white font-bold rounded-xl h-10 px-4 text-xs shadow-sm flex items-center gap-1.5 shrink-0"
                >
                  <ClipboardList className="h-4 w-4" /> EDITAR CADASTRO INICIAL
                </Button>
              </div>
              <form onSubmit={handleSaveDadosPessoais} className="space-y-4 mt-6">
                {dadosPessoaisSujos && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      Existem alterações não salvas neste formulário. Clique em{' '}
                      <strong>Salvar Dados</strong> para gravá-las — sair da tela sem salvar
                      descarta o que foi digitado.
                    </span>
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-gray-700">Nome completo *</Label>
                  <Input
                    required
                    value={editNome}
                    onChange={(e) => setEditNome(e.target.value)}
                    className="h-10 rounded-xl border-gray-200"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-gray-700">CPF</Label>
                    <Input
                      value={editCpf}
                      onChange={(e) => setEditCpf(e.target.value)}
                      className="h-10 rounded-xl border-gray-200"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-gray-700">
                      Data de Nascimento
                    </Label>
                    <Input
                      type="date"
                      value={editDataNasc}
                      onChange={(e) => setEditDataNasc(e.target.value)}
                      className="h-10 rounded-xl border-gray-200"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-gray-700">
                      Celular / WhatsApp
                    </Label>
                    <Input
                      value={editTelefone}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/\D/g, '').slice(0, 11)
                        if (raw.length <= 2) setEditTelefone(raw)
                        else if (raw.length <= 6)
                          setEditTelefone(`(${raw.slice(0, 2)}) ${raw.slice(2)}`)
                        else if (raw.length <= 10)
                          setEditTelefone(`(${raw.slice(0, 2)}) ${raw.slice(2, 6)}-${raw.slice(6)}`)
                        else
                          setEditTelefone(
                            `(${raw.slice(0, 2)}) ${raw.slice(2, 7)}-${raw.slice(7, 11)}`,
                          )
                      }}
                      className="h-10 rounded-xl border-gray-200 font-mono text-xs sm:text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-gray-700">E-mail</Label>
                    <Input
                      type="email"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      className="h-10 rounded-xl border-gray-200 text-xs sm:text-sm"
                    />
                  </div>
                </div>

                {/* Bloco de Endereço Estruturado */}
                <div className="p-4 rounded-2xl bg-gray-50/70 border border-gray-200/70 space-y-3.5">
                  <div className="flex items-center justify-between pb-1 border-b border-gray-200/50">
                    <span className="text-xs font-bold text-[#8C6527] uppercase tracking-wider flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" /> Endereço Residencial Completo
                    </span>
                    {cepFeedback && (
                      <span className="text-[11px] text-[#8C6527] font-medium">{cepFeedback}</span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <Label className="text-[11px] font-semibold text-gray-600">CEP</Label>
                      <div className="relative">
                        <Input
                          placeholder="00000-000"
                          value={editCep}
                          onChange={(e) => handleCepChange(e.target.value)}
                          className="h-10 rounded-xl border-gray-200 bg-white font-mono text-xs pr-7"
                        />
                        {loadingCep && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8C6527] absolute right-2.5 top-3" />
                        )}
                      </div>
                    </div>

                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-[11px] font-semibold text-gray-600">
                        Rua / Logradouro
                      </Label>
                      <Input
                        placeholder="Ex: Rua das Flores"
                        value={editRua}
                        onChange={(e) => setEditRua(e.target.value)}
                        className="h-10 rounded-xl border-gray-200 bg-white text-xs sm:text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <Label className="text-[11px] font-semibold text-gray-600">Número</Label>
                      <Input
                        placeholder="Ex: 123"
                        value={editNumero}
                        onChange={(e) => setEditNumero(e.target.value)}
                        className="h-10 rounded-xl border-gray-200 bg-white text-xs sm:text-sm"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px] font-semibold text-gray-600">Complemento</Label>
                      <Input
                        placeholder="Apto, Bloco..."
                        value={editComplemento}
                        onChange={(e) => setEditComplemento(e.target.value)}
                        className="h-10 rounded-xl border-gray-200 bg-white text-xs sm:text-sm"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px] font-semibold text-gray-600">Bairro</Label>
                      <Input
                        placeholder="Ex: Centro"
                        value={editBairro}
                        onChange={(e) => setEditBairro(e.target.value)}
                        className="h-10 rounded-xl border-gray-200 bg-white text-xs sm:text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-[11px] font-semibold text-gray-600">Cidade</Label>
                      <Input
                        placeholder="Ex: Vinhedo"
                        value={editCidade}
                        onChange={(e) => setEditCidade(e.target.value)}
                        className="h-10 rounded-xl border-gray-200 bg-white text-xs sm:text-sm"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px] font-semibold text-gray-600">Estado (UF)</Label>
                      <Input
                        maxLength={2}
                        placeholder="SP"
                        value={editEstado}
                        onChange={(e) => setEditEstado(e.target.value.toUpperCase())}
                        className="h-10 rounded-xl border-gray-200 bg-white font-mono uppercase text-xs sm:text-sm"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-gray-700">Status</Label>
                  <Select
                    value={editStatus}
                    onValueChange={(val) => setEditStatus(val as StatusPaciente)}
                  >
                    <SelectTrigger className="h-10 rounded-xl border-gray-200">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Ativo">Ativo</SelectItem>
                      <SelectItem value="Pré-cadastro">Pré-cadastro</SelectItem>
                      <SelectItem value="Inativo">Inativo</SelectItem>
                    </SelectContent>{' '}
                  </Select>
                </div>

                {/* Seção adicional de respostas do formulário de pré-cadastro */}
                <div className="pt-4 border-t border-gray-100 space-y-4">
                  <h4 className="text-xs font-bold text-[#8C6527] uppercase tracking-wider">
                    Informações de Pré-Cadastro (Questionário)
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-gray-700">
                        Como chegou até nós
                      </Label>
                      <Input
                        value={editOrigem}
                        onChange={(e) => setEditOrigem(e.target.value)}
                        placeholder="Indicação, Google, Instagram..."
                        className="h-10 rounded-xl border-gray-200 text-xs sm:text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-gray-700">
                        Quem lhe indicou?
                      </Label>
                      <Input
                        value={editQuemIndicou}
                        onChange={(e) => setEditQuemIndicou(e.target.value)}
                        placeholder="Nome do médico, academia, amigo..."
                        className="h-10 rounded-xl border-gray-200 text-xs sm:text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-gray-700">
                        Atividade Física
                      </Label>
                      <Input
                        value={editAtividadeFisica}
                        onChange={(e) => setEditAtividadeFisica(e.target.value)}
                        placeholder="Musculação, corrida, etc."
                        className="h-10 rounded-xl border-gray-200 text-xs sm:text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-gray-700">
                        Frequência Semanal
                      </Label>
                      <Input
                        value={editFrequenciaSemanal}
                        onChange={(e) => setEditFrequenciaSemanal(e.target.value)}
                        placeholder="Ex: 3 x"
                        className="h-10 rounded-xl border-gray-200 text-xs sm:text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-gray-700">Duração Média</Label>
                      <Input
                        value={editDuracaoTreino}
                        onChange={(e) => setEditDuracaoTreino(e.target.value)}
                        placeholder="Ex: 1 hora"
                        className="h-10 rounded-xl border-gray-200 text-xs sm:text-sm"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-gray-700">
                      Motivo que trouxe até aqui
                    </Label>
                    <Textarea
                      rows={2}
                      value={editMotivo}
                      onChange={(e) => setEditMotivo(e.target.value)}
                      className="rounded-xl border-gray-200 text-xs sm:text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-gray-700">
                      Limitações / O que incomoda
                    </Label>
                    <Textarea
                      rows={2}
                      value={editLimitacoes}
                      onChange={(e) => setEditLimitacoes(e.target.value)}
                      className="rounded-xl border-gray-200 text-xs sm:text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-gray-700">
                      Tratamentos já tentados
                    </Label>
                    <Textarea
                      rows={2}
                      value={editTratamentos}
                      onChange={(e) => setEditTratamentos(e.target.value)}
                      className="rounded-xl border-gray-200 text-xs sm:text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-gray-700">
                      Resultado que espera
                    </Label>
                    <Textarea
                      rows={2}
                      value={editResultado}
                      onChange={(e) => setEditResultado(e.target.value)}
                      className="rounded-xl border-gray-200 text-xs sm:text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-gray-700">
                      Diagnóstico Médico
                    </Label>
                    <Input
                      value={editDiagnostico}
                      onChange={(e) => setEditDiagnostico(e.target.value)}
                      className="h-10 rounded-xl border-gray-200 text-xs sm:text-sm"
                    />
                  </div>
                </div>

                <div className="space-y-1.5 pt-2">
                  <Label className="text-xs font-semibold text-gray-700">
                    Observações Clínicas / Gerais
                  </Label>
                  <Textarea
                    rows={3}
                    value={editObs}
                    onChange={(e) => setEditObs(e.target.value)}
                    className="rounded-xl border-gray-200 text-xs sm:text-sm"
                  />
                </div>

                <div className="pt-2">
                  <Button
                    type="submit"
                    disabled={savingDados}
                    className="bg-gradient-to-r from-[#C9A46A] via-[#B88E52] to-[#A37839] hover:brightness-105 text-[#33221C] font-bold rounded-xl h-10 px-6 shadow-sm border border-[#DFBF8E]/40"
                  >
                    {savingDados ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Salvando...
                      </>
                    ) : (
                      'Salvar Alterações'
                    )}
                  </Button>
                </div>
              </form>
            </div>
          </TabsContent>
        </div>
      )}

      {/* Modal Consulta */}
      <NovaConsultaModal
        open={consultaModalOpen}
        onOpenChange={setConsultaModalOpen}
        defaultPacienteId={paciente.id}
        onSuccess={() => loadData()}
      />

      {/* Modal Importar Avaliação para este Paciente */}
      <ModalImportarAvaliacaoPlanilha
        open={importAvaliacaoModalOpen}
        onOpenChange={setImportAvaliacaoModalOpen}
        pacientePredefinidoId={paciente.id}
        pacientePredefinidoNome={paciente.nome}
        onSuccess={() => {
          loadData()
        }}
      />

      {/* Modal Mesclar Paciente (Admin only) */}
      {isAdmin && paciente && (
        <ModalMesclarPacientes
          open={mergeModalOpen}
          onOpenChange={setMergeModalOpen}
          initialPacienteId={paciente.id}
          initialRole="target"
          onSuccess={(res) => {
            if (res.target_paciente_id === paciente.id) {
              loadData()
            } else {
              navigate(`/pacientes/${res.target_paciente_id}`)
            }
          }}
        />
      )}

      {/* Modal Perfil do Paciente (aberto ao clicar no nome) */}
      {paciente && (
        <ModalPerfilPaciente
          open={perfilModalOpen}
          onOpenChange={setPerfilModalOpen}
          paciente={paciente}
          onEditar={abrirEdicaoPerfil}
          onEditarCadastroInicial={abrirEdicaoCadastroInicial}
        />
      )}

      {/* Modal Editar Cadastro Inicial (pré-cadastro/anamnese) */}
      {paciente && (
        <ModalEditarCadastroInicial
          open={edicaoCadastroInicialOpen}
          onOpenChange={setEdicaoCadastroInicialOpen}
          paciente={paciente}
          onSaved={aoSalvarCadastroInicial}
        />
      )}
    </div>
  )
}
