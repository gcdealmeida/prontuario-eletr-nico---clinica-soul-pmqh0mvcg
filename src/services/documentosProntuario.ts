/**
 * Emissão de documentos dentro do prontuário (atestado, relatório de
 * acompanhamento médico, encaminhamento, relatório para convênio).
 *
 * - Rascunho: POST /backend/v1/documentos/gerar (hook documentos_prontuario_ia)
 * - Persistência: coleção `documentos_prontuario` (migration 0084)
 */

import pb from '@/lib/pocketbase/client'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { dispararEventoProntuario } from './eventosProntuario'

export type TipoDocumento =
  | 'atestado'
  | 'relatorio_acompanhamento'
  | 'encaminhamento'
  | 'relatorio_convenio'

export interface DocumentoProntuarioRecord {
  id: string
  paciente_id: string
  avaliacao_id: string
  especialidade: string
  tipo_documento: string
  titulo: string
  conteudo: string
  campos_extras: string
  autor_id: string
  autor_nome: string
  registro_profissional: string
  cidade: string
  emitido: boolean
  created: string
  updated: string
}

export interface GerarDocumentoPayload {
  especialidade: string
  avaliacao_id: string
  tipo_documento: TipoDocumento
  campos_extras?: Record<string, string>
}

export interface GerarDocumentoResposta {
  conteudo: string
  titulo_sugerido: string
  tipo_documento: string
  gerado_por: string
  criado_em: string
}

const URL_GERAR = '/backend/v1/documentos/gerar'

/** Chama o hook de IA que monta o rascunho a partir do prontuário. */
export async function gerarDocumentoIa(
  payload: GerarDocumentoPayload,
): Promise<GerarDocumentoResposta> {
  try {
    const res = await pb.send<GerarDocumentoResposta>(URL_GERAR, {
      method: 'POST',
      body: {
        ...payload,
        campos_extras: payload.campos_extras || {},
      },
    })
    if (!res || !res.conteudo || !res.conteudo.trim()) {
      throw new Error('A IA não retornou conteúdo para o documento.')
    }
    return res
  } catch (err) {
    throw new Error(getErrorMessage(err) || 'Não foi possível gerar o documento com IA.')
  }
}

/** Lista os documentos já emitidos de um paciente (mais recentes primeiro). */
export async function listarDocumentosPorPaciente(
  pacienteId: string,
): Promise<DocumentoProntuarioRecord[]> {
  try {
    const res = await pb.collection('documentos_prontuario').getList(1, 50, {
      filter: `paciente_id = "${pacienteId}"`,
      sort: '-created',
    })
    return (res.items || []) as unknown as DocumentoProntuarioRecord[]
  } catch (err) {
    console.error('[documentosProntuario] Erro ao listar documentos:', err)
    return []
  }
}

/** Cria o registro do documento (conteúdo revisado pelo profissional). */
export async function salvarDocumentoProntuario(dados: {
  paciente_id: string
  avaliacao_id: string
  especialidade: string
  tipo_documento: string
  titulo: string
  conteudo: string
  campos_extras?: Record<string, string>
  autor_id: string
  autor_nome: string
  registro_profissional?: string
  cidade?: string
}): Promise<DocumentoProntuarioRecord> {
  try {
    const rec = await pb.collection('documentos_prontuario').create({
      ...dados,
      campos_extras: JSON.stringify(dados.campos_extras || {}),
      emitido: true,
    })

    // Auditoria na Timeline do paciente (fire-and-forget, nunca bloqueia a emissão).
    const rotuloTipo: Record<string, string> = {
      atestado: 'Atestado',
      relatorio_acompanhamento: 'Relatório de Acompanhamento Médico',
      encaminhamento: 'Encaminhamento',
      relatorio_convenio: 'Relatório para Convênio',
    }
    dispararEventoProntuario({
      pacienteId: dados.paciente_id,
      tipo: 'Documento',
      titulo: `Documento emitido: ${rotuloTipo[dados.tipo_documento] || dados.tipo_documento}`,
      descricao: `${dados.titulo} — emitido por ${dados.autor_nome || 'profissional'}.`,
      especialidade: dados.especialidade,
    })

    return rec as unknown as DocumentoProntuarioRecord
  } catch (err) {
    throw new Error(getErrorMessage(err) || 'Não foi possível salvar o documento no prontuário.')
  }
}

/** Exclui um documento emitido. */
export async function excluirDocumentoProntuario(id: string): Promise<void> {
  await pb.collection('documentos_prontuario').delete(id)
}
