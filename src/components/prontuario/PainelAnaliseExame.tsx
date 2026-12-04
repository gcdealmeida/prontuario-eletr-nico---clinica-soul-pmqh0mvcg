import { useEffect, useRef, useState } from 'react'
import { BrainCircuit, Loader2, X, FileText, ListChecks, PlusCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { formatarAnaliseParaProntuario, type AnaliseExameIaItem } from '@/services/analiseExamesIa'

type Etapa = 'extraindo' | 'analisando' | 'pronto' | 'erro'

const MSG_ETAPA: Record<'extraindo' | 'analisando', string> = {
  extraindo: 'Extraindo informações do exame...',
  analisando: 'Organizando os dados extraídos...',
}

interface PainelAnaliseExameProps {
  item: AnaliseExameIaItem
  etapa: Etapa
  erro?: string
  /** Mensagem de progresso do caminho de imagens (rasterização + IA página a página). */
  progresso?: string
  /** Modo leitura (detalhe do prontuário): esconde "Incluir no prontuário". */
  modoLeitura?: boolean
  /** Mostra "Tentar novamente" no estado de erro (refaz a análise por imagens). */
  onTentarNovamente?: () => void
  onIncluirNoProntuario: (texto: string) => void
  onFechar: () => void
}

/**
 * Painel da análise completa do exame (migration 0080): DUAS ABAS em
 * português — "Extração" (todo o conteúdo do exame, nada cortado) e "Análise"
 * (organização fiel dos dados extraídos: valores, unidades e referências,
 * sem opinião nem conduta). Botão "Incluir no prontuário" insere o texto
 * da extração+análise no conteúdo da avaliação em edição.
 */
export function PainelAnaliseExame({
  item,
  etapa,
  erro,
  progresso,
  modoLeitura = false,
  onTentarNovamente,
  onIncluirNoProntuario,
  onFechar,
}: PainelAnaliseExameProps) {
  const [aba, setAba] = useState<'extracao' | 'analise'>('extracao')
  const painelRef = useRef<HTMLDivElement>(null)
  const carregando = etapa === 'extraindo' || etapa === 'analisando'

  // Foco entra no painel ao abrir e volta ao fechar (Escape devolve).
  useEffect(() => {
    painelRef.current?.focus()
  }, [])

  const incluir = () => {
    onIncluirNoProntuario(formatarAnaliseParaProntuario(item))
    onFechar()
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Análise com IA do exame ${item.nome_arquivo}`}
      className="mt-3 rounded-2xl border-2 border-[#DFBF8E]/60 bg-white shadow-sm"
      tabIndex={-1}
      ref={painelRef}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !carregando) onFechar()
      }}
    >
      <div className="flex items-center justify-between gap-2 p-4 pb-2">
        <div className="flex items-center gap-2 min-w-0">
          <BrainCircuit className="h-4 w-4 text-[#8C6527] shrink-0" />
          <p className="text-xs font-bold text-gray-900 truncate" title={item.nome_arquivo}>
            Análise com IA: {item.nome_arquivo}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onFechar}
          disabled={carregando}
          aria-label="Fechar análise do exame"
          className="h-7 w-7 p-0"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {carregando ? (
        <div className="p-6 flex flex-col items-center gap-3" aria-live="polite">
          <Loader2 className="h-6 w-6 animate-spin text-[#8C6527]" />
          {progresso ? (
            <p className="text-sm font-semibold text-gray-700" aria-live="polite">
              {progresso}
            </p>
          ) : (
            <p className="text-sm font-semibold text-gray-700">{MSG_ETAPA[etapa]}</p>
          )}
          <p className="text-[11px] text-gray-400">Isso pode levar alguns segundos.</p>
        </div>
      ) : etapa === 'erro' ? (
        <div className="p-4 pt-0" aria-live="assertive">
          <div className="rounded-xl bg-red-50 border border-red-200 p-3">
            <p className="text-xs font-semibold text-red-800">{erro || 'Falha na análise.'}</p>
            <p className="text-[11px] text-red-600 mt-1">
              O prontuário não foi alterado — você pode tentar novamente ou salvar normalmente.
            </p>
            {onTentarNovamente && (
              <Button
                type="button"
                size="sm"
                onClick={onTentarNovamente}
                className="mt-2 rounded-xl h-8 px-3 text-[11px] font-bold bg-[#8C6527] hover:bg-[#704F1D] text-white shadow-xs flex items-center gap-1.5"
              >
                Tentar novamente
              </Button>
            )}
          </div>
        </div>
      ) : (
        <>
          <Tabs value={aba} onValueChange={(v) => setAba(v as 'extracao' | 'analise')}>
            <TabsList className="mx-4 w-[calc(100%-2rem)] grid grid-cols-2">
              <TabsTrigger value="extracao" className="gap-1.5 text-xs">
                <FileText className="h-3.5 w-3.5" /> Extração
              </TabsTrigger>
              <TabsTrigger value="analise" className="gap-1.5 text-xs">
                <ListChecks className="h-3.5 w-3.5" /> Análise
              </TabsTrigger>
            </TabsList>
            <TabsContent value="extracao" className="px-4 pt-3">
              <div className="max-h-64 overflow-y-auto rounded-xl bg-gray-50 border border-gray-100 p-3">
                <p className="text-xs text-gray-700 whitespace-pre-wrap leading-relaxed">
                  {item.extracao}
                </p>
              </div>
            </TabsContent>
            <TabsContent value="analise" className="px-4 pt-3">
              <div className="max-h-64 overflow-y-auto rounded-xl bg-[#FDF9F0] border border-[#DFBF8E]/50 p-3">
                <p className="text-xs text-gray-800 whitespace-pre-wrap leading-relaxed">
                  {item.analise}
                </p>
              </div>
            </TabsContent>
          </Tabs>

          <div className="flex items-center justify-between gap-2 p-4 pt-3">
            <p className="text-[10px] text-gray-400">
              {modoLeitura
                ? 'Análise salva no prontuário — gerada por IA.'
                : 'Gerada por IA — revise antes de incluir no prontuário.'}
            </p>
            {!modoLeitura && (
              <Button
                type="button"
                size="sm"
                onClick={incluir}
                className="rounded-xl h-9 px-4 text-xs font-bold bg-[#8C6527] hover:bg-[#704F1D] text-white shadow-xs flex items-center gap-1.5"
              >
                <PlusCircle className="h-3.5 w-3.5" /> Incluir no prontuário
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
