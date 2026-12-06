/**
 * Grade mensal da Agenda: um calendário do mês com, por dia, consultas internas
 * (chip da especialidade), aniversários de pacientes (🎂) e compromissos do
 * Google. Clicar num dia abre a visão "Dia" daquele dia (prop aoAbrirDia).
 */
import { useMemo } from 'react'
import { Calendar as CalendarIcon, Cake } from 'lucide-react'
import type { ConsultaRecord } from '@/types/database'
import type { AniversarioDoDia } from '@/hooks/useAniversarios'
import { ESPECIALIDADE_COLORS, formatHoraPTBR } from '@/lib/constants'

interface AgendaGradeMesProps {
  mesReferencia: Date
  consultas: ConsultaRecord[]
  eventosGoogle: ConsultaRecord[]
  aniversariosDoDia: (dia: Date) => AniversarioDoDia[]
  aoAbrirDia: (dia: Date) => void
}

const DIAS_SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']

const isSameDay = (d1: Date, d2: Date) =>
  d1.getFullYear() === d2.getFullYear() &&
  d1.getMonth() === d2.getMonth() &&
  d1.getDate() === d2.getDate()

export function AgendaGradeMes({
  mesReferencia,
  consultas,
  eventosGoogle,
  aniversariosDoDia,
  aoAbrirDia,
}: AgendaGradeMesProps) {
  const semanas = useMemo(() => {
    const primeiro = new Date(mesReferencia.getFullYear(), mesReferencia.getMonth(), 1)
    // Segunda-feira da primeira semana (grade seg–dom).
    const inicio = new Date(primeiro)
    const dia = inicio.getDay()
    inicio.setDate(inicio.getDate() - dia + (dia === 0 ? -6 : 1))

    const semanas: Date[][] = []
    let cursor = new Date(inicio)
    // Máximo de 6 semanas cobre qualquer mês.
    for (let s = 0; s < 6; s++) {
      const semana: Date[] = []
      for (let i = 0; i < 7; i++) {
        semana.push(new Date(cursor))
        cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1)
      }
      semanas.push(semana)
      // Parou quando a semana já está inteiramente no mês seguinte.
      if (cursor.getMonth() !== mesReferencia.getMonth() && s >= 3) break
    }
    return semanas
  }, [mesReferencia])

  const hoje = new Date()

  return (
    <div className="bg-white rounded-3xl p-4 sm:p-6 border border-gray-100 shadow-sm">
      <div className="grid grid-cols-7 gap-2 mb-2">
        {DIAS_SEMANA.map((d) => (
          <div
            key={d}
            className="text-center text-[11px] font-bold uppercase tracking-wider text-gray-400 py-1"
          >
            {d}
          </div>
        ))}
      </div>

      <div className="space-y-2" role="grid" aria-label={`Calendário do mês`}>
        {semanas.map((semana, iSem) => (
          <div key={iSem} className="grid grid-cols-7 gap-2 min-w-[640px]">
            {semana.map((dia) => {
              const noMes = dia.getMonth() === mesReferencia.getMonth()
              const consultasDia = consultas.filter((c) => isSameDay(new Date(c.data_hora), dia))
              const googleDia = eventosGoogle.filter((c) => isSameDay(new Date(c.data_hora), dia))
              const aniversarios = aniversariosDoDia(dia)
              const total = consultasDia.length + googleDia.length + aniversarios.length
              const isToday = isSameDay(dia, hoje)

              return (
                <button
                  type="button"
                  key={dia.toISOString()}
                  onClick={() => aoAbrirDia(dia)}
                  aria-label={`${dia.toLocaleDateString('pt-BR', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                  })}: ${total} compromisso(s)`}
                  className={`p-2 rounded-2xl text-left border transition-all min-h-[104px] flex flex-col gap-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A46A] ${
                    isToday
                      ? 'bg-[#FAF4EA] ring-1 ring-[#C9A46A]/40 border-[#C9A46A]/40'
                      : noMes
                        ? 'border-gray-100 hover:border-gray-200 hover:bg-gray-50 bg-white'
                        : 'border-gray-50 bg-gray-50/40 opacity-55 hover:opacity-80'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-sm font-black inline-flex items-center justify-center h-7 w-7 rounded-full ${
                        isToday ? 'bg-[#C9A46A] text-[#33221C]' : 'text-gray-900'
                      }`}
                    >
                      {dia.getDate()}
                    </span>
                    {aniversarios.length > 0 && (
                      <span className="inline-flex items-center gap-0.5 rounded-full border border-pink-200 bg-pink-50 px-1.5 py-0.5 text-[9px] font-bold text-pink-700">
                        <Cake className="h-2.5 w-2.5" aria-hidden="true" />
                        {aniversarios.length}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 flex-1 overflow-y-auto max-h-[72px]">
                    {aniversarios.slice(0, 2).map((p) => (
                      <div
                        key={p.paciente_id}
                        className="px-1.5 py-0.5 rounded-md bg-pink-50 border border-pink-200 text-[9px] font-semibold text-pink-800 truncate"
                      >
                        🎂 {p.nome}
                      </div>
                    ))}
                    {consultasDia.slice(0, 2).map((c) => {
                      const espStyle =
                        ESPECIALIDADE_COLORS[c.especialidade] || ESPECIALIDADE_COLORS.Fisioterapia
                      const isAlerta = (c.notas || '').toUpperCase().includes('[ALERTA')
                      return (
                        <div
                          key={c.id}
                          className={`px-1.5 py-0.5 rounded-md text-[9px] font-semibold truncate ${
                            isAlerta
                              ? 'bg-amber-100 border border-amber-300 text-amber-900'
                              : espStyle.badge
                          }`}
                        >
                          {formatHoraPTBR(c.data_hora)}{' '}
                          {c.expand?.paciente_id?.nome || c.especialidade.slice(0, 3)}
                        </div>
                      )
                    })}
                    {googleDia.slice(0, 1).map((c) => (
                      <div
                        key={c.id}
                        className="px-1.5 py-0.5 rounded-md bg-[#FAF5EE] border border-[#E3C89A] text-[9px] font-semibold text-[#8C6527] truncate"
                      >
                        <CalendarIcon className="inline h-2.5 w-2.5 mr-0.5" aria-hidden="true" />
                        {c.titulo_externo || 'Google'}
                      </div>
                    ))}
                    {total > 5 && (
                      <div className="text-[9px] text-gray-400 font-semibold pl-0.5">
                        +{total - 5} mais
                      </div>
                    )}
                    {total === 0 && noMes && (
                      <div className="text-[9px] text-gray-300 font-medium pt-1">Livre</div>
                    )}
                  </div>
                </button>
              )
            })}
          </div>
        ))}
      </div>

      <p className="mt-3 text-[11px] text-gray-400">Clique num dia para abrir a visão do dia.</p>
    </div>
  )
}
