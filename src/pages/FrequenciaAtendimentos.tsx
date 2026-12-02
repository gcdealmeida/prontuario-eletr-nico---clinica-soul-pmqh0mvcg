import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { listarUsuarios } from '@/services/gestao'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { getAllPresencas } from '@/services/presencas'
import { getHojeBrasilYMD } from '@/lib/constants'
import {
  exportarAtendimentosExcel,
  exportarAtendimentosPdf,
  type MetaExportAtendimentos,
} from '@/lib/exportFrequenciaAtendimentos'
import { FileSpreadsheet, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { isGestorRole, isProfissionalRole, roleLabel } from '@/lib/roles'
import type { PresencaRecord, UserRecord } from '@/types/database'
import {
  contagemPorPessoa,
  ordenarAtendimentos,
  periodoFrequencia,
  realizadosEntre,
  resumoAtendimentos,
  ROTULOS_PERIODO,
  ymdAddMeses,
  ymdInicioMes,
  type PresetPeriodo,
} from '@/lib/frequenciaAtendimentos'
import { GraficoComparativoFrequencia } from '@/components/frequencia/GraficoComparativoFrequencia'
import { ListaAtendimentosPeriodo } from '@/components/frequencia/ListaAtendimentosPeriodo'

/** Valor do seletor do ADM que significa "todos os profissionais" (não é um id real). */
const TODOS_PROFISSIONAIS = '__todos__'

const PRESETS: PresetPeriodo[] = [
  'semana',
  'mes',
  'mes_anterior',
  '7d',
  '30d',
  '90d',
  'personalizado',
]

/** Meses de histórico carregados: cobre o gráfico comparativo (até 12 meses) e o mês anterior. */
const MESES_HISTORICO = 13

/** Frequência de Atendimentos: para o Profissional, os próprios atendimentos
 *  (presenças com profissional_id = usuário); para o ADM, um seletor permite
 *  escolher qualquer profissional e a área mostra a frequência dele. */
export default function FrequenciaAtendimentos() {
  const { user, isAdmin } = useAuth()
  const hoje = useMemo(() => getHojeBrasilYMD(), [])
  const inicioHistorico = useMemo(
    () => ymdAddMeses(ymdInicioMes(hoje), -(MESES_HISTORICO - 1)),
    [hoje],
  )
  const [presencas, setPresencas] = useState<PresencaRecord[]>([])
  const [carregando, setCarregando] = useState(true)
  const [preset, setPreset] = useState<PresetPeriodo>('30d')
  const [personalizado, setPersonalizado] = useState({ inicio: ymdInicioMes(hoje), fim: hoje })

  // Profissionais ativos do sistema (só o ADM lista; para o Profissional fica vazio).
  const [profissionais, setProfissionais] = useState<UserRecord[]>([])
  const [profissionalId, setProfissionalId] = useState('')

  const ehAdm = isAdmin || isGestorRole(user?.role)

  // Padrão do seletor: se o ADM também for profissional, mostrar o dele; senão, o primeiro.
  useEffect(() => {
    if (!ehAdm) return
    let ativo = true
    listarUsuarios()
      .then((usuarios) => {
        if (!ativo) return
        const lista = usuarios.filter(
          (u) =>
            (isProfissionalRole(u.role) || isGestorRole(u.role)) && u.access_status !== 'suspended',
        )
        setProfissionais(lista)
        if (!lista.length) {
          setProfissionalId('')
          return
        }
        // '' = Todos os profissionais (só é selecionável pelo ADM, no seletor).
        const proprio = lista.find((u) => u.id === user?.id)
        setProfissionalId(proprio ? proprio.id : lista[0].id)
      })
      .catch(() => {
        if (!ativo) return
        setProfissionais([])
        setProfissionalId('')
      })
    return () => {
      ativo = false
    }
  }, [ehAdm, user?.id])

  useEffect(() => {
    // '' = todos os profissionais (só o ADM tem permissão de API para listar sem filtro).
    const ehTodos = ehAdm && profissionalId === TODOS_PROFISSIONAIS
    const alvoId = ehTodos ? '' : ehAdm ? profissionalId : user?.id
    if (!alvoId) {
      if (ehTodos) {
        let ativoTodos = true
        setCarregando(true)
        getAllPresencas({ dataInicio: inicioHistorico, dataFim: hoje }).then((lista) => {
          if (!ativoTodos) return
          setPresencas(lista)
          setCarregando(false)
        })
        return () => {
          ativoTodos = false
        }
      }
      return
    }
    let ativo = true
    setCarregando(true)
    // Uma consulta cobre o histórico: semana, mês, período filtrado e gráfico saem daqui.
    getAllPresencas({ profissionalId: alvoId, dataInicio: inicioHistorico, dataFim: hoje }).then(
      (lista) => {
        if (!ativo) return
        setPresencas(lista)
        setCarregando(false)
      },
    )
    return () => {
      ativo = false
    }
  }, [ehAdm, profissionalId, user?.id, inicioHistorico, hoje])

  const profissionalEscolhido = profissionais.find((p) => p.id === profissionalId)

  const semana = periodoFrequencia('semana', hoje, personalizado)
  const mes = periodoFrequencia('mes', hoje, personalizado)
  const totalSemana = realizadosEntre(presencas, semana.inicio, semana.fim).length
  const totalMes = realizadosEntre(presencas, mes.inicio, mes.fim).length

  const periodo = periodoFrequencia(preset, hoje, personalizado)
  const doPeriodo = useMemo(
    () => (periodo.valido ? realizadosEntre(presencas, periodo.inicio, periodo.fim) : []),
    [presencas, periodo.inicio, periodo.fim, periodo.valido],
  )

  const escopoExportacao = profissionalEscolhido
    ? profissionalEscolhido.name || profissionalEscolhido.email
    : 'Todos os profissionais'
  const exportar = (tipo: 'xlsx' | 'pdf') => {
    if (!periodo.valido || carregando) return
    const meta: MetaExportAtendimentos = {
      escopo: escopoExportacao,
      preset,
      inicio: periodo.inicio,
      fim: periodo.fim,
    }
    if (tipo === 'xlsx') exportarAtendimentosExcel(doPeriodo, meta)
    else exportarAtendimentosPdf(doPeriodo, meta)
  }
  const atendimentosOrdenados = useMemo(() => ordenarAtendimentos(doPeriodo), [doPeriodo])
  const resumo = useMemo(() => resumoAtendimentos(doPeriodo), [doPeriodo])
  const ranking = useMemo(
    () => (preset === 'mes' ? contagemPorPessoa(doPeriodo) : null),
    [preset, doPeriodo],
  )

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-serif font-bold text-[#4A322A]">Frequência de Atendimentos</h1>
        <p className="text-sm text-[#73574A]">
          {ehAdm
            ? 'Frequência de qualquer profissional da clínica, por semana, mês e período.'
            : 'Seus atendimentos realizados, por semana, mês e período.'}
        </p>
      </header>

      {/* Seletor de profissional (exclusivo do ADM) */}
      {ehAdm && (
        <div className="bg-white rounded-2xl p-6 border border-[#E9E1D2] shadow-xs">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-1.5 max-w-md">
              <Label htmlFor="seletor-profissional-frequencia" className="text-xs text-[#73574A]">
                Profissional
              </Label>
              <Select
                value={profissionalId}
                onValueChange={setProfissionalId}
                disabled={profissionais.length === 0}
              >
                <SelectTrigger id="seletor-profissional-frequencia" className="w-full">
                  <SelectValue placeholder="Escolha um profissional" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={TODOS_PROFISSIONAIS}>Todos os profissionais</SelectItem>
                  {profissionais.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name || p.email}
                      {p.especialidade ? ` — ${p.especialidade}` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {profissionais.length === 0 && (
                <p className="text-xs text-gray-400">
                  Nenhum profissional ativo encontrado no sistema.
                </p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs text-[#73574A]">Exportar</Label>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={carregando || !periodo.valido || doPeriodo.length === 0}
                  onClick={() => exportar('xlsx')}
                >
                  <FileSpreadsheet className="mr-2 h-4 w-4" aria-hidden="true" />
                  Excel
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={carregando || !periodo.valido || doPeriodo.length === 0}
                  onClick={() => exportar('pdf')}
                >
                  <FileText className="mr-2 h-4 w-4" aria-hidden="true" />
                  PDF
                </Button>
              </div>
              <p className="text-xs text-gray-400">
                Exporta os {doPeriodo.length} atendimento(s) do período em exibição.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Estatísticas da semana e do mês */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl p-6 border border-[#E9E1D2] shadow-xs">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#73574A]">
            Atendimentos na semana
          </span>
          <p className="mt-3 text-3xl font-bold font-serif text-[#4A322A]" aria-live="polite">
            {carregando ? '—' : totalSemana}
          </p>
          <p className="text-xs text-gray-400 mt-1">Desde segunda-feira até hoje</p>
        </div>
        <div className="bg-white rounded-2xl p-6 border border-[#E9E1D2] shadow-xs">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#73574A]">
            Atendimentos no mês
          </span>
          <p className="mt-3 text-3xl font-bold font-serif text-[#4A322A]" aria-live="polite">
            {carregando ? '—' : totalMes}
          </p>
          <p className="text-xs text-gray-400 mt-1">Desde o dia 1 até hoje</p>
        </div>
      </div>

      {/* Período escolhido pelo profissional */}
      <section
        aria-labelledby="titulo-periodo-frequencia"
        className="bg-white rounded-2xl p-6 border border-[#E9E1D2] shadow-xs space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <h2
            id="titulo-periodo-frequencia"
            className="text-lg font-serif font-bold text-[#4A322A]"
          >
            Atendimentos do período
          </h2>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="periodo-frequencia" className="text-xs text-[#73574A]">
              Mostrar
            </Label>
            <Select value={preset} onValueChange={(v) => setPreset(v as PresetPeriodo)}>
              <SelectTrigger id="periodo-frequencia" className="w-[220px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PRESETS.map((p) => (
                  <SelectItem key={p} value={p}>
                    {ROTULOS_PERIODO[p]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {preset === 'personalizado' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-md">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inicio-personalizado-frequencia" className="text-xs text-[#73574A]">
                Data inicial
              </Label>
              <Input
                id="inicio-personalizado-frequencia"
                type="date"
                autoComplete="off"
                min={inicioHistorico}
                max={hoje}
                value={personalizado.inicio}
                onChange={(e) => setPersonalizado((s) => ({ ...s, inicio: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="fim-personalizado-frequencia" className="text-xs text-[#73574A]">
                Data final
              </Label>
              <Input
                id="fim-personalizado-frequencia"
                type="date"
                autoComplete="off"
                min={inicioHistorico}
                max={hoje}
                value={personalizado.fim}
                onChange={(e) => setPersonalizado((s) => ({ ...s, fim: e.target.value }))}
              />
            </div>
            {!periodo.valido && (
              <p role="alert" className="sm:col-span-2 text-sm text-red-700">
                A data inicial deve ser anterior ou igual à data final.
              </p>
            )}
          </div>
        )}

        <p className="text-sm text-[#4A322A]">
          <span className="font-bold font-serif text-2xl mr-2">
            {carregando ? '—' : doPeriodo.length}
          </span>
          atendimento(s) em {ROTULOS_PERIODO[preset].toLowerCase()}
        </p>

        {carregando ? (
          <p className="text-sm text-[#73574A]">Carregando atendimentos…</p>
        ) : (
          <ListaAtendimentosPeriodo
            atendimentos={atendimentosOrdenados}
            resumo={resumo}
            ranking={ranking}
          />
        )}
      </section>

      {/* Comparativo mês a mês com insight automático */}
      {!carregando && <GraficoComparativoFrequencia presencas={presencas} hoje={hoje} />}
    </div>
  )
}
