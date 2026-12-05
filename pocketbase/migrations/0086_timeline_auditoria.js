// 0086: Timeline de auditoria do prontuário.
// (a) adiciona campos autor/autor_id à collection timeline;
// (b) expande o select tipo (Cadastro, Evolução, Documento, Anexo, Programa);
// (c) exclui a collection eventos_prontuario (criada por engano, vazia).
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('timeline')

    if (!col.fields.getByName('autor')) {
      col.fields.add(new TextField({ name: 'autor', max: 200 }))
    }
    if (!col.fields.getByName('autor_id')) {
      col.fields.add(new TextField({ name: 'autor_id', max: 30 }))
    }

    const tipo = col.fields.getByName('tipo')
    if (tipo) {
      tipo.values = [
        'Consulta',
        'Avaliação',
        'Nota',
        'Cadastro',
        'Evolução',
        'Documento',
        'Anexo',
        'Programa',
      ]
    }

    app.save(col)

    // Exclui a collection criada por engano (vazia, não usada).
    try {
      const morta = app.findCollectionByNameOrId('eventos_prontuario')
      app.delete(morta)
    } catch (_) {
      // já não existe — nada a fazer
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('timeline')

    const autor = col.fields.getByName('autor')
    if (autor) col.fields.removeByName('autor')
    const autorId = col.fields.getByName('autor_id')
    if (autorId) col.fields.removeByName('autor_id')

    const tipo = col.fields.getByName('tipo')
    if (tipo) {
      tipo.values = ['Consulta', 'Avaliação', 'Nota']
    }

    app.save(col)
  },
)
