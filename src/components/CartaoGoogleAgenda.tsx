import { useCallback, useEffect, useState } from 'react'
import { CalendarCheck2, CalendarX2, ExternalLink, Loader2 } from 'lucide-react'
import { ConnectorButton } from '@/components/skip/ConnectorButton'
import { useAuth } from '@/contexts/AuthContext'
import { getEstadoConexaoGoogle, TOOLKIT_GOOGLE_CALENDAR } from '@/lib/googleAgendaConnector'

interface CartaoGoogleAgendaProps {
  /** Recarrega a grade da agenda após conectar/desconectar (entrada/saída de eventos Google). */
  aoMudarConexao?: () => void
}

/**
 * Cartão "Integração com Google Agenda" da tela Agenda: cada usuário conecta a
 * PRÓPRIA conta Google (ConnectorButton / skipConnectors — nada manual aqui).
 * Mostra "Conectado como <email>" e recarrega a agenda após conectar.
 * Só consulta a plataforma com a sessão restaurada (evita 401 ao abrir a página).
 */
export function CartaoGoogleAgenda({ aoMudarConexao }: CartaoGoogleAgendaProps) {
  const { isAuthenticated, isLoading } = useAuth()
  const [estado, setEstado] = useState<Awaited<ReturnType<typeof getEstadoConexaoGoogle>>>({
    conectado: false,
  })
  const [carregando, setCarregando] = useState(true)

  const recarregarEstado = useCallback(async () => {
    try {
      setEstado(await getEstadoConexaoGoogle())
    } catch {
      // Sem estado (ex.: resposta inesperada da plataforma): assume desconectado.
      setEstado({ conectado: false })
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    // Sessão ainda restaurando (ou visitante anônimo): não consulta a plataforma.
    if (isLoading || !isAuthenticated) {
      setEstado({ conectado: false })
      setCarregando(isLoading)
      return
    }
    recarregarEstado()
    // Voltar da tela de consentimento do Google atualiza o estado in place.
    const onFocus = () => recarregarEstado()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [recarregarEstado, isLoading, isAuthenticated])

  const handleConexaoConcluida = () => {
    recarregarEstado()
    aoMudarConexao?.()
  }

  return (
    <section
      aria-labelledby="titulo-google-agenda"
      className="rounded-2xl border border-[#E3C89A] bg-[#FAF5EE]/70 p-4 sm:p-5 shadow-sm"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E3C89A]/60 bg-[#FAF4EA] text-[#8C6527]">
            <CalendarCheck2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2
              id="titulo-google-agenda"
              className="text-sm font-bold text-[#4A322A] flex items-center gap-2"
            >
              Integração com Google Agenda
              {estado.conectado && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  <CalendarCheck2 className="h-3 w-3" aria-hidden="true" />
                  Ativa
                </span>
              )}
            </h2>
            <p className="mt-0.5 text-xs text-[#73574A]">
              {carregando ? (
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  Verificando conexão…
                </span>
              ) : estado.conectado ? (
                estado.email ? (
                  <>
                    Conectado como <span className="font-semibold">{estado.email}</span>. Seus
                    compromissos do Google aparecem na grade abaixo e novos agendamentos são
                    copiados para lá.
                  </>
                ) : (
                  'Conta Google conectada. Seus compromissos do Google aparecem na grade abaixo e novos agendamentos são copiados para lá.'
                )
              ) : (
                'Conecte sua conta Google para ver seus compromissos aqui e copiar novos agendamentos para o seu Google Agenda.'
              )}
            </p>
            <p className="mt-1 text-[11px] text-[#8C6527] flex items-center gap-1">
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
              Eventos do Google são somente leitura nesta grade.
            </p>
            <p className="text-[11px] text-[#8C6527] flex items-center gap-1">
              <CalendarX2 className="h-3 w-3" aria-hidden="true" />
              Desconectar encerra a importação e a cópia de novos agendamentos.
            </p>
          </div>
        </div>

        <div className="shrink-0 self-start md:self-center">
          <ConnectorButton
            toolkit={TOOLKIT_GOOGLE_CALENDAR}
            name="Google Agenda"
            onConnected={handleConexaoConcluida}
          />
        </div>
      </div>
    </section>
  )
}
