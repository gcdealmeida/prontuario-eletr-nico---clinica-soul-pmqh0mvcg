// 0079 — Anexos de arquivos ao prontuário/avaliação.
//
// Adiciona o campo JSON `anexos` às 4 coleções de avaliação (fisioterapia,
// personal, nutrição e médico). O campo guarda um array JSON de metadados
// de anexos; o CONTEÚDO binário do arquivo é guardado em um campo de texto
// como data URL (data:application/pdf;base64,...), na própria entrada do
// array. Isso mantém o anexo junto do registro do prontuário (uma única
// chamada de API salva avaliação + anexos) e evita uma coleção nova.
//
// Campos por item do array:
//   { id, nome, tipo, tamanho, data, arquivo_base64 }
//   - tipo: MIME type (application/pdf, image/jpeg, image/png, …)
//   - tamanho: bytes do arquivo original
//   - arquivo_base64: data URL completo do arquivo
//
// Sem max (limite de caracteres) — segue o padrão das migrations 0050/0078.

function adicionarCampoAnexos(app, nomeColecao) {
  const col = app.findCollectionByNameOrId(nomeColecao)
  if (col.fields.getByName('anexos')) {
    return
  }
  col.fields.add(new JSONField({ name: 'anexos', maxSize: 0 }))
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
      adicionarCampoAnexos(app, nome)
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
        if (col.fields.getByName('anexos')) {
          col.fields.removeByName('anexos')
          app.save(col)
        }
      } catch (_) {
        // Coleção inexistente no rollback: nada a fazer.
      }
    }
  },
)
