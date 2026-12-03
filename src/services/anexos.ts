import pb from '@/lib/pocketbase/client'
import { traduzirErroSalvamento } from '@/lib/errosSalvamento'

/**
 * Anexos de arquivos ao prontuário/avaliação.
 *
 * O arquivo (PDF, imagem ou DOCX) é lido como data URL e guardado DENTRO do
 * próprio registro da avaliação, no campo JSON `anexos` (migration 0079),
 * como uma entrada do array:
 *   { id, nome, tipo, tamanho, data, arquivo_base64 }
 *
 * Assim o anexo acompanha o registro do prontuário em uma única chamada de
 * API — o mesmo padrão do campo 'arquivo_base64' dos anexos multimodais que
 * o app já usa. Sem chamada extra ao servidor, sem coleção nova.
 */

export interface AnexoProntuario {
  /** Identificador único do anexo (gerado no cliente com crypto.randomUUID). */
  id: string
  /** Nome original do arquivo. */
  nome: string
  /** MIME type (application/pdf, image/jpeg, image/png, image/webp, …). */
  tipo: string
  /** Tamanho do arquivo ORIGINAL em bytes (o do data URL é ~33% maior). */
  tamanho: number
  /** Data de inclusão, ISO (YYYY-MM-DD). */
  data: string
  /** Data URL completo do arquivo (data:<tipo>;base64,...). */
  arquivo_base64: string
}

/** Limite por ARQUIVO (antes da codificação base64, que adiciona ~33%). */
export const TAMANHO_MAXIMO_ARQUIVO_BYTES = 10 * 1024 * 1024 // 10 MB

/** Limite TOTAL do campo `anexos` no registro da avaliação. */
export const TAMANHO_MAXIMO_TOTAL_BYTES = 24 * 1024 * 1024 // 24 MB

export const ROTULO_TIPOS_ACEITOS = 'PDF, imagens (JPG, PNG, WEBP) e DOCX'

const TIPOS_ACEITOS = new Set<string>([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
])

const EXTENSAO_PARA_TIPO: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}

/** Limite do POCKETBASE por registro (o deploy usa o padrão do PocketBase). */
const LIMITE_REGISTRO_POCKETBASE = 32 * 1024 * 1024 // 32 MB

/**
 * Valida tamanho ANTES de ler/converter o arquivo (feedback imediato, sem
 * esperar o base64). Mensagem em português claro com o limite.
 */
export function validarTamanhoArquivo(file: File): string | null {
  if (file.size > TAMANHO_MAXIMO_ARQUIVO_BYTES) {
    const maxMB = Math.floor(TAMANHO_MAXIMO_ARQUIVO_BYTES / (1024 * 1024))
    return `Arquivo muito grande — máximo de ${maxMB} MB por anexo. Compacte o arquivo ou divida-o antes de anexar.`
  }
  return null
}

/** Formata um tamanho em bytes para exibição (ex.: "1,4 MB"). */
export function formatarTamanhoAnexo(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
}

function ehArquivoAceito(file: File): boolean {
  if (file.type && TIPOS_ACEITOS.has(file.type.toLowerCase())) return true
  const ext = (file.name.split('.').pop() || '').toLowerCase()
  return EXTENSAO_PARA_TIPO[ext] !== undefined
}

/** Converte um File em data URL (Promise, sem FileReader aninhado). */
function lerComoDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('read_error'))
    reader.readAsDataURL(file)
  })
}

function erroAmigavel(err: unknown): string {
  const bruto = err instanceof Error ? err.message : typeof err === 'string' ? err : ''
  return traduzirErroSalvamento(bruto, 'os anexos do prontuário')
}

export interface ResultadoAnexos {
  ok: boolean
  /** Lista salva de fato (com o que passou). */
  anexosSalvos: AnexoProntuario[]
  /** Mensagens de erro em português, uma por arquivo rejeitado/falho. */
  erros: string[]
}

/**
 * Lê os arquivos selecionados como data URLs e devolve o array pronto para
 * salvar no campo `anexos` do registro da avaliação.
 * Valida tipo e tamanho ANTES do envio; nunca lança — devolve erros em PT.
 */
export async function prepararAnexos(
  arquivos: File[],
  anexosExistentes: AnexoProntuario[],
): Promise<ResultadoAnexos> {
  const erros: string[] = []
  const novos: AnexoProntuario[] = []
  let totalBytes = anexosExistentes.reduce((s, a) => s + (Number(a.tamanho) || 0), 0)

  for (const file of arquivos) {
    if (!ehArquivoAceito(file)) {
      erros.push(
        `"${file.name}": tipo de arquivo não aceito. Formatos permitidos: ${ROTULO_TIPOS_ACEITOS}.`,
      )
      continue
    }
    const erroTamanho = validarTamanhoArquivo(file)
    if (erroTamanho) {
      erros.push(`"${file.name}": ${erroTamanho}`)
      continue
    }
    // Cabe no total? (base64 cresce ~33%)
    const totalEstimado = (totalBytes + file.size) * 1.34
    if (totalEstimado > LIMITE_REGISTRO_POCKETBASE) {
      const maxMB = Math.floor(TAMANHO_MAXIMO_TOTAL_BYTES / (1024 * 1024))
      erros.push(
        `"${file.name}": o total de anexos do prontuário passaria de ${maxMB} MB. Remova algum anexo antes de adicionar outro.`,
      )
      continue
    }
    try {
      const dataUrl = await lerComoDataUrl(file)
      if (!dataUrl.startsWith('data:')) {
        erros.push(`"${file.name}": não foi possível ler o arquivo. Tente novamente.`)
        continue
      }
      const anexo: AnexoProntuario = {
        id: gerarIdAnexo(),
        nome: file.name,
        tipo:
          file.type ||
          EXTENSAO_PARA_TIPO[(file.name.split('.').pop() || '').toLowerCase()] ||
          'application/octet-stream',
        tamanho: file.size,
        data: new Date().toISOString(),
        arquivo_base64: dataUrl,
      }
      novos.push(anexo)
      totalBytes += file.size
    } catch {
      erros.push(
        `"${file.name}": falha ao ler o arquivo. Verifique se ele abre no seu computador e tente novamente.`,
      )
    }
  }

  return { ok: erros.length === 0, anexosSalvos: novos, erros }
}

export function gerarIdAnexo(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `anx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}

/**
 * Salva a lista de anexos no registro da avaliação, MERGE com o que já está
 * no banco (não sobrescreve anexos que outros fluxos tenham gravado).
 * NUNCA lança: devolve o estado final dos anexos e o erro (string em PT)
 * para que o fluxo de salvamento do prontuário siga normalmente.
 */
export async function salvarAnexos(
  collectionName: string,
  avaliacaoId: string,
  anexosDesejados: AnexoProntuario[],
): Promise<{ ok: boolean; anexos: AnexoProntuario[]; erro: string | null }> {
  try {
    // Re-lê o registro para pegar o estado atual (evita perder anexos
    // adicionados por outra sessão enquanto este formulário estava aberto).
    const rec = await pb.collection(collectionName).getOne(avaliacaoId)
    const atuais = normalizarAnexos(rec?.anexos)
    const idsDesejados = new Set(anexosDesejados.map((a) => a.id))
    // Mantém os que já estão no banco e ainda não foram removidos aqui.
    const mantidos = atuais.filter((a) => idsDesejados.has(a.id))
    const lista = [
      ...mantidos,
      ...anexosDesejados.filter((a) => !atuais.some((x) => x.id === a.id)),
    ]

    if (JSON.stringify(lista) === JSON.stringify(atuais)) {
      return { ok: true, anexos: atuais, erro: null }
    }
    await pb.collection(collectionName).update(avaliacaoId, { anexos: lista })
    return { ok: true, anexos: lista, erro: null }
  } catch (err) {
    return { ok: false, anexos: anexosDesejados, erro: erroAmigavel(err) }
  }
}

/**
 * Normaliza a leitura do campo `anexos` (JSONField do PocketBase pode vir
 * como string, objeto, array ou null) para um array tipado.
 */
export function normalizarAnexos(bruto: unknown): AnexoProntuario[] {
  if (!bruto) return []
  let arr: unknown = bruto
  if (typeof bruto === 'string') {
    const trimmed = bruto.trim()
    if (!trimmed || trimmed === 'null') return []
    try {
      arr = JSON.parse(trimmed)
    } catch {
      return []
    }
  }
  if (!Array.isArray(arr)) return []
  const saida: AnexoProntuario[] = []
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue
    const o = item as Record<string, unknown>
    const base64 = typeof o.arquivo_base64 === 'string' ? o.arquivo_base64 : ''
    const nome = typeof o.nome === 'string' ? o.nome : ''
    if (!base64 || !nome) continue
    saida.push({
      id: typeof o.id === 'string' ? o.id : gerarIdAnexo(),
      nome,
      tipo: typeof o.tipo === 'string' ? o.tipo : 'application/octet-stream',
      tamanho: Number(o.tamanho) || 0,
      data: typeof o.data === 'string' ? o.data : new Date().toISOString(),
      arquivo_base64: base64,
    })
  }
  return saida
}

/** Baixa o anexo (download direto do data URL, sem abrir em nova aba). */
export function baixarAnexo(anexo: AnexoProntuario) {
  const a = document.createElement('a')
  a.href = anexo.arquivo_base64
  a.download = anexo.nome
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
}

/**
 * Abre o anexo em nova aba (PDF) — via blob URL, para não expor o data URL
 * cru na barra de endereço. revoke no onload para liberar memória.
 */
export function abrirAnexo(anexo: AnexoProntuario) {
  const isPdf = (anexo.tipo || '').toLowerCase().includes('pdf')
  if (!isPdf) {
    // Imagens e DOCX: só download (DOCX precisa de app externo; imagens já
    // têm visualização inline no componente).
    baixarAnexo(anexo)
    return
  }
  const byteString = atob(anexo.arquivo_base64.split(',')[1] || '')
  const ab = new ArrayBuffer(byteString.length)
  const ia = new Uint8Array(ab)
  for (let i = 0; i < byteString.length; i++) ia[i] = byteString.charCodeAt(i)
  const blob = new Blob([ab], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const w = window.open(url, '_blank', 'noopener,noreferrer')
  if (!w) {
    // Popup bloqueado: cai para download.
    baixarAnexo(anexo)
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** Remove um anexo da lista em memória (a gravação acontece no salvar). */
export function removerAnexoDaLista(lista: AnexoProntuario[], idAnexo: string): AnexoProntuario[] {
  return lista.filter((a) => a.id !== idAnexo)
}
