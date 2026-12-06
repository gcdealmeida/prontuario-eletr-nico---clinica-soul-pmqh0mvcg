import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  Clock,
  Play,
  CheckCircle2,
  Edit,
  XCircle,
  User,
  Filter,
  Bell,
  Sparkles,
  Cake,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { getConsultas, updateConsulta } from '@/services/consultas'
import { CartaoGoogleAgenda } from '@/components/CartaoGoogleAgenda'
import { CartaoAniversariosGoogle } from '@/components/CartaoAniversariosGoogle'
import { FaixaEstadoGoogle } from '@/components/FaixaEstadoGoogle'
import { AgendaGradeMes } from '@/components/AgendaGradeMes'
import AgendasGoogleProfissionais from '@/components/AgendasGoogleProfissionais'
import { useProfissionaisAgenda } from '@/hooks/useProfissionaisAgenda'
import { NovaConsultaModal } from '@/components/NovaConsultaModal'
import { useEventosGoogle } from '@/hooks/useEventosGoogle'
import { ModalSincronizacaoIcs } from '@/components/ModalSincronizacaoIcs'
import { AlertCircle, Loader2 } from 'lucide-react'
import { useAniversarios, rotuloDiaAniversario } from '@/hooks/useAniversarios'
import { CartaoAniversario, ChipAniversarioSemana } from '@/components/AgendaAniversarios'
import type { ConsultaRecord, Especialidade, StatusConsulta } from '@/types/database'
import { ESPECIALIDADE_COLORS, formatHoraPTBR, formatDataPTBR, getInitials } from '@/lib/constants'
import { useRealtime } from '@/hooks/use-realtime'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/contexts/AuthContext'

export default function Agenda() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const { isAdmin } = useAuth()

  const [currentDate, setCurrentDate] = useState<Date>(new Date())
  const [viewMode, setViewMode] = useState<'dia' | 'semana' | 'mes'>('dia')
  const [consultas, setConsultas] = useState<ConsultaRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [novaConsultaOpen, setNovaConsultaOpen] = useState(false)
  const [sincronizacaoOpen, setSincronizacaoOpen] = useState(false)
  const [selectedConsulta, setSelectedConsulta] = useState<ConsultaRecord | null>(null)

  // Compromissos do Google Agenda do usuário logado (somente leitura, sem persistir).
  const {
    eventos: eventosGoogle,
    erro: erroGoogle,
    carregando: carregandoGoogle,
    recarregar: recarregarGoogle,
  } = useEventosGoogle(currentDate, viewMode)

  // Aniversários dos pacientes (derivados de data_nascimento — automático para novos).
  const { aniversariosDoDia, erro: erroAniversarios } = useAniversarios()

  // Seletor de profissional: ADM/Secretária alternam entre as agendas de todos;
  // profissional fica travado na própria. Para o gestor, o filtro carrega as
  // consultas de todos (a agenda interna é da clínica); a agenda do Google
  // incorporada continua no cartão AgendasGoogleProfissionais, por profissional.
  const { profissionaisComAgenda, carregando: carregandoProfissionais } =
    useProfissionaisAgenda(isAdmin)
  const [profissionalSelecionado, setProfissionalSelecionado] = useState<string>('propria')
  const nomeProfissionalVisivel =
    profissionalSelecionado === 'propria'
      ? 'Minha agenda'
      : profissionaisComAgenda.find((p) => p.id === profissionalSelecionado)?.name || ''

  const fetchConsultasData = async (dateForRange: Date = currentDate) => {
    try {
      setLoading(true)
      // Carregar uma janela temporal ampla ao redor da data selecionada (+-60 dias)
      const startRange = new Date(dateForRange)
      startRange.setDate(startRange.getDate() - 60)
      startRange.setHours(0, 0, 0, 0)

      const endRange = new Date(dateForRange)
      endRange.setDate(endRange.getDate() + 60)
      endRange.setHours(23, 59, 59, 999)

      const startIso = startRange.toISOString().replace('T', ' ')
      const endIso = endRange.toISOString().replace('T', ' ')

      const filter = `data_hora >= "${startIso}" && data_hora <= "${endIso}"`
      const res = await getConsultas(filter, 'data_hora')
      setConsultas(res)
    } catch (err) {
      console.error('Erro buscando consultas:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchConsultasData(currentDate)
  }, [currentDate.getFullYear(), currentDate.getMonth()])

  // Realtime
  useRealtime('consultas', () => {
    fetchConsultasData(currentDate)
  })

  // Navegação de data
  const handlePrev = () => {
    const next = new Date(currentDate)
    if (viewMode === 'dia') {
      next.setDate(next.getDate() - 1)
    } else if (viewMode === 'mes') {
      next.setMonth(next.getMonth() - 1)
    } else {
      next.setDate(next.getDate() - 7)
    }
    setCurrentDate(next)
  }

  const handleNext = () => {
    const next = new Date(currentDate)
    if (viewMode === 'dia') {
      next.setDate(next.getDate() + 1)
    } else if (viewMode === 'mes') {
      next.setMonth(next.getMonth() + 1)
    } else {
      next.setDate(next.getDate() + 7)
    }
    setCurrentDate(next)
  }

  const handleToday = () => {
    setCurrentDate(new Date())
  }

  const handleUpdateStatus = async (consultaId: string, status: StatusConsulta) => {
    try {
      await updateConsulta(consultaId, { status })
      toast({
        title: 'Status atualizado',
        description: `Consulta marcada como ${status}.`,
      })
      fetchConsultasData()
    } catch (err: any) {
      toast({
        title: 'Erro ao atualizar',
        description: err?.message,
        variant: 'destructive',
      })
    }
  }

  // Filtrar consultas do dia selecionado
  const isSameDay = (d1: Date, d2: Date) => {
    return (
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate()
    )
  }

  // Deduplicação: consultas internas já espelhadas no Google (google_event_uid)
  // não podem aparecer duas vezes na grade (uma vez como consulta interna e
  // outra como evento de leitura do Google).
  const consultasVisiveis = consultas.filter(
    (c) => !(c.origem !== 'google' && (c.google_event_uid || '').trim() !== ''),
  )
  const eventosGoogleVisiveis = eventosGoogle.filter(
    (g) => !consultas.some((c) => (c.google_event_uid || '') === g.id.replace(/^google-/, '')),
  )

  const consultasDoDia = consultasVisiveis.filter((c) => {
    const cDate = new Date(c.data_hora)
    return isSameDay(cDate, currentDate)
  })

  const eventosGoogleDoDia = eventosGoogleVisiveis.filter((c) => {
    const cDate = new Date(c.data_hora)
    return isSameDay(cDate, currentDate)
  })

  const aniversariosDoDiaAtual = aniversariosDoDia(currentDate)

  // Dias da semana atual (Segunda a Domingo)
  const getDaysOfWeek = (date: Date) => {
    const d = new Date(date)
    const day = d.getDay()
    // adjust when day is sunday (0) to be 7th day
    const diff = d.getDate() - day + (day === 0 ? -6 : 1)
    const monday = new Date(d.setDate(diff))

    const weekDays: Date[] = []
    for (let i = 0; i < 7; i++) {
      const nextDay = new Date(monday)
      nextDay.setDate(monday.getDate() + i)
      weekDays.push(nextDay)
    }
    return weekDays
  }

  const weekDays = getDaysOfWeek(currentDate)

  const formattedDateTitle =
    viewMode === 'dia'
      ? currentDate.toLocaleDateString('pt-BR', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : viewMode === 'mes'
        ? currentDate
            .toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
            .replace(/^\w/, (c) => c.toUpperCase())
        : `Semana de ${weekDays[0].toLocaleDateString('pt-BR', {
            day: 'numeric',
            month: 'short',
          })} a ${weekDays[6].toLocaleDateString('pt-BR', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          })}`

  return (
    <div className="space-y-6">
      {/* Header & Date Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">Agenda Clínica</h1>
          <p className="text-sm text-gray-500">
            Acompanhamento de horários, consultas, aniversários dos pacientes e atendimentos
            multidisciplinares.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => setSincronizacaoOpen(true)}
            className="h-10 px-3.5 rounded-xl border-[#E3C89A] bg-[#FAF5EE] text-[#4A322A] hover:bg-[#F3EAD9] hover:text-[#33221C] font-semibold text-xs flex items-center gap-2 shadow-2xs transition-all"
          >
            <CalendarIcon className="h-3.5 w-3.5 text-[#8C6527]" />
            <span>Sincronizar com Google Agenda</span>
          </Button>

          <Button
            onClick={() => setNovaConsultaOpen(true)}
            className="bg-gradient-to-r from-[#C9A46A] via-[#B88E52] to-[#A37839] hover:brightness-105 text-[#33221C] font-semibold rounded-xl h-10 px-4 text-sm flex items-center gap-2 shadow-sm border border-[#DFBF8E]/40"
          >
            <Plus className="h-4 w-4 text-[#33221C]" />
            Nova Consulta
          </Button>
        </div>
      </div>

      {/* Date Navigator Bar */}
      <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-start">
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={handlePrev}
              className="h-9 w-9 p-0 rounded-xl border-gray-200"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleToday}
              className="h-9 px-3 text-xs font-semibold rounded-xl border-gray-200"
            >
              Hoje
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleNext}
              className="h-9 w-9 p-0 rounded-xl border-gray-200"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex items-center gap-2 text-sm font-bold text-gray-900 capitalize pl-2">
            <CalendarIcon className="h-4 w-4 text-[#8C6527]" />
            <span>{formattedDateTitle}</span>
          </div>
        </div>

        {/* Segmented View Toggle */}
        <div className="flex items-center gap-3 self-end sm:self-auto">
          {/* Seletor de profissional (ADM/Secretária): escolhe qual agenda visualizar */}
          {isAdmin && (profissionaisComAgenda.length > 0 || !carregandoProfissionais) && (
            <div>
              <Label htmlFor="select-profissional-agenda" className="sr-only">
                Profissional
              </Label>
              <Select value={profissionalSelecionado} onValueChange={setProfissionalSelecionado}>
                <SelectTrigger
                  id="select-profissional-agenda"
                  className="h-10 w-44 rounded-xl text-xs font-semibold"
                >
                  <SelectValue placeholder="Profissional" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="propria">Minha agenda</SelectItem>
                  {profissionaisComAgenda.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name || p.email || p.id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="flex items-center bg-gray-100 p-1 rounded-xl">
            <button
              onClick={() => setViewMode('dia')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'dia'
                  ? 'bg-white text-gray-900 shadow-xs'
                  : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              Dia
            </button>
            <button
              onClick={() => setViewMode('semana')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'semana'
                  ? 'bg-white text-gray-900 shadow-xs'
                  : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              Semana
            </button>
            <button
              onClick={() => setViewMode('mes')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'mes'
                  ? 'bg-white text-gray-900 shadow-xs'
                  : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              Mês
            </button>
          </div>
        </div>
      </div>

      {/* Faixa de estado da integração Google (conexão + espelhamento pendente) */}
      <FaixaEstadoGoogle aoMudarConexao={recarregarGoogle} />

      {/* Cartões de integração Google Agenda: leitura (existente) + escrita de aniversários (conexão da conta do PRÓPRIO usuário) */}
      <div className="grid gap-4 lg:grid-cols-2">
        <CartaoGoogleAgenda aoMudarConexao={recarregarGoogle} />
        <CartaoAniversariosGoogle aoMudarConexao={recarregarGoogle} />
      </div>

      {/* Agendas Google dos profissionais incorporadas (cada profissional tem a própria; ADM/Secretária alternam) */}
      <AgendasGoogleProfissionais podeAlternar={isAdmin} />

      {/* Erro/aviso da integração Google */}
      {erroGoogle && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{erroGoogle}</span>
        </div>
      )}

      {/* VIEW: DIA */}
      {viewMode === 'dia' && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-100 shadow-sm">
          <div className="flex items-center justify-between mb-6 pb-4 border-b border-gray-100">
            <div>
              <h3 className="text-lg font-bold text-gray-900">
                Horários do Dia (
                {consultasDoDia.length + eventosGoogleDoDia.length + aniversariosDoDiaAtual.length}{' '}
                itens)
              </h3>
              <p className="text-xs text-gray-400">
                Clique na consulta para ver detalhes, alterar status ou iniciar a avaliação.
              </p>
            </div>
          </div>

          {consultasDoDia.length === 0 &&
          eventosGoogleDoDia.length === 0 &&
          aniversariosDoDiaAtual.length === 0 ? (
            <div className="text-center py-16 border border-dashed border-gray-200 rounded-2xl bg-gray-50/50">
              <CalendarIcon className="h-10 w-10 text-gray-300 mx-auto mb-2" />
              <h4 className="text-sm font-bold text-gray-800">Nenhum agendamento para este dia</h4>
              <p className="text-xs text-gray-400 mt-1 max-w-sm mx-auto">
                Não existem consultas agendadas para a data selecionada.
              </p>
              <Button
                onClick={() => setNovaConsultaOpen(true)}
                size="sm"
                className="mt-4 bg-[#C9A46A] hover:bg-[#B88E52] text-[#33221C] font-semibold rounded-xl text-xs"
              >
                Agendar Consulta
              </Button>{' '}
            </div>
          ) : (
            <div className="space-y-3">
              {erroAniversarios && <div className="text-xs text-gray-400">{erroAniversarios}</div>}
              {aniversariosDoDiaAtual.length > 0 && (
                <div className="flex items-center gap-2 mb-1">
                  <Cake className="h-4 w-4 text-pink-500" aria-hidden="true" />
                  <span className="text-xs font-bold text-pink-700">
                    {aniversariosDoDiaAtual.length === 1
                      ? `Aniversário em ${rotuloDiaAniversario(currentDate)}`
                      : `${aniversariosDoDiaAtual.length} aniversários em ${rotuloDiaAniversario(currentDate)}`}
                  </span>
                </div>
              )}
              {aniversariosDoDiaAtual.map((p) => (
                <CartaoAniversario key={p.paciente_id} paciente={p} />
              ))}
              {carregandoGoogle && (
                <div className="flex items-center gap-2 p-4 rounded-2xl border border-[#E3C89A] bg-[#FAF5EE]/60 text-xs text-[#73574A]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#8C6527]" aria-hidden="true" />
                  Buscando compromissos do seu Google Agenda…
                </div>
              )}
              {eventosGoogleDoDia.map((c) => {
                const espStyle =
                  ESPECIALIDADE_COLORS[c.especialidade] || ESPECIALIDADE_COLORS.Fisioterapia
                const pacNome = c.titulo_externo || 'Compromisso Google Agenda'

                return (
                  <div
                    key={c.id}
                    className="p-4 rounded-2xl border border-[#E3C89A] bg-[#FAF5EE]/70 hover:bg-[#FAF5EE] shadow-xs transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="flex items-start sm:items-center gap-4">
                      <div className="flex flex-col items-center justify-center px-3.5 py-2 rounded-xl border border-[#E3C89A] bg-[#FAF4EA] text-[#8C6527] font-bold text-sm min-w-[75px]">
                        <CalendarIcon
                          className="h-3.5 w-3.5 text-[#8C6527] mb-1"
                          aria-hidden="true"
                        />
                        {formatHoraPTBR(c.data_hora)}
                      </div>

                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-bold text-base text-[#4A322A]">{pacNome}</h4>
                          <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#FAF4EA] to-[#F3EAD9] text-[#8C6527] border border-[#E3C89A] flex items-center gap-1 shadow-2xs">
                            <CalendarIcon className="h-3 w-3 text-[#8C6527]" aria-hidden="true" />
                            Google Agenda
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600">
                          <span>Duração: {c.duracao_min || 45} min</span>
                          {c.notas && (
                            <span className="text-[#73574A] italic line-clamp-1 max-w-md">
                              • {c.notas}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 self-end md:self-auto">
                      <span className="text-[11px] font-medium text-[#8C6527] bg-white px-3 py-1.5 rounded-xl border border-[#E3C89A]/60 shadow-2xs">
                        Evento Externo (Somente Leitura)
                      </span>
                    </div>
                  </div>
                )
              })}
              {consultasDoDia.map((c) => {
                const isGoogle = c.origem === 'google'
                const espStyle =
                  ESPECIALIDADE_COLORS[c.especialidade] || ESPECIALIDADE_COLORS.Fisioterapia
                const pacNome = isGoogle
                  ? c.titulo_externo || 'Compromisso Google Agenda'
                  : c.expand?.paciente_id?.nome || 'Paciente'
                const isAlerta = !isGoogle && (c.notas || '').toUpperCase().includes('[ALERTA')

                return (
                  <div
                    key={c.id}
                    className={`p-4 rounded-2xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                      isGoogle
                        ? 'border-[#E3C89A] bg-[#FAF5EE]/70 hover:bg-[#FAF5EE] shadow-xs'
                        : isAlerta
                          ? 'border-amber-300 bg-amber-50/50 hover:bg-amber-50/80 shadow-2xs'
                          : 'border-gray-100 hover:border-gray-200 hover:shadow-sm bg-white'
                    }`}
                  >
                    <div className="flex items-start sm:items-center gap-4">
                      <div
                        className={`flex flex-col items-center justify-center px-3.5 py-2 rounded-xl border font-bold text-sm min-w-[75px] ${
                          isGoogle
                            ? 'bg-[#FAF4EA] border-[#E3C89A] text-[#8C6527]'
                            : isAlerta
                              ? 'bg-amber-100/70 border-amber-300 text-amber-900'
                              : 'bg-gray-50 border-gray-100 text-gray-900'
                        }`}
                      >
                        {isGoogle ? (
                          <CalendarIcon className="h-3.5 w-3.5 text-[#8C6527] mb-1" />
                        ) : isAlerta ? (
                          <Bell className="h-3.5 w-3.5 text-amber-600 mb-1 animate-pulse" />
                        ) : (
                          <Clock className="h-3.5 w-3.5 text-gray-400 mb-1" />
                        )}
                        {formatHoraPTBR(c.data_hora)}
                      </div>

                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {isGoogle ? (
                            <h4 className="font-bold text-base text-[#4A322A]">{pacNome}</h4>
                          ) : (
                            <h4
                              onClick={() => navigate(`/pacientes/${c.paciente_id}`)}
                              className="font-bold text-base text-gray-900 hover:text-[#8C6527] cursor-pointer transition-colors"
                            >
                              {pacNome}
                            </h4>
                          )}

                          {isGoogle ? (
                            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#FAF4EA] to-[#F3EAD9] text-[#8C6527] border border-[#E3C89A] flex items-center gap-1 shadow-2xs">
                              <CalendarIcon className="h-3 w-3 text-[#8C6527]" />
                              Google Agenda
                            </span>
                          ) : (
                            <span
                              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${espStyle.badge}`}
                            >
                              {c.especialidade}
                            </span>
                          )}

                          {isAlerta && (
                            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-200/80 text-amber-900 border border-amber-300 flex items-center gap-1">
                              <Bell className="h-3 w-3" />
                              Lembrete de Reavaliação
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600">
                          <span>Duração: {c.duracao_min || 45} min</span>
                          {c.notas && (
                            <span
                              className={
                                isGoogle
                                  ? 'text-[#73574A] italic line-clamp-1 max-w-md'
                                  : isAlerta
                                    ? 'font-medium text-amber-950'
                                    : 'text-gray-500'
                              }
                            >
                              • {c.notas}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 self-end md:self-auto">
                      {isGoogle ? (
                        <span className="text-[11px] font-medium text-[#8C6527] bg-white px-3 py-1.5 rounded-xl border border-[#E3C89A]/60 shadow-2xs">
                          Evento Externo (Somente Leitura)
                        </span>
                      ) : (
                        <>
                          {/* Status select rápido */}
                          <Select
                            value={c.status}
                            onValueChange={(val) => handleUpdateStatus(c.id, val as StatusConsulta)}
                          >
                            <SelectTrigger className="h-8 w-32 rounded-lg text-xs font-semibold">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Agendada">Agendada</SelectItem>
                              <SelectItem value="Confirmada">Confirmada</SelectItem>
                              <SelectItem value="Concluída">Concluída</SelectItem>
                              <SelectItem value="Cancelada">Cancelada</SelectItem>
                            </SelectContent>
                          </Select>
                          {/* Iniciar Avaliação */}
                          <Button
                            size="sm"
                            onClick={() =>
                              navigate(
                                `/prontuarios/novo?paciente=${c.paciente_id}&especialidade=${encodeURIComponent(
                                  c.especialidade,
                                )}`,
                              )
                            }
                            className="h-8 px-3 rounded-lg bg-gradient-to-r from-[#C9A46A] via-[#B88E52] to-[#A37839] hover:brightness-105 text-[#33221C] text-xs font-semibold flex items-center gap-1.5 shadow-xs border border-[#DFBF8E]/40"
                          >
                            <Play className="h-3.5 w-3.5 fill-current text-[#33221C]" />
                            Atender
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW: MÊS */}
      {viewMode === 'mes' && (
        <AgendaGradeMes
          mesReferencia={currentDate}
          consultas={consultasVisiveis}
          eventosGoogle={eventosGoogleVisiveis}
          aniversariosDoDia={aniversariosDoDia}
          aoAbrirDia={(dia) => {
            setCurrentDate(dia)
            setViewMode('dia')
          }}
        />
      )}

      {/* VIEW: SEMANA */}
      {viewMode === 'semana' && (
        <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm overflow-x-auto">
          <div className="grid grid-cols-7 min-w-[700px] gap-2 divide-x divide-gray-100">
            {weekDays.map((dayDate) => {
              const dayConsultas = consultasVisiveis.filter((c) =>
                isSameDay(new Date(c.data_hora), dayDate),
              )
              const isToday = isSameDay(dayDate, new Date())

              return (
                <div
                  key={dayDate.toISOString()}
                  onClick={() => {
                    setCurrentDate(dayDate)
                    setViewMode('dia')
                  }}
                  className={`p-2.5 rounded-2xl transition-all cursor-pointer hover:bg-gray-50 flex flex-col min-h-[360px] ${
                    isToday ? 'bg-[#FAF4EA] ring-1 ring-[#C9A46A]/40' : ''
                  }`}
                >
                  {/* Day Header */}
                  <div className="text-center pb-2.5 mb-2 border-b border-gray-100">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400 block">
                      {dayDate.toLocaleDateString('pt-BR', { weekday: 'short' })}
                    </span>
                    <span
                      className={`text-lg font-black inline-flex items-center justify-center h-8 w-8 rounded-full mt-0.5 ${
                        isToday ? 'bg-[#C9A46A] text-[#33221C] shadow-xs' : 'text-gray-900'
                      }`}
                    >
                      {dayDate.getDate()}
                    </span>
                  </div>

                  {/* Day Appointment chips */}
                  <div className="space-y-1.5 flex-1 overflow-y-auto">
                    {(() => {
                      const aniversariosDoDiaSemana = aniversariosDoDia(dayDate)
                      return aniversariosDoDiaSemana.map((p) => (
                        <ChipAniversarioSemana key={p.paciente_id} paciente={p} />
                      ))
                    })()}
                    {dayConsultas.length === 0 && aniversariosDoDia(dayDate).length === 0 ? (
                      <span className="text-[10px] text-gray-300 text-center block pt-4">
                        Livre
                      </span>
                    ) : (
                      [
                        ...dayConsultas,
                        ...eventosGoogleVisiveis.filter((g) =>
                          isSameDay(new Date(g.data_hora), dayDate),
                        ),
                      ].map((c) => {
                        const isGoogle = c.origem === 'google'
                        const espStyle =
                          ESPECIALIDADE_COLORS[c.especialidade] || ESPECIALIDADE_COLORS.Fisioterapia
                        const pacNome = isGoogle
                          ? c.titulo_externo || 'Google Agenda'
                          : c.expand?.paciente_id?.nome || 'Paciente'
                        const isAlerta =
                          !isGoogle && (c.notas || '').toUpperCase().includes('[ALERTA')

                        return (
                          <div
                            key={c.id}
                            className={`p-2 rounded-xl text-left border shadow-2xs transition-all hover:scale-[1.02] ${
                              isGoogle
                                ? 'bg-[#FAF5EE] text-[#4A322A] border-[#E3C89A] ring-1 ring-[#C9A46A]/30'
                                : isAlerta
                                  ? 'bg-amber-100/90 text-amber-950 border-amber-300 ring-1 ring-amber-400/40'
                                  : espStyle.badge
                            }`}
                          >
                            <div className="font-bold text-[11px] truncate flex items-center gap-1">
                              {isGoogle ? (
                                <CalendarIcon className="h-2.5 w-2.5 text-[#8C6527] shrink-0" />
                              ) : isAlerta ? (
                                <Bell className="h-2.5 w-2.5 text-amber-700 shrink-0" />
                              ) : null}
                              <span className="truncate">{pacNome}</span>
                            </div>
                            <div className="text-[10px] opacity-80 flex items-center justify-between mt-0.5">
                              <span>{formatHoraPTBR(c.data_hora)}</span>
                              <span className="font-semibold">
                                {isGoogle
                                  ? 'GOOGLE'
                                  : isAlerta
                                    ? 'ALERTA'
                                    : c.especialidade.slice(0, 3)}
                              </span>
                            </div>
                            {isGoogle && c.notas && (
                              <div className="text-[9px] text-[#73574A] truncate mt-0.5 font-normal">
                                {c.notas}
                              </div>
                            )}
                            {isAlerta && c.notas && (
                              <div className="text-[9px] text-amber-800 truncate mt-0.5 font-medium">
                                {c.notas.replace(/\[ALERTA[^\]]*\]/i, '').trim()}
                              </div>
                            )}
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Modal Nova Consulta */}
      <NovaConsultaModal
        open={novaConsultaOpen}
        onOpenChange={setNovaConsultaOpen}
        onSuccess={() => fetchConsultasData(currentDate)}
        nomeAgendaVisivel={nomeProfissionalVisivel}
      />

      {/* Modal Sincronização Google Agenda (Feed .ics e Importação Secreta) */}
      <ModalSincronizacaoIcs
        open={sincronizacaoOpen}
        onOpenChange={setSincronizacaoOpen}
        onSyncComplete={() => fetchConsultasData(currentDate)}
      />
    </div>
  )
}
