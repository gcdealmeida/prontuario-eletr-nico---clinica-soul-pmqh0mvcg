import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeft, Activity, Smartphone, Sparkles, UserPlus, HeartPulse } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/contexts/AuthContext'
import { useSaudeRealtime } from '@/hooks/useSaudeRealtime'
import { PainelMonitorClinico } from '@/components/saude/PainelMonitorClinico'
import {
  SaudeAcessoHealthTracker,
  URL_HEALTH_TRACKER,
} from '@/components/saude/SaudeAcessoHealthTracker'
import { SOUL_HTR } from '@/lib/soulHtrTheme'
import {
  listarSaudeClientes,
  listarSaudeRegistrosTodosClientes,
  criarSaudeCliente,
  type SaudeClienteRecord,
  type SaudeRegistroRecord,
} from '@/services/saudeBemEstar'
import { getAllPacientes } from '@/services/pacientes'
import { SaudeTimelineClinica } from '@/components/saude/SaudeTimelineClinica'
import { SaudeIntervencoes } from '@/components/saude/SaudeIntervencoes'
import { SaudePrescricaoTreinos } from '@/components/saude/SaudePrescricaoTreinos'
import { SaudeHealthTrackerSection } from '@/components/saude/SaudeHealthTrackerSection'
import type { PacienteRecord } from '@/types/database'

export type ModoSaude = 'clinica' | 'health_tracker'
/** Áreas da tela de escolha de Saúde & Bem-Estar (padrão da página Programas). */
export type AreaSaude = 'clinica' | 'cliente' | 'painel'

export default function SaudeBemEstar() {
  const { user, isProfissional } = useAuth()
  const isAdmin = user?.role === 'adm' || user?.role === 'admin'
  const [searchParams, setSearchParams] = useSearchParams()
  const { toast } = useToast()

  const clienteSelecionadoId = searchParams.get('cliente') || ''

  const [clientes, setClientes] = useState<SaudeClienteRecord[]>([])
  const [registros, setRegistros] = useState<SaudeRegistroRecord[]>([])
  const [pacientes, setPacientes] = useState<PacienteRecord[]>([])
  const [carregando, setCarregando] = useState(true)
  const [modalNovoCliente, setModalNovoCliente] = useState(false)

  // Fonte única de verdade: a query string.
  // - Sem ?area=: TELA DE ESCOLHA com três botões/painéis grandes (mesmo
  //   padrão da página Programas, v0.0.198):
  //   "App SOUL HTR - Clínica (Monitoramento)" — REDIRECIONA (mesma aba) ao
  //   app externo SOUL Health Tracker, como antes;
  //   "App SOUL HTR - Cliente (App do cliente)" → ?area=cliente;
  //   "Painel de Monitoramento" → ?area=painel.
  // - ?area=cliente: acesso ao app do cliente (Health Tracker).
  // - ?area=painel: painel de monitoramento clínico (visão geral anterior).
  // Compatibilidade com links antigos: ?modo=health_tracker vira 'cliente';
  // ?interno=1 e ?cliente=<id> (deep links do PainelMonitorClinico) viram 'painel'.
  const areaParam = searchParams.get('area')
  const area: AreaSaude | null =
    areaParam === 'clinica' || areaParam === 'cliente' || areaParam === 'painel'
      ? areaParam
      : searchParams.get('modo') === 'health_tracker'
        ? 'cliente'
        : searchParams.get('interno') === '1' || clienteSelecionadoId
          ? 'painel'
          : null
  const realtime = useSaudeRealtime(area === 'painel' && !clienteSelecionadoId)

  /** Clique em "App SOUL HTR - Clínica (Monitoramento)": redireciona (mesma aba) ao app externo. */
  const irParaClinica = () => {
    window.location.href = URL_HEALTH_TRACKER
  }

  /** Volta para a tela de escolha, limpando os parâmetros de área. */
  const voltarParaEscolha = () => {
    const next = new URLSearchParams(searchParams)
    next.delete('area')
    next.delete('modo')
    next.delete('interno')
    next.delete('cliente')
    setSearchParams(next, { replace: false })
  }

  /** Seleciona uma das áreas da tela de escolha na URL. */
  const escolherArea = (nova: Exclude<AreaSaude, null>) => {
    const next = new URLSearchParams(searchParams)
    next.delete('modo')
    next.delete('interno')
    next.delete('cliente')
    next.set('area', nova)
    setSearchParams(next, { replace: false })
  }

  /** Abre a visão individual de um cliente preservando o painel interno. */
  const abrirClienteInterno = (id: string) => {
    const next = new URLSearchParams(searchParams)
    next.set('cliente', id)
    next.set('interno', '1')
    setSearchParams(next, { replace: false })
  }

  // Form novo cliente
  const [formNome, setFormNome] = useState('')
  const [formEmail, setFormEmail] = useState('')
  const [formNascimento, setFormNascimento] = useState('')
  const [formPaciente, setFormPaciente] = useState('')
  const [formObservacoes, setFormObservacoes] = useState('')
  const [salvandoCliente, setSalvandoCliente] = useState(false)

  const carregar = async () => {
    setCarregando(true)
    try {
      const [cs, rs] = await Promise.all([
        listarSaudeClientes(),
        listarSaudeRegistrosTodosClientes(),
      ])
      setClientes(cs)
      setRegistros(rs)
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao carregar',
        description: 'Não foi possível carregar os dados de Saúde & Bem-Estar.',
        variant: 'destructive',
      })
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    carregar()
    if (!isProfissional) {
      getAllPacientes()
        .then(setPacientes)
        .catch(() => setPacientes([]))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const clienteSelecionado = clientes.find((c) => c.id === clienteSelecionadoId) || null

  const selecionarCliente = (id: string) => {
    const next = new URLSearchParams(searchParams)
    if (id) next.set('cliente', id)
    else next.delete('cliente')
    setSearchParams(next, { replace: true })
  }

  const salvarNovoCliente = async () => {
    if (!formNome.trim()) {
      toast({ title: 'Informe o nome do cliente.', variant: 'destructive' })
      return
    }
    setSalvandoCliente(true)
    try {
      await criarSaudeCliente({
        nome: formNome.trim(),
        email: formEmail.trim() || undefined,
        data_nascimento: formNascimento || undefined,
        observacoes: formObservacoes.trim() || undefined,
        paciente_id: formPaciente || undefined,
        ativo: true,
      })
      toast({ title: 'Cliente de saúde criado!' })
      setModalNovoCliente(false)
      setFormNome('')
      setFormEmail('')
      setFormNascimento('')
      setFormPaciente('')
      setFormObservacoes('')
      await carregar()
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao criar cliente',
        description: 'Verifique os dados e tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoCliente(false)
    }
  }

  // ===== TELA DE ESCOLHA (sem ?area=) — mesmo padrão da página Programas =====
  if (!area) {
    return (
      <div className="min-h-dvh bg-[#FAF5EE] py-10 px-4">
        <div className="mx-auto max-w-4xl space-y-8 text-center">
          <div className="space-y-2">
            <h1 className="text-2xl font-black tracking-tight text-[#33221C] sm:text-3xl">
              Saúde & Bem-Estar
            </h1>
            <p className="text-sm text-[#73574A]">Escolha a área que deseja abrir:</p>
          </div>
          <div className="grid gap-6 sm:grid-cols-3">
            <button
              type="button"
              onClick={irParaClinica}
              className="group rounded-3xl border-2 border-[#E2D4BF] bg-white p-8 text-center shadow-sm transition-all hover:-translate-y-1 hover:border-[#7B4B2A] hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B4B2A]"
            >
              <HeartPulse className="mx-auto h-12 w-12 text-[#7B4B2A]" aria-hidden="true" />
              <span className="mt-4 block text-lg font-black text-[#33221C] group-hover:text-[#7B4B2A]">
                App SOUL HTR - Clínica (Monitoramento)
              </span>
              <span className="mt-2 block text-sm text-[#73574A]">
                Monitoramento em tempo real — abre o app externo Health Tracker (entrar como
                Dra./Prof.)
              </span>
            </button>
            <button
              type="button"
              onClick={() => escolherArea('cliente')}
              className="group rounded-3xl border-2 border-[#E2D4BF] bg-white p-8 text-center shadow-sm transition-all hover:-translate-y-1 hover:border-[#C9A063] hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A063]"
            >
              <Smartphone className="mx-auto h-12 w-12 text-[#C9A063]" aria-hidden="true" />
              <span className="mt-4 block text-lg font-black text-[#33221C] group-hover:text-[#7B4B2A]">
                App SOUL HTR - Cliente (App do cliente)
              </span>
              <span className="mt-2 block text-sm text-[#73574A]">
                Acesso ao aplicativo do cliente (Health Tracker), em nova aba
              </span>
            </button>
            <button
              type="button"
              onClick={() => escolherArea('painel')}
              className="group rounded-3xl border-2 border-[#E2D4BF] bg-white p-8 text-center shadow-sm transition-all hover:-translate-y-1 hover:border-[#5C3A21] hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5C3A21]"
            >
              <Activity className="mx-auto h-12 w-12 text-[#5C3A21]" aria-hidden="true" />
              <span className="mt-4 block text-lg font-black text-[#33221C] group-hover:text-[#7B4B2A]">
                Painel de Monitoramento
              </span>
              <span className="mt-2 block text-sm text-[#73574A]">
                Painel de monitoramento clínico dos clientes, dentro do app da clínica
              </span>
            </button>
          </div>
        </div>
      </div>
    )
  }

  /* ------------------------------------------------------------------ */
  /* Visão individual do cliente                                         */
  /* ------------------------------------------------------------------ */
  if (clienteSelecionado) {
    return (
      <div className="max-w-6xl mx-auto space-y-6 p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="sm" onClick={voltarParaEscolha}>
            <ArrowLeft className="h-4 w-4 mr-1" /> Voltar para a escolha
          </Button>
          <Button variant="ghost" size="sm" onClick={() => selecionarCliente('')}>
            <ArrowLeft className="h-4 w-4 mr-1" /> Voltar ao painel
          </Button>
        </div>
        {area === 'cliente' && <SaudeAcessoHealthTracker clientes={clientes} isAdmin={isAdmin} />}
        {area === 'painel' && (
          <Button
            variant="outline"
            size="sm"
            className="self-start"
            style={{ borderColor: SOUL_HTR.dourado, color: SOUL_HTR.marrom }}
            onClick={() => selecionarCliente('')}
          >
            <ArrowLeft className="h-4 w-4 mr-1" /> Voltar ao painel de monitoramento
          </Button>
        )}
        <div>
          <h1 className="text-2xl font-bold text-[#33221C]">{clienteSelecionado.nome}</h1>
          <p className="text-sm text-[#73574A]">
            {clienteSelecionado.email || 'sem e-mail'}
            {clienteSelecionado.expand?.paciente_id
              ? ` • paciente vinculado: ${clienteSelecionado.expand.paciente_id.nome}`
              : ''}
            {isProfissional ? ' • visão de profissional (somente seus designados)' : ''}
          </p>
        </div>

        <SaudePrescricaoTreinos
          cliente={clienteSelecionado}
          registros={registros}
          onAtualizado={carregar}
        />

        <SaudeTimelineClinica clienteId={clienteSelecionado.id} />

        <SaudeIntervencoes cliente={clienteSelecionado} onContaCriada={carregar} />

        <SaudeHealthTrackerSection
          clienteId={clienteSelecionado.id}
          emailCliente={clienteSelecionado.email || ''}
        />
      </div>
    )
  }

  /* ------------------------------------------------------------------ */
  /* Visão geral                                                         */
  /* ------------------------------------------------------------------ */
  return (
    <div className="max-w-6xl mx-auto space-y-6 p-4 md:p-6">
      <div className="flex flex-col sm:flex-row sm:items-start gap-3">
        <Button variant="outline" size="sm" onClick={voltarParaEscolha}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Voltar para a escolha
        </Button>
        {area === 'painel' && (
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-bold text-[#33221C] flex items-center gap-2">
              <Sparkles className="h-6 w-6 text-[#C9A46A]" /> Painel de Monitoramento
            </h1>
            <p className="text-sm text-[#73574A]">
              {isProfissional
                ? 'Acompanhe o dia a dia de saúde dos pacientes designados a você.'
                : 'Acompanhe o que cada cliente registra: atividade física, sono, bebidas, alimentos, exames e sintomas.'}
            </p>
          </div>
        )}
        {area === 'painel' && !isProfissional && (
          <Button onClick={() => setModalNovoCliente(true)}>
            <UserPlus className="h-4 w-4 mr-2" /> Novo Cliente de Saúde
          </Button>
        )}
      </div>

      {area === 'cliente' ? (
        <SaudeAcessoHealthTracker clientes={clientes} isAdmin={isAdmin} />
      ) : (
        <>
          {/* O PainelMonitorClinico é a ÚNICA lista de cartões de clientes
              (seção "Por Cliente") — alimentada exclusivamente por
              saude_clientes via useSaudeRealtime. Não há uma segunda grade
              de cartões abaixo dela. */}
          <PainelMonitorClinico
            clientes={realtime.clientes}
            registros={realtime.registros}
            lembretes={realtime.lembretes}
            carregando={realtime.carregando}
            notificacoes={realtime.notificacoes}
            recarregar={realtime.recarregar}
            naoLidas={realtime.naoLidas}
            sinoAberto={realtime.sinoAberto}
            setSinoAberto={realtime.setSinoAberto}
            conectado={realtime.conectado}
            onAbrirCliente={abrirClienteInterno}
          />

          {/* Modal novo cliente de saúde */}
          <Dialog open={modalNovoCliente} onOpenChange={setModalNovoCliente}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Novo Cliente de Saúde</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div>
                  <Label>Nome *</Label>
                  <Input value={formNome} onChange={(e) => setFormNome(e.target.value)} />
                </div>
                <div>
                  <Label>E-mail (para o acesso do cliente)</Label>
                  <Input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="cliente@email.com"
                  />
                </div>
                <div>
                  <Label>Data de nascimento</Label>
                  <Input
                    type="date"
                    value={formNascimento}
                    onChange={(e) => setFormNascimento(e.target.value)}
                  />
                </div>
                <div>
                  <Label>Vincular a paciente cadastrado</Label>
                  <Select value={formPaciente} onValueChange={setFormPaciente}>
                    <SelectTrigger>
                      <SelectValue placeholder="Opcional — permite designar profissionais" />
                    </SelectTrigger>
                    <SelectContent className="max-h-64">
                      {pacientes.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Observações</Label>
                  <Textarea
                    rows={3}
                    value={formObservacoes}
                    onChange={(e) => setFormObservacoes(e.target.value)}
                  />
                </div>
                <p className="text-xs text-[#73574A]">
                  Depois de criar, abra o cliente para gerar a conta de acesso do app Cliente Soul
                  (e-mail + senha).
                </p>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setModalNovoCliente(false)}>
                  Cancelar
                </Button>
                <Button onClick={salvarNovoCliente} disabled={salvandoCliente}>
                  {salvandoCliente ? 'Salvando...' : 'Criar cliente'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  )
}
