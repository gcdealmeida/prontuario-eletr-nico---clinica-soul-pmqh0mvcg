import pb from '@/lib/pocketbase/client'
import { ClientResponseError } from 'pocketbase'
import { extractFieldErrors } from '@/lib/pocketbase/errors'
import type {
  ProgramaAcompanhamentoRecord,
  ProgramaMetaRecord,
  ProgramaSemanaRecord,
  ProgramaTreinoRecord,
  ProgramaExercicioRecord,
  ProgramaRegistroCargaRecord,
  ProgramaAcompanhamentoNotaRecord,
  ExercicioCatalogoRecord,
} from '@/types/database'
import { createTimelineEvent } from './avaliacoes'

// Helper para gerar token aleatório seguro de 16 caracteres
export function gerarTokenAleatorio(length = 20): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789'
  let result = ''
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return result
}

// PROGRAMAS
export async function getProgramas(filter?: string) {
  return await pb.collection('programa_acompanhamento').getFullList<ProgramaAcompanhamentoRecord>({
    filter: filter || '',
    sort: '-created',
    expand: 'paciente_id,profissional_id',
  })
}

export async function getProgramasByPaciente(pacienteId: string) {
  return await pb.collection('programa_acompanhamento').getFullList<ProgramaAcompanhamentoRecord>({
    filter: `paciente_id = "${pacienteId}"`,
    sort: '-created',
    expand: 'paciente_id,profissional_id',
  })
}

export async function getProgramaById(id: string) {
  return await pb.collection('programa_acompanhamento').getOne<ProgramaAcompanhamentoRecord>(id, {
    expand: 'paciente_id,profissional_id',
  })
}

export async function getProgramaByToken(token: string) {
  const list = await pb
    .collection('programa_acompanhamento')
    .getFullList<ProgramaAcompanhamentoRecord>({
      filter: `token_compartilhamento = "${token}" && link_publico_ativo = true`,
      expand: 'paciente_id,profissional_id',
    })
  if (list.length === 0) {
    throw new Error('Programa não encontrado ou link desativado.')
  }
  return list[0]
}

export async function createPrograma(data: Partial<ProgramaAcompanhamentoRecord>) {
  const userId = pb.authStore.record?.id
  const payload: Record<string, unknown> = {
    ...data,
    profissional_id: data.profissional_id || userId,
    token_compartilhamento: data.token_compartilhamento || gerarTokenAleatorio(),
    link_publico_ativo: data.link_publico_ativo ?? true,
    status: data.status || 'ativo',
  }
  const prog = await pb
    .collection('programa_acompanhamento')
    .create<ProgramaAcompanhamentoRecord>(payload)

  // Criar evento na Timeline do paciente
  try {
    if (prog.paciente_id) {
      await createTimelineEvent({
        paciente_id: prog.paciente_id,
        tipo: 'Programa',
        titulo: `Programa de Exercícios: ${prog.nome}`,
        conteudo: `Periodização de ${prog.total_periodos} ${prog.unidade_duracao} cadastrada com status ${prog.status}.`,
        autor:
          pb.authStore.record?.name || pb.authStore.record?.email?.split('@')[0] || 'Profissional',
        autor_id: userId || '',
        data_evento: new Date().toISOString(),
      })
    }
  } catch (err) {
    console.log('Aviso ao adicionar evento do programa na timeline:', err)
  }

  return prog
}

export async function updatePrograma(id: string, data: Partial<ProgramaAcompanhamentoRecord>) {
  return await pb
    .collection('programa_acompanhamento')
    .update<ProgramaAcompanhamentoRecord>(id, data)
}

export async function deletePrograma(id: string) {
  return await pb.collection('programa_acompanhamento').delete(id)
}

export async function toggleLinkPublico(id: string, ativo: boolean) {
  return await pb.collection('programa_acompanhamento').update<ProgramaAcompanhamentoRecord>(id, {
    link_publico_ativo: ativo,
  })
}

export async function regenerarTokenCompartilhamento(id: string) {
  return await pb.collection('programa_acompanhamento').update<ProgramaAcompanhamentoRecord>(id, {
    token_compartilhamento: gerarTokenAleatorio(),
    link_publico_ativo: true,
  })
}

// METAS DO PROGRAMA
export async function getMetasByPrograma(programaId: string) {
  return await pb.collection('programa_meta').getFullList<ProgramaMetaRecord>({
    filter: `programa_id = "${programaId}"`,
    sort: 'ordem',
  })
}

export async function createMeta(data: Partial<ProgramaMetaRecord>) {
  return await pb.collection('programa_meta').create<ProgramaMetaRecord>(data)
}

export async function updateMeta(id: string, data: Partial<ProgramaMetaRecord>) {
  return await pb.collection('programa_meta').update<ProgramaMetaRecord>(id, data)
}

export async function deleteMeta(id: string) {
  return await pb.collection('programa_meta').delete(id)
}

// SEMANAS / PERÍODOS DA PERIODIZAÇÃO
export async function getSemanasByPrograma(programaId: string) {
  return await pb.collection('programa_semana').getFullList<ProgramaSemanaRecord>({
    filter: `programa_id = "${programaId}"`,
    sort: 'indice',
  })
}

const MAX_TENTATIVAS_UPSERT_SEMANA = 3
const PAUSA_BASE_RETRY_MS = 250

/** Pausa com backoff simples entre tentativas de upsert (evita colisão de unicidade). */
function pausa(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * UPSERT de uma semana da periodização.
 *
 * Existe índice UNIQUE em (programa_id, indice) em programa_semana, então:
 * 1. tenta localizar a semana existente e atualizá-la;
 * 2. só cria quando a busca confirma que NÃO existe (404 do PocketBase);
 * 3. se o CREATE colidir com a unicidade (outra aba/importação criou nesse meio-
 *    tempo, ou a busca falhou por erro transitório), busca de novo e atualiza;
 * 4. erros de rede/servidor na busca NÃO caem mais no CREATE às cegas — eram
 *    eles que produziam o erro "ÍNDICE DA SEMANA: VALUE MUST BE UNIQUE;
 *    VÍNCULO COM PROGRAMA: VALUE MUST BE UNIQUE" na importação da ferramenta.
 */
export async function saveSemanaPeriodo(data: {
  programa_id: string
  indice: number
  rotulo?: string
  metas_ids?: string[]
  foco?: string
  observacoes?: string
  carga_planejada_kg?: number
  horas_treino?: number
  cumprida?: boolean
}) {
  const filtro = `programa_id = "${data.programa_id}" && indice = ${data.indice}`
  let ultimoErro: unknown = null

  for (let tentativa = 0; tentativa < MAX_TENTATIVAS_UPSERT_SEMANA; tentativa++) {
    // 1) Localiza a semana existente — só CREATE quando a busca confirma ausência (404).
    let existente: ProgramaSemanaRecord | null = null
    try {
      existente = await pb
        .collection('programa_semana')
        .getFirstListItem<ProgramaSemanaRecord>(filtro)
    } catch (err) {
      const naoAchou = err instanceof ClientResponseError && err.status === 404
      if (!naoAchou) {
        // Erro de rede/servidor: não sabemos se existe — tentar de novo (e, por
        // último, deixar o CREATE com tratamento de colisão resolver).
        ultimoErro = err
        if (tentativa < MAX_TENTATIVAS_UPSERT_SEMANA - 1) {
          await pausa(PAUSA_BASE_RETRY_MS * (tentativa + 1))
          continue
        }
        throw ultimoErro
      }
    }

    // 2) Achou → atualiza. Não achou (404) → cria.
    if (existente) {
      return await pb.collection('programa_semana').update<ProgramaSemanaRecord>(existente.id, data)
    }

    try {
      return await pb.collection('programa_semana').create<ProgramaSemanaRecord>(data)
    } catch (err) {
      // 3) Colisão de unicidade: outra gravação criou a mesma semana entre a
      //    busca e o create — recarrega e atualiza em vez de estourar o erro.
      const colidiuUnicidade =
        err instanceof ClientResponseError &&
        err.status === 400 &&
        Object.keys(extractFieldErrors(err)).length > 0
      if (colidiuUnicidade && tentativa < MAX_TENTATIVAS_UPSERT_SEMANA - 1) {
        await pausa(PAUSA_BASE_RETRY_MS * (tentativa + 1))
        continue
      }
      throw err
    }
  }

  throw ultimoErro ?? new Error('Não foi possível salvar a semana da periodização.')
}

// Semana pelo índice (usada pela aba de Periodização)
export async function getSemanaPorIndice(programaId: string, indice: number) {
  try {
    return await pb
      .collection('programa_semana')
      .getFirstListItem<ProgramaSemanaRecord>(`programa_id = "${programaId}" && indice = ${indice}`)
  } catch (_) {
    return null
  }
}

// TREINOS (SESSÕES / DIVISÕES A, B, C...) DENTRO DA SEMANA
export async function getTreinosByPrograma(programaId: string) {
  try {
    return await pb.collection('programa_treino').getFullList<ProgramaTreinoRecord>({
      filter: `programa_id = "${programaId}"`,
      sort: 'semana_indice,ordem,created',
    })
  } catch (err) {
    console.warn('Coleção programa_treino ainda não disponível ou vazia:', err)
    return []
  }
}

export async function createTreino(data: Partial<ProgramaTreinoRecord>) {
  return await pb.collection('programa_treino').create<ProgramaTreinoRecord>(data)
}

export async function updateTreino(id: string, data: Partial<ProgramaTreinoRecord>) {
  return await pb.collection('programa_treino').update<ProgramaTreinoRecord>(id, data)
}

export async function deleteTreino(id: string) {
  return await pb.collection('programa_treino').delete(id)
}

// CATÁLOGO DE EXERCÍCIOS
export async function getCatalogoExercicios(categoria?: string) {
  const options: Record<string, any> = {
    sort: 'categoria,subcategoria,nome',
  }
  if (categoria && categoria !== 'todos') {
    options.filter = `categoria = "${categoria}"`
  }
  return await pb.collection('exercicios').getFullList<ExercicioCatalogoRecord>(options)
}

export async function getExercicioCatalogoById(id: string) {
  return await pb.collection('exercicios').getOne<ExercicioCatalogoRecord>(id)
}

export async function createExercicioCatalogo(
  formData: FormData | Partial<ExercicioCatalogoRecord>,
) {
  return await pb.collection('exercicios').create<ExercicioCatalogoRecord>(formData)
}

export async function updateExercicioCatalogo(
  id: string,
  formData: FormData | Partial<ExercicioCatalogoRecord>,
) {
  return await pb.collection('exercicios').update<ExercicioCatalogoRecord>(id, formData)
}

export async function deleteExercicioCatalogo(id: string) {
  return await pb.collection('exercicios').delete(id)
}

export function getFotoExercicioUrl(exercicio: {
  id: string
  foto?: string
  collectionId?: string
}): string | null {
  if (!exercicio.foto) return null
  return pb.files.getURL(exercicio as any, exercicio.foto)
}

// EXERCÍCIOS PRESCRITOS DO PROGRAMA
export async function getExerciciosByPrograma(programaId: string) {
  return await pb.collection('programa_exercicio').getFullList<ProgramaExercicioRecord>({
    filter: `programa_id = "${programaId}"`,
    sort: 'semana_indice,ordem,created',
    expand: 'exercicio_id,treino_id',
  })
}

export async function createExercicio(data: Partial<ProgramaExercicioRecord>) {
  return await pb.collection('programa_exercicio').create<ProgramaExercicioRecord>(data)
}

export async function updateExercicio(id: string, data: Partial<ProgramaExercicioRecord>) {
  return await pb.collection('programa_exercicio').update<ProgramaExercicioRecord>(id, data)
}

export async function deleteExercicio(id: string) {
  return await pb.collection('programa_exercicio').delete(id)
}

// REGISTROS DE CARGA & CURVA
export async function getRegistrosCarga(exercicioId: string) {
  return await pb.collection('programa_registro_carga').getFullList<ProgramaRegistroCargaRecord>({
    filter: `exercicio_id = "${exercicioId}"`,
    sort: 'data',
  })
}

export async function getRegistrosCargaPorPrograma(programaId: string) {
  // Busca exercícios do programa e seus registros de carga
  const exercicios = await getExerciciosByPrograma(programaId)
  if (exercicios.length === 0) return []

  const ids = exercicios.map((e) => `"${e.id}"`).join(',')
  return await pb.collection('programa_registro_carga').getFullList<ProgramaRegistroCargaRecord>({
    filter: `exercicio_id ?= [${ids}]`,
    sort: 'data',
    expand: 'exercicio_id',
  })
}

export async function createRegistroCarga(data: Partial<ProgramaRegistroCargaRecord>) {
  const reg = await pb
    .collection('programa_registro_carga')
    .create<ProgramaRegistroCargaRecord>(data)
  // Atualiza carga_atual_kg no exercício
  if (data.exercicio_id && typeof data.valor_kg === 'number') {
    try {
      await pb.collection('programa_exercicio').update(data.exercicio_id, {
        carga_atual_kg: data.valor_kg,
      })
    } catch {
      /* intentionally ignored */
    }
  }
  return reg
}

export async function deleteRegistroCarga(id: string) {
  return await pb.collection('programa_registro_carga').delete(id)
}

// NOTAS DE ACOMPANHAMENTO (área dedicada de Programas de Exercícios)
export interface ProgramaNotaInput {
  programa_id: string
  semana_indice?: number
  titulo: string
  descricao?: string
  carga_real_kg?: number
  cumprimento?: 'pleno' | 'parcial' | 'nao'
}

export async function getNotasByPrograma(programaId: string) {
  return await pb
    .collection('programa_acompanhamento_notas')
    .getFullList<ProgramaAcompanhamentoNotaRecord>({
      filter: `programa_id = "${programaId}"`,
      sort: '-created',
    })
}

export async function createNotaAcompanhamento(data: ProgramaNotaInput) {
  const user = pb.authStore.record
  return await pb
    .collection('programa_acompanhamento_notas')
    .create<ProgramaAcompanhamentoNotaRecord>({
      ...data,
      autor_id: user?.id,
      autor_nome: user?.name || '',
    })
}

export async function deleteNotaAcompanhamento(id: string) {
  return await pb.collection('programa_acompanhamento_notas').delete(id)
}

// MARCADOR DE MODALIDADE (reabilitacao | personal) da área dedicada
export type ModalidadePrograma = 'reabilitacao' | 'personal'

export async function getProgramasPorModalidade(modalidade: ModalidadePrograma) {
  return await getProgramas(`modalidade = "${modalidade}"`)
}
