/**
 * 0078 — Remove limites de comprimento (min/max) dos campos de texto das
 * coleções de avaliação (avaliacoes_fisioterapia, avaliacoes_personal,
 * avaliacoes_nutricao, avaliacoes_medico).
 *
 * Motivo: prontuários extensos (anamnese longa, evolução, exame físico,
 * queixas, medicações etc.) estavam sendo rejeitados pelo PocketBase com
 * "must be more than 5000 character(s)" ao salvar (PATCH 400 em
 * avaliacoes_fisioterapia). Definir min = 0 e max = 0 em todo campo de texto
 * elimina qualquer limite de comprimento — o PocketBase passa a aceitar
 * textos sem restrição (limite prático do próprio banco).
 *
 * Espelha o padrão da migration 0034/0035 (limite removido em relatorios_ia).
 */
/// <reference path="../pb_data/types.d.ts" />

const CAMPOS_TEXTO_POR_COLECAO = {
  avaliacoes_fisioterapia: [
    'queixa_principal',
    'historia_doenca_atual',
    'historico_medico',
    'medicamentos',
    'cirurgias',
    'postura',
    'palpacao',
    'testes_especiais',
    'diagnostico_fisioterapeutico',
    'diagnostico_disfuncional',
    'hipotese_diagnostica_ia',
    'objetivos_tratamento',
    'plano_tratamento',
    'evolucao_nota',
    'profissional_responsavel',
    'forca_muscular_descricao',
    'fundamentacao_cientifica',
    'fundamentacao_cientifica_ia',
  ],
  avaliacoes_personal: [
    'restricoes_treino',
    'teste_1rm',
    'resistencia_muscular',
    'plano_treino',
    'observacoes',
    'profissional_responsavel',
    'forca_muscular_descricao',
    'hipotese_diagnostica_ia',
    'diagnostico_funcional',
    'objetivos_treinamento',
    'fundamentacao_cientifica',
    'fundamentacao_cientifica_ia',
  ],
  avaliacoes_nutricao: [
    'historico_peso',
    'patologias',
    'medicamentos',
    'cirurgias',
    'historico_familiar',
    'rec_cafe_manha',
    'rec_almoco',
    'rec_jantar',
    'rec_lanches',
    'atividade_fisica',
    'objetivos',
    'plano_alimentar',
    'metas',
    'profissional_responsavel',
  ],
  avaliacoes_medico: [
    'queixa_principal',
    'hda',
    'historico_medico',
    'medicamentos',
    'alergias',
    'antecedentes_familiares',
    'pressao_arterial',
    'ausculta',
    'abdome',
    'aparelho_osteomuscular',
    'hipotese_diagnostica',
    'exames_complementares',
    'conduta_terapeutica',
    'prescricao',
    'evolucao_nota',
    'profissional_responsavel',
  ],
}

migrate(
  (app) => {
    for (const nomeColecao of Object.keys(CAMPOS_TEXTO_POR_COLECAO)) {
      let col = null
      try {
        col = app.findCollectionByNameOrId(nomeColecao)
      } catch (_) {
        continue
      }
      const campos = CAMPOS_TEXTO_POR_COLECAO[nomeColecao]
      for (let i = 0; i < campos.length; i++) {
        try {
          const field = col.fields.getByName(campos[i])
          if (field && field.type === 'text') {
            field.min = 0
            field.max = 0
          }
        } catch (_) {
          // Campo pode não existir nesta coleção — ignorar.
        }
      }
      app.save(col)
      console.log('Limite de comprimento removido dos campos de texto de ' + nomeColecao)
    }
  },
  // Down: sem restauração — os valores originais de min/max não são conhecidos
  // e restaurá-los traria de volta o bug. Reversão é no-op.
  (app) => {},
)
