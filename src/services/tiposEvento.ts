/**
 * Tipos e rótulos dos eventos de auditoria do prontuário (coleção eventos_prontuario).
 */

export type TipoEventoProntuario =
  | 'Cadastro'
  | 'Avaliação'
  | 'Evolução'
  | 'Programa'
  | 'Documento'
  | 'Anexo'

export interface EventoProntuarioInput {
  pacienteId: string
  tipo: TipoEventoProntuario
  /** Ação curta exibida como título do evento, ex.: "Editou os dados do cadastro". */
  acao: string
  /** Detalhe opcional (ex.: nome do documento, nome do programa). */
  descricao?: string
  /** Id do registro relacionado (avaliação, evolução, programa…), para rastreio. */
  referenciaId?: string
}

export const TIPO_EVENTO_COMO_FICHA = 'Preenchimento da Anamnese Inicial'

/** Rótulo do tipo como aparece na Timeline. */
export const ROTULO_TIPO_EVENTO: Record<TipoEventoProntuario, string> = {
  Cadastro: 'Cadastro',
  Avaliação: 'Avaliação',
  Evolução: 'Evolução',
  Programa: 'Programa',
  Documento: 'Documento',
  Anexo: 'Anexo',
}

/**
 * Origem do salvamento → tipo de evento. O EDITAR DADOS unificado reusa
 * aoSalvarCadastroInicial, que também é chamado pelo EDITAR CADASTRO INICIAL
 * da seção dados; a origem distingue os dois na auditoria.
 */
export type OrigemSalvamentoCadastro = 'modal_editar_dados' | 'editar_cadastro_inicial'

export const TIPO_EVENTO_POR_ORIGEM: Record<OrigemSalvamentoCadastro, TipoEventoProntuario> = {
  modal_editar_dados: 'Cadastro',
  editar_cadastro_inicial: 'Cadastro',
}
