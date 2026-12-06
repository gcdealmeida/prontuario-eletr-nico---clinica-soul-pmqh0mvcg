/**
 * Lista de profissionais para o seletor de agenda do painel da Agenda.
 * Fire-and-forget: falha carregando a lista mostra estado vazio e nunca quebra
 * a página (o seletor só desaparece, a visão interna continua funcionando).
 */
import { useEffect, useMemo, useState } from 'react'
import type { UserRecord } from '@/types/database'
import { listarUsuarios } from '@/services/gestao'

export function useProfissionaisAgenda(ativo: boolean) {
  const [usuarios, setUsuarios] = useState<UserRecord[]>([])
  const [carregando, setCarregando] = useState(false)

  useEffect(() => {
    if (!ativo) {
      setUsuarios([])
      setCarregando(false)
      return
    }
    let cancelado = false
    setCarregando(true)
    listarUsuarios()
      .then((todos) => {
        if (!cancelado) setUsuarios(todos)
      })
      .catch((e: unknown) => {
        console.warn('[Agenda] Falha ao carregar profissionais:', e)
        if (!cancelado) setUsuarios([])
      })
      .finally(() => {
        if (!cancelado) setCarregando(false)
      })
    return () => {
      cancelado = true
    }
  }, [ativo])

  /** Somente quem tem agenda Google configurada (o embed precisa do ID). */
  const profissionaisComAgenda = useMemo(
    () =>
      usuarios
        .filter((u) => (u.google_agenda_id || '').trim() !== '')
        .sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email, 'pt-BR')),
    [usuarios],
  )

  return { profissionaisComAgenda, carregando }
}
