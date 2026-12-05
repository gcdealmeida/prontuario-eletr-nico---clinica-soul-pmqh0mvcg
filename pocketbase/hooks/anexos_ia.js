/// <reference path="../pb_data/types.d.ts" />

/**
 * Hook para leitura, extração clínica e resumo de anexos por IA
 * Rota: POST /backend/v1/anexos/analisar-ia
 *
 * Cadeia de leitura (nesta ordem):
 * 1. Texto direto: PDFs, DOCX, XLSX, PPTX, TXT via $documents.toMarkdown
 * 2. Visão multimodal ($ai.chat) com data URL(s) enviados pelo navegador
 *    ('arquivo_base64' com um data URL, ou 'arquivo_base64s' com JSON array de
 *    data URLs — um por página do PDF, rasterizado via pdf.js no cliente).
 *    Cobre imagens (JPG/PNG/WEBP) e PDFs escaneados (sem camada de texto),
 *    que o $documents rejeita. $documents.pages NÃO existe nesta plataforma —
 *    nunca chamar; $security.base64Encode também NÃO existe nesta JSVM — o
 *    base64 vem pronto do cliente.
 * 3. Síntese via agente nativo 'leitor-documentos-clinica-soul' (migration 0054),
 *    com fallback para $ai.chat direto (texto ou visão) caso o agente não responda
 * 4. Extração estruturada (JSON) para o painel de revisão da Etapa 6
 * 5. Registro na trilha de auditoria clínica (clinical_update_logs)
 */
routerAdd(
  'POST',
  '/backend/v1/anexos/analisar-ia',
  (e) => {
    try {
      const auth = e.auth
      const userId = auth?.id
      if (!userId) {
        return e.unauthorizedError('Autenticação necessária')
      }

      const userName = auth.getString('name') || auth.getString('email') || 'Profissional SOUL'
      const userEmail = (auth.getString('email') || '').toLowerCase().trim()

      // findUploadedFiles lança "http: no such file" (erro Go) quando a
      // requisição NÃO contém a parte multipart 'arquivo' — caso normal dos
      // anexos enviados como data URL(s) pelo cliente. Nunca deixar vazar
      // como 500 com texto cru em inglês.
      let files = []
      try {
        files = e.findUploadedFiles('arquivo') || []
      } catch (_) {
        files = []
      }
      const body = e.requestInfo().body || {}

      const pacienteId = (body.paciente_id || '').trim()
      const avaliacaoId = (body.avaliacao_id || '').trim()
      const evolucaoId = (body.evolucao_id || '').trim()
      const especialidade = (body.especialidade || 'Fisioterapia').trim()
      const existingFilename = (body.nome_arquivo || '').trim()
      const existingCollection = (body.collection_name || '').trim()
      const existingRecordId = (body.record_id || avaliacaoId || evolucaoId || '').trim()

      // ----------------------------------------------------------------
      // Guarda de acesso (segurança): leitura de arquivo JÁ PERSISTIDO.
      //
      // 1. Tabela permitida: apenas as coleções de avaliações e evoluções.
      // 2. Vínculo: o registro tem que pertencer a um paciente acessível ao
      //    usuário autenticado — mesmo critério das regras de leitura das
      //    coleções (migration 0064): ADM/Secretária (ou e-mails master) tudo;
      //    autor do registro; ou vínculo ativo em vinculos_pacientes
      //    (profissional_id = usuário autenticado, paciente_id = do registro).
      // Sem isso, quem chama a rota poderia ler o arquivo de QUALQUER paciente
      // informando tabela e id arbitrários.
      // ----------------------------------------------------------------
      const TABELAS_ARQUIVO_PERMITIDAS = new Map([
        ['avaliacoes_fisioterapia', 'user_id'],
        ['avaliacoes_personal', 'user_id'],
        ['avaliacoes_nutricao', 'user_id'],
        ['avaliacoes_medico', 'user_id'],
        ['evolucoes', 'assinado_por_user_id'],
      ])
      const PERFIS_ACESSO_TOTAL = ['adm', 'admin', 'secretaria']
      const EMAILS_ACESSO_TOTAL = ['gcdealmeida@gmail.com', 'guivemax@hotmail.com']

      const usuarioTemAcessoTotal = () =>
        PERFIS_ACESSO_TOTAL.includes(auth.getString('role')) ||
        EMAILS_ACESSO_TOTAL.includes(userEmail)

      const temVinculoPaciente = (pacienteAlvoId) => {
        const pid = (pacienteAlvoId || '').trim()
        if (!pid) return false
        try {
          const vinculos = $app.findRecordsByFilter(
            'vinculos_pacientes',
            'profissional_id = {:uid} && paciente_id = {:pid}',
            '',
            1,
            0,
            { uid: userId, pid: pid },
          )
          return vinculos.length > 0
        } catch (vincErr) {
          console.log('[anexos-ia] Erro ao checar vínculo paciente-profissional:', vincErr)
          return false
        }
      }

      const acessoRegistroPermitido = (autorId, pacienteAlvoId) =>
        usuarioTemAcessoTotal() || (autorId || '') === userId || temVinculoPaciente(pacienteAlvoId)

      // Data URL único (campo antigo) OU array de data URLs por página (novo)
      const rawBase64 = (body.arquivo_base64 || '').trim()
      let paginasBase64 = []
      try {
        const parsed = JSON.parse(body.arquivo_base64s || '[]')
        if (Array.isArray(parsed)) {
          paginasBase64 = parsed.filter((s) => typeof s === 'string' && s.startsWith('data:'))
        }
      } catch (_) {}
      if (paginasBase64.length === 0 && rawBase64.startsWith('data:')) {
        paginasBase64 = [rawBase64]
      }
      // Log de diagnóstico (sem conteúdo): tamanho e quantidade de páginas recebidas
      const paginasContagem =
        paginasBase64.length ||
        (body.arquivo_base64s ? String(body.arquivo_base64s).length : 0) ||
        (body.arquivo_base64 ? 1 : 0)
      console.log(
        '[anexos-ia] payload recebido: paginas=' +
          paginasBase64.length +
          ' tamanho_base64_total=' +
          paginasBase64.reduce((acc, s) => acc + (s ? s.length : 0), 0) +
          ' bruto_arquivo_base64s_len=' +
          (body.arquivo_base64s ? String(body.arquivo_base64s).length : 0),
      )
      if (paginasContagem === 0 && (body.arquivo_base64s || body.arquivo_base64)) {
        console.log(
          '[anexos-ia] AVISO: campos de base64 presentes mas nenhuma página data: válida foi reconhecida',
        )
      }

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

      const extImagens = ['jpg', 'jpeg', 'png', 'webp']
      const extDocumentos = ['pdf', 'docx', 'xlsx', 'pptx', 'txt']

      let fileName = ''
      let fileExt = ''
      let fileContentMarkdown = ''
      let isTruncated = false

      // ------------------------------------------------------------------
      // 1. Obter o conteúdo do documento: texto via $documents
      // ------------------------------------------------------------------
      if (files && files.length > 0) {
        const uploadedFile = files[0]
        fileName = uploadedFile.originalName || 'anexo'
        fileExt = (fileName.split('.').pop() || '').toLowerCase()

        if (uploadedFile.size > 10 * 1024 * 1024) {
          return e.json(413, {
            error:
              'O arquivo excede o limite máximo permitido de 10 MB. Compacte o documento ou anexe uma foto mais leve.',
          })
        }

        if (extDocumentos.includes(fileExt)) {
          try {
            const docRes = $documents.toMarkdown({ file: uploadedFile })
            fileContentMarkdown = docRes.markdown || ''
            isTruncated = !!docRes.truncated
            console.log(
              '[anexos-ia] toMarkdown ok (' +
                fileName +
                '): ' +
                fileContentMarkdown.length +
                ' chars',
            )
          } catch (docErr) {
            console.log(
              '[anexos-ia] Texto não extraível via toMarkdown (' + fileName + '):',
              docErr,
            )
            // PDF escaneado: o fallback de visão acontece mais abaixo com as
            // páginas rasterizadas enviadas pelo cliente
          }
        }
      } else if (existingRecordId && existingCollection && existingFilename) {
        // Arquivo já persistido em um registro da avaliação/evolução
        fileName = existingFilename
        fileExt = (fileName.split('.').pop() || '').toLowerCase()
        // SEGURANÇA: apenas coleções de avaliações/evoluções podem ser lidas,
        // e o registro tem que pertencer a um paciente acessível ao usuário
        // autenticado (mesmo critério das regras de leitura — migration 0064).
        const campoAutor = TABELAS_ARQUIVO_PERMITIDAS.get(existingCollection)
        if (!campoAutor) {
          return e.json(403, {
            error: 'Acesso negado: coleção de arquivo não permitida.',
            motivo: 'colecao_nao_permitida',
          })
        }
        try {
          const rec = $app.findRecordById(existingCollection, existingRecordId)
          const registroAcessivel = acessoRegistroPermitido(
            rec.getString(campoAutor) || '',
            rec.getString('paciente_id') || '',
          )
          if (!registroAcessivel) {
            console.log(
              '[anexos-ia] Acesso negado: usuário ' +
                userEmail +
                ' sem acesso ao registro ' +
                existingRecordId +
                ' de ' +
                existingCollection,
            )
            return e.json(403, {
              error: 'Acesso negado: este registro pertence a um paciente sem vínculo com você.',
              motivo: 'acesso_negado',
            })
          }
          const fieldCandidates = ['anexos_exames', 'anexos_dinamometro', 'anexos_postura']
          for (let f = 0; f < fieldCandidates.length; f++) {
            if (rec.collection().fields.getByName(fieldCandidates[f])) {
              try {
                const docRes = $documents.toMarkdown({
                  record: rec,
                  field: fieldCandidates[f],
                })
                fileContentMarkdown = docRes.markdown || ''
                isTruncated = !!docRes.truncated
                break
              } catch (fieldErr) {
                console.log('Falha ao extrair texto do campo ' + fieldCandidates[f] + ':', fieldErr)
              }
            }
          }
        } catch (recErr) {
          console.log('Erro ao ler arquivo de registro existente:', recErr)
        }
      }

      // ------------------------------------------------------------------
      // 1b. Fallback (migration 0082): anexo real na coleção `avaliacao_anexos`.
      // Quando o payload não trouxe arquivo (multipart) nem data URL(s), o
      // conteúdo do anexo novo está no campo FILE nativo `arquivo` de um
      // registro em `avaliacao_anexos` — buscado por id do registro,
      // anexo_cliente_id (id gerado no cliente) ou por avaliacao_id + nome.
      // Mesma guarda do hook irmão analise_exame_ia.js: o 422 de leitura só
      // acontece DEPOIS desta tentativa.
      // ------------------------------------------------------------------
      let anexoRec = null
      if (!fileContentMarkdown && files.length === 0 && paginasBase64.length === 0) {
        const anexoBuscaId = (body.anexo_id || body.anexo_cliente_id || '').trim()
        if (anexoBuscaId) {
          try {
            anexoRec = $app.findRecordById('avaliacao_anexos', anexoBuscaId)
          } catch (_) {
            try {
              const achados = $app.findRecordsByFilter(
                'avaliacao_anexos',
                'anexo_cliente_id = {:aid}',
                '-created',
                1,
                0,
                { aid: anexoBuscaId },
              )
              if (achados.length > 0) anexoRec = achados[0]
            } catch (anexoErr) {
              console.log('[anexos-ia] Busca do anexo em avaliacao_anexos falhou:', anexoErr)
            }
          }
        }
        if (!anexoRec && existingRecordId && (existingFilename || fileName)) {
          const nomeBusca = existingFilename || fileName
          try {
            const achadosPorNome = $app.findRecordsByFilter(
              'avaliacao_anexos',
              'avaliacao_id = {:aid} && nome = {:nome}',
              '-created',
              1,
              0,
              { aid: existingRecordId, nome: nomeBusca },
            )
            if (achadosPorNome.length > 0) anexoRec = achadosPorNome[0]
          } catch (nomeErr) {
            console.log('[anexos-ia] Busca do anexo por avaliacao_id+nome falhou:', nomeErr)
          }
        }
        if (anexoRec) {
          // SEGURANÇA: o anexo (campo FILE de avaliacao_anexos) também só pode
          // ser lido se o paciente do anexo for acessível ao usuário autenticado.
          const anexoAcessivel = acessoRegistroPermitido(
            anexoRec.getString('user_id') || '',
            anexoRec.getString('paciente_id') || '',
          )
          if (!anexoAcessivel) {
            console.log(
              '[anexos-ia] Acesso negado ao anexo ' +
                (anexoRec.getString('id') || '') +
                ' para o usuário ' +
                userEmail,
            )
            return e.json(403, {
              error: 'Acesso negado: este anexo pertence a um paciente sem vínculo com você.',
              motivo: 'acesso_negado',
            })
          }
          const idAnexo = anexoRec.getString('id') || ''
          const nomeRec = anexoRec.getString('nome') || ''
          if (nomeRec) {
            fileName = nomeRec
            fileExt = (fileName.split('.').pop() || '').toLowerCase()
          }
          try {
            // O campo FILE pode ter vários arquivos: sem filename a extração
            // falha com "anexos_exames holds N files — pass filename to choose one".
            const arquivosAnexo = anexoRec.getString('arquivo') || ''
            const primeiroArquivo = arquivosAnexo.split(',')[0].trim()
            const docRes = $documents.toMarkdown(
              primeiroArquivo
                ? { record: anexoRec, field: 'arquivo', filename: primeiroArquivo }
                : { record: anexoRec, field: 'arquivo' },
            )
            fileContentMarkdown = (docRes.markdown || '').trim()
            isTruncated = !!docRes.truncated
            console.log(
              '[anexos-ia] toMarkdown (FILE avaliacao_anexos ' +
                idAnexo +
                '): ' +
                fileContentMarkdown.length +
                ' chars',
            )
          } catch (docErr) {
            console.log(
              '[anexos-ia] Texto não extraível do FILE do anexo (' + fileName + '):',
              docErr,
            )
          }
        }
      }

      // ------------------------------------------------------------------
      // 2. Visão multimodal com as páginas data URL enviadas pelo navegador
      //    ('arquivo_base64' ou 'arquivo_base64s' JSON array — rasterizadas
      //    via pdf.js no cliente). Usado quando: é imagem, OU documento sem
      //    texto extraível (PDF escaneado), OU o texto extraído veio vazio.
      // ------------------------------------------------------------------
      if (!fileContentMarkdown && paginasBase64.length > 0) {
        const tentarVisao = (instrucao) => {
          const conteudo = [
            {
              type: 'text',
              text:
                'Leia o documento "' +
                fileName +
                '" anexado ao prontuário. ' +
                (paginasBase64.length > 1
                  ? 'São ' + paginasBase64.length + ' páginas do mesmo documento, em ordem. '
                  : '') +
                instrucao,
            },
          ]
          for (let p = 0; p < paginasBase64.length; p++) {
            conteudo.push({ type: 'image_url', image_url: { url: paginasBase64[p] } })
          }
          return $ai.chat({
            model: 'fast',
            maxTokens: 6000,
            messages: [
              {
                role: 'system',
                content:
                  'Você é um leitor universal de documentos clínicos da Clínica SOUL. Analise cuidadosamente as imagens/anexos e EXTRAIA TODO O TEXTO VISÍVEL com fidelidade absoluta. Preserve a ordem de leitura, títulos, valores, medidas e a conclusão. NUNCA comente sobre a qualidade ou nitidez da imagem. Idioma: Português (Brasil).',
              },
              { role: 'user', content: conteudo },
            ],
          })
        }

        // 1ª tentativa: transcrição fiel completa da página
        let brutoVisao = ''
        try {
          const replyVisao = tentarVisao(
            'EXTRAIA TODO O TEXTO VISÍVEL com fidelidade absoluta (leitura de documento escaneado ou fotografado). Se NADA estiver legível, diga apenas "DOCUMENTO ILEGIVEL". Se PARTE estiver legível, transcreva TUDO o que conseguir ler, mesmo que incompleto.',
          )
          brutoVisao = (replyVisao.choices?.[0]?.message?.content || '').trim()
        } catch (visaoErr) {
          console.log(
            '[anexos-ia] Fallback de visão multimodal falhou (' + fileName + '):',
            visaoErr,
          )
        }

        // 2ª tentativa (só quando a 1ª não trouxe conteúdo): leitura PARCIAL —
        // transcreve o que for legível em vez de recusar a página inteira.
        // Laudos reais quase nunca são 100% ilegíveis: um texto parcial já
        // alimenta a extração fiel dos resultados.
        if (!brutoVisao || semConteudoUtil(brutoVisao)) {
          try {
            const replyVisao2 = tentarVisao(
              'Este documento pode estar parcialmente ilegível, mas NÃO desista: transcreva TODO e QUALQUER texto legível — cada título, número, valor, unidade, data e palavra que conseguir ler, na ordem do documento. Marque os trechos impossíveis de ler com [ilegível]. NUNCA responda apenas "DOCUMENTO ILEGIVEL" sem antes tentar transcrever o que é legível.',
            )
            const bruto2 = (replyVisao2.choices?.[0]?.message?.content || '').trim()
            if (bruto2 && !semConteudoUtil(bruto2)) {
              brutoVisao = bruto2
              console.log('[anexos-ia] 2ª tentativa de visão recuperou conteúdo de ' + fileName)
            }
          } catch (visaoErr2) {
            console.log('[anexos-ia] 2ª tentativa de visão falhou (' + fileName + '):', visaoErr2)
          }
        }

        if (brutoVisao && !semConteudoUtil(brutoVisao)) {
          fileContentMarkdown = brutoVisao
          console.log(
            '[anexos-ia] Leitura por visão usada (' +
              (fileExt || 'arquivo') +
              ', ' +
              paginasBase64.length +
              ' pág.): ' +
              fileName +
              ' — ' +
              brutoVisao.length +
              ' chars',
          )
        } else {
          console.log(
            '[anexos-ia] Visão multimodal sem conteúdo útil para ' +
              fileName +
              ' (resposta: ' +
              (brutoVisao ? brutoVisao.slice(0, 120) : '(vazio)') +
              ')',
          )
        }
      }

      if (!fileContentMarkdown) {
        // ------------------------------------------------------------------
        // Falha de leitura: mensagem específica pelo motivo real
        // ------------------------------------------------------------------
        let motivo
        if (paginasBase64.length === 0 && (fileExt === 'pdf' || fileExt === '')) {
          motivo =
            'Este PDF veio sem camada de texto (escaneado) e o navegador também não enviou as páginas convertidas em imagem. Clique em "Tentar novamente" — se persistir, feche e reabra o app, ou anexe fotos nítidas das páginas (JPG/PNG).'
        } else if (extImagens.includes(fileExt)) {
          motivo =
            'Não foi possível ler a imagem enviada pela IA, mesmo após duas tentativas de transcrição. A leitura funciona melhor com foto NÍTIDA e BEM ILUMINADA do laudo (JPG/PNG): reanexe com uma foto direta da folha e clique em "Tentar novamente".'
        } else if (fileExt === 'pdf') {
          motivo =
            'A IA não conseguiu ler as páginas deste PDF escaneado, mesmo tentando transcrever o que é legível. Tente "Tentar novamente"; se persistir, o escaneamento pode estar de baixa qualidade — anexe fotos nítidas e bem iluminadas das páginas (JPG/PNG).'
        } else {
          motivo =
            'Não foi possível extrair o conteúdo deste arquivo (' +
            (fileExt || 'desconhecido') +
            '). Formatos aceitos: PDF, JPG, PNG, WEBP, DOCX, XLSX, PPTX, TXT.'
        }
        return e.json(422, {
          error: motivo,
          motivo: 'documento_ilegivel',
        })
      }

      // ------------------------------------------------------------------
      // 3. Buscar nome do paciente para auditoria e contexto
      // ------------------------------------------------------------------
      let pacienteNome = 'Paciente SOUL'
      if (pacienteId) {
        try {
          const pRec = $app.findRecordById('pacientes', pacienteId)
          pacienteNome = pRec.getString('nome') || pacienteNome
        } catch (_) {}
      }

      // ------------------------------------------------------------------
      // 4. Síntese clínica via AGENTE NATIVO 'leitor-documentos-clinica-soul'
      // ------------------------------------------------------------------
      const systemPromptFallback = `Você é o Leitor Universal de Documentos Clínicos da Clínica SOUL.
Sua tarefa é EXTRAIR as informações do resultado do exame anexado ao prontuário (laudo de Ressonância
Magnética, Raio-X, Ultrassom, Tomografia, exame laboratorial, receituário, relatório funcional ou foto)
e trazê-las ORGANIZADAS, de forma FIEL e LITERAL ao documento.

REGRAS ABSOLUTAS (EXTRAÇÃO FIEL):
1. NUNCA opine, NUNCA interprete clinicamente, NUNCA conclua nada além do que o documento diz.
   Você é um extrator de informações, não um avaliador: nenhuma impressão diagnóstica própria,
   nenhum juízo de valor, nenhuma recomendação que não esteja escrita no documento.
2. NUNCA altere, arredonde ou "corrija" valores, medidas, laterais (direita/esquerda), datas ou nomes:
   transcreva cada número e unidade EXATAMENTE como está no documento.
3. Preserve os valores de referência do laboratório junto de cada resultado, quando constarem.
4. Organize o conteúdo em tópicos com marcador hífen (-), agrupando por seção do exame
   (identificação do exame, resultados/achados na ordem do documento, valores de referência,
   conclusão do laudo). NÃO resuma a ponto de omitir resultados: traga TODOS os resultados presentes.
5. NÃO use prefixos mecânicos tipo "CAMPO:", "Achado:", "Item:" e NÃO copie blocos burocráticos
   (cabeçalho de laboratório, endereço, logotipos). Não crie tabelas markdown.
6. Idioma: Português (Brasil) — mantenha siglas e termos técnicos do exame como escritos.
Se o documento não for legível ou não for de saúde, diga apenas isso, em uma frase, sem inventar nada.`

      const mensagemUsuario =
        'Documento anexado ao prontuário do paciente ' +
        pacienteNome +
        ', arquivo "' +
        fileName +
        '". EXTRAIA as informações do resultado do exame abaixo e traga-as organizadas, ' +
        'fielmente ao documento, sem opinião e sem alterar nada.\n\n' +
        fileContentMarkdown

      let resumoGerado = ''
      try {
        const agentResult = $ai.agent('leitor-documentos-clinica-soul').chat({
          user_id: userId,
          message: mensagemUsuario,
        })
        resumoGerado = (agentResult?.content || '').trim()
      } catch (agentErr) {
        console.log('Agente leitor-documentos indisponível, usando fallback $ai.chat:', agentErr)
      }

      if (!resumoGerado) {
        try {
          const safeMarkdown = fileContentMarkdown.slice(0, 35000)
          const reply = $ai.chat({
            model: 'fast',
            messages: [
              { role: 'system', content: systemPromptFallback },
              {
                role: 'user',
                content:
                  'EXTRAIA as informações do resultado deste exame/anexo ("' +
                  fileName +
                  '") e traga-as organizadas, fielmente ao documento, sem opinião ' +
                  'e sem alterar nada:\n\n' +
                  safeMarkdown,
              },
            ],
          })
          resumoGerado = (reply.choices?.[0]?.message?.content || '').trim()
        } catch (chatErr2) {
          console.log('Erro no $ai.chat de fallback:', chatErr2)
        }
      }

      if (!resumoGerado) {
        return e.json(502, {
          error:
            'A inteligência artificial não retornou a síntese do anexo. Seus dados continuam intactos. Use "Tentar novamente".',
          motivo: 'ia_sem_resposta',
        })
      }

      // ------------------------------------------------------------------
      // 5. Extração estruturada dos dados do documento (painel de revisão)
      // ------------------------------------------------------------------
      let dadosExtraidos = null
      try {
        const textoFonte = fileContentMarkdown.slice(0, 30000)
        const replyDados = $ai.chat({
          model: 'fast',
          messages: [
            {
              role: 'system',
              content:
                'Você é um extrator de dados de documentos clínicos. A partir do texto do documento anexado ao prontuário, devolve EXCLUSIVAMENTE um JSON válido (sem markdown, sem cercas de código) com as chaves: "tipo_exame" (string), "data_exame" (string, formato DD/MM/AAAA ou ""), "laboratorio" (string, nome do laboratório/clínica ou ""), "achados" (string, transcrição FIEL dos achados/resultados do exame, em texto corrido ou tópicos com "-", sem opinar nem alterar nada), "valores_referencia" (string, valores de referência/medidas citados, transcritos literalmente ou ""), "conclusao" (string, conclusão diagnóstica conforme escrita no documento ou ""), "campo_sugerido" (string: um destes valores — "historico_medico" se for laudo de imagem/relatório; "" caso contrário). Use "" quando a informação não existir no documento. Transcreva valores exatamente como estão. Nunca invente dados e nunca dê opinião clínica.',
            },
            {
              role: 'user',
              content:
                'Documento "' +
                fileName +
                '" do paciente ' +
                pacienteNome +
                '.\n\nSíntese clínica já gerada:\n' +
                resumoGerado +
                '\n\nConteúdo bruto do documento (pode estar truncado):\n' +
                textoFonte,
            },
          ],
        })
        const bruto = (replyDados.choices?.[0]?.message?.content || '').trim()
        const jsonLimpo = bruto
          .replace(/^```(?:json)?/i, '')
          .replace(/```$/, '')
          .trim()
        const match = jsonLimpo.match(/\{[\s\S]*\}/)
        if (match) {
          const parsed = JSON.parse(match[0])
          if (parsed && typeof parsed === 'object') {
            dadosExtraidos = {
              tipo_exame: String(parsed.tipo_exame || ''),
              data_exame: String(parsed.data_exame || ''),
              laboratorio: String(parsed.laboratorio || ''),
              achados: String(parsed.achados || ''),
              valores_referencia: String(parsed.valores_referencia || ''),
              conclusao: String(parsed.conclusao || ''),
              campo_sugerido: String(parsed.campo_sugerido || ''),
            }
          }
        }
      } catch (dadosErr) {
        console.log('Extração estruturada de dados do anexo falhou (seguindo sem ela):', dadosErr)
      }

      // ------------------------------------------------------------------
      // 6. Avisos e auditoria clínica
      // ------------------------------------------------------------------
      const avisos = []
      if (isTruncated) {
        avisos.push(
          'Aviso: O documento é extenso e teve suas páginas/textos iniciais analisados prioritariamente.',
        )
      }

      try {
        const logCol = $app.findCollectionByNameOrId('clinical_update_logs')
        const logRec = new Record(logCol)
        logRec.set('user_id', userId)
        logRec.set('user_name', userName)
        logRec.set('user_email', userEmail)
        logRec.set('acao', 'criar')
        logRec.set('tipo_entidade', 'prontuario')
        logRec.set('especialidade', especialidade)
        logRec.set('entidade_id', avaliacaoId || evolucaoId || 'anexo_' + Date.now())
        logRec.set('paciente_id', pacienteId || '')
        logRec.set('paciente_nome', pacienteNome)
        logRec.set(
          'detalhes',
          'Leitura e análise com IA do anexo "' +
            fileName +
            '" (' +
            (resumoGerado.length > 80 ? resumoGerado.slice(0, 80) + '...' : resumoGerado) +
            ')',
        )
        $app.save(logRec)
      } catch (auditErr) {
        console.log('Erro ao registrar auditoria clínica do anexo:', auditErr)
      }

      return e.json(200, {
        success: true,
        nome_arquivo: fileName,
        resumo: resumoGerado,
        dados_extraidos: dadosExtraidos || undefined,
        truncated: isTruncated,
        aviso: avisos.join(' ') || undefined,
        analisado_em: new Date().toISOString(),
        analisado_por: userName,
      })
    } catch (err) {
      console.log('Erro no endpoint anexos/analisar-ia:', err)
      if (typeof SkipAiConfigError !== 'undefined' && err instanceof SkipAiConfigError) {
        return e.json(503, {
          error: 'Serviço de IA indisponível temporariamente. Seus dados continuam intactos.',
          motivo: 'ia_indisponivel',
        })
      }
      return e.json(500, {
        error:
          'Não foi possível analisar o anexo com IA no momento. Use "Tentar novamente". ' +
          (err?.message || ''),
        motivo: 'erro_interno',
      })
    }
  },
  $apis.requireAuth(),
)
