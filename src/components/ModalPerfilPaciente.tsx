import { useEffect, type ReactNode } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import {
  Pencil,
  ClipboardList,
  Phone,
  Mail,
  MapPin,
  Cake,
  BadgeCheck,
  IdCard,
  FileText,
} from 'lucide-react'
import type { PacienteRecord } from '@/types/database'
import { formatarEnderecoCompleto } from '@/services/pacientes'

type ModalPerfilPacienteProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  paciente: PacienteRecord
  onEditar: () => void
  onEditarCadastroInicial?: () => void
}

const formatarData = (data?: string) => {
  if (!data) return '—'
  const d = new Date(data + 'T00:00:00')
  if (Number.isNaN(d.getTime())) return data
  return d.toLocaleDateString('pt-BR')
}

const formatarTelefone = (tel?: string) => {
  if (!tel) return '—'
  const digitos = tel.replace(/\D/g, '')
  if (digitos.length === 11) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`
  }
  if (digitos.length === 10) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`
  }
  return tel
}

const formatarCpf = (cpf?: string) => {
  if (!cpf) return '—'
  const d = cpf.replace(/\D/g, '')
  if (d.length === 11) {
    return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
  }
  return cpf
}

const Item = ({
  icone,
  rotulo,
  valor,
  mono = false,
}: {
  icone: ReactNode
  rotulo: string
  valor?: string | null
  mono?: boolean
}) => {
  const texto = valor || '—'
  return (
    <div className="p-3 rounded-xl bg-[#F9F5EC] border border-[#E9E1D2]/80 space-y-0.5">
      <span className="text-[11px] font-bold uppercase tracking-wider text-[#8C6527] flex items-center gap-1.5">
        {icone}
        {rotulo}
      </span>
      <p className={`text-sm text-gray-800 font-medium break-words ${mono ? 'font-mono' : ''}`}>
        {texto}
      </p>
    </div>
  )
}

export function ModalPerfilPaciente({
  open,
  onOpenChange,
  paciente,
  onEditar,
  onEditarCadastroInicial,
}: ModalPerfilPacienteProps) {
  // Recoloca o foco no título do diálogo ao abrir (fecha com Esc via Dialog).
  useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => {
      document.getElementById('modal-perfil-paciente-titulo')?.focus()
    }, 50)
    return () => window.clearTimeout(t)
  }, [open])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl bg-[#FDFBF7] border-[#E3C89A] rounded-3xl p-0 overflow-hidden">
        <div className="bg-gradient-to-br from-[#1E2530] to-[#2C3848] text-white px-6 pt-6 pb-5">
          <DialogHeader>
            <DialogTitle
              id="modal-perfil-paciente-titulo"
              tabIndex={-1}
              className="text-xl font-bold text-white outline-none"
            >
              {paciente.nome || 'Perfil do Paciente'}
            </DialogTitle>
            <DialogDescription className="text-sm text-white/70">
              Perfil do paciente — visualização dos dados cadastrados no prontuário.
            </DialogDescription>
          </DialogHeader>
        </div>

        <ScrollArea className="max-h-[60vh]">
          <div className="px-6 py-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Item
                icone={<IdCard className="h-3.5 w-3.5" />}
                rotulo="CPF"
                valor={formatarCpf(paciente.cpf)}
                mono
              />
              <Item
                icone={<Cake className="h-3.5 w-3.5" />}
                rotulo="Data de Nascimento"
                valor={formatarData(paciente.data_nascimento)}
              />
              <Item
                icone={<Phone className="h-3.5 w-3.5" />}
                rotulo="Telefone"
                valor={formatarTelefone(paciente.telefone)}
              />
              <Item
                icone={<Mail className="h-3.5 w-3.5" />}
                rotulo="E-mail"
                valor={paciente.email}
              />
              <Item
                icone={<BadgeCheck className="h-3.5 w-3.5" />}
                rotulo="Status"
                valor={paciente.status || 'Ativo'}
              />
              <Item
                icone={<MapPin className="h-3.5 w-3.5" />}
                rotulo="Endereço"
                valor={formatarEnderecoCompleto(paciente) || paciente.endereco}
              />
            </div>

            {paciente.observacoes && (
              <>
                <Separator className="bg-[#E9E1D2]" />
                <Item
                  icone={<FileText className="h-3.5 w-3.5" />}
                  rotulo="Observações"
                  valor={paciente.observacoes}
                />
              </>
            )}
          </div>
        </ScrollArea>

        <DialogFooter className="px-6 py-4 bg-[#FDFBF7] border-t border-[#E9E1D2]/70">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
          {onEditarCadastroInicial && (
            <Button
              type="button"
              onClick={onEditarCadastroInicial}
              className="bg-[#1E2530] hover:bg-[#2C3848] text-white font-bold"
            >
              <ClipboardList className="h-4 w-4 mr-1.5" />
              EDITAR
            </Button>
          )}
          <Button
            type="button"
            onClick={onEditar}
            className="bg-[#C9A46A] hover:bg-[#B88E52] text-[#33221C] font-bold"
          >
            <Pencil className="h-4 w-4 mr-1.5" />
            Editar Dados
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
