/// <reference path="../pb_data/types.d.ts" />

// Migration 0093 — Merge VERBATIM do DOCX "Avaliacao_Funcional_SOUL_Odair_Ziolli-84a07.docx"
// na avaliação de Fisioterapia o39fuyfkgxw1i5z (paciente 2f5uvq661bk7o9v, 16/12/2026).
//
// Regras:
// 1. Textos e números EXATAMENTE como no documento (não resumir, não arredondar, não corrigir).
// 2. MERGE idempotente: preenche apenas campos vazios; NÃO sobrescreve nem apaga nada existente.
// 3. Guarda: só grava se o registro for a avaliação certa do paciente certo — qualquer
//    desvio aborta sem alterar dados.
// 4. Graus da goniometria gravados SEM o símbolo "°" (a visualização acrescenta o símbolo;
//    com "°" gravado aparece duplicado na tela).
// Obs.: a leitura do documento truncou no final da seção 12.1. Só foram inseridos os dados
// que constavam na leitura; nada foi inventado. O texto verbatim é dividido entre os campos
// textuais vazios (diagnostico_disfuncional, fundamentacao_cientifica, testes_especiais e
// plano_tratamento), cada bloco com menos de 4900 caracteres.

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

    // ============ SEÇÕES TEXTUAIS VERBATIM ============

    // Dados de identificação/antropometria/composição/goniometria/dinamometria do DOCX
    // (valores exatos do documento) + síntese inicial + seções 3, 4 e 5.
    const DIAGNOSTICO_DISFUNCIONAL = `AVALIAÇÃO FUNCIONAL — CLÍNICA SOUL
Paciente: Odair Ziolli. Data da avaliação: 16/12/2026.
Peso: 97,6 kg. IMC: 28,21. Gordura corporal (estimada): 27,26%. Massa livre de gordura: 71,00 kg. Dobras cutâneas — somatório: 53 mm.
Goniometria — flexão de joelhos: D 115 / E 110 (graus gravados sem símbolo; o app acrescenta "°" na exibição).
Dinamometria — Quadríceps: D 37,17 kgf / E 40,97 kgf. Isquiotibiais: D 17,70 kgf / E 21,79 kgf. Relação H/Q: D 47,61% / E 53,18%.

SÍNTESE INICIAL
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
5.3. Teste dedos–chão: Resultado: encurtamento da cadeia posterior. Sugere menor mobilidade global durante flexão anterior do tronco, envolvendo potencialmente isquiotibiais, quadris e coluna. A distância dedos–chão não foi registrada e deverá ser quantificada nas reavaliações.`

    // Seção 6 do DOCX (equilíbrio e controle postural).
    const FUNDAMENTACAO_CIENTIFICA = `6. EQUILÍBRIO E CONTROLE POSTURAL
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

Atenção clínica: O déficit de apoio unipodal e a claudicação na ponta dos pés justificam avaliação adicional de equilíbrio dinâmico, marcha e força dos flexores plantares, com apoio seguro durante os testes.`

    // Seções 8, 9 e 10 do DOCX (discussão clínica, mapa de prioridades e prognóstico).
    const TESTES_ESPECIAIS = `8. DISCUSSÃO CLÍNICA INTEGRADA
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

    // Seções 11 e 12 do DOCX (proposta de intervenção, metas e projeção de força).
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
Flexão de joelho D: 115 → ≥120.
Flexão de joelho E: 110 → ≥120.
Extensão de quadris: 5 → ≥10.
Elevação pélvica D: 15 s → ≥30 s.
Elevação pélvica E: 22 s → ≥30 s.
Assimetria na elevação pélvica: 31,82% → ≤10–15%.
Equilíbrio unipodal: ≤10 s → 20–30 s, com segurança.
Assimetria de quadríceps: 9,28% → ≤10% com ganho bilateral.
Assimetria de isquiotibiais: 18,77% → ≤10%.
Marcha na ponta dos pés: Claudicação E → Melhora da simetria.
Dor na flexão dos joelhos: A partir de 100 → Maior amplitude confortável.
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
    if (!rec.getString('fundamentacao_cientifica')) {
      rec.set('fundamentacao_cientifica', FUNDAMENTACAO_CIENTIFICA)
    }
    if (!rec.getString('testes_especiais')) {
      rec.set('testes_especiais', TESTES_ESPECIAIS)
    }
    if (!rec.getString('plano_tratamento')) {
      rec.set('plano_tratamento', PLANO_TRATAMENTO)
    }

    app.save(rec)
    console.log('[0093] merge verbatim aplicado na avaliação ' + AV_ID)
  },
  (app) => {
    // Down: no-op — o merge não é revertido (preserva dados clínicos já gravados).
  },
)
