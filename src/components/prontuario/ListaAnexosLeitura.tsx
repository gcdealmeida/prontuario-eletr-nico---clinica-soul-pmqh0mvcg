import { useState } from 'react'
import { Paperclip, Loader2, X, BrainCircuit } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  baixarAnexo,
  abrirAnexo,
  formatarTamanhoAnexo,
  normalizarAnexos,
  type AnexoProntuario,
} from '@/services/anexos'
import { getAnaliseSalvaPorAnexo } from '@/services/analiseExamesIa'
import { PainelAnaliseExame } from '@/components/prontuario/PainelAnaliseExame'
import type { AnaliseExameIaItem } from '@/services/analiseExamesIa'

interface ListaAnexosLeituraProps {
  anexosBrutos: unknown
  /** Campo bruto `analises_exames_ia` da avaliação (análises salvas, migration 0080). */
  analisesExamesIaBruto?: unknown
}

/**
 * Lista de anexos do prontuário em modo LEITURA (tela de detalhe): mostra
 * nome, tamanho e data, com abrir (PDF em nova aba) e baixar. Anexos com
 * análise IA salva ganham o badge "Análise IA disponível" e podem reabrir o
 * painel da análise em modo leitura (sem "Incluir no prontuário"). Sem remover
 * — a remoção acontece só na edição (NovaAvaliacao).
 */
export function ListaAnexosLeitura({
  anexosBrutos,
  analisesExamesIaBruto,
}: ListaAnexosLeituraProps) {
  const anexos: AnexoProntuario[] = normalizarAnexos(anexosBrutos)
  const [preview, setPreview] = useState<AnexoProntuario | null>(null)
  const [itemPainel, setItemPainel] = useState<AnaliseExameIaItem | null>(null)

  if (anexos.length === 0) return null

  const abrirAnalise = (anexo: AnexoProntuario) => {
    setItemPainel(getAnaliseSalvaPorAnexo(analisesExamesIaBruto, anexo.id))
  }

  return (
    <section aria-label="Anexos do prontuário" className="space-y-3 pt-2 border-t border-gray-100">
      <h3 className="text-sm font-bold uppercase tracking-wider text-[#8C6527] flex items-center gap-2">
        <Paperclip className="h-4 w-4" /> Anexos do Prontuário ({anexos.length})
      </h3>

      <ul className="space-y-2">
        {anexos.map((anexo) => {
          const ehImagem = (anexo.tipo || '').toLowerCase().startsWith('image/')
          const ehPdf = (anexo.tipo || '').toLowerCase().includes('pdf')
          const analiseSalva = getAnaliseSalvaPorAnexo(analisesExamesIaBruto, anexo.id)
          return (
            <li
              key={anexo.id}
              className="flex items-center gap-3 p-3 rounded-2xl border border-gray-100 bg-gray-50/60"
            >
              {ehImagem ? (
                <button
                  type="button"
                  onClick={() => setPreview(anexo)}
                  className="shrink-0 rounded-xl overflow-hidden border border-gray-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#8C6527]"
                  aria-label={`Ampliar imagem ${anexo.nome}`}
                >
                  <img
                    src={anexo.arquivo_base64}
                    alt=""
                    width={40}
                    height={40}
                    className="h-10 w-10 object-cover"
                  />
                </button>
              ) : (
                <span className="h-10 w-10 rounded-xl bg-white border border-gray-200 flex items-center justify-center shrink-0">
                  <Paperclip className="h-4 w-4 text-[#8C6527]" />
                </span>
              )}

              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-gray-900 truncate" title={anexo.nome}>
                  {anexo.nome}
                </p>
                <p className="text-[11px] text-gray-400">
                  {formatarTamanhoAnexo(anexo.tamanho)}
                  {anexo.data ? ` · ${formatarDataCurta(anexo.data)}` : ''}
                </p>
                {analiseSalva && (
                  <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-[#704F1D] bg-[#FDF9F0] border border-[#DFBF8E]/60 rounded-full px-2 py-0.5">
                    <BrainCircuit className="h-3 w-3" /> Análise IA disponível
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {analiseSalva && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => abrirAnalise(anexo)}
                    className="h-8 px-2 text-[11px] font-semibold text-[#8C6527] hover:text-[#704F1D] hover:bg-[#FDF9F0]"
                    aria-label={`Ver análise com IA do exame ${anexo.nome}`}
                    title="Ver análise com IA"
                  >
                    <BrainCircuit className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline ml-1">Análise IA</span>
                  </Button>
                )}
                {ehPdf && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => abrirAnexo(anexo)}
                    className="h-8 px-2 text-[11px] font-semibold text-gray-600 hover:text-gray-900"
                    aria-label={`Abrir ${anexo.nome}`}
                    title="Abrir em nova aba"
                  >
                    Abrir
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => baixarAnexo(anexo)}
                  className="h-8 px-2 text-[11px] font-semibold text-gray-600 hover:text-gray-900"
                  aria-label={`Baixar ${anexo.nome}`}
                  title="Baixar arquivo"
                >
                  Baixar
                </Button>
              </div>
            </li>
          )
        })}
      </ul>

      {/* Painel da análise IA em modo LEITURA (sem "Incluir no prontuário"). */}
      {itemPainel && (
        <PainelAnaliseExame
          item={itemPainel}
          etapa="pronto"
          modoLeitura
          onIncluirNoProntuario={() => {}}
          onFechar={() => setItemPainel(null)}
        />
      )}

      {/* Preview de imagem em overlay simples (foco, Escape e foco devolvido). */}
      {preview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Imagem anexada: ${preview.nome}`}
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setPreview(null)}
          onKeyDown={(e) => e.key === 'Escape' && setPreview(null)}
          tabIndex={-1}
          ref={(el) => el?.focus()}
        >
          <div className="max-w-3xl w-full bg-white rounded-2xl p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-gray-900 truncate">{preview.nome}</p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setPreview(null)}
                aria-label="Fechar visualização"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <img
              src={preview.arquivo_base64}
              alt={preview.nome}
              className="max-h-[70dvh] w-auto mx-auto rounded-xl"
            />
          </div>
        </div>
      )}
    </section>
  )
}

function formatarDataCurta(iso: string): string {
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    return d.toLocaleDateString('pt-BR')
  } catch {
    return ''
  }
}
