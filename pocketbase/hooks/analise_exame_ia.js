/// <reference path="../pb_data/types.d.ts" />

/**
 * Análise COMPLETA de exames anexados ao prontuário por IA.
 * Rota: POST /backend/v1/anexos/analise-exame
 *
 * Recebe { especialidade, avaliacao_id, anexo_id, nome_arquivo, tipo,
 * arquivo_base64 } e gera DOIS blocos:
 *  (a) EXTRAÇÃO — todas as informações do exame organizadas por seção/campo,
 *      sem omitir nada, inclusive valores de referência e observações;
 *  (b) ANÁLISE — organização FIEL dos dados extraídos (valores, unidades,
 *      referências), sem opinião, sem interpretação e sem conduta.
 *
 * O resultado é persistido no campo JSON `analises_exames_ia` da avaliação
 * (migration 0080), com merge sobre as análises já existentes do mesmo anexo.
 *
 * Leitura do documento (mesma cadeia do anexos_ia.js):
 * 1. FILE nativo do registro em `avaliacao_anexos` (migration 0082) via
 *    $documents.toMarkdown({ record, field: 'arquivo' }) — o caminho padrão
 *    quando o cliente envia apenas o id do anexo (SecaoAnexos →
 *    analisarExameComIa), sem base64 no payload;
 * 2. Texto direto do data URL do payload (PDF/DOCX/XLSX/PPTX/TXT) via
 *    $documents.toMarkdown({ file });
 * 3. Visão multimodal ($ai.chat) com data URL(s) enviados pelo cliente
 *    (PDF escaneado rasterizado via pdf.js no navegador, imagens JPG/PNG;
 *    o cliente envia 1 página por requisição).
 *
 * $documents.pages NÃO existe nesta plataforma — nunca chamar;
 * $security.base64Encode NÃO existe nesta JSVM — o base64 vem pronto do
 * cliente; a leitura server-side de arquivo usa o formulário { record, field }.
 */

routerAdd(
  'POST',
  '/backend/v1/anexos/analise-exame',
  (e) => {
    try {
      const auth = e.auth
      const userId = auth?.id
      if (!userId) {
        return e.unauthorizedError('Autenticação necessária')
      }
      const userName = auth.getString('name') || auth.getString('email') || 'Profissional SOUL'

      const body = e.requestInfo().body || {}
      const especialidade = (body.especialidade || '').trim()
      const avaliacaoId = (body.avaliacao_id || '').trim()
      let anexoId = (body.anexo_id || '').trim()
      let nomeArquivo = (body.nome_arquivo || 'exame').trim()
      const arquivoBase64 = (body.arquivo_base64 || '').trim()

      // Campo de arquivo nativo da coleção de anexos (migration 0082)
      const CAMPO_ARQUIVO_ANEXOS = 'arquivo'

      // Data URLs por página (PDF rasterizado via pdf.js no cliente), mesmo
      // formato do anexos_ia.js
      let paginasBase64 = []
      try {
        const brutoPaginas = body.arquivo_base64s
        // Aceita array JSON direto OU string JSON (o cliente envia como string)
        const parsedPaginas =
          typeof brutoPaginas === 'string' ? JSON.parse(brutoPaginas || '[]') : brutoPaginas
        if (Array.isArray(parsedPaginas)) {
          paginasBase64 = parsedPaginas.filter(
            (s) => typeof s === 'string' && s.startsWith('data:'),
          )
        }
      } catch (_) {}

      // Retry em páginas: o cliente rasteriza o PDF localmente (pdf.js) e envia
      // 1 página por requisição; mesclar_extracao concatena com a análise já
      // gravada do MESMO anexo.
      const mesclarExtracao = body.mesclar_extracao === true

      // A visão às vezes responde exatamente a frase de recusa (com ou sem
      // acento) ou um TEXTO PARAFRASEADO da recusa ("Não foi possível ler o
      // documento...", "Não consegui ler as informações...", "Laudo ilegível")
      // — nenhum deles serve como extração: são recusas, não conteúdo.
      // Todos os termos são comparados SEM acento (NFD) para pegar as variantes.
      const RECUSAS_ILEGIVEL = [
        'DOCUMENTO ILEGIVEL',
        'NAO FOI POSSIVEL',
        'NAO CONSEGUI LER',
        'NAO CONSIGO LER',
        'NAO LEGIVEL',
        'ILEGIVEL',
      ]
      const semConteudoUtil = (txt) => {
        const t = (txt || '').trim()
        if (t.length < 40) return true
        const semAcento = t
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toUpperCase()
        return RECUSAS_ILEGIVEL.some((r) => semAcento.includes(r))
      }

      const temArquivo = arquivoBase64.startsWith('data:') || paginasBase64.length > 0

      // ----------------------------------------------------------------
      // Guarda ANTES do 400: quando o payload trouxe apenas o id do anexo
      // (fluxo real do cliente), buscar o registro em `avaliacao_anexos` e
      // ler o arquivo nativo — o conteúdo NÃO vem no corpo da requisição.
      // anexo_id pode ser o id do REGISTRO ou o id gerado no cliente
      // (anexo_cliente_id) — a busca cobre os dois.
      // ----------------------------------------------------------------
      let anexoRec = null
      if (!temArquivo && anexoId) {
        try {
          anexoRec = $app.findRecordById('avaliacao_anexos', anexoId)
        } catch (_) {
          try {
            const achados = $app.findRecordsByFilter(
              'avaliacao_anexos',
              'anexo_cliente_id = {:aid}',
              '-created',
              1,
              0,
              { aid: anexoId },
            )
            if (achados.length > 0) anexoRec = achados[0]
          } catch (anexoErr) {
            console.log('[analise-exame] Busca do anexo em avaliacao_anexos falhou:', anexoErr)
          }
        }
        // O registro pode ainda não existir no momento da chamada (o anexo só é
        // gravado no SALVAR da avaliação; "Analisar com IA" pode vir antes):
        // fallback por avaliacao_id + nome do arquivo cobre esse vão.
        if (!anexoRec && avaliacaoId && nomeArquivo) {
          try {
            const achadosPorNome = $app.findRecordsByFilter(
              'avaliacao_anexos',
              'avaliacao_id = {:aid} && nome = {:nome}',
              '-created',
              1,
              0,
              { aid: avaliacaoId, nome: nomeArquivo },
            )
            if (achadosPorNome.length > 0) anexoRec = achadosPorNome[0]
          } catch (nomeErr) {
            console.log('[analise-exame] Busca do anexo por avaliacao_id+nome falhou:', nomeErr)
          }
        }
        if (anexoRec) {
          anexoId = anexoRec.getString('id') || anexoId
          const nomeRec = anexoRec.getString('nome') || ''
          if (nomeRec) nomeArquivo = nomeRec
        }
      }

      // O 400 permanece apenas quando não há payload de arquivo E também não
      // há anexo recuperável em `avaliacao_anexos`.
      if (!especialidade || !avaliacaoId || !anexoId || (!temArquivo && !anexoRec)) {
        return e.json(400, {
          error:
            'Dados incompletos para analisar o anexo (especialidade, avaliação, anexo ou arquivo ausentes).',
          motivo: 'payload_invalido',
        })
      }

      const mapaColecoes = {
        Fisioterapia: 'avaliacoes_fisioterapia',
        Personal: 'avaliacoes_personal',
        Nutrição: 'avaliacoes_nutricao',
        Médico: 'avaliacoes_medico',
      }
      const nomeColecao = mapaColecoes[especialidade]
      if (!nomeColecao) {
        return e.json(400, {
          error: 'Especialidade desconhecida: ' + especialidade,
          motivo: 'especialidade_invalida',
        })
      }

      // ------------------------------------------------------------------
      // 1. Extração de texto do exame (mesma cadeia do anexos_ia.js)
      // ------------------------------------------------------------------
      let conteudoMarkdown = ''
      let avisos = []

      // (a) Arquivo nativo do registro em avaliacao_anexos (caminho padrão do
      // cliente: payload só com anexo_id). Mesma forma do hook irmão
      // anexos_ia.js: $documents.toMarkdown({ record, field }).
      if (!conteudoMarkdown && anexoRec) {
        try {
          // O campo FILE pode ter vários arquivos (anexos múltiplos no mesmo
          // registro): sem filename a extração falha com "holds N files".
          const arquivosAnexo = anexoRec.getString('arquivo') || ''
          const primeiroArquivo = arquivosAnexo.split(',')[0].trim()
          const docRes = $documents.toMarkdown(
            primeiroArquivo
              ? { record: anexoRec, field: CAMPO_ARQUIVO_ANEXOS, filename: primeiroArquivo }
              : { record: anexoRec, field: CAMPO_ARQUIVO_ANEXOS },
          )
          conteudoMarkdown = (docRes.markdown || '').trim()
          if (docRes.truncated) {
            avisos.push('Documento extenso — parte do texto pode ter sido resumida.')
          }
          console.log(
            '[analise-exame] toMarkdown (FILE avaliacao_anexos ' +
              anexoId +
              '): ' +
              conteudoMarkdown.length +
              ' chars',
          )
        } catch (docErr) {
          console.log(
            '[analise-exame] Texto não extraível do FILE do anexo (' + nomeArquivo + '):',
            docErr,
          )
        }
      }

      // (b) Texto direto do data URL enviado no payload (legado do JSON antigo)
      if (!conteudoMarkdown && arquivoBase64.startsWith('data:')) {
        try {
          const docRes = $documents.toMarkdown({
            file: { data: arquivoBase64, name: nomeArquivo },
          })
          conteudoMarkdown = (docRes.markdown || '').trim()
          if (docRes.truncated) {
            avisos.push('Documento extenso — parte do texto pode ter sido resumida.')
          }
        } catch (docErr) {
          console.log(
            '[analise-exame] Texto não extraível via toMarkdown (' + nomeArquivo + '):',
            docErr,
          )
        }
      }

      // (c) Fallback: visão multimodal com os data URLs do payload (cobre
      // imagens e PDFs escaneados rasterizados no cliente — 1 data URL por
      // página)
      if (!conteudoMarkdown) {
        const paginasVisao =
          paginasBase64.length > 0
            ? paginasBase64
            : arquivoBase64.startsWith('data:')
              ? [arquivoBase64]
              : []
        if (paginasVisao.length > 0) {
          const tentarVisao = (instrucao) => {
            const conteudoVisao = [
              {
                type: 'text',
                text:
                  'Leia o exame "' +
                  nomeArquivo +
                  '" anexado ao prontuário do paciente. ' +
                  (paginasVisao.length > 1
                    ? 'São ' + paginasVisao.length + ' páginas do mesmo documento, em ordem. '
                    : '') +
                  instrucao,
              },
            ]
            for (let p = 0; p < paginasVisao.length; p++) {
              conteudoVisao.push({ type: 'image_url', image_url: { url: paginasVisao[p] } })
            }
            return $ai.chat({
              model: 'fast',
              maxTokens: 6000,
              messages: [
                {
                  role: 'system',
                  content:
                    'Você é um leitor universal de documentos clínicos da Clínica SOUL. EXTRAIA TODO O TEXTO VISÍVEL com fidelidade absoluta. Preserve a ordem de leitura, títulos, valores, medidas e a conclusão. NUNCA comente sobre a qualidade da imagem. Idioma: Português (Brasil).',
                },
                {
                  role: 'user',
                  content: conteudoVisao,
                },
              ],
            })
          }

          // 1ª tentativa: transcrição fiel completa; se a IA recusar a página
          // ("DOCUMENTO ILEGIVEL"), a 2ª pede leitura PARCIAL — transcrever
          // tudo o que é legível em vez de desistir da página inteira.
          let brutoVisao = ''
          try {
            const replyVisao = tentarVisao(
              'Extraia TODO o texto visível com fidelidade absoluta. Se NADA estiver legível, diga apenas "DOCUMENTO ILEGIVEL". Se PARTE estiver legível, transcreva TUDO o que conseguir ler, mesmo que incompleto.',
            )
            brutoVisao = (replyVisao.choices?.[0]?.message?.content || '').trim()
          } catch (visaoErr) {
            console.log('[analise-exame] Fallback de visão multimodal falhou:', visaoErr)
          }
          if (!brutoVisao || semConteudoUtil(brutoVisao)) {
            try {
              const replyVisao2 = tentarVisao(
                'Este documento pode estar parcialmente ilegível, mas NÃO desista: transcreva TODO e QUALQUER texto legível — cada título, número, valor, unidade, data e palavra que conseguir ler, na ordem do documento. Marque os trechos impossíveis de ler com [ilegível]. NUNCA responda apenas "DOCUMENTO ILEGIVEL" sem antes tentar transcrever o que é legível.',
              )
              const bruto2 = (replyVisao2.choices?.[0]?.message?.content || '').trim()
              if (bruto2 && !semConteudoUtil(bruto2)) {
                brutoVisao = bruto2
                console.log('[analise-exame] 2ª tentativa de visão recuperou conteúdo do exame')
              }
            } catch (visaoErr2) {
              console.log('[analise-exame] 2ª tentativa de visão falhou:', visaoErr2)
            }
          }
          if (brutoVisao && !semConteudoUtil(brutoVisao)) {
            conteudoMarkdown = brutoVisao
          }
        }
      }

      if (!conteudoMarkdown) {
        // paginasVisao vive dentro do bloco (c); aqui só interessa se houve
        // TENTATIVA de leitura por imagem (payload com páginas/base64 ou um
        // anexo cujo FILE foi tentado) para escolher a mensagem em PT.
        const houveTentativaImagem = paginasBase64.length > 0 || !!anexoRec
        let motivo422
        if (houveTentativaImagem) {
          motivo422 =
            'A IA não conseguiu ler o conteúdo deste exame, mesmo lendo as páginas convertidas em imagem e tentando transcrever o que é legível. Clique em "Tentar novamente"; se persistir, o escaneamento pode estar de baixa qualidade — anexe fotos nítidas e bem iluminadas do laudo (JPG/PNG).'
        } else {
          motivo422 =
            'Este exame não tem texto embutido (típico de laudos escaneados, como ultrassons), e as páginas convertidas em imagem não chegaram na primeira tentativa. ' +
            'Clique em "Tentar novamente": o arquivo será lido como imagem pela IA. Nada foi alterado no prontuário.'
        }
        return e.json(422, {
          error: motivo422,
          motivo: 'documento_ilegivel',
        })
      }

      // ------------------------------------------------------------------
      // 2. BLOCO (a): EXTRAÇÃO completa, sem omitir nada
      // ------------------------------------------------------------------
      let extracao = ''
      try {
        const replyExt = $ai.chat({
          model: 'fast',
          maxTokens: 8000,
          messages: [
            {
              role: 'system',
              content:
                'Você é o Extrator Universal de Exames da Clínica SOUL. A partir do texto do exame, produza uma EXTRAÇÃO COMPLETA E FIEL de todas as informações, organizada por seções/campos (identificação, tipo de exame, data, cada parâmetro/achado com seu valor e unidade, VALORES DE REFERÊNCIA sempre que citados, observações e conclusão). ' +
                'NÃO omita nenhum item presente no texto — se houver tabela, liste item a item. Não invente dados; se um campo não existir, omita-o. ' +
                'Formato: tópicos com marcador "-" ou seções com título curto em maiúsculas seguido dos itens. Sem tabelas markdown, sem cercas de código. Idioma: Português (Brasil).',
            },
            {
              role: 'user',
              content:
                'Exame "' + nomeArquivo + '". Texto bruto do documento:\n\n' + conteudoMarkdown,
            },
          ],
        })
        extracao = (replyExt.choices?.[0]?.message?.content || '').trim()
      } catch (extErr) {
        console.log('[analise-exame] Erro na chamada de extração:', extErr)
      }
      if (!extracao) {
        return e.json(502, {
          error:
            'A inteligência artificial não retornou a extração do exame. Seus dados continuam intactos. Use "Tentar novamente".',
          motivo: 'ia_sem_resposta',
        })
      }

      // ------------------------------------------------------------------
      // 3. BLOCO (b): ANÁLISE clínica detalhada
      // ------------------------------------------------------------------
      let analise = ''
      try {
        const replyAn = $ai.chat({
          model: 'fast',
          maxTokens: 4000,
          messages: [
            {
              role: 'system',
              content:
                'Você é o Organizador de Exames da Clínica SOUL. Recebe a EXTRAÇÃO FIEL de um exame e apenas REORGANIZA os dados já extraídos, sem acrescentar nada e sem alterar nada: ' +
                '(1) agrupe os resultados por tema/seção do exame, cada item com valor, unidade e valor de referência EXATAMENTE como estão na extração; ' +
                '(2) destaque como alterado SOMENTE o que o PRÓPRIO documento marca como alterado/reagente/fora da faixa; ' +
                '(3) traga a conclusão apenas se ela estiver escrita no documento. ' +
                'NÃO opine, NÃO interprete clinicamente, NÃO explique causas, NÃO sugira conduta, encaminhamento ou tratamento, ' +
                'NÃO invente, complete ou corrija dado algum — se um dado não está na extração, omita-o. ' +
                'Formato: tópicos com marcador "-" agrupados por tema. Sem tabelas markdown. Idioma: Português (Brasil).',
            },
            {
              role: 'user',
              content: 'Extração completa do exame "' + nomeArquivo + '":\n\n' + extracao,
            },
          ],
        })
        analise = (replyAn.choices?.[0]?.message?.content || '').trim()
      } catch (anErr) {
        console.log('[analise-exame] Erro na chamada de análise:', anErr)
      }
      if (!analise) {
        return e.json(502, {
          error:
            'A inteligência artificial não retornou a organização dos dados do exame. Seus dados continuam intactos. Use "Tentar novamente".',
          motivo: 'ia_sem_resposta',
        })
      }

      // ------------------------------------------------------------------
      // 4. Persistência no campo `analises_exames_ia` da avaliação
      //    (merge: substitui a análise anterior do MESMO anexo_id)
      // ------------------------------------------------------------------
      let registro
      try {
        registro = $app.findRecordById(nomeColecao, avaliacaoId)
      } catch (recErr) {
        return e.json(404, {
          error:
            'Avaliação não encontrada para gravar a análise. Salve o prontuário e tente novamente.',
          motivo: 'avaliacao_nao_encontrada',
        })
      }

      let lista = []
      try {
        const bruto = registro.get('analises_exames_ia')
        const json = typeof bruto === 'string' ? JSON.parse(bruto || '[]') : bruto
        if (Array.isArray(json)) lista = json.filter((i) => i && typeof i === 'object')
      } catch (_) {
        lista = []
      }
      const novoItem = {
        anexo_id: anexoId,
        nome_arquivo: nomeArquivo,
        extracao: extracao,
        analise: analise,
        criado_em: new Date().toISOString(),
      }
      const idxExistente = lista.findIndex((i) => i.anexo_id === anexoId)
      if (mesclarExtracao && idxExistente >= 0) {
        // Análise por páginas (1 por requisição): acumula com o que já foi
        // gravado deste anexo e devolve o texto ACUMULADO na resposta.
        const antigo = lista[idxExistente]
        novoItem.extracao = ((antigo.extracao || '') + '\n\n' + extracao).trim()
        novoItem.analise = ((antigo.analise || '') + '\n\n' + analise).trim()
        lista[idxExistente] = novoItem
        extracao = novoItem.extracao
        analise = novoItem.analise
      } else {
        lista = lista.filter((i) => i.anexo_id !== anexoId)
        lista.push(novoItem)
      }

      registro.set('analises_exames_ia', JSON.stringify(lista))
      $app.save(registro)

      // Auditoria clínica (mesma trilha do anexos_ia.js)
      try {
        const logCol = $app.findCollectionByNameOrId('clinical_update_logs')
        const logRec = new Record(logCol)
        logRec.set('user_id', userId)
        logRec.set('user_name', userName)
        logRec.set('user_email', (auth.getString('email') || '').toLowerCase().trim())
        logRec.set('acao', 'criar')
        logRec.set('tipo_entidade', 'prontuario')
        logRec.set('especialidade', especialidade)
        logRec.set('entidade_id', avaliacaoId)
        logRec.set('paciente_id', registro.getString('paciente_id') || '')
        logRec.set(
          'detalhes',
          'Leitura com IA do exame "' + nomeArquivo + '" (extração + organização fiel dos dados)',
        )
        $app.save(logRec)
      } catch (auditErr) {
        console.log('Erro ao registrar auditoria da análise de exame:', auditErr)
      }

      return e.json(200, {
        success: true,
        anexo_id: anexoId,
        nome_arquivo: nomeArquivo,
        extracao: extracao,
        analise: analise,
        aviso: avisos.join(' ') || undefined,
        criado_em: new Date().toISOString(),
        analisado_por: userName,
      })
    } catch (err) {
      console.log('Erro no endpoint anexos/analise-exame:', err)
      if (typeof SkipAiConfigError !== 'undefined' && err instanceof SkipAiConfigError) {
        return e.json(503, {
          error: 'Serviço de IA indisponível temporariamente. Seus dados continuam intactos.',
          motivo: 'ia_indisponivel',
        })
      }
      return e.json(500, {
        error:
          'Não foi possível analisar o exame com IA no momento. Use "Tentar novamente". ' +
          (err?.message || ''),
        motivo: 'erro_interno',
      })
    }
  },
  $apis.requireAuth(),
)
