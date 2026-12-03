// 0081 — Antropometria na avaliação de Fisioterapia.
//
// Adiciona o campo JSON `antropometria` à coleção avaliacoes_fisioterapia
// (mesmo padrão dos campos 0050/0079/0080). Guarda a Avaliação Antropométrica
// da seção Testes Complementares: método escolhido (Pollock ou bioimpedância),
// dobras/circunferências, dados da bioimpedância e o exame anexado (data URL).
//
// Sem max (limite de caracteres) — segue o padrão das migrations anteriores.

migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('avaliacoes_fisioterapia')
    if (col.fields.getByName('antropometria')) {
      return
    }
    col.fields.add(new JSONField({ name: 'antropometria', maxSize: 0 }))
    app.save(col)
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('avaliacoes_fisioterapia')
      if (col.fields.getByName('antropometria')) {
        col.fields.removeByName('antropometria')
        app.save(col)
      }
    } catch (_) {
      // Coleção inexistente no rollback: nada a fazer.
    }
  },
)
