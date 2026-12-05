import { useEffect, useState } from 'react'
import { Loader2, ClipboardList, ExternalLink, FileQuestion } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ScrollArea } from '@/components/ui/scroll-area'
import { updatePaciente } from '@/services/pacientes'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { traduzirErroSalvamento } from '@/lib/errosSalvamento'
import { useToast } from '@/hooks/use-toast'
import type { PacienteRecord } from '@/types/database'

type ModalEditarCadastroInicialProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  paciente: PacienteRecord
  onSaved: (atualizado: PacienteRecord) => void
}

const camposVazios = {
  motivo_procura: '',
  queixa_dor_onde: '',
  limitacoes_incomodo: '',
  tratamentos_anteriores: '',
  resultado_esperado: '',
  diagnostico_medico: '',
  atividade_fisica: '',
  frequencia_semanal: '',
  duracao_treino: '',
  controle_alimentar: '',
  quem_indicou: '',
  observacoes_formulario: '',
}

type CamposForm = typeof camposVazios

/** Indica se o paciente já tem alguma resposta do formulário de cadastro inicial. */
export function temCadastroInicial(p: PacienteRecord): boolean {
  return Boolean(
    p.motivo_procura ||
    p.queixa_dor_onde ||
    p.limitacoes_incomodo ||
    p.tratamentos_anteriores ||
    p.resultado_esperado ||
    p.diagnostico_medico ||
    p.atividade_fisica ||
    p.frequencia_semanal ||
    p.duracao_treino ||
    p.controle_alimentar ||
    p.quem_indicou ||
    p.observacoes_formulario ||
    p.ficha_pre_cadastro,
  )
}

export function ModalEditarCadastroInicial({
  open,
  onOpenChange,
  paciente,
  onSaved,
}: ModalEditarCadastroInicialProps) {
  const { toast } = useToast()
  const [campos, setCampos] = useState<CamposForm>(camposVazios)
  const [saving, setSaving] = useState(false)
  const [preenchendo, setPreenchendo] = useState(false)

  const temFormulario = temCadastroInicial(paciente)

  // Recarrega as respostas atuais do paciente sempre que o modal abre.
  useEffect(() => {
    if (!open) return
    setCampos({
      motivo_procura: paciente.motivo_procura || '',
      queixa_dor_onde: paciente.queixa_dor_onde || '',
      limitacoes_incomodo: paciente.limitacoes_incomodo || '',
      tratamentos_anteriores: paciente.tratamentos_anteriores || '',
      resultado_esperado: paciente.resultado_esperado || '',
      diagnostico_medico: paciente.diagnostico_medico || '',
      atividade_fisica: paciente.atividade_fisica || '',
      frequencia_semanal: paciente.frequencia_semanal || '',
      duracao_treino: paciente.duracao_treino || '',
      controle_alimentar: paciente.controle_alimentar || '',
      quem_indicou: paciente.quem_indicou || '',
      observacoes_formulario: paciente.observacoes_formulario || '',
    })
    setPreenchendo(temCadastroInicial(paciente))
  }, [open, paciente])

  const set = (campo: keyof CamposForm) => (valor: string) =>
    setCampos((prev) => ({ ...prev, [campo]: valor }))

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      setSaving(true)
      const atualizado = await updatePaciente(paciente.id, {
        motivo_procura: campos.motivo_procura.trim() || undefined,
        queixa_dor_onde: campos.queixa_dor_onde.trim() || undefined,
        limitacoes_incomodo: campos.limitacoes_incomodo.trim() || undefined,
        tratamentos_anteriores: campos.tratamentos_anteriores.trim() || undefined,
        resultado_esperado: campos.resultado_esperado.trim() || undefined,
        diagnostico_medico: campos.diagnostico_medico.trim() || undefined,
        atividade_fisica: campos.atividade_fisica.trim() || undefined,
        frequencia_semanal: campos.frequencia_semanal.trim() || undefined,
        duracao_treino: campos.duracao_treino.trim() || undefined,
        controle_alimentar: campos.controle_alimentar.trim() || undefined,
        quem_indicou: campos.quem_indicou.trim() || undefined,
        observacoes_formulario: campos.observacoes_formulario.trim() || undefined,
      })
      toast({
        title: 'Cadastro atualizado com sucesso!',
        description: 'As respostas da anamnese inicial foram salvas.',
      })
      onOpenChange(false)
      onSaved(atualizado)
    } catch (err) {
      console.error('Erro salvando formulário de cadastro inicial:', err)
      toast({
        title: 'Não foi possível salvar o cadastro',
        description: traduzirErroSalvamento(
          getErrorMessage(err),
          'o formulário de cadastro inicial',
        ),
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const abrirLinkPreCadastro = () => {
    window.open(`${window.location.origin}/pre-cadastro`, '_blank')
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl bg-[#FDFBF7] border-[#E3C89A] rounded-3xl p-0 overflow-hidden">
        <div className="bg-gradient-to-br from-[#1E2530] to-[#2C3848] text-white px-6 pt-6 pb-5">
          <DialogHeader>
            <DialogTitle
              id="modal-editar-cadastro-inicial-titulo"
              tabIndex={-1}
              className="flex items-center gap-2 text-xl font-bold text-white outline-none"
            >
              <ClipboardList className="h-5 w-5 text-[#C9A46A]" />
              Editar Cadastro Inicial
            </DialogTitle>
            <DialogDescription className="text-sm text-white/70">
              Respostas do formulário de pré-cadastro/anamnese inicial de {paciente.nome} — o mesmo
              formulário preenchido pelo paciente.
            </DialogDescription>
          </DialogHeader>
        </div>

        {!temFormulario && !preenchendo ? (
          <div className="px-6 py-10 space-y-4 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FAF5EE] text-[#8C6527] border border-[#E3C89A]/60">
              <FileQuestion className="h-6 w-6" />
            </span>
            <p className="text-sm font-semibold text-[#33221C]">
              Este paciente ainda não possui formulário de cadastro inicial.
            </p>
            <p className="text-xs text-gray-500 max-w-sm mx-auto leading-relaxed">
              Você pode enviar o link de pré-avaliação para o paciente preencher o formulário dele
              mesmo, ou preencher agora em nome dele.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-1">
              <Button
                type="button"
                onClick={abrirLinkPreCadastro}
                variant="outline"
                className="rounded-xl border-[#E3C89A] text-[#8C6527] hover:bg-[#FAF5EE] text-xs font-semibold"
              >
                <ExternalLink className="h-4 w-4 mr-1.5" /> Abrir link de pré-avaliação
              </Button>
              <Button
                type="button"
                onClick={() => setPreenchendo(true)}
                className="bg-[#C9A46A] hover:bg-[#B88E52] text-[#33221C] font-bold rounded-xl text-xs"
              >
                Preencher agora
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSalvar}>
            <ScrollArea className="max-h-[55vh]">
              <div className="px-6 py-4 space-y-4">
                {!temFormulario && (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
                    Este paciente ainda não possui formulário de cadastro inicial. Preencha as
                    respostas abaixo para criá-lo.
                  </p>
                )}

                <div className="space-y-1.5">
                  <Label
                    htmlFor="cad-inicial-motivo"
                    className="text-xs font-semibold text-gray-700"
                  >
                    Motivo / Queixa Principal
                  </Label>
                  <Textarea
                    id="cad-inicial-motivo"
                    rows={2}
                    value={campos.motivo_procura}
                    onChange={(e) => set('motivo_procura')(e.target.value)}
                    className="rounded-xl border-gray-200 text-xs sm:text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="cad-inicial-dor"
                      className="text-xs font-semibold text-gray-700"
                    >
                      Onde sente dor / o que sente
                    </Label>
                    <Textarea
                      id="cad-inicial-dor"
                      rows={2}
                      value={campos.queixa_dor_onde}
                      onChange={(e) => set('queixa_dor_onde')(e.target.value)}
                      className="rounded-xl border-gray-200 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="cad-inicial-limitacoes"
                      className="text-xs font-semibold text-gray-700"
                    >
                      Limitações / O que incomoda
                    </Label>
                    <Textarea
                      id="cad-inicial-limitacoes"
                      rows={2}
                      value={campos.limitacoes_incomodo}
                      onChange={(e) => set('limitacoes_incomodo')(e.target.value)}
                      className="rounded-xl border-gray-200 text-xs sm:text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="cad-inicial-tratamentos"
                      className="text-xs font-semibold text-gray-700"
                    >
                      Tratamentos já tentados
                    </Label>
                    <Textarea
                      id="cad-inicial-tratamentos"
                      rows={2}
                      value={campos.tratamentos_anteriores}
                      onChange={(e) => set('tratamentos_anteriores')(e.target.value)}
                      className="rounded-xl border-gray-200 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="cad-inicial-resultado"
                      className="text-xs font-semibold text-gray-700"
                    >
                      Resultado que espera
                    </Label>
                    <Textarea
                      id="cad-inicial-resultado"
                      rows={2}
                      value={campos.resultado_esperado}
                      onChange={(e) => set('resultado_esperado')(e.target.value)}
                      className="rounded-xl border-gray-200 text-xs sm:text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="cad-inicial-diagnostico"
                      className="text-xs font-semibold text-gray-700"
                    >
                      Diagnóstico Médico
                    </Label>
                    <Input
                      id="cad-inicial-diagnostico"
                      value={campos.diagnostico_medico}
                      onChange={(e) => set('diagnostico_medico')(e.target.value)}
                      className="h-10 rounded-xl border-gray-200 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="cad-inicial-quem-indicou"
                      className="text-xs font-semibold text-gray-700"
                    >
                      Quem indicou
                    </Label>
                    <Input
                      id="cad-inicial-quem-indicou"
                      value={campos.quem_indicou}
                      onChange={(e) => set('quem_indicou')(e.target.value)}
                      className="h-10 rounded-xl border-gray-200 text-xs sm:text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5 sm:col-span-1">
                    <Label
                      htmlFor="cad-inicial-atividade"
                      className="text-xs font-semibold text-gray-700"
                    >
                      Atividade física praticada
                    </Label>
                    <Input
                      id="cad-inicial-atividade"
                      value={campos.atividade_fisica}
                      onChange={(e) => set('atividade_fisica')(e.target.value)}
                      className="h-10 rounded-xl border-gray-200 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="cad-inicial-frequencia"
                      className="text-xs font-semibold text-gray-700"
                    >
                      Frequência semanal
                    </Label>
                    <Input
                      id="cad-inicial-frequencia"
                      value={campos.frequencia_semanal}
                      onChange={(e) => set('frequencia_semanal')(e.target.value)}
                      className="h-10 rounded-xl border-gray-200 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="cad-inicial-duracao"
                      className="text-xs font-semibold text-gray-700"
                    >
                      Duração do treino
                    </Label>
                    <Input
                      id="cad-inicial-duracao"
                      value={campos.duracao_treino}
                      onChange={(e) => set('duracao_treino')(e.target.value)}
                      className="h-10 rounded-xl border-gray-200 text-xs sm:text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="cad-inicial-controle"
                      className="text-xs font-semibold text-gray-700"
                    >
                      Controle alimentar / dieta
                    </Label>
                    <Textarea
                      id="cad-inicial-controle"
                      rows={2}
                      value={campos.controle_alimentar}
                      onChange={(e) => set('controle_alimentar')(e.target.value)}
                      className="rounded-xl border-gray-200 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="cad-inicial-obs"
                      className="text-xs font-semibold text-gray-700"
                    >
                      Observações do paciente
                    </Label>
                    <Textarea
                      id="cad-inicial-obs"
                      rows={2}
                      value={campos.observacoes_formulario}
                      onChange={(e) => set('observacoes_formulario')(e.target.value)}
                      className="rounded-xl border-gray-200 text-xs sm:text-sm"
                    />
                  </div>
                </div>
              </div>
            </ScrollArea>

            <DialogFooter className="px-6 py-4 bg-[#FDFBF7] border-t border-[#E9E1D2]/70">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={saving}
                className="rounded-xl"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-[#C9A46A] hover:bg-[#B88E52] text-[#33221C] font-bold rounded-xl"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> Salvando...
                  </>
                ) : (
                  'Salvar'
                )}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
