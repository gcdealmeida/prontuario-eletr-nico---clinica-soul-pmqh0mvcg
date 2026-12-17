/// <reference path="../pb_data/types.d.ts" />

// Migration 0093 — Merge VERBATIM do DOCX "Avaliacao_Funcional_SOUL_Odair_Ziolli-84a07.docx"
// na avaliação de Fisioterapia o39fuyfkgxw1i5z (paciente 2f5uvq661bk7o9v, 16/12/2026).
//
// Regras:
// 1. Textos e números EXATAMENTE como no documento (não resumir, não arredondar, não corrigir).
// 2. MERGE idempotente: preenche apenas campos vazios; NÃO sobrescreve nem apaga nada existente.
//    Rodar duas vezes não duplica nem altera o resultado.
// 3. Guarda: só grava se o registro for a avaliação certa do paciente certo — qualquer
//    desvio aborta sem alterar dados.
// Obs.: a leitura do documento truncou no final da seção 12.1 (linha "Isquioti..." de
// Isquiotibiais E). Só foram inseridos os dados que constavam na leitura; nada foi inventado.

migrate(
  (app) => {
    const AV_ID = 'o39fuyfkgxw1i5z'
    const PACIENTE_ID = '2f5uvq661bk7o9v'

    let rec
    try {
      rec = app.findRecordById('avaliacoes_fisioterapia', AV_ID)
    } catch (e) {
      throw new Error('[0093] Avaliação ' + AV_ID + ' não encontrada — nada foi alterado.')
    }
    if (
      rec.getString('paciente_id') !== PACIENTE_ID ||
      rec.getString('especialidade') !== 'Fisioterapia'
    ) {
      throw new Error(
        '[0093] Registro inesperado (paciente/especialidade divergentes) — abortado sem alterar nada.',
      )
    }

    function jq(v) {
      if (v === null || v === undefined || v === '') return null
      if (typeof v === 'object') return v
      try {
        return JSON.parse(v)
      } catch (e) {
        return null
      }
    }

    // ============ SEÇÕES TEXTUAIS VERBATIM ============

    const DIAGNOSTICO_DISFUNCIONAL = `SÍNTESE INICIAL
As principais prioridades são recuperar mobilidade e tolerância às cargas dos joelhos, fortalecer a cadeia posterior (especialmente à direita), melhorar o equilíbrio unipodal e interromper o ciclo de sedentarismo e descondicionamento.

Nota cadastral: a idade de 76 anos foi informada na avaliação; o relatório do dinamômetro de 16/12/2026 registra 74 anos. Confirmar/corrigir o cadastro. Sexo masculino presumido para a equação de composição corporal.

3. AVALIAÇÃO POSTURAL ESTÁTICA — ACHADOS E REPERCUSSÕES BIOMECÂNICAS
Geno varo bilateral — Maior solicitação potencial do compartimento medial dos joelhos.
Crista ilíaca direita mais alta — Possível assimetria de distribuição de cargas entre membros inferiores.
Ombro esquerdo levemente mais alto — Assimetria da cintura escapular.
Rotação interna dos ombros — Pode limitar elevação e mobilidade dos membros superiores.
Centro de gravidade aparentemente anteriorizado — Maior demanda de controle postural; observação visual, sem medida instrumental.
Protusão abdominal — Possível alteração das estratégias de estabilização lombopélvica.
Desvio escoliótico lombar direito e torácico esquerdo — Compensações posturais e possível limitação de mobilidade do tronco.

O geno varo bilateral é relevante diante da dor na linha articular medial de ambos os joelhos. O alinhamento em varo pode aumentar o momento de adução do joelho em atividades com carga, favorecendo maior demanda do compartimento medial.

As alterações pélvicas e da coluna podem contribuir para estratégias compensatórias na marcha e em movimentos funcionais. Os desvios foram identificados clinicamente; não é possível determinar se são estruturais ou funcionais sem investigação complementar.

4. MOBILIDADE ARTICULAR PASSIVA — ACHADOS COMPLEMENTARES
• Encurtamento bilateral dos flexores de quadril.
• Dor na flexão passiva dos joelhos a partir de 100°, bilateralmente.
• Redução da flexão de joelhos, mais acentuada à esquerda.
• Limitação bilateral da extensão dos quadris.
• Encurtamento global da cadeia posterior no teste dedos–chão.
Os valores de extensão dos joelhos foram interpretados provisoriamente como déficit de 1–2° para atingir a posição neutra. Confirmar se representam déficit ou hiperextensão.
Comparação com valores de referência ilustrativos (135° de flexão do joelho e 20° de extensão do quadril); não são cortes diagnósticos específicos para idade.

Análise da mobilidade:
A limitação em flexão dos joelhos interfere em movimentos que exigem maior amplitude, como agachar, levantar de assentos baixos e ajoelhar. A dor a partir de 100° indica amplitude confortável menor que a passiva máxima.
A extensão reduzida dos quadris e o encurtamento dos flexores podem comprometer a fase terminal do apoio na marcha, reduzir o comprimento dos passos e favorecer compensações lombopélvicas. O sedentarismo pode contribuir para a persistência dessas alterações pela menor exposição a amplitudes funcionais e menor capacidade de sustentação ativa.

5. AVALIAÇÃO FUNCIONAL
5.1. Elevação pélvica unilateral — Assimetria de resistência: 31,82%. Direita: 15 segundos. Esquerda: 22 segundos. Menor desempenho à direita, sugerindo alteração da resistência da cadeia posterior e do controle lombopélvico.
O teste envolve glúteos, isquiotibiais e estabilizadores do tronco; o desempenho não isola a força de um músculo. A assimetria concorda com a menor força de flexão do joelho direito identificada na dinamometria.
5.2. Overhead Squat – agachamento com braços elevados: Não consegue realizar movimento além de aproximadamente 100° de flexão dos joelhos. Foram observadas limitações nos tornozelos, joelhos, coluna e membros superiores, mostrando redução da mobilidade dinâmica global.
O resultado evidencia comprometimento da integração entre mobilidade, estabilidade e controle neuromuscular. A dificuldade não é atribuível apenas aos joelhos: o agachamento depende da coordenação de tornozelos, quadris, coluna torácica e cintura escapular. Recomenda-se intervenção global, com mobilidade e fortalecimento.
5.3. Teste dedos–chão: Resultado: encurtamento da cadeia posterior. Sugere menor mobilidade global durante flexão anterior do tronco, envolvendo potencialmente isquiotibiais, quadris e coluna. A distância dedos–chão não foi registrada e deverá ser quantificada nas reavaliações.

6. EQUILÍBRIO E CONTROLE POSTURAL
Apoio bipodal, olhos abertos — 60 s, sem dificuldade — Preservado nas condições avaliadas.
Apoio bipodal, olhos vendados — 60 s, leve oscilação, sem queda — Mantido com maior oscilação.
Apoio unipodal — Não ultrapassa 10 s — Capacidade reduzida.
Marcha na ponta dos pés — Claudicação E e queda discreta do calcanhar; dor medial bilateral — Déficit funcional à esquerda.
Marcha sobre os calcanhares — Sem dificuldade — Preservada no teste.
Tempos observados de equilíbrio; os testes não compartilham uma mesma escala normativa.

6.1. Análise do equilíbrio:
O equilíbrio estático bipodal foi mantido inclusive sem informação visual, com discreto aumento de oscilação. Na redução da base de sustentação para um membro, observa-se comprometimento do equilíbrio. Caminhar, subir escadas, transpor obstáculos e vestir-se exigem períodos de apoio unipodal.
O resultado, aliado à dor, à assimetria muscular e ao sedentarismo, representa fator de atenção para quedas e perda de autonomia. Não permite, isoladamente, quantificar o risco de queda.

6.2. Marcha na ponta dos pés:
Observada claudicação à esquerda, discreta queda do calcanhar e dor em linha articular medial dos joelhos direito e esquerdo. Sugere menor capacidade funcional dos flexores plantares esquerdos, possivelmente relacionada à força, resistência, controle motor ou inibição provocada pela dor. A panturrilha participa da propulsão da marcha, equilíbrio e deslocamento.

6.3. Marcha nos calcanhares:
Realizada sem dificuldades aparentes, demonstrando dorsiflexão ativa funcional preservada nas condições do teste. O achado não exclui limitações de dorsiflexão em carga durante o agachamento.

Atenção clínica: O déficit de apoio unipodal e a claudicação na ponta dos pés justificam avaliação adicional de equilíbrio dinâmico, marcha e força dos flexores plantares, com apoio seguro durante os testes.

8. DISCUSSÃO CLÍNICA INTEGRADA
8.1. Sedentarismo e envelhecimento: O envelhecimento fisiológico associa-se a redução da força, potência muscular, capacidade aeróbica, mobilidade e eficiência neuromuscular. O sedentarismo pode acelerar o descondicionamento e aumentar a probabilidade de limitações funcionais e dependência.
Componentes observados: Mobilidade articular / dinâmica — Reduzida globalmente; Resistência muscular — Comprometimento funcional e assimetria; Força muscular — Assimetria predominante à direita; Equilíbrio unipodal — Reduzido; Controle lombopélvico — Alterações funcionais; Composição corporal — Sobrepeso e adiposidade central estimada; Função dos joelhos — Dor bilateral e restrição de movimento; Capacidade cardiorrespiratória — Não mensurada.
A coexistência dos achados sugere redução da reserva funcional, ou seja, menor capacidade disponível para demandas cotidianas e respostas a situações inesperadas, como tropeços, quedas, doença ou períodos de imobilização.

8.2. Dor bilateral nos joelhos e descondicionamento: Dor bilateral na linha articular medial, geno varo, mobilidade reduzida e idade levantam a hipótese de comprometimento degenerativo do compartimento medial femorotibial. Deve-se considerar osteoartrose bilateral como hipótese clínica, sem confirmação diagnóstica pelos dados atuais.
O quadro provavelmente é multifatorial. O tratamento deve abordar a dor, a mobilidade, a força, o equilíbrio e a tolerância progressiva às cargas, e não apenas os sintomas locais.

8.3. Ciclo de deterioração funcional: A dor pode reduzir o movimento; a inatividade pode reduzir a tolerância aos esforços e perpetuar as limitações.
Interromper esse ciclo por meio de reabilitação e exercícios supervisionados constitui prioridade. A abordagem multicomponente favorece força, mobilidade, desempenho e equilíbrio.

8.4. Risco de sarcopenia, prioridades e prognóstico: Apesar da massa livre de gordura estimada, foram observadas assimetrias de força, redução da resistência e alterações funcionais. Justifica-se investigar dinapenia e rastrear sarcopenia. A confirmação requer medidas de força (como preensão manual ou sentar–levantar), quantidade/qualidade muscular e, quando necessário, desempenho físico, segundo EWGSOP2.

9. MAPA DE PRIORIDADES
Dor bilateral, mobilidade dos joelhos e quadris — Alta.
Cadeia posterior e assimetria de isquiotibiais — Alta.
Equilíbrio unipodal e sedentarismo — Alta.
Controle lombopélvico — Moderada/alta.
Adiposidade abdominal — Moderada/alta.
Função da panturrilha esquerda — Moderada/alta.
Mobilidade dos ombros e coluna — Moderada.
Equilíbrio bipodal — Preservado no teste.
Hierarquização clínica das necessidades de intervenção; não constitui escala validada de risco.

10. PROGNÓSTICO FUNCIONAL SEM INTERVENÇÃO
Sistema muscular — Redução de força, resistência e potência.
Sistema articular — Maior rigidez e perda de amplitude.
Joelhos — Menor tolerância às cargas e atividades cotidianas.
Marcha — Redução de velocidade, eficiência e capacidade de deslocamento.
Equilíbrio — Maior risco de quedas.
Composição corporal — Aumento da adiposidade e possível redução de massa muscular.
Sistema cardiovascular — Progressão do descondicionamento cardiorrespiratório.
Autonomia — Dificuldade crescente em atividades de vida diária.
Qualidade de vida — Redução de participação social e lazer.
Esses desfechos são riscos potenciais, não previsões inevitáveis. Intervenções adequadas podem modificar a trajetória funcional e preservar autonomia.`

    const PLANO_TRATAMENTO = `11. PROPOSTA DE INTERVENÇÃO – SOUL LONGEVITY & REHAB
Programa integrado de reabilitação e condicionamento físico, com duração inicial de seis meses, visando recuperação funcional, redução da dor, mobilidade, equilíbrio e prevenção da perda de autonomia.
Duração inicial: 6 meses. Frequência: 3× por semana. Atendimentos: 45–60 min. Reavaliação: A cada 6–8 semanas.

Pilares do programa:
Reabilitação dos joelhos — Reduzir dor e recuperar tolerância às cargas.
Mobilidade global — Ampliar mobilidade articular e dinâmica.
Fortalecimento muscular — Desenvolver força dos membros inferiores e superiores.
Cadeia posterior — Fortalecer glúteos, isquiotibiais e panturrilhas.
Estabilização lombopélvica — Melhorar controle motor e resistência do core.
Equilíbrio e propriocepção — Melhorar estabilidade e reduzir fatores de risco de quedas.
Condicionamento aeróbico — Aumentar capacidade de esforço e resistência geral.
Recomposição corporal — Preservar ou aumentar massa muscular e monitorar adiposidade.
Educação em saúde — Reduzir sedentarismo e desenvolver autonomia.

Proposta inicial fundamentada em exercício resistido e atividades multicomponentes. A progressão respeita resposta clínica, segurança, técnica, tolerância à carga e evolução objetiva, não apenas o tempo transcorrido.

12. METAS TERAPÊUTICAS – SEIS MESES
Metas iniciais de acompanhamento, sujeitas a ajustes de acordo com a resposta clínica, funcional, médica e nutricional. Não são previsões garantidas ou pontos de corte diagnósticos.
Gordura corporal estimada: 27,3% → 25–26%, se apropriado.
Massa livre de gordura: 71,0 kg → Preservar ou aumentar.
Cintura: 102 cm → Redução de 3–5 cm, se apropriado.
Flexão de joelho D: 115° → ≥120°.
Flexão de joelho E: 110° → ≥120°.
Extensão de quadris: 5° → ≥10°.
Elevação pélvica D: 15 s → ≥30 s.
Elevação pélvica E: 22 s → ≥30 s.
Assimetria na elevação pélvica: 31,82% → ≤10–15%.
Equilíbrio unipodal: ≤10 s → 20–30 s, com segurança.
Assimetria de quadríceps: 9,28% → ≤10% com ganho bilateral.
Assimetria de isquiotibiais: 18,77% → ≤10%.
Marcha na ponta dos pés: Claudicação E → Melhora da simetria.
Dor na flexão dos joelhos: A partir de 100° → Maior amplitude confortável.
Sedentarismo: Presente → Rotina regular de atividade física.

12.1. PROJEÇÃO DE GANHO DE FORÇA MUSCULAR
Metas de referência para seis meses, a serem revistas em reavaliações.
Quadríceps D: 37,17 kgf → 45 kgf (+21,1%).
Quadríceps E: 40,97 kgf → 47 kgf (+14,7%).
Isquiotibiais D: 17,70 kgf → 23 kgf (+29,9%).
(As demais linhas da seção 12.1 não constavam na leitura do documento — nenhum valor foi inventado.)`

    // ============ 1) CAMPOS TEXTUAIS (só se vazios) ============
    if (!rec.getString('diagnostico_disfuncional')) {
      rec.set('diagnostico_disfuncional', DIAGNOSTICO_DISFUNCIONAL)
    }
    if (!rec.getString('plano_tratamento')) {
      rec.set('plano_tratamento', PLANO_TRATAMENTO)
    }

    // ============ 2) DINAMOMETRIA (seção 7, verbatim) ============
    const DINAMOMETRO = [
      {
        movimento: 'Quadríceps (extensores do joelho) — força absoluta',
        direito_kgf: '37,17 kgf',
        esquerdo_kgf: '40,97 kgf',
        assimetria_pct: '9,28% (leve)',
        observacao:
          'Quadríceps / peso corporal: 38,08% D / 41,98% E. Índice de simetria: quadríceps 90,72% (referência: esquerdo).',
      },
      {
        movimento: 'Isquiotibiais (flexores do joelho) — força absoluta',
        direito_kgf: '17,70 kgf',
        esquerdo_kgf: '21,79 kgf',
        assimetria_pct: '18,77% (alta)',
        observacao:
          'Isquiotibiais / peso corporal: 18,14% D / 22,33% E. Índice de simetria: isquiotibiais 81,23% (referência: esquerdo).',
      },
      {
        movimento: 'Relação isquiotibiais/quadríceps (H/Q) — flexão/extensão',
        direito_kgf: '47,61%',
        esquerdo_kgf: '53,18%',
        assimetria_pct: '5,57 pontos percentuais',
        observacao:
          'O joelho direito apresenta menor participação relativa dos flexores em relação aos extensores. Os isquiotibiais participam da estabilidade dinâmica dos joelhos, desaceleração, marcha e extensão do quadril. A relação H/Q não é isoladamente diagnóstica de instabilidade.',
      },
      {
        movimento: '1RM estimada — Quadríceps',
        direito_kgf: '29,8 kg',
        esquerdo_kgf: '32,8 kg',
        observacao:
          'Estimativas de carga fornecidas pelo equipamento (relatório Medeor Medtech, p. 3). As cargas não devem ser utilizadas diretamente como prescrição inicial. A estimativa de 1RM fornecida pelo software não equivale a teste dinâmico de 1RM validado.',
      },
      {
        movimento: '1RM estimada — Isquiotibiais',
        direito_kgf: '14,6 kg',
        esquerdo_kgf: '17,8 kg',
        observacao:
          'Considerar idade, sedentarismo, dor, amplitude, tolerância e técnica para ajustar as cargas de forma individual.',
      },
      { movimento: 'Resistência — Quadríceps', direito_kgf: '11,93 kg', esquerdo_kgf: '13,12 kg' },
      { movimento: 'Resistência — Isquiotibiais', direito_kgf: '5,83 kg', esquerdo_kgf: '7,11 kg' },
      {
        movimento: 'Hipertrofia — Quadríceps',
        direito_kgf: '17,89–23,86 kg',
        esquerdo_kgf: '19,67–26,23 kg',
      },
      {
        movimento: 'Hipertrofia — Isquiotibiais',
        direito_kgf: '8,74–11,66 kg',
        esquerdo_kgf: '10,66–14,22 kg',
      },
      {
        movimento: 'Força — Quadríceps',
        direito_kgf: '23,86–26,84 kg',
        esquerdo_kgf: '26,23–29,51 kg',
      },
      {
        movimento: 'Força — Isquiotibiais',
        direito_kgf: '11,66–13,11 kg',
        esquerdo_kgf: '14,22–16,00 kg',
      },
      {
        movimento: 'Potência — Quadríceps',
        direito_kgf: '13,42–17,89 kg',
        esquerdo_kgf: '14,76–19,67 kg',
      },
      {
        movimento: 'Potência — Isquiotibiais',
        direito_kgf: '6,56–8,74 kg',
        esquerdo_kgf: '8,00–10,66 kg',
      },
      { movimento: 'Velocidade — Quadríceps', direito_kgf: '8,95 kg', esquerdo_kgf: '9,84 kg' },
      { movimento: 'Velocidade — Isquiotibiais', direito_kgf: '4,37 kg', esquerdo_kgf: '5,33 kg' },
    ]
    const HEADER_DINAMO =
      'Fonte: Relatório de Avaliação Dinamometria, 16/12/2026, Medeor Medtech, páginas 1–3. Articulação avaliada: joelho; grupos: quadríceps e isquiotibiais; contração isométrica; duração/intervalo: 5 segundos / 30 segundos; total de testes: 4; membro dominante inferior: esquerdo. A força relativa foi calculada dividindo a força (kgf) pela massa corporal (97,6 kg). A assimetria foi calculada por (maior − menor) / maior × 100. Os limiares usados pelo software são 0–10% (leve), 10–15% (moderada) e ≥15% (alta). O software registra torque de 0 Nm, apesar da força mensurada; por isso, esse torque não foi utilizado na análise. O significado absoluto dos valores de força depende da posição, fixação, braço de alavanca e referências normativas compatíveis. Não é possível classificar a força global como abaixo da norma etária apenas com esses dados.'

    const din = jq(rec.get('dinamometro_leituras'))
    if (!din || !din.length) {
      const comCabecalho = DINAMOMETRO.map((l, i) =>
        i === 0 ? Object.assign({ observacao: HEADER_DINAMO }, l) : l,
      )
      rec.set('dinamometro_leituras', JSON.stringify(comCabecalho))
    }

    // ============ 3) GONIOMETRIA (seção 4.1, verbatim) ============
    const GONIO = {
      goniometria_ativo: true,
      goniometria_avaliacoes: [
        {
          id: 'docx_gonio_joelho_flexao',
          data: '2026-12-16',
          segmento: 'Joelho',
          movimento: 'Flexão',
          direito_graus: '115°',
          esquerdo_graus: '110°',
          observacoes:
            'Referência aproximada: 135–140°. Dor na flexão passiva dos joelhos a partir de 100°, bilateralmente. Redução da flexão de joelhos, mais acentuada à esquerda. Diferença em relação à referência adotada: flexão do joelho direito 14,8%; flexão do joelho esquerdo 18,5%.',
        },
        {
          id: 'docx_gonio_joelho_extensao',
          data: '2026-12-16',
          segmento: 'Joelho',
          movimento: 'Extensão',
          direito_graus: '1–2°',
          esquerdo_graus: '1–2°',
          observacoes:
            'Referência: 0°. Os valores de extensão dos joelhos foram interpretados provisoriamente como déficit de 1–2° para atingir a posição neutra. Confirmar se representam déficit ou hiperextensão.',
        },
        {
          id: 'docx_gonio_quadril_extensao',
          data: '2026-12-16',
          segmento: 'Quadril',
          movimento: 'Extensão',
          direito_graus: '5°',
          esquerdo_graus: '5°',
          observacoes:
            'Referência aproximada: 10–20°. Limitação bilateral da extensão dos quadris; encurtamento bilateral dos flexores de quadril. Diferença em relação à referência adotada: 75,0% D / 75,0% E.',
        },
      ],
    }

    const sc = jq(rec.get('secoes_complementares'))
    if (
      !sc || typeof sc !== 'object' || Array.isArray(sc) === true
        ? false
        : Object.keys(sc).length === 0 || !sc
    ) {
      rec.set('secoes_complementares', JSON.stringify(GONIO))
    } else {
      // merge por chave, sem sobrescrever nada existente
      const scMerged = Object.assign({}, sc)
      if (scMerged.goniometria_ativo === undefined)
        scMerged.goniometria_ativo = GONIO.goniometria_ativo
      if (!scMerged.goniometria_avaliacoes || !scMerged.goniometria_avaliacoes.length) {
        scMerged.goniometria_avaliacoes = GONIO.goniometria_avaliacoes
      }
      rec.set('secoes_complementares', JSON.stringify(scMerged))
    }

    // ============ 4) PLANO SEMANAL (seção 11.2, verbatim) ============
    const PLANO_SEMANAL = [
      {
        semana: '01 | 1–4',
        foco: 'Adaptação e recuperação',
        condutas:
          'Controle da dor; mobilidade; ativação muscular; isometria; estabilização lombopélvica; equilíbrio assistido e adaptação aeróbica.',
      },
      {
        semana: '02 | 5–8',
        foco: 'Resistência muscular',
        condutas:
          'Progressão dos exercícios resistidos, fortalecimento unilateral, mobilidade ativa, equilíbrio dinâmico e progressão aeróbica.',
      },
      {
        semana: '03 | 9–16',
        foco: 'Força e hipertrofia',
        condutas:
          'Progressão de cargas, redução de assimetrias, fortalecimento global e atividades funcionais.',
      },
      {
        semana: '04 | 17–24',
        foco: 'Consolidação e longevidade',
        condutas:
          'Potência conforme tolerância, equilíbrio avançado, resistência cardiorrespiratória e manutenção dos ganhos.',
      },
    ]
    const ps = jq(rec.get('plano_semanal_detalhado'))
    if (!ps || !ps.length) {
      rec.set('plano_semanal_detalhado', JSON.stringify(PLANO_SEMANAL))
    }

    // ============ 5) ANTROPOMETRIA (seções 2.1–2.3, verbatim, merge por chave) ============
    const antroRaw = jq(rec.get('antropometria'))
    const antro =
      antroRaw && typeof antroRaw === 'object' && !Array.isArray(antroRaw) ? antroRaw : {}
    const antroMerged = Object.assign({}, antro)

    if (!antroMerged.ativo) antroMerged.ativo = true
    if (!antroMerged.metodo) antroMerged.metodo = 'pollock'
    if (!antroMerged.protocolo) antroMerged.protocolo = '7'
    if (!antroMerged.sexo) antroMerged.sexo = 'masculino'
    if (!antroMerged.idade) antroMerged.idade = '76'
    if (!antroMerged.peso_kg) antroMerged.peso_kg = '97,6'
    if (!antroMerged.altura_cm) antroMerged.altura_cm = '186'

    // Dobras cutâneas (mm) — Durnin & Womersley: bicipital 15, tricipital 9, subescapular 13,
    // supra-ilíaca 16 (somatório de 53 mm); complementares: peitoral 16, axilar média 19,
    // abdominal 16 (inválida — excluída dos cálculos), coxa direita 13, panturrilha direita 11.
    const dobrasDoc = {
      peitoral: '16',
      axilar_media: '19',
      tricipital: '9',
      subescapular: '13',
      abdominal: '16',
      suprailiaca: '16',
      coxa: '13',
    }
    const dobrasAtuais =
      antroMerged.dobras && typeof antroMerged.dobras === 'object' ? antroMerged.dobras : {}
    const dobrasMerged = Object.assign({}, dobrasAtuais)
    Object.keys(dobrasDoc).forEach(function (k) {
      if (!dobrasMerged[k]) dobrasMerged[k] = dobrasDoc[k]
    })
    antroMerged.dobras = dobrasMerged

    // Circunferências (cm) — seção 2.1 (sítios com campo na estrutura)
    const circDoc = {
      cintura: '102,0',
      quadril: '107,0',
      braco: '29,0',
      coxa: '50,3',
      panturrilha: '39,0',
    }
    const circAtuais =
      antroMerged.circunferencias && typeof antroMerged.circunferencias === 'object'
        ? antroMerged.circunferencias
        : {}
    const circMerged = Object.assign({}, circAtuais)
    Object.keys(circDoc).forEach(function (k) {
      if (!circMerged[k]) circMerged[k] = circDoc[k]
    })
    antroMerged.circunferencias = circMerged

    // Composição corporal estimada (seção 2.3) + observações — mantida verbatim na
    // bioimpedancia.observacao (estrutura não tem campo de texto próprio para Durnin & Womersley)
    const BIO_OBS =
      'Composição corporal estimada — Durnin & Womersley (homens acima de 50 anos; dobras bicipital, tricipital, subescapular e supra-ilíaca; somatório de 53 mm; dobra abdominal inválida, medida fora do ponto anatômico adequado por projeção e distensão abdominal, excluída dos cálculos). Densidade corporal = 1,1715 − 0,0779 × log₁₀(53) = 1,03718 g/cm³. Conversão de Siri: %G = 495 / densidade corporal − 450. Percentual de gordura / massa livre de gordura: 27,26% / 72,74%. Massa gorda / massa livre de gordura: 26,60 kg / 71,00 kg. Relação cintura/quadril: 0,95. Relação cintura/altura: 0,55. Índice de massa livre de gordura (FFMI): 20,52 kg/m². Circunferência muscular corrigida do braço: 26,17 cm. Circunferência média das panturrilhas: 38,75 cm. Assimetria de circunferência das coxas: 3,64%. Assimetria das panturrilhas: 1,28%. IMC: 28,21 kg/m² – sobrepeso pelo SISVAN (idosos). Altura / peso: 1,86 m / 97,6 kg. Circunferências completas: Tórax 108,5 cm; Cintura 102,0 cm; Abdômen 108,0 cm; Quadril 107,0 cm; Braço direito 29,0 cm; Braço esquerdo 29,0 cm; Coxa direita 50,3 cm; Coxa esquerda 52,2 cm; Panturrilha direita 39,0 cm; Panturrilha esquerda 38,5 cm. Comparação metodológica: Percentual estimado de gordura corporal. Sloan: equação para jovens; RFM: pode sofrer influência da distensão abdominal. O sobrepeso e o aumento da cintura e da relação cintura/quadril sinalizam risco cardiometabólico e maior demanda mecânica sobre os joelhos. A projeção abdominal e a anteriorização postural podem alterar a distribuição das cargas. Entretanto, distensão abdominal não equivale necessariamente a adiposidade visceral. As estimativas de massa livre de gordura e panturrilha não demonstram, isoladamente, massa muscular ou força preservadas. A equação original abrangeu pessoas de 16 a 72 anos; aos 76 anos existe extrapolação. A RFM e Durnin & Womersley têm valores próximos, mas isso não comprova exatidão. Confirmar quando indicado por DXA.'
    const bioAtual =
      antroMerged.bioimpedancia && typeof antroMerged.bioimpedancia === 'object'
        ? antroMerged.bioimpedancia
        : {}
    const bioMerged = Object.assign({}, bioAtual)
    if (!bioMerged.percentual_gordura) bioMerged.percentual_gordura = '27,26'
    if (!bioMerged.massa_gorda_kg) bioMerged.massa_gorda_kg = '26,60'
    if (!bioMerged.massa_magra_kg) bioMerged.massa_magra_kg = '71,00'
    if (!bioMerged.imc) bioMerged.imc = '28,21'
    if (!bioMerged.observacao) bioMerged.observacao = BIO_OBS
    antroMerged.bioimpedancia = bioMerged

    rec.set('antropometria', JSON.stringify(antroMerged))

    app.save(rec)
  },
  (app) => {
    // Down: no-op deliberado — preserva os dados do paciente (merge idempotente).
  },
)
