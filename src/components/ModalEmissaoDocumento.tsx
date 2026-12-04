import { useEffect, useMemo, useState } from 'react'
import {
  FileText,
  Loader2,
  Pencil,
  Printer,
  RefreshCw,
  Save,
  Sparkles,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/contexts/AuthContext'
import {
  excluirDocumentoProntuario,
  gerarDocumentoIa,
  listarDocumentosPorPaciente,
  salvarDocumentoProntuario,
  type DocumentoProntuarioRecord,
  type TipoDocumento,
} from '@/services/documentosProntuario'
import { cn } from '@/lib/utils'
import { LogoSOUL } from '@/components/LogoSOUL'
import { formatDataHoraPTBR } from '@/lib/constants'

export interface ModalEmissaoDocumentoProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  pacienteId: string
  pacienteNome: string
  pacienteCpf?: string
  avaliacaoId: string
  especialidade: string
  dadosProntuario: Record<string, unknown>
  profissionalResponsavel?: string
}

/** Meses em português para a linha de data no documento. */
const MESES_PT = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

const TIPOS: {
  valor: TipoDocumento
  titulo: string
  descricao: string
  icone: typeof FileText
}[] = [
  {
    valor: 'atestado',
    titulo: 'Atestado',
    descricao: 'Afastamento ou restrição de atividades',
    icone: FileText,
  },
  {
    valor: 'relatorio_acompanhamento',
    titulo: 'Relatório de acompanhamento médico',
    descricao: 'Quadro clínico, conduta e evolução',
    icone: Stethoscope,
  },
  {
    valor: 'encaminhamento',
    titulo: 'Encaminhamento',
    descricao: 'Encaminhamento a outro profissional',
    icone: Pencil,
  },
  {
    valor: 'relatorio_convenio',
    titulo: 'Relatório para convênio',
    descricao: 'Justificativa técnica para plano de saúde',
    icone: Sparkles,
  },
]

interface CampoExtraDef {
  chave: string
  rotulo: string
  placeholder: string
}

const CAMPOS_EXTRAS: Record<TipoDocumento, CampoExtraDef[]> = {
  atestado: [
    {
      chave: 'Restrição',
      rotulo: 'Restrição / Afastamento',
      placeholder: 'Ex.: Suspensão de atividades físicas, esportivas e de dança',
    },
    {
      chave: 'Período',
      rotulo: 'Período',
      placeholder: 'Ex.: Mínimo de 2 (dois) meses',
    },
  ],
  relatorio_acompanhamento: [
    {
      chave: 'Motivo do relatório',
      rotulo: 'Motivo do relatório',
      placeholder: 'Ex.: Acompanhamento fisioterapêutico semanal',
    },
  ],
  encaminhamento: [
    {
      chave: 'Destinatário',
      rotulo: 'Encaminhar para',
      placeholder: 'Ex.: Dr. João Silva — Ortopedista',
    },
    {
      chave: 'Motivo do encaminhamento',
      rotulo: 'Motivo do encaminhamento',
      placeholder: 'Ex.: Avaliação ortopédica do joelho direito',
    },
  ],
  relatorio_convenio: [
    {
      chave: 'Convênio',
      rotulo: 'Convênio / Plano de saúde',
      placeholder: 'Ex.: Unimed',
    },
    {
      chave: 'Período de tratamento',
      rotulo: 'Período de tratamento',
      placeholder: 'Ex.: 12 sessões, 2x por semana',
    },
  ],
}

function hojePorExtenso(cidade = 'Vinhedo'): string {
  const hoje = new Date()
  const dia = String(hoje.getDate()).padStart(2, '0')
  return `${cidade}, ${dia} de ${MESES_PT[hoje.getMonth()]} de ${hoje.getFullYear()}.`
}

const RODAPE_CLINICA = 'Clínica Soul — Saúde e Bem Estar'

/** Extrai blocos "Rótulo: valor" (uma linha cada) para a vista A4. */
function extrairBlocos(conteudo: string): { rotulo: string; valor: string }[] {
  const blocos: { rotulo: string; valor: string }[] = []
  const re = /^([A-ZÁÉÍÓÚÂÊÔÃÕÇ][\wÁ-úçãâêôõ\s/–-]{1,60}):\s*(.+)$/
  for (const linha of conteudo.split('\n')) {
    const m = linha.trim().match(re)
    if (m) blocos.push({ rotulo: m[1].trim(), valor: m[2].trim() })
  }
  return blocos
}

export default function ModalEmissaoDocumento({
  open,
  onOpenChange,
  pacienteId,
  pacienteNome,
  avaliacaoId,
  especialidade,
  profissionalResponsavel,
}: ModalEmissaoDocumentoProps) {
  const { toast } = useToast()
  const { user } = useAuth()

  const [passo, setPasso] = useState<'tipo' | 'rascunho' | 'visualizacao'>('tipo')
  const [tipoSelecionado, setTipoSelecionado] = useState<TipoDocumento | null>(null)
  const [campos, setCampos] = useState<Record<string, string>>({})
  const [gerando, setGerando] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [conteudo, setConteudo] = useState('')
  const [titulo, setTitulo] = useState('')
  const [assinaturaNome, setAssinaturaNome] = useState(profissionalResponsavel || '')
  const [assinaturaRegistro, setAssinaturaRegistro] = useState('')
  const [cidade, setCidade] = useState('Vinhedo')
  const [documentos, setDocumentos] = useState<DocumentoProntuarioRecord[]>([])
  const [carregandoDocs, setCarregandoDocs] = useState(false)
  const [docReaberto, setDocReaberto] = useState<DocumentoProntuarioRecord | null>(null)

  // Reset ao abrir
  useEffect(() => {
    if (open) {
      setPasso('tipo')
      setTipoSelecionado(null)
      setCampos({})
      setConteudo('')
      setTitulo('')
      setAssinaturaNome(profissionalResponsavel || '')
      setAssinaturaRegistro('')
      setCidade('Vinhedo')
      setDocReaberto(null)
    }
  }, [open, profissionalResponsavel])

  // Lista de documentos já emitidos do paciente
  useEffect(() => {
    if (!open || !pacienteId) return
    setCarregandoDocs(true)
    listarDocumentosPorPaciente(pacienteId)
      .then((docs) => setDocumentos(docs))
      .catch(() => setDocumentos([]))
      .finally(() => setCarregandoDocs(false))
  }, [open, pacienteId])

  const gerarRascunho = async () => {
    if (!tipoSelecionado) return
    setGerando(true)
    try {
      const res = await gerarDocumentoIa({
        especialidade,
        avaliacao_id: avaliacaoId,
        tipo_documento: tipoSelecionado,
        campos_extras: campos,
      })
      setConteudo(res.conteudo)
      setTitulo(res.titulo_sugerido || titulo)
      setPasso('rascunho')
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro inesperado ao gerar o documento.'
      toast({
        title: 'Erro ao gerar documento',
        description: msg,
        variant: 'destructive',
      })
    } finally {
      setGerando(false)
    }
  }

  const salvar = async () => {
    if (!tipoSelecionado) return
    setSalvando(true)
    try {
      const rec = await salvarDocumentoProntuario({
        paciente_id: pacienteId,
        avaliacao_id: avaliacaoId,
        especialidade,
        tipo_documento: tipoSelecionado,
        titulo: titulo || 'Documento clínico',
        conteudo,
        campos_extras: campos,
        autor_id: user?.id || '',
        autor_nome: assinaturaNome || user?.name || 'Profissional SOUL',
        registro_profissional: assinaturaRegistro,
        cidade,
      })
      toast({ title: 'Documento salvo no prontuário' })
      setDocumentos((prev) => [rec, ...prev.filter((d) => d.id !== rec.id)])
      setDocReaberto(rec)
      setPasso('visualizacao')
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro inesperado ao salvar o documento.'
      toast({
        title: 'Erro ao salvar',
        description: msg,
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  const abrirDocumentoSalvo = (doc: DocumentoProntuarioRecord) => {
    setDocReaberto(doc)
    setTipoSelecionado(doc.tipo_documento as TipoDocumento)
    setTitulo(doc.titulo)
    setConteudo(doc.conteudo)
    setAssinaturaNome(doc.autor_nome || '')
    setAssinaturaRegistro(doc.registro_profissional || '')
    setCidade(doc.cidade || 'Vinhedo')
    setPasso('visualizacao')
  }

  const blocos = useMemo(() => extrairBlocos(conteudo), [conteudo])

  const imprimir = () => {
    window.print()
  }

  return (
    <>
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #folha-documento-a4, #folha-documento-a4 * { visibility: visible; }
          #folha-documento-a4 { position: absolute; inset: 0; margin: 0; padding: 20mm; width: 100%; }
        }
      `}</style>

      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-3xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#6A402D]">
              <FileText className="h-5 w-5" />
              Emitir documento — {pacienteNome}
            </DialogTitle>
            <DialogDescription>
              Escolha o tipo de documento; a IA monta um rascunho fiel ao prontuário, aberto à sua
              edição antes de salvar e imprimir.
            </DialogDescription>
          </DialogHeader>

          {/* ---------------- Passo 1: tipo de documento ---------------- */}
          {passo === 'tipo' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {TIPOS.map((t) => (
                  <button
                    key={t.valor}
                    type="button"
                    onClick={() => {
                      setTipoSelecionado(t.valor)
                      setTitulo(
                        t.valor === 'atestado'
                          ? `ATESTADO ${especialidade.toUpperCase()}`
                          : t.titulo.toUpperCase(),
                      )
                    }}
                    className={cn(
                      'flex flex-col items-start gap-1 rounded-xl border p-4 text-left transition-colors',
                      'hover:border-[#C9A46A] hover:bg-[#FBF6EF]',
                      tipoSelecionado === t.valor && 'border-[#C9A46A] bg-[#FBF6EF]',
                    )}
                  >
                    <t.icone className="h-5 w-5 text-[#8C6527]" />
                    <span className="text-sm font-semibold text-[#4A3728]">{t.titulo}</span>
                    <span className="text-xs text-[#73574A]">{t.descricao}</span>
                  </button>
                ))}
              </div>

              {/* Campos extras por tipo */}
              {tipoSelecionado && CAMPOS_EXTRAS[tipoSelecionado].length > 0 && (
                <div className="space-y-3 rounded-xl border border-[#E8DCC8] bg-[#FBF6EF] p-4">
                  <Label className="text-xs font-semibold text-[#4A3728]">
                    Dados específicos (opcionais — usados exatamente como informados)
                  </Label>
                  {CAMPOS_EXTRAS[tipoSelecionado].map((c) => (
                    <div key={c.chave} className="space-y-1">
                      <Label htmlFor={`campo-${c.chave}`} className="text-xs text-[#4A3728]">
                        {c.rotulo}
                      </Label>
                      <Input
                        id={`campo-${c.chave}`}
                        autoComplete="off"
                        value={campos[c.chave] || ''}
                        onChange={(e) =>
                          setCampos((prev) => ({ ...prev, [c.chave]: e.target.value }))
                        }
                        placeholder={c.placeholder}
                        className="text-sm"
                      />
                    </div>
                  ))}
                  <Button
                    size="sm"
                    onClick={gerarRascunho}
                    disabled={gerando}
                    className="bg-gradient-to-r from-[#8C6527] via-[#A87B32] to-[#C9A46A] text-white"
                  >
                    {gerando ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Gerando...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" />
                        Gerar rascunho com IA
                      </>
                    )}
                  </Button>
                </div>
              )}

              {/* Lista de documentos já emitidos */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold text-[#4A3728]">
                  Documentos já emitidos
                </Label>
                {carregandoDocs ? (
                  <div className="flex items-center gap-2 text-xs text-[#73574A]">
                    <Loader2 className="h-3 w-3 animate-spin" /> Carregando...
                  </div>
                ) : documentos.length === 0 ? (
                  <p className="text-xs text-[#73574A]">Nenhum documento emitido ainda.</p>
                ) : (
                  <ul className="divide-y divide-[#E8DCC8] rounded-xl border border-[#E8DCC8]">
                    {documentos.map((doc) => (
                      <li key={doc.id} className="flex items-center justify-between gap-2 p-3">
                        <button
                          type="button"
                          onClick={() => abrirDocumentoSalvo(doc)}
                          className="flex-1 text-left"
                        >
                          <span className="text-sm font-medium text-[#4A3728]">{doc.titulo}</span>
                          <span className="block text-xs text-[#73574A]">
                            {formatDataHoraPTBR(doc.created)}
                          </span>
                        </button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Excluir documento ${doc.titulo}`}
                          onClick={async () => {
                            try {
                              await excluirDocumentoProntuario(doc.id)
                              setDocumentos((prev) => prev.filter((d) => d.id !== doc.id))
                            } catch {
                              toast({ title: 'Erro ao excluir', variant: 'destructive' })
                            }
                          }}
                        >
                          <Trash2 className="h-4 w-4 text-red-500" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* ---------------- Passo 2: rascunho editável ---------------- */}
          {passo === 'rascunho' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="titulo-documento" className="text-xs text-[#4A3728]">
                  Título (caixa alta no documento)
                </Label>
                <Input
                  id="titulo-documento"
                  autoComplete="off"
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  className="uppercase font-semibold tracking-wide"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="conteudo-documento" className="text-xs text-[#4A3728]">
                  Conteúdo (editável)
                </Label>
                <Textarea
                  id="conteudo-documento"
                  rows={14}
                  value={conteudo}
                  onChange={(e) => setConteudo(e.target.value)}
                  className="font-serif text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setPasso('tipo')}
                  className="text-[#4A3728]"
                >
                  <X className="h-4 w-4" /> Voltar
                </Button>
                <Button
                  size="sm"
                  onClick={gerarRascunho}
                  disabled={gerando}
                  className="bg-gradient-to-r from-[#8C6527] via-[#A87B32] to-[#C9A46A] text-white"
                >
                  {gerando ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                  Gerar novamente
                </Button>
                <Button
                  size="sm"
                  onClick={salvar}
                  disabled={salvando || !conteudo.trim()}
                  className="bg-[#6A402D] text-white"
                >
                  {salvando ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Salvar e visualizar
                </Button>
              </div>
            </div>
          )}

          {/* ---------------- Passo 3: visualização A4 ---------------- */}
          {passo === 'visualizacao' && (
            <div className="space-y-4">
              <div
                id="folha-documento-a4"
                className="mx-auto w-full max-w-[21cm] rounded-lg border bg-white p-10 shadow-sm"
                style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
              >
                <div className="mb-8 flex justify-center">
                  <LogoSOUL variant="horizontal" size="lg" />
                </div>
                <h1
                  className="text-center font-bold uppercase tracking-wide"
                  style={{ fontSize: '1.6rem', color: '#1F1B18' }}
                >
                  {titulo}
                </h1>
                <div className="my-5 h-px w-full bg-[#C9A46A]" />
                <div className="space-y-4 text-[#1F1B18]" style={{ fontSize: '1.05rem' }}>
                  {blocos.length > 0 ? (
                    blocos.map((b, i) => (
                      <div key={i}>
                        <span className="font-bold">{b.rotulo}:</span> <span>{b.valor}</span>
                      </div>
                    ))
                  ) : (
                    <div className="whitespace-pre-wrap">{conteudo}</div>
                  )}
                </div>
                <p className="mt-8 italic text-[#4A3728]">
                  Permaneço à disposição para esclarecimentos.
                </p>
                <p className="mt-8">{hojePorExtenso(cidade)}</p>
                <div className="mt-10 text-center">
                  <div className="mx-auto mb-1 w-72 border-t border-[#1F1B18]" />
                  <p className="font-bold">{assinaturaNome}</p>
                  {assinaturaRegistro && <p>{assinaturaRegistro}</p>}
                </div>
                <p className="mt-10 text-center text-sm text-[#73574A]">{RODAPE_CLINICA}</p>
              </div>

              {/* Edição da linha de assinatura (editável — usuários não têm CREFITO fixo) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 print:hidden">
                <div className="space-y-1">
                  <Label htmlFor="assin-nome" className="text-xs text-[#4A3728]">
                    Assinatura — nome
                  </Label>
                  <Input
                    id="assin-nome"
                    autoComplete="name"
                    value={assinaturaNome}
                    onChange={(e) => setAssinaturaNome(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="assin-reg" className="text-xs text-[#4A3728]">
                    Assinatura — registro
                  </Label>
                  <Input
                    id="assin-reg"
                    autoComplete="off"
                    value={assinaturaRegistro}
                    onChange={(e) => setAssinaturaRegistro(e.target.value)}
                    placeholder="Ex.: Fisioterapeuta – CREFITO-3/121651-F"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="assin-cidade" className="text-xs text-[#4A3728]">
                    Cidade da emissão
                  </Label>
                  <Input
                    id="assin-cidade"
                    autoComplete="off"
                    value={cidade}
                    onChange={(e) => setCidade(e.target.value)}
                  />
                </div>
              </div>

              {docReaberto && (
                <p className="text-xs text-[#73574A] print:hidden">
                  Documento salvo em {formatDataHoraPTBR(docReaberto.created)} — edições aqui não
                  alteram o registro salvo; use "Emitir outro documento" para criar um novo.
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setPasso('rascunho')}
                  className="text-[#4A3728]"
                >
                  <Pencil className="h-4 w-4" /> Voltar ao rascunho
                </Button>
                <Button size="sm" onClick={imprimir} className="bg-[#6A402D] text-white">
                  <Printer className="h-4 w-4" /> Imprimir
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setPasso('tipo')
                    setDocReaberto(null)
                  }}
                  className="text-[#4A3728]"
                >
                  <X className="h-4 w-4" /> Emitir outro documento
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
