/// <reference path="../pb_data/types.d.ts" />

// TEMPORÁRIO — coleção de rascunho para capturar o texto bruto do DOCX enviado
// pelo usuário (Avaliacao_Funcional_SOUL_Odair_Ziolli-84a07.docx). O texto é
// lido via db_query e a coleção é apagada ao final da tarefa.

migrate(
  (app) => {
    const collection = new Collection({
      name: 'tmp_docx_extracao',
      type: 'base',
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'marcador', type: 'text' },
        { name: 'parte', type: 'number' },
        { name: 'conteudo', type: 'json' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    app.save(collection)
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('tmp_docx_extracao')
    app.delete(collection)
  },
)
