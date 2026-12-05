import pb from '@/lib/pocketbase/client'
import type { TimelineRecord, TipoTimeline } from '@/types/database'

/**
 * Registro de auditoria do prontuário (coleção `timeline`, campos autor/autor_id
 * da migration 0086). Toda ação relevante dentro do prontuário do paciente gera
 * um evento na Timeline com QUEM fez (nome do profissional), O QUÊ (tipo +
 * título + descrição) e QUANDO (data_evento).
 *
 * O registro é "fire-and-forget": falha ao gravar o evento NUNCA bloqueia a
 * ação principal (salvar cadastro, evolução, programa, documento, anexo).
 */

export type TipoEventoProntuario = Extract<
  TipoTimeline,
  'Cadastro' | 'Avaliação' | 'Evolução' | 'Programa' | 'Documento' | 'Anexo'
>

export interface EventoProntuarioInput {
  pacienteId: string
  tipo: TipoEventoProntuario
  /** Título curto do evento, ex.: "Editou os dados do cadastro". */
  titulo: string
  /** Detalhe opcional (ex.: nome do documento, nome do programa). */
  descricao?: string
  especialidade?: string
}

function nomeAutor(): string {
  const rec = pb.authStore.record as unknown as { name?: string; email?: string } | null
  return rec?.name || rec?.email?.split('@')[0] || 'Profissional'
}

function idAutor(): string {
  return pb.authStore.record?.id || ''
}

/**
 * Grava um evento de auditoria na Timeline do paciente (collection `timeline`).
 * Retorna o registro criado (ou null se falhou — chamadores não devem await
 * com tratamento de erro pesado; o console registra o problema).
 */
export async function registrarEventoProntuario(
  input: EventoProntuarioInput,
): Promise<TimelineRecord | null> {
  try {
    const payload: Record<string, unknown> = {
      paciente_id: input.pacienteId,
      tipo: input.tipo,
      titulo: input.titulo,
      conteudo: input.descricao || '',
      autor: nomeAutor(),
      autor_id: idAutor(),
      data_evento: new Date().toISOString(),
    }
    if (input.especialidade) payload.especialidade = input.especialidade

    return await pb.collection('timeline').create<TimelineRecord>(payload)
  } catch (err) {
    console.warn('[timeline] falha ao registrar evento de prontuário:', err)
    return null
  }
}

/** Versão void para chamar em fluxos onde não se quer esperar a gravação. */
export function dispararEventoProntuario(input: EventoProntuarioInput) {
  void registrarEventoProntuario(input)
}
