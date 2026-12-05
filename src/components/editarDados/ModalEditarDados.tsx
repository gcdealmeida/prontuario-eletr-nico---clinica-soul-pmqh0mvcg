import { useEffect, useMemo, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { updatePaciente } from '@/services/pacientes'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { traduzirErroSalvamento } from '@/lib/errosSalvamento'
import { useToast } from '@/hooks/use-toast'
import type { PacienteRecord } from '@/types/database'
import { FormularioPreCadastro } from './FormularioPreCadastro'
import {
  camposAnamneseVazios,
  camposPessoaisVazios,
  enderecoLegadoDoPaciente,
  inicializarEndereco,
  temCadastroInicial,
  type CamposAnamnese,
  type CamposPessoais,
} from './camposEditarDados'

export type ModalEditarDadosProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  paciente: PacienteRecord
  /** Chamado após salvar com o registro atualizado (atualiza a página sem reload). */
  onSaved: (atualizado: PacienteRecord) => void
}

type ConjuntoPessoais = Partial<CamposPessoais>
type ConjuntoAnamnese = Partial<CamposAnamnese>

/** Monta payload só com os campos do pré-cadastro que a janela edita. */
function montarPayload(pessoais: CamposPessoais, anamnese: CamposAnamnese) {
  return {
    ...pessoais,
    ...anamnese,
  }
}

/**
 * Janela única EDITAR DADOS do perfil do paciente: cobre todos os campos que
 * o paciente preenche no pré-cadastro (dados pessoais + endereço + respostas
 * da anamnese inicial), em um só fluxo. Substitui os antigos
 * ModalEditarCadastroInicial e ModalEditarDadosPessoais.
 */
export function ModalEditarDados({ open, onOpenChange, paciente, onSaved }: ModalEditarDadosProps) {
  const { toast } = useToast()
  const [pessoais, setPessoais] = useState<CamposPessoais>(camposPessoaisVazios)
  const [anamnese, setAnamnese] = useState<CamposAnamnese>(camposAnamneseVazios)
  const [salvando, setSalvando] = useState(false)

  const enderecoLegado = useMemo(() => enderecoLegadoDoPaciente(paciente), [paciente])
  const temFicha = useMemo(() => temCadastroInicial(paciente), [paciente])

  // Carrega os campos cada vez que a janela abre (dados sempre atuais).
  useEffect(() => {
    if (!open) return
    const legado = inicializarEndereco(paciente)
    setPessoais({
      nome: paciente.nome || '',
      cpf: paciente.cpf || '',
      data_nascimento: (paciente.data_nascimento || '').substring(0, 10),
      telefone: paciente.telefone || '',
      email: paciente.email || '',
      ...legado,
      observacoes: paciente.observacoes || '',
    })
    setAnamnese({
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
      genero: paciente.genero || '',
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, paciente.id])

  const atualizarPessoais = (campo: keyof CamposPessoais, valor: string) =>
    setPessoais((atual) => ({ ...atual, [campo]: valor }))

  const atualizarAnamnese = (campo: keyof CamposAnamnese, valor: string) =>
    setAnamnese((atual) => ({ ...atual, [campo]: valor }))

  async function handleSalvar(e: React.FormEvent) {
    e.preventDefault()
    if (!pessoais.nome.trim()) {
      toast({
        title: 'Nome obrigatório',
        description: 'Informe o nome completo do paciente.',
        variant: 'destructive',
      })
      return
    }
    setSalvando(true)
    try {
      const payload = { ...montarPayload(pessoais, anamnese) }
      const atualizado = await updatePaciente(paciente.id, payload)
      toast({ title: 'Dados atualizados', description: 'Cadastro salvo com sucesso.' })
      onSaved(atualizado)
      onOpenChange(false)
    } catch (err) {
      toast({
        title: 'Erro ao salvar',
        description: traduzirErroSalvamento(getErrorMessage(err), 'Dados do Paciente'),
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl p-0 overflow-hidden gap-0 flex flex-col max-h-[85dvh]">
        <DialogHeader className="px-6 pt-5 pb-3 border-b border-gray-100 bg-white shrink-0">
          <DialogTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
            Editar Dados
            <span className="text-xs font-semibold text-[#8A7150] bg-[#B9905F]/10 rounded-full px-2.5 py-1">
              {temFicha ? 'cadastro inicial existente' : 'preencher cadastro inicial'}
            </span>
          </DialogTitle>
          <DialogDescription className="text-xs text-gray-500">
            Mesmos campos do formulário de pré-cadastro: dados pessoais, endereço e respostas da
            anamnese inicial.
          </DialogDescription>
        </DialogHeader>

        {/* Corpo com scroll próprio (ScrollArea com max-h dentro de DialogContent
            em display:grid não rola — bug conhecido). */}
        <div className="overflow-y-auto min-h-0 flex-1 px-6 py-4">
          <form id="form-editar-dados" onSubmit={handleSalvar} className="space-y-5">
            <FormularioPreCadastro
              pessoais={pessoais}
              anamnese={anamnese}
              enderecoLegado={enderecoLegado}
              setPessoais={atualizarPessoais}
              setAnamnese={atualizarAnamnese}
            />
          </form>
        </div>

        <DialogFooter className="px-6 py-4 border-t border-gray-100 bg-white shrink-0 gap-2">
          {enderecoLegado && (
            <p className="text-[11px] text-amber-700 flex items-center gap-1.5 mr-auto">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              Endereço antigo será substituído pelos campos estruturados ao salvar.
            </p>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={salvando}
            className="rounded-xl"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form="form-editar-dados"
            disabled={salvando}
            className="bg-[#1E2530] hover:bg-[#2C3848] text-white font-bold rounded-xl"
          >
            {salvando ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Salvando...
              </>
            ) : (
              'Salvar Dados'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
