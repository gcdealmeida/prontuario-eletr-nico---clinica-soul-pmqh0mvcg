import { ClipboardList, Pencil, FileQuestion } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import type { PacienteRecord } from '@/types/database'

type ModalVerAnamneseInicialProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  paciente: PacienteRecord
  /** Chamado para abrir a edição (ModalEditarCadastroInicial). */
  onEditar: () => void
}

/** Mesmo conteúdo do quadro removido da página — respostas do pré-cadastro. */
function respostasDoPaciente(p: PacienteRecord): { rotulo: string; texto: string }[] {
  const lista: { rotulo: string; texto: string }[] = []
  const add = (rotulo: string, texto?: string | null) => {
    if (texto && texto.trim()) lista.push({ rotulo, texto: texto.trim() })
  }

  add('Motivo / Queixa Principal', p.motivo_procura)
  add(
    'Local da Dor / Limitações',
    [p.queixa_dor_onde, p.limitacoes_incomodo].filter(Boolean).join(' — ') || null,
  )
  add(
    'Atividade Física Praticada',
    p.atividade_fisica
      ? `${p.atividade_fisica}${p.frequencia_semanal ? ` (${p.frequencia_semanal})` : ''}${
          p.duracao_treino ? ` - ${p.duracao_treino}` : ''
        }`
      : null,
  )
  add('Controle Alimentar / Dieta', p.controle_alimentar)
  add('Indicado por', p.quem_indicou)
  add('Observações do Paciente', p.observacoes_formulario)
  add('Tratamentos Anteriores', p.tratamentos_anteriores)
  add('Resultado Esperado', p.resultado_esperado)
  add('Diagnóstico Médico Informado', p.diagnostico_medico)
  return lista
}

export function ModalVerAnamneseInicial({
  open,
  onOpenChange,
  paciente,
  onEditar,
}: ModalVerAnamneseInicialProps) {
  const respostas = respostasDoPaciente(paciente)
  const temFormulario = respostas.length > 0 || Boolean(paciente.ficha_pre_cadastro)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl bg-[#FDFBF7] border-[#E3C89A] rounded-3xl p-0 overflow-hidden">
        <div className="bg-gradient-to-br from-[#1E2530] to-[#2C3848] text-white px-6 pt-6 pb-5">
          <DialogHeader>
            <DialogTitle
              id="modal-ver-anamnese-inicial-titulo"
              tabIndex={-1}
              className="flex items-center gap-2 text-xl font-bold text-white outline-none"
            >
              <ClipboardList className="h-5 w-5 text-[#C9A46A]" />
              Respostas da Anamnese Inicial / Formulário de Cadastro
            </DialogTitle>
            <DialogDescription className="text-sm text-white/70">
              Respostas enviadas por {paciente.nome} no formulário de pré-cadastro / anamnese
              inicial.
            </DialogDescription>
          </DialogHeader>
        </div>

        <ScrollArea className="max-h-[55vh]">
          <div className="px-6 py-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2 pb-1">
              {paciente.origem_como_chegou && (
                <Badge
                  variant="outline"
                  className="text-[11px] bg-white border-[#C9A46A]/50 text-[#8C6527]"
                >
                  Origem: {paciente.origem_como_chegou}
                </Badge>
              )}
              {paciente.genero && (
                <Badge
                  variant="outline"
                  className="text-[11px] bg-white border-gray-200 text-gray-700"
                >
                  {paciente.genero}
                </Badge>
              )}
            </div>

            {!temFormulario ? (
              <div className="px-2 py-8 space-y-3 text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FAF5EE] text-[#8C6527] border border-[#E3C89A]/60">
                  <FileQuestion className="h-6 w-6" />
                </span>
                <p className="text-sm font-semibold text-[#33221C]">
                  Este paciente ainda não possui respostas da anamnese inicial.
                </p>
                <p className="text-xs text-gray-500 max-w-sm mx-auto leading-relaxed">
                  Use o botão "Editar Cadastro Inicial" para preencher as respostas em nome dele, ou
                  envie o link de pré-avaliação.
                </p>
              </div>
            ) : (
              respostas.map((r) => (
                <div
                  key={r.rotulo}
                  className="p-3 rounded-xl bg-white/90 border border-[#E9E1D2]/80 space-y-1"
                >
                  <span className="font-bold text-[#8C6527] block text-xs">{r.rotulo}:</span>
                  <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
                    {r.texto}
                  </p>
                </div>
              ))
            )}
          </div>
        </ScrollArea>

        <DialogFooter className="px-6 py-4 bg-[#FDFBF7] border-t border-[#E9E1D2]/70">
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              size="sm"
              onClick={onEditar}
              className="bg-[#C9A46A] hover:bg-[#B88E52] text-[#33221C] font-bold text-xs h-8 px-3 rounded-xl shadow-2xs"
            >
              <Pencil className="h-3.5 w-3.5 mr-1" /> Editar Cadastro Inicial
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl text-xs h-8 px-3"
            >
              Fechar
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
