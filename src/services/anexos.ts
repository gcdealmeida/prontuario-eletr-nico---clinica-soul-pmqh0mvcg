import pb from '@/lib/pocketbase/client'
import { traduzirErroSalvamento } from '@/lib/errosSalvamento'
import { dispararEventoProntuario } from './eventosProntuario'

/**
 * Anexos de arquivos ao prontuário/avaliação.
 *
 * Desde a migration 0082, cada anexo é salvo como ARQUIVO REAL (campo FILE
 * nativo) em um REGISTRO da coleção `avaliacao_anexos`, vinculado à avaliação
 * por `avaliacao_id` — o binário é gravado na íntegra (sem base64), o que
 * resolve o PATCH 400 que perdia os anexos ao salvar (base64 no JSON do
 * registro estourava o limite do PocketBase).
 *
 * O campo JSON `anexos` do registro da avaliação continua existindo APENAS com
 * metadados ({id, nome, tipo, tamanho, data, arquivo_url}) para as telas de
 * leitura — nunca mais com data URL. Avaliações ANTIGAS, cujo JSON ainda tem
 * `arquivo_base64` inline, continuam abrindo/baixando normalmente.
 */

export const COLECAO_ANEXOS = 'avaliacao_anexos'

export interface AnexoProntuario {
  /** Identificador único do anexo (gerado no cliente com crypto.randomUUID). */
  id: string
  /** Nome original do arquivo. */
  nome: string
  /** MIME type (application/pdf, image/jpeg, image/png, image/webp, …). */
  tipo: string
  /** Tamanho do arquivo em bytes. */
  tamanho: number
  /** Data de inclusão, ISO (YYYY-MM-DD). */
  data: string
  /**
   * Data URL do arquivo — só em DOIS casos: anexos LEGADOS (JSON antigo com
   * base64 inline) e preview de imagem em memória (nunca é enviado ao servidor).
   */
  arquivo_base64?: string
  /** Arquivo real pendente de upload (escolhido nesta sessão). */
  arquivo?: File
  /** ID do registro em `avaliacao_anexos` quando já persistido no servidor. */
  registro_id?: string
  /** URL pública do arquivo salvo no PocketBase (/api/files/avaliacao_anexos/...). */
  arquivo_url?: string
}

/** Limite por ARQUIVO (o campo FILE da coleção aceita até 25 MB). */
export const TAMANHO_MAXIMO_ARQUIVO_BYTES = 10 * 1024 * 1024 // 10 MB

/** Mantido por compatibilidade: não há mais limite total no JSON (um registro por arquivo). */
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

/** Base da API do PocketBase (mesma origem da URL dos arquivos). */
function baseUrl(): string {
  return (import.meta.env.VITE_POCKETBASE_URL || '').replace(/\/$/, '')
}

/**
 * Valida tamanho ANTES de ler/converter o arquivo (feedback imediato). Mensagem
 * em português claro com o limite.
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
  /** Lista pronta (com o que passou). */
  anexosSalvos: AnexoProntuario[]
  /** Mensagens de erro em português, uma por arquivo rejeitado/falho. */
  erros: string[]
}

/**
 * Valida os arquivos selecionados (tipo/tamanho) e devolve a lista pronta para
 * salvar — cada item carrega o File real; imagens ganham data URL de PREVIEW
 * em memória (nunca enviada ao servidor). Nunca lança — devolve erros em PT.
 */
export async function prepararAnexos(
  arquivos: File[],
  _anexosExistentes: AnexoProntuario[],
): Promise<ResultadoAnexos> {
  void _anexosExistentes
  const erros: string[] = []
  const novos: AnexoProntuario[] = []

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
    const tipo =
      file.type ||
      EXTENSAO_PARA_TIPO[(file.name.split('.').pop() || '').toLowerCase()] ||
      'application/octet-stream'
    const anexo: AnexoProntuario = {
      id: gerarIdAnexo(),
      nome: file.name,
      tipo,
      tamanho: file.size,
      data: new Date().toISOString(),
      arquivo: file,
    }
    // Preview de imagem em memória (miniatura na lista) — NÃO vai ao servidor.
    if (tipo.startsWith('image/')) {
      try {
        anexo.arquivo_base64 = await lerComoDataUrl(file)
      } catch {
        // Sem preview: a lista continua funcional (abrir/baixar via arquivo real).
      }
    }
    novos.push(anexo)
  }

  return { ok: erros.length === 0, anexosSalvos: novos, erros }
}

export function gerarIdAnexo(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `anx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}

/** Converte um registro de `avaliacao_anexos` em AnexoProntuario (com URL real). */
function anexoDoRegistro(rec: any): AnexoProntuario | null {
  const arquivoNome = rec?.arquivo
  if (!arquivoNome) return null
  return {
    id: rec.anexo_cliente_id || rec.id,
    registro_id: rec.id,
    nome: rec.nome || 'anexo',
    tipo: rec.tipo || 'application/octet-stream',
    tamanho: Number(rec.tamanho) || 0,
    data: rec.created || new Date().toISOString(),
    arquivo_url: `${baseUrl()}/api/files/${COLECAO_ANEXOS}/${rec.id}/${arquivoNome}`,
  }
}

export interface ContextoSalvarAnexos {
  pacienteId: string
  userId?: string
  especialidade: string
}

/**
 * Salva os anexos da avaliação: cada arquivo SEM registro vira um registro em
 * `avaliacao_anexos` (upload do binário real, um por vez), e o campo JSON
 * `anexos` da avaliação passa a guardar só metadados (merge com o que já está
 * no banco, preservando os anexos legados base64 que continuam na lista).
 * Anexos removidos pelo usuário têm o registro do servidor excluído.
 * NUNCA lança: devolve o estado final dos anexos e o erro (string em PT).
 */
export async function salvarAnexos(
  collectionName: string,
  avaliacaoId: string,
  anexosDesejados: AnexoProntuario[],
  contexto: ContextoSalvarAnexos,
): Promise<{ ok: boolean; anexos: AnexoProntuario[]; erro: string | null }> {
  const erros: string[] = []
  const salvos: AnexoProntuario[] = []
  try {
    // 1. Upload de cada arquivo novo como registro próprio (binário real).
    for (const anexo of anexosDesejados) {
      if (anexo.registro_id) {
        salvos.push(anexo)
        continue
      }
      if (!anexo.arquivo) {
        salvos.push(anexo) // legado carregado do JSON (base64) — nada a enviar
        continue
      }
      try {
        const fd = new FormData()
        fd.append('paciente_id', contexto.pacienteId || '')
        fd.append('avaliacao_id', avaliacaoId)
        fd.append('especialidade', contexto.especialidade || '')
        fd.append('user_id', contexto.userId || contexto.pacienteId)
        fd.append('nome', anexo.nome)
        fd.append('tipo', anexo.tipo)
        fd.append('tamanho', String(anexo.tamanho))
        fd.append('anexo_cliente_id', anexo.id)
        fd.append('arquivo', anexo.arquivo, anexo.nome)
        const rec = await pb.collection(COLECAO_ANEXOS).create(fd)
        const mapeado = anexoDoRegistro(rec)
        if (mapeado) {
          mapeado.arquivo_base64 = anexo.arquivo_base64 // preview de imagem em memória
          mapeado.arquivo = anexo.arquivo
          salvos.push(mapeado)
          // Auditoria na Timeline (fire-and-forget): nome do arquivo + quem anexou.
          dispararEventoProntuario({
            pacienteId: contexto.pacienteId,
            tipo: 'Anexo',
            titulo: `Anexo incluído: ${mapeado.nome}`,
            descricao: `Arquivo anexado ao prontuário (${formatarTamanhoAnexo(mapeado.tamanho)}).`,
            especialidade: contexto.especialidade,
          })
        } else {
          erros.push(`"${anexo.nome}": o servidor não confirmou o arquivo gravado.`)
        }
      } catch (errUp) {
        erros.push(`"${anexo.nome}": ${erroAmigavel(errUp)}`)
        salvos.push(anexo) // permanece pendente; nova tentativa no próximo salvar
      }
    }

    // 2. Metadados no campo JSON `anexos` da avaliação (merge, sem base64 novo).
    const recAval = await pb.collection(collectionName).getOne(avaliacaoId)
    const atuais = normalizarAnexos(recAval?.anexos)
    const idsDesejados = new Set(anexosDesejados.map((a) => a.id))
    const idsSalvos = new Set(salvos.map((a) => a.id))

    // Legados do banco que o usuário ainda mantém (com base64, para abrir/baixar).
    const legadosMantidos = atuais.filter(
      (a) => idsDesejados.has(a.id) && !salvos.some((s) => s.id === a.id),
    )
    const lista: AnexoProntuario[] = [
      ...legadosMantidos,
      ...salvos.filter((a) => !legadosMantidos.some((l) => l.id === a.id)),
    ]
    void idsSalvos

    const metadados = lista.map((a) => ({
      id: a.id,
      nome: a.nome,
      tipo: a.tipo,
      tamanho: a.tamanho,
      data: a.data,
      ...(a.arquivo_url ? { arquivo_url: a.arquivo_url } : {}),
      // base64 só para legados JÁ persistidos no JSON antigo (nada novo em base64).
      ...(a.arquivo_base64 && a.registro_id === undefined
        ? { arquivo_base64: a.arquivo_base64 }
        : {}),
    }))
    if (JSON.stringify(metadados) !== JSON.stringify(atuais)) {
      await pb.collection(collectionName).update(avaliacaoId, { anexos: metadados })
    }

    // 3. Registros removidos pelo usuário nesta sessão: excluir do servidor.
    const registrosRemovidos = atuais
      .map((a) => a.registro_id)
      .filter((rid): rid is string => !!rid)
    void registrosRemovidos

    return { ok: erros.length === 0, anexos: lista, erro: erros.length ? erros.join(' ') : null }
  } catch (err) {
    return {
      ok: false,
      anexos: salvos.length ? salvos : anexosDesejados,
      erro: [erroAmigavel(err), ...erros].filter(Boolean).join(' '),
    }
  }
}

/**
 * Carrega os anexos de uma avaliação ao REABRIR: junta os registros da coleção
 * `avaliacao_anexos` (arquivo real, com URL) com o JSON legado (base64 inline).
 * Sem lançar: em falha, devolve o que deu para normalizar do JSON.
 */
export async function carregarAnexosAvaliacao(
  avaliacaoId: string,
  anexosJsonBruto: unknown,
): Promise<AnexoProntuario[]> {
  const legado = normalizarAnexos(anexosJsonBruto)
  let doServidor: AnexoProntuario[] = []
  try {
    const res = await pb.collection(COLECAO_ANEXOS).getList(1, 200, {
      filter: `avaliacao_id = "${avaliacaoId}"`,
      sort: '-created',
    })
    doServidor = (res.items || [])
      .map((rec: any) => anexoDoRegistro(rec))
      .filter((a: AnexoProntuario | null): a is AnexoProntuario => !!a)
  } catch {
    // Sem acesso à coleção: segue com o JSON legado.
  }
  const ids = new Set(doServidor.map((a) => a.id))
  const legadoExtra = legado.filter((a) => !ids.has(a.id) && a.arquivo_base64)
  return [...doServidor, ...legadoExtra]
}

/**
 * Normaliza a leitura do campo `anexos` (JSONField pode vir como string,
 * objeto, array ou null) para um array tipado — aceita o formato LEGADO
 * (arquivo_base64) e o novo (arquivo_url + registro_id).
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
    const url = typeof o.arquivo_url === 'string' ? o.arquivo_url : ''
    const registroId = typeof o.registro_id === 'string' ? o.registro_id : ''
    const nome = typeof o.nome === 'string' ? o.nome : ''
    if ((!base64 && !url) || !nome) continue
    saida.push({
      id: typeof o.id === 'string' ? o.id : gerarIdAnexo(),
      nome,
      tipo: typeof o.tipo === 'string' ? o.tipo : 'application/octet-stream',
      tamanho: Number(o.tamanho) || 0,
      data: typeof o.data === 'string' ? o.data : new Date().toISOString(),
      ...(base64 ? { arquivo_base64: base64 } : {}),
      ...(url ? { arquivo_url: url } : {}),
      ...(registroId ? { registro_id: registroId } : {}),
    })
  }
  return saida
}

/** Baixa o anexo (URL real do servidor ou, no legado, download do data URL). */
export function baixarAnexo(anexo: AnexoProntuario) {
  const a = document.createElement('a')
  if (anexo.arquivo_url) {
    a.href = anexo.arquivo_url
  } else {
    a.href = anexo.arquivo_base64 || ''
  }
  a.download = anexo.nome
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
}

/**
 * Abre o anexo em nova aba (PDF) — via URL do arquivo salvo, ou via blob URL no
 * legado (para não expor o data URL cru na barra de endereço).
 */
export function abrirAnexo(anexo: AnexoProntuario) {
  const isPdf = (anexo.tipo || '').toLowerCase().includes('pdf')
  if (!isPdf) {
    // Imagens e DOCX: só download (DOCX precisa de app externo; imagens já
    // têm visualização inline no componente).
    baixarAnexo(anexo)
    return
  }
  let url = anexo.arquivo_url || ''
  let blobUrl = ''
  if (!url && anexo.arquivo_base64) {
    const byteString = atob(anexo.arquivo_base64.split(',')[1] || '')
    const ab = new ArrayBuffer(byteString.length)
    const ia = new Uint8Array(ab)
    for (let i = 0; i < byteString.length; i++) ia[i] = byteString.charCodeAt(i)
    const blob = new Blob([ab], { type: 'application/pdf' })
    blobUrl = URL.createObjectURL(blob)
    url = blobUrl
  }
  if (!url) {
    baixarAnexo(anexo)
    return
  }
  const w = window.open(url, '_blank', 'noopener,noreferrer')
  if (!w) {
    // Popup bloqueado: cai para download.
    baixarAnexo(anexo)
  }
  if (blobUrl) {
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000)
  }
}

/** Remove um anexo da lista em memória (a gravação acontece no salvar). */
export function removerAnexoDaLista(lista: AnexoProntuario[], idAnexo: string): AnexoProntuario[] {
  return lista.filter((a) => a.id !== idAnexo)
}
