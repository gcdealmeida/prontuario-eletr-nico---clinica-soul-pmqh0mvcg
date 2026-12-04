/// <reference path="../pb_data/types.d.ts" />

/**
 * Emissão de documentos no prontuário por IA (Clínica SOUL).
 * Rota: POST /backend/v1/documentos/gerar
 *
 * Recebe { especialidade, avaliacao_id, tipo_documento, campos_extras },
 * reúne os dados reais do prontuário (paciente + avaliação + últimas
 * evoluções) e pede à IA um rascunho FIEL, aberto à edição pelo
 * profissional. A persistência fica no cliente (coleção documentos_prontuario,
 * migration 0084) — este endpoint só gera o texto.
 *
 * Tipos: atestado | relatorio_acompanhamento | encaminhamento | relatorio_convenio
 * IA via $ai.chat({ model: 'fast' }) — padrão de analise_exame_ia.js.
 */

routerAdd(
  'POST',
  '/backend/v1/documentos/gerar',
  (e) => {
    try {
      const auth = e.auth
      const userId = auth?.id
      if (!userId) {
        return e.unauthorizedError('Autenticação necessária')
      }
      const userName = auth.getString('name') || auth.getString('email') || 'Profissional SOUL'

      const MAPA_COLECOES = {
        Fisioterapia: 'avaliacoes_fisioterapia',
        Personal: 'avaliacoes_personal',
        Nutrição: 'avaliacoes_nutricao',
        Médico: 'avaliacoes_medico',
      }

      const TIPOS_VALIDOS = [
        'atestado',
        'relatorio_acompanhamento',
        'encaminhamento',
        'relatorio_convenio',
      ]

      const rotuloTipo = (tipo) => {
        switch (tipo) {
          case 'atestado':
            return 'Atestado'
          case 'relatorio_acompanhamento':
            return 'Relatório de acompanhamento médico'
          case 'encaminhamento':
            return 'Encaminhamento'
          case 'relatorio_convenio':
            return 'Relatório para convênio'
          default:
            return 'Documento clínico'
        }
      }

      const instrucoesPorTipo = (tipo, extras) => {
        const extraTxt = Object.keys(extras || {}).length
          ? '\nDados fornecidos pelo profissional (use exatamente estes valores quando fornecidos):\n' +
            Object.entries(extras)
              .filter(([k, v]) => k && (v || '').trim())
              .map(([k, v]) => '- ' + k + ': ' + v)
              .join('\n')
          : ''

        switch (tipo) {
          case 'atestado':
            return (
              'Documento: ATESTADO (atestado de afastamento/restrição). ' +
              'Estrutura: parágrafo único de atestado no padrão "Atesto, para os devidos fins, que o(a) paciente abaixo identificado(a) ...", ' +
              'seguido de blocos rotulados: Paciente:, Data de nascimento:, Restrição/Afastamento:, Período:. ' +
              'Se o profissional forneceu a restrição ou o período, use-os EXATAMENTE como dados do atestado.' +
              extraTxt
            )
          case 'relatorio_acompanhamento':
            return (
              'Documento: RELATÓRIO DE ACOMPANHAMENTO (médico/terapêutico). ' +
              'Estrutura: parágrafo de apresentação do paciente e do motivo do relatório; quadro clínico atual ' +
              'fiel ao prontuário (queixas, achados de avaliação e evoluções); conduta/evolução observada; ' +
              'parágrafo final de encerramento ("Permaneço à disposição para esclarecimentos."). ' +
              'Blocos rotulados ao final: Paciente:, Data de nascimento: (se houver), Diagnóstico/CID (apenas se houver no prontuário).' +
              extraTxt
            )
          case 'encaminhamento':
            return (
              'Documento: ENCAMINHAMENTO. ' +
              'Estrutura: "Ao(a) Dr(a). ____, encaminho o(a) paciente abaixo identificado(a) ..."; ' +
              'motivo do encaminhamento fiel ao prontuário; resumo objetivo do quadro (achados de avaliação e evoluções); ' +
              'solicitação clara do que se espera do colega; parágrafo de fechamento com cortesia. ' +
              'Blocos rotulados: Paciente:, Data de nascimento:, Motivo do encaminhamento:.' +
              extraTxt
            )
          case 'relatorio_convenio':
            return (
              'Documento: RELATÓRIO PARA CONVÊNIO/PLANO DE SAÚDE. ' +
              'Estrutura: identificação do paciente e do tratamento; justificativa técnica FIEL ao prontuário ' +
              '(diagnóstico/hipótese, achados objetivos, EVA de dor quando houver, evolução nas sessões); ' +
              'frequência e periodicidade prescritas (apenas se houver no prontuário); ' +
              'parágrafo final de encerramento formal. Blocos rotulados: Paciente:, Data de nascimento:, ' +
              'Diagnóstico (apenas se houver no prontuário), Período de tratamento:.' +
              extraTxt
            )
          default:
            return 'Documento clínico formal.' + extraTxt
        }
      }

      const tituloSugerido = (tipo, especialidade) => {
        switch (tipo) {
          case 'atestado':
            return 'ATESTADO ' + (especialidade || 'CLÍNICO').toUpperCase()
          case 'relatorio_acompanhamento':
            return 'RELATÓRIO DE ACOMPANHAMENTO'
          case 'encaminhamento':
            return 'ENCAMINHAMENTO'
          case 'relatorio_convenio':
            return 'RELATÓRIO PARA CONVÊNIO'
          default:
            return 'DOCUMENTO CLÍNICO'
        }
      }

      const montarPromptPaciente = (paciente) => {
        if (!paciente) return ''
        const linhas = []
        const nome = paciente.getString('nome') || ''
        if (nome) linhas.push('Nome: ' + nome)
        const cpf = paciente.getString('cpf') || ''
        if (cpf) linhas.push('CPF: ' + cpf)
        const nasc = paciente.getString('data_nascimento') || ''
        if (nasc) linhas.push('Data de nascimento: ' + nasc)
        const diag = paciente.getString('diagnostico_medico') || ''
        if (diag) linhas.push('Diagnóstico médico: ' + diag)
        const motivo = paciente.getString('motivo_procura') || ''
        if (motivo) linhas.push('Motivo da procura: ' + motivo)
        return linhas.join('\n')
      }

      const montarPromptAvaliacao = (av) => {
        if (!av) return ''
        const linhas = []
        const camposSimples = [
          'queixa_principal',
          'hipotese_diagnostica',
          'diagnostico_fisioterapeutico',
          'conduta_terapeutica',
          'plano_cuidado',
          'peso',
          'altura',
          'pressao_arterial',
        ]
        for (const c of camposSimples) {
          try {
            const v = av.getString(c) || ''
            if (v.trim()) linhas.push(c + ': ' + v.trim())
          } catch (_) {}
        }
        return linhas.join('\n')
      }

      const montarPromptEvolucoes = (evos) => {
        if (!evos || evos.length === 0) return '(Sem evoluções registradas ainda.)'
        const blocos = evos.map((ev, i) => {
          const linhas = [
            'Evolução #' +
              (i + 1) +
              ' — ' +
              (ev.getString('data_sessao') || ev.getString('created') || ''),
          ]
          for (const c of [
            'subjetivo',
            'objetivo',
            'avaliacao_clinica',
            'plano',
            'conduta_procedimentos',
            'eva_dor',
          ]) {
            try {
              const v = ev.getString(c) || ''
              if (v.trim()) linhas.push('  ' + c + ': ' + v.trim())
            } catch (_) {}
          }
          return linhas.join('\n')
        })
        return blocos.join('\n\n')
      }

      const body = e.requestInfo().body || {}
      const especialidade = (body.especialidade || '').trim()
      const avaliacaoId = (body.avaliacao_id || '').trim()
      const tipoDocumento = (body.tipo_documento || '').trim()
      let extras = {}
      try {
        const bruto = body.campos_extras
        const parsed = typeof bruto === 'string' ? JSON.parse(bruto || '{}') : bruto
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) extras = parsed
      } catch (_) {}

      if (!especialidade || !avaliacaoId || !tipoDocumento) {
        return e.json(400, {
          error:
            'Dados incompletos para gerar o documento (especialidade, avaliação ou tipo ausentes).',
          motivo: 'payload_invalido',
        })
      }
      if (TIPOS_VALIDOS.indexOf(tipoDocumento) === -1) {
        return e.json(400, {
          error: 'Tipo de documento desconhecido: ' + tipoDocumento,
          motivo: 'tipo_invalido',
        })
      }

      const nomeColecao = MAPA_COLECOES[especialidade]
      if (!nomeColecao) {
        return e.json(400, {
          error: 'Especialidade desconhecida: ' + especialidade,
          motivo: 'especialidade_invalida',
        })
      }

      // --------------------------------------------------------------
      // 1. Reúne os DADOS REAIS do prontuário
      // --------------------------------------------------------------
      let avaliacao = null
      let paciente = null
      let pacienteId = ''
      try {
        avaliacao = $app.findRecordById(nomeColecao, avaliacaoId)
        pacienteId = avaliacao.getString('paciente_id') || ''
      } catch (_) {
        return e.json(404, {
          error: 'Avaliação não encontrada para gerar o documento.',
          motivo: 'avaliacao_nao_encontrada',
        })
      }

      if (pacienteId) {
        try {
          paciente = $app.findRecordById('pacientes', pacienteId)
        } catch (pacErr) {
          console.log('[documentos/gerar] Paciente não encontrado:', pacErr)
        }
      }

      let evolucoes = []
      if (pacienteId) {
        try {
          evolucoes = $app.findRecordsByFilter(
            'evolucoes',
            'paciente_id = {:pid}',
            '-created',
            10,
            0,
            { pid: pacienteId },
          )
        } catch (evoErr) {
          console.log('[documentos/gerar] Erro ao buscar evoluções:', evoErr)
        }
      }

      // --------------------------------------------------------------
      // 2. Prompt por tipo + chamada de IA
      // --------------------------------------------------------------
      const dadosProntuario =
        'DADOS DO PACIENTE:\n' +
        (montarPromptPaciente(paciente) || '(Sem dados de paciente.)') +
        '\n\nDADOS DA AVALIAÇÃO (' +
        especialidade +
        '):\n' +
        (montarPromptAvaliacao(avaliacao) || '(Sem campos preenchidos na avaliação.)') +
        '\n\nÚLTIMAS EVOLUÇÕES (mais recentes primeiro):\n' +
        montarPromptEvolucoes(evolucoes)

      const instrucaoTipo = instrucoesPorTipo(tipoDocumento, extras)

      const PROMPT_SISTEMA =
        'Você é o redator de documentos clínicos da Clínica SOUL (Saúde e Bem Estar), em Vinhedo/SP. ' +
        'Recebe os DADOS REAIS DO PRONTUÁRIO de um paciente e redige um documento formal em Português (Brasil). ' +
        'REGRAS ABSOLUTAS: (1) use APENAS os dados fornecidos — NUNCA invente, complete ou estime dado clínico, data, valor ou medida; ' +
        '(2) quando um dado necessário não existir no prontuário, deixe o espaço entre colchetes, ex.: [CID — a definir]; ' +
        '(3) linguagem formal, impessoal, adequada a atestados e relatórios; ' +
        '(4) sem tabelas markdown, sem cercas de código, sem títulos com "#" — o documento é texto corrido com blocos rotulados; ' +
        '(5) NÃO inclua assinatura, nome do profissional, registro profissional, cidade nem data da emissão — isso é preenchido no documento depois; ' +
        '(6) não comente sobre a tarefa, apenas devolva o texto do documento.'

      let conteudo = ''
      try {
        const reply = $ai.chat({
          model: 'fast',
          maxTokens: 4000,
          messages: [
            { role: 'system', content: PROMPT_SISTEMA },
            {
              role: 'user',
              content:
                instrucaoTipo +
                '\n\nDADOS DO PRONTUÁRIO:\n' +
                dadosProntuario +
                '\n\nRedija agora o documento "' +
                rotuloTipo(tipoDocumento) +
                '" com fidelidade total aos dados acima.',
            },
          ],
        })
        conteudo = (reply.choices?.[0]?.message?.content || '').trim()
      } catch (iaErr) {
        console.log('[documentos/gerar] Erro na chamada de IA:', iaErr)
        if (typeof SkipAiConfigError !== 'undefined' && iaErr instanceof SkipAiConfigError) {
          return e.json(503, {
            error: 'Serviço de IA indisponível temporariamente. Seus dados continuam intactos.',
            motivo: 'ia_indisponivel',
          })
        }
        return e.json(502, {
          error:
            'A inteligência artificial não respondeu. Seus dados continuam intactos. Use "Gerar novamente".',
          motivo: 'ia_sem_resposta',
        })
      }

      if (!conteudo) {
        return e.json(502, {
          error:
            'A inteligência artificial não retornou conteúdo para o documento. Use "Gerar novamente".',
          motivo: 'ia_sem_resposta',
        })
      }

      // Auditoria clínica (mesma trilha dos hooks irmãos)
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
        logRec.set('paciente_id', pacienteId)
        logRec.set(
          'detalhes',
          'Rascunho com IA de documento de prontuário: ' + rotuloTipo(tipoDocumento),
        )
        $app.save(logRec)
      } catch (auditErr) {
        console.log('Erro ao registrar auditoria de emissão de documento:', auditErr)
      }

      return e.json(200, {
        success: true,
        conteudo: conteudo,
        titulo_sugerido: tituloSugerido(tipoDocumento, especialidade),
        tipo_documento: tipoDocumento,
        gerado_por: userName,
        criado_em: new Date().toISOString(),
      })
    } catch (err) {
      console.log('Erro no endpoint documentos/gerar:', err)
      return e.json(500, {
        error:
          'Não foi possível gerar o documento no momento. Use "Gerar novamente". ' +
          (err?.message || ''),
        motivo: 'erro_interno',
      })
    }
  },
  $apis.requireAuth(),
)
