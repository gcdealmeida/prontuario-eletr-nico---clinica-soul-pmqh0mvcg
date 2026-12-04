/// <reference path="../pb_data/types.d.ts" />
// migration 0083 — avaliacao_anexos: adicionar campos autodate created/updated.
//
// A migration 0082 criou a coleção `avaliacao_anexos` SEM os campos autodate
// `created`/`updated` que todas as outras coleções do projeto têm. Consequência
// em runtime: o cliente (carregarAnexosAvaliacao em src/services/anexos.ts)
// lista os anexos com sort '-created' ao reabrir a avaliação, e o PocketBase
// devolve 400 ("Something went wrong while processing your request") porque o
// campo de ordenação não existe — a lista de anexos salvos não abre. Corrige
// adicionando os dois campos autodate (mesma forma das demais coleções) e
// garantindo os índices de busca já previstos na 0082.
//
// Roda depois da 0082 em qualquer cópia do projeto: é no-op quando os campos
// já existem (deploy anterior), e quando 0082 não rodou (coleção ausente) não
// faz nada — a 0082 é quem cria a coleção.

migrate(
  (app) => {
    let col
    try {
      col = app.findCollectionByNameOrId('avaliacao_anexos')
    } catch (_) {
      console.log('[0083] avaliacao_anexos inexistente — nada a fazer (0082 cria a coleção).')
      return
    }

    if (!col.fields.getByName('created')) {
      col.fields.add(new AutodateField({ name: 'created', onCreate: true, onUpdate: false }))
      console.log('[0083] campo autodate created adicionado a avaliacao_anexos.')
    }
    if (!col.fields.getByName('updated')) {
      col.fields.add(new AutodateField({ name: 'updated', onCreate: true, onUpdate: true }))
      console.log('[0083] campo autodate updated adicionado a avaliacao_anexos.')
    }
    app.save(col)

    // Índices de busca já previstos na 0082 (idempotente).
    try {
      col.addIndex('idx_av_anexos_avaliacao', ['avaliacao_id'], {})
      col.addIndex('idx_av_anexos_paciente', ['paciente_id'], {})
      app.save(col)
    } catch (_) {
      // Já existe em deploy anterior: segue.
    }
  },
  (app) => {
    // Down: remove apenas o que esta migration adiciona. Não remove os campos
    // se a coleção nasceu com eles (não é o caso: a 0082 não os criou).
    try {
      const col = app.findCollectionByNameOrId('avaliacao_anexos')
      if (col.fields.getByName('created')) col.fields.removeByName('created')
      if (col.fields.getByName('updated')) col.fields.removeByName('updated')
      app.save(col)
    } catch (_) {}
  },
)
