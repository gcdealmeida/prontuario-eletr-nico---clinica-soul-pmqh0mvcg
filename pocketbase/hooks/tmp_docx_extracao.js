/// <reference path="../pb_data/types.d.ts" />

// TEMPORÁRIO — extração do DOCX enviado pelo usuário:
// Avaliacao_Funcional_SOUL_Odair_Ziolli-84a07.docx
// Baixa o arquivo público, converte com $documents.toMarkdown e grava o texto
// bruto na coleção 'tmp_docx_extracao' para leitura via db_query.

routerAdd(
  'GET',
  '/backend/v1/tmp/docx-extracao',
  (e) => {
    const marcador = 'odair_ziolli_docx'
    try {
      const existentes = $app.findRecordsByFilter(
        'tmp_docx_extracao',
        "marcador = '" + marcador + "'",
        '-created',
        1,
        0,
      )
      if (existentes.length > 0) {
        return e.json(200, { ok: true, ja_extraido: true })
      }

      const url =
        'https://dagtlwojkqyivnjgveda.supabase.co/storage/v1/object/public/message-attachments/53b2f9ee-ee31-4630-a588-9a86ff3a6242/avaliacaofuncionalsoulodairziolli-84a07.docx'

      const resp = $http.send({
        url: url,
        method: 'GET',
        headers: { accept: 'application/octet-stream' },
      })

      if (!resp || !resp.raw || resp.raw.length < 1000) {
        console.log('[tmp-docx-extracao] Download veio vazio ou pequeno: ' + JSON.stringify(resp))
        return e.json(500, { ok: false, erro: 'download vazio' })
      }

      // Cria arquivo temporário para o $documents ler
      const tempDir = $os.tempDir()
      const filePath = tempDir + '/odair_ziolli_avaliacao.docx'
      $os.writeFile(filePath, resp.raw)

      let markdown = ''
      try {
        const res = $documents.toMarkdown({ file: filePath })
        markdown = (res && res.markdown) || ''
      } catch (docErr) {
        console.log('[tmp-docx-extracao] Erro toMarkdown: ' + docErr)
      }

      try {
        $os.remove(filePath)
      } catch (rmErr) {
        console.log('[tmp-docx-extracao] Erro removendo temp: ' + rmErr)
      }

      if (!markdown) {
        console.log('[tmp-docx-extracao] Markdown vazio')
        return e.json(500, { ok: false, erro: 'markdown vazio' })
      }

      // Grava o texto bruto em pedaços para caber no campo JSON
      const pedacoTamanho = 300000
      let parte = 0
      for (let i = 0; i < markdown.length; i += pedacoTamanho) {
        const pedaco = markdown.substring(i, i + pedacoTamanho)
        const rec = new Record('tmp_docx_extracao')
        rec.set('marcador', marcador)
        rec.set('parte', parte)
        rec.set('conteudo', pedaco)
        $app.save(rec)
        parte++
      }

      console.log(
        '[tmp-docx-extracao] OK — ' + markdown.length + ' caracteres em ' + parte + ' parte(s)',
      )
      return e.json(200, { ok: true, caracteres: markdown.length, partes: parte })
    } catch (err) {
      console.log('[tmp-docx-extracao] ERRO: ' + err)
      return e.json(500, { ok: false, erro: String(err) })
    }
  },
  null,
)
