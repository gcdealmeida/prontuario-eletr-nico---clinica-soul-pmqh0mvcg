import pb from '@/lib/pocketbase/client'
import type { EventoProntuarioInput, TipoEventoProntuario } from './tiposEvento'

/**
 * Registro de auditoria do prontuário (coleção `eventos_prontuario`, migration 0085).
 * Toda ação relevante dentro do prontuário do paciente gera um evento com
 * QUEM fez (nome do profissional), O QUÊ (tipo + descrição) e QUANDO (created autodate).
 *
 * O registro é "fire-and-forget": falha ao gravar o evento NUNCA bloqueia a
 * ação principal (salvar avaliação, evolução, programa, documento, anexo).
 */

export const TIPOS_EVENTO_PRONTUARIO: readonly TipoEventoProntuario[] = [
  'Cadastro',
  'Avaliação',
  'Evolução',
  'Programa',
  'Documento',
  'Anexo',
] as const

export { TIPO_EVENTO_COMO_FICHA, TIPO_EVENTO_POR_ORIGEM } from './tiposEvento'

function nomeAutor(): string {
  const rec = pb.authStore.record as unknown as { name?: string; email?: string } | null
  return rec?.name || rec?.email?.split('@')[0] || 'Profissional'
}

function idAutor(): string {
  return pb.authStore.record?.id || ''
}

/**
 * Grava um evento de auditoria no prontuário do paciente.
 * Retorna o registro criado (ou null se falhou — chamadores não devem await
 * com tratamento de erro pesado; o console registra o problema).
 */
export async function registrarEventoProntuario(input: EventoProntuarioInput) {
  try {
    return await pb.collection('eventos_prontuario').create({
      paciente: input.pacienteId,
      autor: nomeAutor(),
      autor_id: idAutor(),
      tipo: input.tipo,
      acao: input.acao,
      descricao: input.descricao || '',
      referencia_id: input.referenciaId || '',
    })
  } catch (err) {
    console.warn('[eventos_prontuario] falha ao registrar evento:', err)
    return null
  }
}

/** Versão void para chamar em fluxos onde não se quer esperar a gravação. */
export function dispararEventoProntuario(input: EventoProntuarioInput) {
  void registrarEventoProntuario(input)
}

/**
 * Busca os eventos de auditoria do paciente, mais recentes primeiro.
 */
export async function getEventosProntuario(pacienteId: string) {
  return await pb.collection('eventos_prontuario').getList(1, 100, {
    filter: `paciente = "${pacienteId}"`,
    sort: '-created',
  })
}
