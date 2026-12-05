import { Cake } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import type { AniversarioDoDia } from '@/hooks/useAniversarios'

/** Cartão de aniversário na Agenda: clique abre o prontuário do paciente. */
export function CartaoAniversario({ paciente }: { paciente: AniversarioDoDia }) {
  const navigate = useNavigate()
  return (
    <button
      type="button"
      onClick={() => navigate(`/pacientes/${paciente.paciente_id}`)}
      className="w-full text-left p-4 rounded-2xl border border-pink-200 bg-pink-50/80 hover:bg-pink-50 hover:shadow-sm shadow-xs transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-400"
      aria-label={`Aniversário de ${paciente.nome} — abrir prontuário`}
    >
      <div className="flex items-start sm:items-center gap-4">
        <div className="flex flex-col items-center justify-center px-3.5 py-2 rounded-xl border border-pink-200 bg-white text-pink-600 font-bold text-sm min-w-[75px]">
          <Cake className="h-3.5 w-3.5 text-pink-500 mb-1" aria-hidden="true" />
          <span aria-hidden="true">🎉</span>
          <span className="sr-only">Aniversário</span>
        </div>

        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-bold text-base text-pink-950">Aniversário — {paciente.nome}</h4>
            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-white text-pink-700 border border-pink-300 flex items-center gap-1 shadow-2xs">
              <Cake className="h-3 w-3 text-pink-500" aria-hidden="true" />
              Aniversário
            </span>
          </div>
          <p className="text-xs text-pink-900/70">
            Parabéns para o paciente neste dia — repetindo todos os anos.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 self-end md:self-auto">
        <span className="text-[11px] font-medium text-pink-700 bg-white px-3 py-1.5 rounded-xl border border-pink-200 shadow-2xs">
          Aniversário (todo ano)
        </span>
      </div>
    </button>
  )
}

/** Chip compacto de aniversário para a visão Semana. */
export function ChipAniversarioSemana({ paciente }: { paciente: AniversarioDoDia }) {
  return (
    <div
      className="p-2 rounded-xl text-left border shadow-2xs bg-pink-50 text-pink-950 border-pink-200 ring-1 ring-pink-300/40"
      aria-label={`Aniversário de ${paciente.nome}`}
    >
      <div className="font-bold text-[11px] truncate flex items-center gap-1">
        <Cake className="h-2.5 w-2.5 text-pink-600 shrink-0" aria-hidden="true" />
        <span className="truncate">Aniversário — {paciente.nome}</span>
      </div>
      <div className="text-[10px] opacity-80 flex items-center justify-between mt-0.5">
        <span>Dia inteiro</span>
        <span className="font-semibold">ANIVERSÁRIO</span>
      </div>
    </div>
  )
}
