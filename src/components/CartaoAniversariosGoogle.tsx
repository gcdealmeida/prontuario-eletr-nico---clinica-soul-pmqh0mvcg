import { useState, useCallback } from 'react'
import { Cake, CalendarPlus, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react'
import { ConnectorButton } from '@/components/skip/ConnectorButton'
import { useToast } from '@/hooks/use-toast'
import { sincronizarAniversariosGoogle } from '@/lib/aniversariosGoogle'

/**
 * Cartão de sincronização de aniversários (Parte 2): cada profissional conecta
 * a PRÓPRIA conta do Google Calendar (modo users' own, toolkit googlecalendar)
 * e o app cria, na agenda dele, um evento anual recorrente (dia inteiro) para
 * o aniversário de cada paciente. Idempotente: reexecutar não duplica.
 */
export function CartaoAniversariosGoogle({ aoMudarConexao }: { aoMudarConexao?: () => void }) {
  const { toast } = useToast()
  const [sincronizando, setSincronizando] = useState(false)

  const handleSincronizar = useCallback(async () => {
    setSincronizando(true)
    try {
      const res = await sincronizarAniversariosGoogle()
      if (res.erros.length === res.total && res.total > 0) {
        toast({
          title: 'Não foi possível sincronizar',
          description: res.erros[0] || 'Verifique sua conexão com o Google Calendar.',
          variant: 'destructive',
        })
      } else {
        toast({
          title: 'Aniversários sincronizados',
          description:
            res.criados + res.atualizados === 0
              ? 'Todos os aniversários já estavam no seu Google Calendar — nada a criar.'
              : `${res.criados + res.atualizados} aniversário(s) criado(s)/atualizado(s) no seu Google Calendar.${
                  res.erros.length > 0 ? ` ${res.erros.length} com falha.` : ''
                }`,
        })
      }
    } catch (err: unknown) {
      toast({
        title: 'Erro ao sincronizar',
        description: err instanceof Error ? err.message : 'Erro inesperado.',
        variant: 'destructive',
      })
    } finally {
      setSincronizando(false)
    }
  }, [toast])

  return (
    <div className="rounded-2xl border border-pink-200 bg-pink-50/60 p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-white border border-pink-200 p-2.5 shrink-0">
          <Cake className="h-5 w-5 text-pink-600" aria-hidden="true" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-bold text-sm text-pink-950">Aniversários no seu Google Calendar</h3>
          <p className="text-xs text-pink-900/70 mt-0.5">
            Conecte a sua conta: criamos um evento anual (dia inteiro, “🎂 Aniversário — Nome do
            Paciente”) na sua agenda para cada paciente, repetindo todo ano. Conectar de novo não
            duplica nada.
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <ConnectorButton
              toolkit="googlecalendar"
              name="Google Calendar"
              onConnected={() => {
                aoMudarConexao?.()
                void handleSincronizar()
              }}
            />
            <button
              type="button"
              onClick={() => void handleSincronizar()}
              disabled={sincronizando}
              className="h-9 px-3 rounded-xl border border-pink-300 bg-white text-pink-800 text-xs font-semibold hover:bg-pink-50 disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-400 flex items-center gap-1.5"
            >
              {sincronizando ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Sincronizar aniversários agora
            </button>
          </div>

          <p className="text-[11px] text-pink-900/60 mt-2 flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3 text-pink-500" aria-hidden="true" />
            Pacientes novos (ou nascimento editado) entram automaticamente na próxima sincronização.
          </p>
          <p className="text-[11px] text-pink-900/60 mt-1 flex items-center gap-1">
            <AlertCircle className="h-3 w-3 text-pink-400" aria-hidden="true" />
            Só o profissional conectado escreve na própria agenda — a conta usada é a sua, não a da
            clínica.
          </p>
          <span className="sr-only" aria-live="polite">
            {sincronizando ? 'Sincronizando aniversários…' : 'Pronto para sincronizar.'}
          </span>
        </div>
      </div>
    </div>
  )
}
