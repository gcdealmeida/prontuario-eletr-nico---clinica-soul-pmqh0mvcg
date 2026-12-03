// 0080 — Análises de exames por IA (dossiê completo por anexo).
//
// Adiciona o campo JSON `analises_exames_ia` às 4 coleções de avaliação
// (mesmo padrão da migration 0079). O campo guarda um array JSON de análises,
// uma por anexo analisado:
//
//   { anexo_id, nome_arquivo, extracao, analise, criado_em }
//   - anexo_id:     id do item correspondente no campo `anexos` (migration 0079)
//   - nome_arquivo: nome original do arquivo analisado
//   - extracao:     texto completo extraído do exame, organizado por
//                   seção/campo, sem omitir nada (inclusive valores de
//                   referência e observações)
//   - analise:      análise clínica detalhada em português (valores alterados,
//                   padrões, pontos de atenção, leitura para o profissional)
//   - criado_em:    ISO datetime da análise
//
// Sem max (limite de caracteres) — segue o padrão das migrations 0050/0078/0079.

function adicionarCampoAnalises(app, nomeColecao) {
  const col = app.findCollectionByNameOrId(nomeColecao)
  if (col.fields.getByName('analises_exames_ia')) {
    return
  }
  col.fields.add(new JSONField({ name: 'analises_exames_ia', maxSize: 0 }))
  app.save(col)
}

migrate(
  (app) => {
    const colecoes = [
      'avaliacoes_fisioterapia',
      'avaliacoes_personal',
      'avaliacoes_nutricao',
      'avaliacoes_medico',
    ]
    for (const nome of colecoes) {
      adicionarCampoAnalises(app, nome)
    }
  },
  (app) => {
    const colecoes = [
      'avaliacoes_fisioterapia',
      'avaliacoes_personal',
      'avaliacoes_nutricao',
      'avaliacoes_medico',
    ]
    for (const nome of colecoes) {
      try {
        const col = app.findCollectionByNameOrId(nome)
        if (col.fields.getByName('analises_exames_ia')) {
          col.fields.removeByName('analises_exames_ia')
          app.save(col)
        }
      } catch (_) {
        // Coleção inexistente no rollback: nada a fazer.
      }
    }
  },
)
