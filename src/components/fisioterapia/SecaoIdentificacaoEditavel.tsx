import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { updatePaciente } from '@/services/pacientes'
import { updateAvaliacao, getCollectionNameByEspecialidade } from '@/services/avaliacoes'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { toast } from '@/hooks/use-toast'
import { User, Pencil, Check, X, Loader2, MapPin, Phone, Mail, CalendarDays } from 'lucide-react'
import { formatCPF, formatTelefone, formatDataPTBR } from '@/lib/constants'

type PacienteLike = {
  id: string
  nome?: string
  cpf?: string
  telefone?: string
  email?: string
  data_nascimento?: string
  endereco?: string
  bairro?: string
  cidade?: string
  estado?: string
  cep?: string
  acompanhante?: string
}

type Anamnese = Record<string, any>

type Props = {
  avaliacao: any
  paciente?: PacienteLike | null
  onDadosAtualizados?: () => void
}

/** Corta "1947-08-11 00:00:00.000Z" → "1947-08-11" para o <input type="date">. */
const normalizarData = (v?: string | null): string => {
  if (!v) return ''
  const s = String(v).trim()
  return s.length >= 10 ? s.substring(0, 10) : s
}

const normalizarTelefone = (v: string): string => v.replace(/\D/g, '')

const camposEndereco = {
  endereco: '',
  bairro: '',
  cidade: '',
  estado: '',
  cep: '',
}

type EnderecoState = typeof camposEndereco

export function SecaoIdentificacaoEditavel({ avaliacao, paciente, onDadosAtualizados }: Props) {
  const { user } = useAuth()
  const podeEditar = user?.role === 'admin' || user?.role === 'adm' || user?.role === 'professional'

  const anamnese: Anamnese = (avaliacao?.anamnese_detalhada as Anamnese) || {}

  const [editando, setEditando] = useState(false)
  const [salvando, setSalvando] = useState(false)

  // Estado do formulário de edição
  const [dataNascimento, setDataNascimento] = useState('')
  const [endereco, setEndereco] = useState<EnderecoState>({ ...camposEndereco })
  const [acompanhante, setAcompanhante] = useState('')
  const [responsavel, setResponsavel] = useState('')

  // Recarrega os campos do estado atual sempre que sai do modo edição
  useEffect(() => {
    if (editando) return
    setDataNascimento(
      normalizarData(paciente?.data_nascimento) || normalizarData(anamnese.data_nascimento) || '',
    )
    setEndereco({
      endereco: paciente?.endereco || '',
      bairro: paciente?.bairro || '',
      cidade: paciente?.cidade || '',
      estado: paciente?.estado || '',
      cep: paciente?.cep || '',
    })
    setAcompanhante(anamnese.acompanhante || '')
    setResponsavel(anamnese.responsavel || '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editando, paciente?.id, avaliacao?.id])

  const enderecoCompleto = useMemo(() => {
    const partes = [
      paciente?.endereco,
      paciente?.bairro,
      [paciente?.cidade, paciente?.estado].filter(Boolean).join(' - '),
      paciente?.cep,
    ].filter(Boolean)
    return partes.length ? partes.join(', ') : ''
  }, [paciente])

  if (!podeEditar) {
    return null
  }

  const iniciarEdicao = () => {
    setEditando(true)
  }

  const cancelar = () => {
    setEditando(false)
  }

  const salvar = async () => {
    setSalvando(true)
    try {
      // 1. Paciente: nascimento, endereço — nunca enviar vazio por cima de valor existente
      if (paciente) {
        const payloadPaciente: Record<string, string> = {}
        const nascAtual = normalizarData(paciente.data_nascimento)
        const nascNovo = normalizarData(dataNascimento)
        if (nascNovo && nascNovo !== nascAtual) {
          payloadPaciente.data_nascimento = nascNovo
        }
        for (const campo of Object.keys(camposEndereco) as (keyof EnderecoState)[]) {
          const valAtual = (paciente as any)[campo] || ''
          const valNovo = endereco[campo].trim()
          if (valNovo !== valAtual) {
            payloadPaciente[campo] = valNovo
          }
        }
        if (Object.keys(payloadPaciente).length > 0) {
          await updatePaciente(paciente.id, payloadPaciente)
        }
      }

      // 2. Avaliação: acompanhante/responsável na anamnese JSON
      const novaAnamnese = { ...anamnese }
      let mudouAnamnese = false
      if ((novaAnamnese.acompanhante || '') !== acompanhante) {
        novaAnamnese.acompanhante = acompanhante
        mudouAnamnese = true
      }
      if ((novaAnamnese.responsavel || '') !== responsavel) {
        novaAnamnese.responsavel = responsavel
        mudouAnamnese = true
      }
      // Refletir a data de nascimento na anamnese também
      const nascAnamnese = normalizarData(anamnese.data_nascimento)
      const nascNovo = normalizarData(dataNascimento)
      if (nascNovo && nascNovo !== nascAnamnese) {
        novaAnamnese.data_nascimento = nascNovo
        mudouAnamnese = true
      }

      if (mudouAnamnese) {
        const col = getCollectionNameByEspecialidade('Fisioterapia')
        await updateAvaliacao(col, avaliacao.id, {
          anamnese_detalhada: novaAnamnese,
        })
      }

      toast({ title: 'Identificação atualizada com sucesso' })
      setEditando(false)
      onDadosAtualizados?.()
    } catch (err) {
      console.error('Erro ao salvar identificação:', err)
      toast({
        title: 'Erro ao salvar',
        description: 'Não foi possível salvar as alterações de identificação.',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  // ===== Modo leitura =====
  if (!editando) {
    return (
      <section aria-label="Identificação do paciente" className="space-y-3">
        <div className="flex items-center gap-2 pb-2 border-b border-[#E9E1D2]">
          <User className="h-4 w-4 text-[#8C6527]" />
          <h3 className="text-sm font-bold uppercase tracking-wider text-[#6A402D]">
            Identificação
          </h3>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={iniciarEdicao}
            className="ml-auto rounded-xl h-8 text-xs font-semibold border-[#E9E1D2] hover:bg-[#FAF5EE] gap-1.5 print:hidden"
          >
            <Pencil className="h-3.5 w-3.5" />
            Editar identificação
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <div className="bg-gray-50 p-3 rounded-xl border border-gray-100">
            <span className="text-gray-500 block">Data de Nascimento</span>
            <span className="text-sm font-bold text-gray-900">
              {formatDataPTBR(dataNascimento) || '—'}
            </span>
          </div>
          <div className="bg-gray-50 p-3 rounded-xl border border-gray-100">
            <span className="text-gray-500 block">CPF</span>
            <span className="text-sm font-bold text-gray-900">
              {paciente?.cpf ? formatCPF(paciente.cpf) : '—'}
            </span>
          </div>
          <div className="bg-gray-50 p-3 rounded-xl border border-gray-100">
            <span className="text-gray-500 block flex items-center gap-1">
              <Phone className="h-3 w-3 text-[#8C6527]" /> Celular / WhatsApp
            </span>
            <span className="text-sm font-bold text-gray-900">
              {paciente?.telefone ? formatTelefone(paciente.telefone) : '—'}
            </span>
          </div>
          <div className="bg-gray-50 p-3 rounded-xl border border-gray-100 sm:col-span-1">
            <span className="text-gray-500 block flex items-center gap-1">
              <Mail className="h-3 w-3 text-[#8C6527]" /> E-mail
            </span>
            <span className="text-sm font-bold text-gray-900 break-all">
              {paciente?.email || '—'}
            </span>
          </div>
          <div className="bg-gray-50 p-3 rounded-xl border border-gray-100 sm:col-span-2">
            <span className="text-gray-500 block flex items-center gap-1">
              <MapPin className="h-3 w-3 text-[#8C6527]" /> Endereço
            </span>
            <span className="text-sm font-bold text-gray-900 break-words">
              {enderecoCompleto || '—'}
            </span>
          </div>
          <div className="bg-gray-50 p-3 rounded-xl border border-gray-100">
            <span className="text-gray-500 block">Acompanhante</span>
            <span className="text-sm font-bold text-gray-900">{anamnese.acompanhante || '—'}</span>
          </div>
          <div className="bg-gray-50 p-3 rounded-xl border border-gray-100">
            <span className="text-gray-500 block">Responsável (pai/mãe)</span>
            <span className="text-sm font-bold text-gray-900">{anamnese.responsavel || '—'}</span>
          </div>
        </div>
      </section>
    )
  }

  // ===== Modo edição =====
  return (
    <section aria-label="Editar identificação do paciente" className="space-y-3">
      <div className="flex items-center gap-2 pb-2 border-b border-[#E9E1D2]">
        <User className="h-4 w-4 text-[#8C6527]" />
        <h3 className="text-sm font-bold uppercase tracking-wider text-[#6A402D]">
          Identificação — Editando
        </h3>
        <div className="ml-auto flex items-center gap-2 print:hidden">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={cancelar}
            disabled={salvando}
            className="rounded-xl h-8 text-xs font-semibold border-gray-200 hover:bg-gray-50 gap-1"
          >
            <X className="h-3.5 w-3.5" />
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={salvar}
            disabled={salvando}
            className="rounded-xl h-8 text-xs font-bold bg-[#8C6527] hover:bg-[#73574A] text-white gap-1"
          >
            {salvando ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
            {salvando ? 'Salvando...' : 'Salvar'}
          </Button>
        </div>
      </div>
      {/*
        Campos de edição (nascimento, endereço, acompanhante, responsável)
      */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
        <div>
          <Label
            htmlFor="id-nascimento"
            className="text-gray-600 font-semibold flex items-center gap-1"
          >
            <CalendarDays className="h-3 w-3 text-[#8C6527]" /> Data de Nascimento
          </Label>
          <Input
            id="id-nascimento"
            type="date"
            value={dataNascimento}
            onChange={(e) => setDataNascimento(e.target.value)}
            className="mt-1 h-9 rounded-xl"
          />
        </div>
        <div>
          <Label
            htmlFor="id-endereco"
            className="text-gray-600 font-semibold flex items-center gap-1"
          >
            <MapPin className="h-3 w-3 text-[#8C6527]" /> Endereço
          </Label>
          <Input
            id="id-endereco"
            value={endereco.endereco}
            onChange={(e) => setEndereco({ ...endereco, endereco: e.target.value })}
            autoComplete="off"
            className="mt-1 h-9 rounded-xl"
          />
        </div>
        <div>
          <Label htmlFor="id-bairro" className="text-gray-600 font-semibold">
            Bairro
          </Label>
          <Input
            id="id-bairro"
            value={endereco.bairro}
            onChange={(e) => setEndereco({ ...endereco, bairro: e.target.value })}
            autoComplete="off"
            className="mt-1 h-9 rounded-xl"
          />
        </div>
        <div>
          <Label htmlFor="id-cidade" className="text-gray-600 font-semibold">
            Cidade
          </Label>
          <Input
            id="id-cidade"
            value={endereco.cidade}
            onChange={(e) => setEndereco({ ...endereco, cidade: e.target.value })}
            autoComplete="off"
            className="mt-1 h-9 rounded-xl"
          />
        </div>
        <div>
          <Label htmlFor="id-estado" className="text-gray-600 font-semibold">
            Estado
          </Label>
          <Input
            id="id-estado"
            value={endereco.estado}
            onChange={(e) => setEndereco({ ...endereco, estado: e.target.value })}
            autoComplete="off"
            maxLength={2}
            className="mt-1 h-9 rounded-xl"
          />
        </div>
        <div>
          <Label htmlFor="id-cep" className="text-gray-600 font-semibold">
            CEP
          </Label>
          <Input
            id="id-cep"
            value={endereco.cep}
            onChange={(e) => setEndereco({ ...endereco, cep: e.target.value })}
            autoComplete="off"
            inputMode="numeric"
            className="mt-1 h-9 rounded-xl"
          />
        </div>
        <div>
          <Label htmlFor="id-acompanhante" className="text-gray-600 font-semibold">
            Acompanhante
          </Label>
          <Input
            id="id-acompanhante"
            value={acompanhante}
            onChange={(e) => setAcompanhante(e.target.value)}
            autoComplete="off"
            className="mt-1 h-9 rounded-xl"
          />
        </div>
        <div>
          <Label htmlFor="id-responsavel" className="text-gray-600 font-semibold">
            Responsável (pai/mãe)
          </Label>
          <Input
            id="id-responsavel"
            value={responsavel}
            onChange={(e) => setResponsavel(e.target.value)}
            autoComplete="off"
            className="mt-1 h-9 rounded-xl"
          />
        </div>
      </div>
      <p className="text-[11px] text-gray-500">
        A data de nascimento atualiza também o cadastro do paciente e recalcula a idade na data da
        avaliação. Campos em branco não apagam valores existentes.
      </p>
    </section>
  )
}
