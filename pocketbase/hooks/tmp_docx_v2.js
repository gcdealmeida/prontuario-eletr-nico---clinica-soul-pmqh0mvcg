/// <reference path="../pb_data/types.d.ts" />

// TEMPORÁRIO — teste/extração alternativa do DOCX de Odair Ziolli.
// Mesma lógica do tmp_docx_extracao.js em arquivo/rota novos para isolar
// o motivo do 404 da rota original. Toda a lógica INLINE no callback.

routerAdd(
  'GET',
  '/backend/v1/tmp/docxv2',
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
        console.log('[tmp-docxv2] Download veio vazio ou pequeno: ' + JSON.stringify(resp))
        return e.json(500, { ok: false, erro: 'download vazio' })
      }

      const tempDir = $os.tempDir()
      const filePath = tempDir + '/odair_ziolli_avaliacao.docx'
      $os.writeFile(filePath, resp.raw)

      let markdown = ''
      try {
        const res = $documents.toMarkdown({ file: filePath })
        markdown = (res && res.markdown) || ''
      } catch (docErr) {
        console.log('[tmp-docxv2] Erro toMarkdown: ' + docErr)
      }

      try {
        $os.remove(filePath)
      } catch (rmErr) {
        console.log('[tmp-docxv2] Erro removendo temp: ' + rmErr)
      }

      if (!markdown) {
        console.log('[tmp-docxv2] Markdown vazio')
        return e.json(500, { ok: false, erro: 'markdown vazio' })
      }

      const pedacoTamanho = 300000
      let parte = 0
      for (let i = 0; i < markdown.length; i += pedacoTamanho) {
        const rec = new Record('tmp_docx_extracao')
        rec.set('marcador', marcador)
        rec.set('parte', parte)
        rec.set('conteudo', markdown.substring(i, i + pedacoTamanho))
        $app.save(rec)
        parte++
      }

      console.log('[tmp-docxv2] OK — ' + markdown.length + ' caracteres em ' + parte + ' parte(s)')
      return e.json(200, { ok: true, caracteres: markdown.length, partes: parte })
    } catch (err) {
      console.log('[tmp-docxv2] ERRO: ' + err)
      return e.json(500, { ok: false, erro: String(err) })
    }
  },
  null,
)
