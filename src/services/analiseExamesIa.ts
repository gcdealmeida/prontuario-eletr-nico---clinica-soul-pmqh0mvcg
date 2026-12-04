import pb from '@/lib/pocketbase/client'
import type { Especialidade } from '@/types/database'
import { enfileirarComRetryIa } from '@/lib/filaIa'

/**
 * Análise completa de exames anexados ao prontuário por IA (migration 0080).
 *
 * O hook backend /backend/v1/anexos/analise-exame extrai TODO o conteúdo do
 * exame e gera dois blocos: `extracao` (todas as informações organizadas por
 * seção, sem omitir nada) e `analise` (organização FIEL dos dados extraídos —
 * valores, unidades e referências, sem opinião nem conduta).
 * O resultado é persistido no campo JSON `analises_exames_ia` da avaliação e
 * também devolvido na resposta.
 *
 * Falhas NUNCA lançam para o chamador de UI: devolvem { ok: false, erro } em
 * português — mesma filosofia do resto dos anexos (nada bloqueia o prontuário).
 */

export interface AnaliseExameIaItem {
  anexo_id: string
  nome_arquivo: string
  extracao: string
  analise: string
  criado_em?: string
}

export type ResultadoAnaliseExame =
  | { ok: true; analise: AnaliseExameIaItem; aviso?: string }
  | { ok: false; erro: string }

const COLECOES: Record<string, string> = {
  Fisioterapia: 'avaliacoes_fisioterapia',
  Personal: 'avaliacoes_personal',
  Nutrição: 'avaliacoes_nutricao',
  Médico: 'avaliacoes_medico',
}

export function getColecaoAvaliacao(especialidade: string): string | null {
  return COLECOES[especialidade] || null
}

/** Normaliza o campo bruto `analises_exames_ia` (string JSON ou array). */
export function normalizarAnalisesExames(bruto: unknown): AnaliseExameIaItem[] {
  if (!bruto) return []
  let lista: unknown = bruto
  if (typeof bruto === 'string') {
    try {
      lista = JSON.parse(bruto)
    } catch {
      return []
    }
  }
  if (!Array.isArray(lista)) return []
  return lista.filter(
    (i): i is AnaliseExameIaItem =>
      !!i &&
      typeof i === 'object' &&
      typeof (i as AnaliseExameIaItem).anexo_id === 'string' &&
      typeof (i as AnaliseExameIaItem).extracao === 'string',
  )
}

/** Busca a análise salva de um anexo específico (para reabrir o painel). */
export function getAnaliseSalvaPorAnexo(
  bruto: unknown,
  anexoId: string,
): AnaliseExameIaItem | null {
  return normalizarAnalisesExames(bruto).find((a) => a.anexo_id === anexoId) || null
}

/**
 * Chama o endpoint de análise completa do exame. Header Authorization com o
 * token PURO (sem "Bearer") — padrão do projeto.
 */
export async function analisarExameComIa(params: {
  especialidade: Especialidade | string
  avaliacao_id: string
  anexo_id: string
  nome_arquivo: string
  tipo: string
  arquivo_base64: string
}): Promise<ResultadoAnaliseExame> {
  const executar = async (): Promise<ResultadoAnaliseExame> => {
    const token = pb.authStore.token
    if (!token) {
      return { ok: false, erro: 'Sessão expirada. Faça login novamente para analisar o exame.' }
    }

    const base = import.meta.env.VITE_POCKETBASE_URL || ''
    const res = await fetch(`${base}/backend/v1/anexos/analise-exame`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: token,
      },
      body: JSON.stringify(params),
    })

    let dados: any = null
    try {
      dados = await res.json()
    } catch {
      // Resposta sem JSON: tratada abaixo pelo !res.ok
    }

    if (!res.ok) {
      return {
        ok: false,
        erro:
          (dados?.error as string) ||
          'Não foi possível analisar o exame agora. Verifique sua conexão e use "Tentar novamente".',
      }
    }

    const item: AnaliseExameIaItem = {
      anexo_id: String(dados.anexo_id || params.anexo_id),
      nome_arquivo: String(dados.nome_arquivo || params.nome_arquivo),
      extracao: String(dados.extracao || ''),
      analise: String(dados.analise || ''),
      criado_em: String(dados.criado_em || new Date().toISOString()),
    }
    if (!item.extracao || !item.analise) {
      return {
        ok: false,
        erro: 'A IA retornou uma análise incompleta deste exame. Use "Tentar novamente".',
      }
    }
    return { ok: true, analise: item, aviso: dados.aviso }
  }
  try {
    // Fila serializada + retry 429: uma chamada de IA por vez no app todo.
    return await enfileirarComRetryIa(executar)
  } catch (err) {
    console.warn('[analiseExamesIa] falha na análise do exame:', err)
    return {
      ok: false,
      erro: 'Falha de conexão ao analisar o exame. Verifique sua internet e use "Tentar novamente" — nada foi alterado no prontuário.',
    }
  }
}

/**
 * Transforma a extração + análise em texto estruturado para colar no
 * prontuário (campo de conteúdo da avaliação em edição).
 */
export function formatarAnaliseParaProntuario(item: AnaliseExameIaItem): string {
  const titulo = item.nome_arquivo || 'Exame anexado'
  const linhas: string[] = []
  linhas.push(`--- EXAME ANEXADO: ${titulo} (análise por IA) ---`)
  linhas.push('')
  linhas.push('EXTRAÇÃO COMPLETA DO EXAME')
  linhas.push(item.extracao.trim())
  linhas.push('')
  linhas.push('RESULTADOS ORGANIZADOS (IA — organização fiel dos dados extraídos)')
  linhas.push(item.analise.trim())
  linhas.push('')
  return linhas.join('\n')
}
