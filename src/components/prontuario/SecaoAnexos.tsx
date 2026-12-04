import { useRef, useState } from 'react'
import {
  Paperclip,
  FileText,
  File as FileIcon,
  Download,
  ExternalLink,
  Trash2,
  Loader2,
  BrainCircuit,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  prepararAnexos,
  baixarAnexo,
  abrirAnexo,
  formatarTamanhoAnexo,
  ROTULO_TIPOS_ACEITOS,
  type AnexoProntuario,
} from '@/services/anexos'
import {
  analisarExameComIa,
  getAnaliseSalvaPorAnexo,
  reanalisarExamePorImagens,
} from '@/services/analiseExamesIa'
import { PainelAnaliseExame } from '@/components/prontuario/PainelAnaliseExame'
import type { AnaliseExameIaItem } from '@/services/analiseExamesIa'
import { formatDataPTBR } from '@/lib/constants'

interface SecaoAnexosProps {
  /** Lista atual de anexos do prontuário (salvos + adicionados nesta sessão). */
  anexos: AnexoProntuario[]
  /** Chamado após processar os arquivos escolhidos: novos prontos + erros em PT. */
  onAnexosAdicionados: (novos: AnexoProntuario[], erros: string[]) => void
  /** Chamado quando o usuário remove um anexo da lista. */
  onRemover: (idAnexo: string) => void
  /** Desabilita as ações enquanto o pai persiste (ex.: salvando no servidor). */
  disabled?: boolean
  /** Especialidade da avaliação (define a coleção onde a análise é gravada). */
  especialidade?: string
  /** ID do registro da avaliação já salvo no servidor (persiste a análise). */
  avaliacaoId?: string
  /** Campo bruto `analises_exames_ia` do registro (análises já salvas). */
  analisesExamesIaBruto?: unknown
  /** Insere o texto extraído no conteúdo da avaliação em edição. */
  onIncluirConteudo?: (texto: string) => void
  /** Chamado quando o hook backend confirma uma análise nova, para o pai
   * sincronizar `analises_exames_ia` no formData (evita sobrescrever ao salvar). */
  onAnaliseSalva?: (item: AnaliseExameIaItem) => void
}

function ehImagem(tipo: string): boolean {
  return (tipo || '').toLowerCase().startsWith('image/')
}

/**
 * Seção de anexos do prontuário: botão "Anexar arquivo" (múltiplo), lista com
 * nome/tamanho, abrir (PDF em nova aba), baixar e remover. A validação de
 * tipo/tamanho e as mensagens de erro em português ficam no serviço
 * `src/services/anexos.ts` — um arquivo rejeitado nunca impede os demais.
 */
export function SecaoAnexos({
  anexos,
  onAnexosAdicionados,
  onRemover,
  disabled = false,
  especialidade,
  avaliacaoId,
  analisesExamesIaBruto,
  onIncluirConteudo,
  onAnaliseSalva,
}: SecaoAnexosProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [processando, setProcessando] = useState(false)
  const [anexoEmAnalise, setAnexoEmAnalise] = useState<string | null>(null)
  const [etapaAnalise, setEtapaAnalise] = useState<'extraindo' | 'analisando'>('extraindo')
  const [painelAnexoId, setPainelAnexoId] = useState<string | null>(null)
  const [itemPainel, setItemPainel] = useState<AnaliseExameIaItem | null>(null)
  const [erroAnalise, setErroAnalise] = useState<string | undefined>(undefined)
  const [progressoImagens, setProgressoImagens] = useState<string | undefined>(undefined)
  // A última falha foi por documento SEM texto (laudo escaneado, típico de
  // ultrassom)? "Tentar novamente" então vai DIRETO pelo caminho de imagens,
  // sem repetir a extração de texto que já falhou igual.
  const [falhouSemTexto, setFalhouSemTexto] = useState(false)

  /** Caminho de IMAGENS: rasteriza o PDF localmente com o pdf.js (mesmo
   * scanner da Etapa 6) e reenvia as páginas à IA multimodal, 1 por vez. */
  const analisarPorImagens = async (anexo: AnexoProntuario) => {
    setEtapaAnalise('extraindo')
    const timerImagens = setTimeout(() => setEtapaAnalise('analisando'), 6000)
    const resImg = await reanalisarExamePorImagens({
      especialidade,
      avaliacao_id: avaliacaoId,
      anexo,
      onProgresso: (msg) => {
        setEtapaAnalise('extraindo')
        setProgressoImagens(msg)
      },
    })
    clearTimeout(timerImagens)
    setProgressoImagens(undefined)
    setAnexoEmAnalise(null)
    if (resImg.ok && resImg.analise) {
      setFalhouSemTexto(false)
      setItemPainel(resImg.analise)
      setPainelAnexoId(anexo.id)
      onAnaliseSalva?.(resImg.analise)
      return
    }
    setErroAnalise(resImg.erro)
  }

  const handleAnalisar = async (anexo: AnexoProntuario, forcarImagens = false) => {
    if (!especialidade || !avaliacaoId) {
      // Sem registro no servidor ainda: o rascunho silencioso costuma já ter
      // criado o registro; se não, avisa em PT sem bloquear nada.
      if (onAnexosAdicionados) {
        onAnexosAdicionados(
          [],
          [
            'Salve o prontuário antes de analisar o exame com IA (aguarde o salvamento automático).',
          ],
        )
      }
      return
    }
    setAnexoEmAnalise(anexo.id)
    setErroAnalise(undefined)
    setItemPainel(null)
    setPainelAnexoId(anexo.id)
    setFalhouSemTexto(false)
    // Repetição manual após falha de documento sem texto: vai direto pelo
    // caminho de imagens (lê as páginas, não repete o que falhou igual).
    if (forcarImagens) {
      await analisarPorImagens(anexo)
      return
    }
    setEtapaAnalise('extraindo')
    // A extração demora mais que a análise: após alguns segundos troca a
    // mensagem de progresso ("Analisando...").
    const timerEtapa = setTimeout(() => setEtapaAnalise('analisando'), 6000)
    const res = await analisarExameComIa({
      especialidade,
      avaliacao_id: avaliacaoId,
      anexo_id: anexo.id,
      nome_arquivo: anexo.nome,
      tipo: anexo.tipo,
      arquivo_base64: anexo.arquivo_base64 || '',
    })
    clearTimeout(timerEtapa)
    if (res.ok && res.analise) {
      setAnexoEmAnalise(null)
      setItemPainel(res.analise)
      setPainelAnexoId(anexo.id)
      onAnaliseSalva?.(res.analise)
      return
    }
    // --------------------------------------------------------------
    // Falhou o caminho de TEXTO (típico de laudos escaneados — ultrassom
    // sem camada de texto): refaz LOCALMENTE rasterizando o PDF com o
    // pdf.js e reenviando as páginas como imagens à IA multimodal. Não é
    // uma repetição igual: o novo caminho lê as IMAGENS das páginas.
    // --------------------------------------------------------------
    const motivoFalha = res.motivo || ''
    if (motivoFalha === 'documento_ilegivel' || motivoFalha === 'sem_texto') {
      setFalhouSemTexto(true)
      await analisarPorImagens(anexo)
      return
    }
    setAnexoEmAnalise(null)
    setErroAnalise(res.erro)
  }

  const handleArquivosSelecionados = async (arquivos: FileList | null) => {
    if (!arquivos || arquivos.length === 0) return
    setProcessando(true)
    try {
      const res = await prepararAnexos(Array.from(arquivos), anexos)
      onAnexosAdicionados(res.anexosSalvos, res.erros)
    } catch {
      onAnexosAdicionados([], ['Não foi possível ler os arquivos selecionados. Tente novamente.'])
    } finally {
      setProcessando(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <div
      className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 space-y-4"
      aria-label="Anexos do prontuário"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider text-[#8C6527] flex items-center gap-2">
            <Paperclip className="h-4 w-4" /> Anexos do Prontuário
          </h3>
          <p className="text-xs text-gray-400 mt-0.5">
            PDF, imagens e DOCX — até 10 MB por arquivo. {anexos.length} anexo
            {anexos.length === 1 ? '' : 's'}.
          </p>
        </div>

        <div>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,.jpg,.jpeg,.png,.webp,.gif,.heic,.heif,.docx,application/pdf,image/*"
            className="sr-only"
            id="input-anexos-prontuario"
            onChange={(e) => handleArquivosSelecionados(e.target.files)}
          />
          <Button
            type="button"
            size="sm"
            disabled={disabled || processando}
            onClick={() => inputRef.current?.click()}
            className="rounded-xl h-9 px-4 text-xs font-semibold bg-[#1E2530] hover:bg-black text-white flex items-center gap-1.5"
            aria-label="Anexar arquivo ao prontuário"
          >
            {processando ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Processando...
              </>
            ) : (
              <>
                <Paperclip className="h-3.5 w-3.5" /> Anexar arquivo
              </>
            )}
          </Button>
        </div>
      </div>

      {anexos.length === 0 ? (
        <p className="text-xs text-gray-400 bg-gray-50/70 border border-gray-100 rounded-xl p-4 text-center">
          Nenhum arquivo anexado ainda. Use o botão “Anexar arquivo” para incluir exames, laudos,
          imagens ou documentos ({ROTULO_TIPOS_ACEITOS}).
        </p>
      ) : (
        <ul className="space-y-2">
          {anexos.map((anexo) => (
            <li
              key={anexo.id}
              className="flex items-center gap-3 p-3 rounded-2xl border border-gray-100 bg-gray-50/60"
            >
              {ehImagem(anexo.tipo) ? (
                <img
                  src={anexo.arquivo_base64}
                  alt=""
                  width={40}
                  height={40}
                  className="h-10 w-10 rounded-xl object-cover border border-gray-200 shrink-0"
                />
              ) : (
                <span className="h-10 w-10 rounded-xl bg-white border border-gray-200 flex items-center justify-center shrink-0">
                  <FileText className="h-5 w-5 text-[#8C6527]" />
                </span>
              )}

              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-gray-900 truncate" title={anexo.nome}>
                  {anexo.nome}
                </p>
                <p className="text-[11px] text-gray-400">
                  {formatarTamanhoAnexo(anexo.tamanho)}
                  {anexo.data ? ` · ${formatDataPTBR(anexo.data)}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {(anexo.tipo || '').toLowerCase().includes('pdf') && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={disabled}
                    onClick={() => abrirAnexo(anexo)}
                    className="h-8 px-2 text-[11px] font-semibold text-gray-600 hover:text-gray-900"
                    aria-label={`Abrir ${anexo.nome}`}
                    title="Abrir em nova aba"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline ml-1">Abrir</span>
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={disabled}
                  onClick={() => baixarAnexo(anexo)}
                  className="h-8 px-2 text-[11px] font-semibold text-gray-600 hover:text-gray-900"
                  aria-label={`Baixar ${anexo.nome}`}
                  title="Baixar arquivo"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline ml-1">Baixar</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={disabled || anexoEmAnalise === anexo.id}
                  onClick={() => handleAnalisar(anexo)}
                  className="h-8 px-2 text-[11px] font-semibold text-[#8C6527] hover:text-[#704F1D] hover:bg-[#FDF9F0]"
                  aria-label={`Analisar com IA o exame ${anexo.nome}`}
                  title="Analisar com IA (extração e organização fiel dos dados do exame)"
                >
                  {anexoEmAnalise === anexo.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <BrainCircuit className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden sm:inline ml-1">Analisar com IA</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={disabled}
                  onClick={() => onRemover(anexo.id)}
                  className="h-8 px-2 text-[11px] font-semibold text-red-500 hover:text-red-700 hover:bg-red-50"
                  aria-label={`Remover ${anexo.nome}`}
                  title="Remover anexo"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {(() => {
        if (!painelAnexoId) return null
        const anexoPainel = anexos.find((a) => a.id === painelAnexoId)
        const salvo = getAnaliseSalvaPorAnexo(analisesExamesIaBruto, painelAnexoId)
        const itemFinal: AnaliseExameIaItem | null = itemPainel || salvo
        const etapaPainel = anexoEmAnalise
          ? etapaAnalise
          : erroAnalise && !itemFinal
            ? 'erro'
            : 'pronto'
        if (!itemFinal && etapaPainel !== 'erro') return null
        return (
          <PainelAnaliseExame
            item={
              itemFinal || {
                anexo_id: painelAnexoId,
                nome_arquivo: anexoPainel?.nome || 'Exame',
                extracao: '',
                analise: '',
              }
            }
            etapa={etapaPainel}
            erro={erroAnalise}
            progresso={progressoImagens}
            onTentarNovamente={
              anexoPainel && falhouSemTexto ? () => handleAnalisar(anexoPainel, true) : undefined
            }
            onIncluirNoProntuario={(texto) => onIncluirConteudo?.(texto)}
            onFechar={() => {
              setPainelAnexoId(null)
              setItemPainel(null)
              setErroAnalise(undefined)
              setFalhouSemTexto(false)
            }}
          />
        )
      })()}
    </div>
  )
}
