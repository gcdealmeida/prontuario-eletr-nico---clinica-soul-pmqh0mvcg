/**
 * Faixa de estado da conexão Google dentro do painel da Agenda: mostra se a
 * conta do próprio usuário está conectada (badge + e-mail), botão de
 * conectar/desconectar (ConnectorButton) e retry do espelhamento pendente —
 * reespelha consultas que não têm vínculo (google_event_uid) com o Google.
 */
import { useCallback, useEffect, useState } from 'react'
import { CalendarCheck2, Loader2, RefreshCw } from 'lucide-react'
import { ConnectorButton } from '@/components/skip/ConnectorButton'
import { getConsultas, updateConsulta } from '@/services/consultas'
import {
  estaConectado,
  espelharConsultaNoGoogle,
  getEstadoConexaoGoogle,
  type EstadoConexaoGoogle,
} from '@/lib/googleAgendaConnector'
import { useToast } from '@/hooks/use-toast'

export function FaixaEstadoGoogle({ aoMudarConexao }: { aoMudarConexao?: () => void }) {
  const { toast } = useToast()
  const [estado, setEstado] = useState<EstadoConexaoGoogle>({ conectado: false })
  const [carregando, setCarregando] = useState(true)
  const [reprocessando, setReprocessando] = useState(false)
  const [pendentes, setPendentes] = useState(0)

  const recarregarEstado = useCallback(async () => {
    try {
      setEstado(await getEstadoConexaoGoogle())
    } catch {
      setEstado({ conectado: false })
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    recarregarEstado()
    // Voltar da tela de consentimento do Google atualiza o estado in place.
    const onFocus = () => recarregarEstado()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [recarregarEstado])

  /** Consultas do usuário sem vínculo com evento do Google (espelho pendente). */
  const contarPendentes = useCallback(async () => {
    try {
      const pendentesGoogle = await getConsultas('google_event_uid = ""')
      setPendentes(pendentesGoogle.length)
    } catch {
      setPendentes(0)
    }
  }, [])

  useEffect(() => {
    contarPendentes()
  }, [contarPendentes])

  /** Tenta de novo o espelhamento das consultas sem vínculo. Nunca bloqueia. */
  const tentarEspelharPendentes = async () => {
    setReprocessando(true)
    try {
      const pendentesGoogle = await getConsultas('google_event_uid = ""')
      let espelhadas = 0
      let falhas = 0
      for (const consulta of pendentesGoogle) {
        if (consulta.origem === 'google') continue
        const inicio = new Date(consulta.data_hora)
        const fim = new Date(inicio.getTime() + (consulta.duracao_min || 45) * 60000)
        const espelho = await espelharConsultaNoGoogle({
          titulo: consulta.expand?.paciente_id?.nome
            ? `${consulta.expand.paciente_id.nome} · ${consulta.especialidade}`
            : `Consulta de ${consulta.especialidade}`,
          descricao: consulta.notas || undefined,
          inicio,
          fim,
        })
        if (espelho.ok && espelho.google_event_id) {
          await updateConsulta(consulta.id, {
            google_event_uid: espelho.google_event_id,
          }).catch(() => {})
          espelhadas += 1
        } else {
          falhas += 1
        }
      }
      if (espelhadas + falhas === 0) {
        toast({
          title: 'Nada pendente',
          description: 'Todas as consultas já possuem vínculo com o Google Agenda.',
        })
      } else if (falhas === 0) {
        toast({
          title: 'Espelhamento concluído',
          description: `${espelhadas} consulta(s) copiada(s) para o Google Agenda.`,
        })
      } else {
        toast({
          title: 'Espelhamento parcial',
          description: `${espelhadas} copiada(s), ${falhas} com falha. As consultas continuam salvas no sistema.`,
          variant: 'destructive',
        })
      }
      await contarPendentes()
      aoMudarConexao?.()
    } finally {
      setReprocessando(false)
    }
  }

  if (carregando) {
    return (
      <div
        role="status"
        className="flex items-center gap-2 rounded-2xl border border-[#E3C89A] bg-[#FAF5EE]/70 px-4 py-3 text-xs text-[#73574A]"
      >
        <Loader2 className="h-4 w-4 animate-spin text-[#8C6527]" aria-hidden="true" />
        Verificando conexão com o Google Agenda…
      </div>
    )
  }

  return (
    <section
      aria-labelledby="titulo-estado-google-agenda"
      className="rounded-2xl border border-[#E3C89A] bg-[#FAF5EE]/70 p-4 sm:p-5 shadow-sm"
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E3C89A]/60 bg-[#FAF4EA] text-[#8C6527]">
            <CalendarCheck2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2
              id="titulo-estado-google-agenda"
              className="text-sm font-bold text-[#4A322A] flex items-center gap-2"
            >
              Google Agenda — escrita integrada
              {estado.conectado && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  <CalendarCheck2 className="h-3 w-3" aria-hidden="true" />
                  Ativa
                </span>
              )}
            </h2>
            <p className="mt-0.5 text-xs text-[#73574A]">
              {estado.conectado
                ? estado.email
                  ? `Conectado como ${estado.email}. Consultas criadas ou editadas aqui são copiadas para o seu Google Agenda.`
                  : 'Conta conectada: consultas criadas ou editadas aqui são copiadas para o seu Google Agenda.'
                : 'Sem conta conectada: as consultas são salvas apenas no sistema. Conecte sua conta para copiá-las ao Google.'}
            </p>
            {!estado.conectado && pendentes > 0 && (
              <p className="mt-1 text-[11px] font-semibold text-amber-800">
                {pendentes} consulta(s) ainda sem vínculo com o Google — conecte a conta para
                copiá-las.
              </p>
            )}
          </div>
        </div>

        <div className="shrink-0 flex flex-wrap items-center gap-2 self-start md:self-center">
          {estado.conectado && pendentes > 0 && (
            <button
              type="button"
              onClick={() => void tentarEspelharPendentes()}
              disabled={reprocessando}
              className="h-9 px-3 rounded-xl border border-[#E3C89A] bg-white text-[#4A322A] text-xs font-semibold hover:bg-[#FAF5EE] disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A46A] flex items-center gap-1.5"
            >
              {reprocessando ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Tentar copiar {pendentes} pendente(s)
            </button>
          )}
          <ConnectorButton
            toolkit="googlecalendar"
            name="Google Agenda"
            onConnected={() => {
              recarregarEstado()
              contarPendentes()
              aoMudarConexao?.()
            }}
          />
        </div>
      </div>
    </section>
  )
}
