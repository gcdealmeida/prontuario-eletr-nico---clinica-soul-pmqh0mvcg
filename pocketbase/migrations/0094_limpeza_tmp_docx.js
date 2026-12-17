/// <reference path="../pb_data/types.d.ts" />

// Migration 0094 — Limpeza definitiva dos artefatos temporários da extração do DOCX:
// - coleção tmp_docx_extracao (criada na migração 0092) apagada com drop (pode estar vazia);
// - hook temporário pocketbase/hooks/tmp_docx_extracao.js é removido do projeto
//   (a exclusão do arquivo é feita no commit; aqui garantimos que a rota não exista mais).
migrate(
  (app) => {
    // apaga a coleção temporária junto com dados, regras e índices — idempotente
    try {
      const col = app.findCollectionByNameOrId('tmp_docx_extracao')
      app.delete(col)
      console.log('[0094] coleção tmp_docx_extracao apagada')
    } catch (e) {
      console.log('[0094] tmp_docx_extracao já não existe: ' + e)
    }
  },
  (app) => {
    // Down: no-op — coleção não é recriada de propósito (era artefato temporário)
  },
)
