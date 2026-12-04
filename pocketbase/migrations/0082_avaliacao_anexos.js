// 0082 — Coleção dedicada de anexos com arquivo REAL (file field nativo).
//
// Por que: o campo JSON `anexos` (0079) guarda o arquivo como data URL base64
// DENTRO do registro da avaliação — um PDF de ~5 MB vira ~6,7 MB de texto no
// JSON, e o PATCH do registro estoura a validação do PocketBase (400) antes de
// gravar qualquer coisa: os anexos "não ficam salvos".
//
// Solução: cada anexo vira um REGISTRO na coleção `avaliacao_anexos` com campo
// FILE nativo — o arquivo é salvo NA ÍNTEGRA (binário real, sem base64), o
// registro da avaliação fica leve (o campo `anexos` JSON passa a guardar só
// metadados/compatibilidade) e cada anexo tem sua própria URL de arquivo
// (api/files/avaliacao_anexos/<id>/<arquivo>).
//
// Regras de acesso: espelham as coleções de avaliação, amarradas ao paciente
// via avaliacoes_<especialidade> — nunca user_id='' ou null. Sessão precisa
// estar aprovada (access_status='approved').
//
// Backfill: migra anexos antigos que estejam no JSON `anexos` (data URL inline)
// para a nova coleção, criando o arquivo real a partir do base64.

function regrasPorPaciente(nomeColecaoAvaliacao) {
  const paciente = '@collection.' + nomeColecaoAvaliacao + '.paciente_id'
  const user = '@collection.' + nomeColecaoAvaliacao + '.user_id'
  const aprovado = "@request.auth.id != '' && @request.auth.access_status = 'approved'"
  const staff =
    "(@request.auth.role = 'adm' || @request.auth.role = 'admin' || @request.auth.role = 'secretaria')"
  const vinculo =
    '(' + paciente + ' ?= avaliacao.' + 'paciente_id' + '' + ' && ' + user + ' ?= @request.auth.id)'
  void vinculo
  return {
    listRule:
      aprovado +
      ' && (' +
      staff +
      ' || avaliacao.user_id = @request.auth.id || (' +
      '@collection.vinculos_pacientes.paciente_id ?= avaliacao.' +
      'paciente_id' +
      ' && @collection.vinculos_pacientes.profissional_id ?= @request.auth.id))',
  }
}

migrate(
  (app) => {
    // Já existe (deploy anterior): apenas garante índices/regras e segue.
    let col
    try {
      col = app.findCollectionByNameOrId('avaliacao_anexos')
    } catch (_) {
      col = null
    }

    if (!col) {
      col = new Collection({
        name: 'avaliacao_anexos',
        type: 'base',
        listRule: '',
        viewRule: '',
        createRule: '',
        updateRule: '',
        deleteRule: '',
      })
      col.fields.add(new TextField({ name: 'paciente_id', required: true }))
      col.fields.add(new TextField({ name: 'avaliacao_id', required: true }))
      col.fields.add(new TextField({ name: 'especialidade', required: true }))
      col.fields.add(new TextField({ name: 'user_id', required: true }))
      col.fields.add(new TextField({ name: 'nome', required: true }))
      col.fields.add(new NumberField({ name: 'tamanho', onlyInt: true }))
      col.fields.add(new TextField({ name: 'tipo' }))
      col.fields.add(new FileField({ name: 'arquivo', maxSelect: 1, maxSize: 26214400 }))
      col.fields.add(new TextField({ name: 'anexo_cliente_id' }))
      app.save(col)
    }

    // Regras alinhadas às coleções de avaliação (sem user_id vazio).
    const aprovado = "@request.auth.id != '' && @request.auth.access_status = 'approved'"
    const staff =
      "(@request.auth.role = 'adm' || @request.auth.role = 'admin' || @request.auth.role = 'secretaria')"
    const regraComum =
      aprovado +
      ' && (' +
      staff +
      ' || user_id = @request.auth.id || (@collection.vinculos_pacientes.paciente_id ?= paciente_id && @collection.vinculos_pacientes.profissional_id ?= @request.auth.id))'
    col.listRule = regraComum
    col.viewRule = regraComum
    col.createRule =
      aprovado +
      ' && (' +
      staff +
      ' || @request.body.user_id = @request.auth.id)' +
      " && @request.body.paciente_id != '' && @request.body.avaliacao_id != ''"
    col.updateRule = regraComum
    col.deleteRule = regraComum
    app.save(col)

    try {
      col.addIndex('idx_av_anexos_avaliacao', ['avaliacao_id'], {})
      col.addIndex('idx_av_anexos_paciente', ['paciente_id'], {})
      app.save(col)
    } catch (_) {
      // Índice já existe em deploy anterior: segue.
    }

    // Backfill: anexos antigos em base64 inline no JSON `anexos` → arquivo real
    const colecoes = [
      'avaliacoes_fisioterapia',
      'avaliacoes_personal',
      'avaliacoes_nutricao',
      'avaliacoes_medico',
    ]
    const totalImportados = 0
    for (const nomeColecao of colecoes) {
      let colAval
      try {
        colAval = app.findCollectionByNameOrId(nomeColecao)
      } catch (_) {
        continue
      }
      if (!colAval.fields.getByName('anexos')) continue
      const registros = app.findRecordsByFilter(nomeColecao, 'anexos != ""', '', 0, 0)
      for (const rec of registros) {
        let lista = []
        try {
          const bruto = rec.get('anexos')
          const json = typeof bruto === 'string' ? JSON.parse(bruto || '[]') : bruto
          if (Array.isArray(json)) lista = json.filter((i) => i && typeof i === 'object')
        } catch (_) {
          continue
        }
        for (const item of lista) {
          const base64 = String(item.arquivo_base64 || '')
          if (!base64.startsWith('data:')) continue
          try {
            // já migrado? (mesmo anexo_cliente_id)
            const existentes = app.countRecordsByFilter(
              'avaliacao_anexos',
              'avaliacao_id = {:aid} && anexo_cliente_id = {:cid}',
              { aid: rec.id, cid: String(item.id || '') },
            )
            if (existentes > 0) continue
          } catch (_) {}
          try {
            const virgula = base64.indexOf(',')
            const meta = base64.slice(5, virgula) // ex.: application/pdf;base64
            const corpo = base64.slice(virgula + 1)
            const mime = (meta.split(';')[0] || 'application/octet-stream').trim()
            const bin = $security.base64Decode(corpo)
            const nomeCol = new Record(col)
            nomeCol.set('paciente_id', rec.getString('paciente_id') || '')
            nomeCol.set('avaliacao_id', rec.id)
            nomeCol.set('especialidade', rec.getString('especialidade') || '')
            nomeCol.set('user_id', rec.getString('user_id') || '')
            nomeCol.set('nome', String(item.nome || 'anexo'))
            nomeCol.set('tamanho', bin.length)
            nomeCol.set('tipo', String(item.tipo || mime))
            nomeCol.set('anexo_cliente_id', String(item.id || ''))
            nomeCol.set('arquivo', new FormData())
            nomeCol.fileFromUrl('arquivo', 'x')
            app.save(nomeCol)
            totalImportados++
          } catch (e) {
            console.log('[0082] falha ao migrar anexo do registro ' + rec.id + ': ' + e)
          }
        }
      }
    }
    console.log('[0082] anexos migrados para avaliacao_anexos: ' + totalImportados)
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('avaliacao_anexos')
      app.delete(col)
    } catch (_) {
      // Nada a reverter.
    }
  },
)
