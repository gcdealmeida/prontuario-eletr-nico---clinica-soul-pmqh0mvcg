import pb from '@/lib/pocketbase/client'
import type { Especialidade } from '@/types/database'
import { enfileirarComRetryIa } from '@/lib/filaIa'
import { rasterizarPdfParaDataUrls, comprimirImagemParaDataUrl } from '@/lib/anexoIaPreparo'
import type { AnexoProntuario } from '@/services/anexos'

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

export interface ResultadoAnaliseExame {
  ok: boolean
  analise?: AnaliseExameIaItem
  aviso?: string
  /** Mensagem de erro em português quando ok = false. */
  erro?: string
  /** Motivo da falha (ex.: 'documento_ilegivel') para o cliente escolher o caminho. */
  motivo?: string
}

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
  try {
    // Fila serializada + retry 429: uma chamada de IA por vez no app todo.
    return await enfileirarComRetryIa(() => chamarAnaliseExame(params))
  } catch (err) {
    console.warn('[analiseExamesIa] falha na análise do exame:', err)
    return {
      ok: false,
      erro: 'Falha de conexão ao analisar o exame. Verifique sua internet e use "Tentar novamente" — nada foi alterado no prontuário.',
    }
  }
}

/**
 * Chama o endpoint UMA vez (sem fila) — usado internamente e pelo caminho de
 * repetição por páginas (que já roda dentro da fila, página a página).
 */
async function chamarAnaliseExame(params: {
  especialidade: Especialidade | string
  avaliacao_id: string
  anexo_id: string
  nome_arquivo: string
  tipo: string
  arquivo_base64: string
  arquivo_base64s?: string[]
  mesclar_extracao?: boolean
}): Promise<ResultadoAnaliseExame> {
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
      motivo: (dados?.motivo as string) || undefined,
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

/**
 * Caminho de REPETIÇÃO para laudos SEM texto embutido (PDF escaneado — típico
 * de ultrassons): baixa o arquivo original do anexo salvo, rasteriza as páginas
 * LOCALMENTE com o pdf.js do cliente (mesmo scanner da Etapa 6) e reenvia ao
 * hook 1 página por requisição, com mesclar_extracao — o hook concatena a
 * extração/organização página a página na análise já gravada.
 * Não repete o caminho que falhou (texto direto); aqui a IA LÊ AS IMAGENS.
 */
export async function reanalisarExamePorImagens(params: {
  especialidade: Especialidade | string
  avaliacao_id: string
  anexo: import('@/services/anexos').AnexoProntuario
  onProgresso?: (msg: string) => void
}): Promise<ResultadoAnaliseExame> {
  const { anexo, onProgresso } = params
  const base = { especialidade: params.especialidade, avaliacao_id: params.avaliacao_id }

  // 1. Obter o arquivo original (data URL legado, File pendente ou URL do servidor)
  let file: File | null = anexo.arquivo || null
  if (!file && anexo.arquivo_url) {
    try {
      onProgresso?.('Baixando o arquivo do exame...')
      const token = pb.authStore.token
      const res = await fetch(anexo.arquivo_url, {
        headers: token ? { Authorization: token } : undefined,
      })
      if (!res.ok) throw new Error('download ' + res.status)
      const blob = await res.blob()
      file = new File([blob], anexo.nome || 'exame.pdf', { type: anexo.tipo || blob.type })
    } catch (err) {
      console.warn('[analiseExamesIa] download do anexo falhou:', err)
      return {
        ok: false,
        erro: 'Não foi possível baixar o arquivo do exame para a nova leitura. Verifique sua conexão e use "Tentar novamente".',
      }
    }
  }
  if (!file && anexo.arquivo_base64?.startsWith('data:')) {
    try {
      const resp = await fetch(anexo.arquivo_base64)
      const blob = await resp.blob()
      file = new File([blob], anexo.nome || 'exame.pdf', { type: anexo.tipo || blob.type })
    } catch {
      file = null
    }
  }
  if (!file) {
    return {
      ok: false,
      erro: 'O arquivo original deste anexo não está mais disponível para a leitura por imagem. Reanexe o exame (PDF ou foto nítida) e analise novamente.',
    }
  }

  // 2. Rasterizar localmente com o MESMO scanner da Etapa 6 (4 CDNs, fallbacks)
  let paginas: string[] = []
  if ((file.type || '').includes('pdf') || file.name.toLowerCase().endsWith('.pdf')) {
    try {
      const raster = await rasterizarPdfParaDataUrls(file, onProgresso)
      paginas = raster.paginas
      if (paginas.length === 0) {
        return {
          ok: false,
          erro: 'As páginas deste PDF não couberam no limite de envio mesmo com resolução reduzida. Compacte o PDF ou anexe fotos nítidas das páginas (JPG/PNG).',
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      console.warn('[analiseExamesIa] rasterização falhou:', msg)
      if (msg.startsWith('pdf_corrompido')) {
        return {
          ok: false,
          erro: 'O arquivo não pôde ser aberto para conversão (protegido por senha ou corrompido). Anexe fotos nítidas das páginas (JPG/PNG) e analise novamente.',
        }
      }
      if (msg.startsWith('cdn_indisponivel')) {
        return {
          ok: false,
          erro: 'Não foi possível carregar o leitor de PDFs no navegador (conexão indisponível). Verifique a internet e use "Tentar novamente".',
        }
      }
      return {
        ok: false,
        erro: 'Não foi possível converter as páginas do PDF em imagens. Anexe fotos nítidas das páginas (JPG/PNG) e analise novamente.',
      }
    }
  } else {
    // Imagem (JPG/PNG/WEBP) ou DOCX: envia o próprio arquivo como data URL único
    try {
      onProgresso?.('Preparando o arquivo...')
      paginas = [await comprimirImagemParaDataUrl(file)]
    } catch {
      return {
        ok: false,
        erro: 'Não foi possível preparar o arquivo para a leitura por imagem.',
      }
    }
  }

  // 3. Reenviar 1 página por requisição (fila serializada), mesclando no final.
  //    Página com falha de LEITURA (documento_ilegivel) NÃO interrompe as
  //    demais: só falha de payload/sessão (400/401/404/413) é fatal. No fim,
  //    o texto acumulado das páginas lidas vence; sem nenhuma, devolve a
  //    mensagem da pior falha + orientação de foto nítida.
  const analises: AnaliseExameIaItem[] = []
  let avisoFinal: string | undefined
  const falhas: string[] = []
  const totalPaginas = paginas.length
  for (let i = 0; i < totalPaginas; i++) {
    onProgresso?.(
      `Lendo página ${i + 1} de ${totalPaginas} pela IA${totalPaginas > 1 ? ' — pode levar alguns segundos' : ''}...`,
    )
    const ehUltima = i === totalPaginas - 1
    const res = await enfileirarComRetryIa(() =>
      chamarAnaliseExame({
        ...base,
        anexo_id: anexo.registro_id || anexo.id,
        nome_arquivo: anexo.nome,
        tipo: anexo.tipo,
        arquivo_base64: '',
        arquivo_base64s: [paginas[i]],
        // mescla a cada página; a última devolve o texto ACUMULADO
        mesclar_extracao: i > 0 || !ehUltima ? true : totalPaginas > 1,
      }),
    )
    if (res.ok && res.analise) {
      analises.push(res.analise)
      if (res.aviso) avisoFinal = res.aviso
      continue
    }
    // Falha fatal de transporte/payload: não há o que tentar nas outras páginas
    if (res.motivo && res.motivo !== 'documento_ilegivel') return res
    falhas.push(res.erro || 'página não lida')
  }
  if (analises.length === 0) {
    const detalhe = falhas.length > 0 ? falhas[0] : 'as páginas não puderam ser lidas'
    return {
      ok: false,
      motivo: 'documento_ilegivel',
      erro: `${detalhe} Se o laudo estiver muito apagado, anexe fotos NÍTIDAS e bem iluminadas das páginas (JPG/PNG) e analise novamente — nada foi alterado no prontuário.`,
    }
  }
  if (falhas.length > 0) {
    avisoFinal = `Atenção: ${falhas.length} de ${totalPaginas} página(s) não puderam ser lidas; a análise usa o que foi lido das demais.`
  }
  const final = analises[analises.length - 1]
  return { ok: true, analise: final, aviso: avisoFinal }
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
