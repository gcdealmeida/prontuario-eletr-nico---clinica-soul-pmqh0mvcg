/// <reference path="../pocketbase-types.d.ts" />
/**
 * Migration 0085 — coleção eventos_prontuario (auditoria da Timeline do paciente).
 *
 * Registra TUDO que acontece dentro do prontuário: edição de dados do cadastro,
 * criação/edição de avaliações, evoluções, programas de exercícios, documentos
 * emitidos e anexos — cada evento com quem fez (autor), autor_id, ação e descrição.
 *
 * Regras no padrão do projeto: leitura e criação autenticadas
 * (@request.auth.id != '', como na timeline); imutável via API (sem update/delete).
 * Campos autodate created/updated OBRIGATÓRIOS (coleção sem eles dá 400 em
 * list com sort=-created). Índice criado junto do app.save (nunca addIndex antes).
 */
migrate(
  (app) => {
    const pacientesId = app.findCollectionByNameOrId('pacientes').id

    const col = new Collection({
      name: 'eventos_prontuario',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: null,
      deleteRule: null,
      fields: [
        {
          name: 'paciente_id',
          type: 'relation',
          required: true,
          collectionId: pacientesId,
          cascadeDelete: true,
          maxSelect: 1,
        },
        { name: 'autor', type: 'text' },
        { name: 'autor_id', type: 'text' },
        { name: 'acao', type: 'text', required: true },
        { name: 'descricao', type: 'text' },
        { name: 'detalhe', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_eventos_prontuario_paciente ON eventos_prontuario (paciente_id, created)',
      ],
    })
    app.save(col)
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('eventos_prontuario'))
    } catch {
      // Coleção já inexistente: rollback é no-op.
    }
  },
)
