import { useCallback, useEffect, useState } from 'react'
import type { EventoGoogleAgenda } from '@/lib/googleAgendaConnector'
import type { ConsultaRecord } from '@/types/database'
import { listarEventosGoogle, estaConectado } from '@/lib/googleAgendaConnector'
import { useAuth } from '@/contexts/AuthContext'

/**
 * Compromissos da agenda Google do usuário logado, convertidos para o formato
 * de consulta da grade da Agenda (badge "Google Agenda" + "Evento Externo").
 * Somente leitura e SEM persistência: nada é gravado no banco de consultas.
 * Sem sessão restaurada ou sem conta Google conectada: lista vazia e SEM erro
 * (o convite para conectar é o cartão "Integração com Google Agenda" acima).
 */
export function useEventosGoogle(currentDate: Date, viewMode: 'dia' | 'semana' | 'mes') {
  const { isAuthenticated, isLoading } = useAuth()
  const [eventos, setEventos] = useState<ConsultaRecord[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(false)

  const carregar = useCallback(async () => {
    setErro(null)
    try {
      // Sem sessão restaurada (ainda carregando ou visitante anônimo): não chama
      // a plataforma — evita o 401 "Sign in to use connectors." ao abrir a página.
      if (isLoading || !isAuthenticated) {
        setEventos([])
        return
      }
      if (!(await estaConectado())) {
        setEventos([])
        return
      }
      setCarregando(true)
      const inicio = new Date(currentDate)
      const fim = new Date(currentDate)
      if (viewMode === 'semana') {
        // Mesma semana (seg–dom) usada pela grade.
        const day = inicio.getDay()
        const diff = inicio.getDate() - day + (day === 0 ? -6 : 1)
        inicio.setDate(diff)
        inicio.setHours(0, 0, 0, 0)
        fim.setTime(inicio.getTime())
        fim.setDate(inicio.getDate() + 6)
        fim.setHours(23, 59, 59, 999)
      } else if (viewMode === 'mes') {
        // Mês completo (1º ao último dia), mesma janela da grade mensal.
        inicio.setDate(1)
        inicio.setHours(0, 0, 0, 0)
        fim.setTime(inicio.getTime())
        fim.setMonth(fim.getMonth() + 1, 0)
        fim.setHours(23, 59, 59, 999)
      } else {
        inicio.setHours(0, 0, 0, 0)
        fim.setHours(23, 59, 59, 999)
      }

      const brutos = await listarEventosGoogle(inicio, fim)
      setEventos(brutos.map((e) => converterEventoParaConsulta(e)))
    } catch (e: unknown) {
      setEventos([])
      setErro(
        e instanceof Error
          ? e.message
          : 'Não foi possível carregar seus compromissos do Google Agenda.',
      )
    } finally {
      setCarregando(false)
    }
  }, [currentDate, viewMode, isLoading, isAuthenticated])

  useEffect(() => {
    carregar()
  }, [carregar])

  return { eventos, erro, carregando, recarregar: carregar }
}

/** Converte um evento do Google para o formato que a grade da Agenda já renderiza. */
function converterEventoParaConsulta(e: EventoGoogleAgenda): ConsultaRecord {
  const duracaoMin = Math.max(1, Math.round((e.fim.getTime() - e.inicio.getTime()) / 60000))
  const notas = [e.local, e.descricao].filter(Boolean).join(' • ') || undefined
  return {
    id: `google-${e.id}`,
    paciente_id: '',
    especialidade: 'Fisioterapia',
    data_hora: e.inicio.toISOString(),
    duracao_min: e.diaInteiro ? 45 : duracaoMin,
    status: 'Agendada',
    notas,
    origem: 'google',
    titulo_externo: e.titulo,
    created: e.inicio.toISOString(),
    updated: e.inicio.toISOString(),
  }
}
