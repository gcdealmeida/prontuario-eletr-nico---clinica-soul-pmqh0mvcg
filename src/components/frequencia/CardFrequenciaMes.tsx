import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart3 } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { getAllPresencas } from '@/services/presencas'
import { getHojeBrasilYMD } from '@/lib/constants'
import { realizadosEntre, ymdInicioMes } from '@/lib/frequenciaAtendimentos'

/** Cartão "Frequência" do Painel: atendimentos realizados no mês — próprios
 *  para o Profissional; totais da clínica para o ADM (que acompanha qualquer
 *  profissional na página /frequencia). */
export function CardFrequenciaMes() {
  const { user, isAdmin } = useAuth()
  const [total, setTotal] = useState<number | null>(null)

  useEffect(() => {
    if (!user?.id) return
    let ativo = true
    const hoje = getHojeBrasilYMD()
    getAllPresencas({
      // ADM (gestor ou master) lê todas as presenças; sem filtro de profissional.
      ...(isAdmin ? {} : { profissionalId: user.id }),
      dataInicio: ymdInicioMes(hoje),
      dataFim: hoje,
    }).then((lista) => {
      if (ativo) setTotal(realizadosEntre(lista, ymdInicioMes(hoje), hoje).length)
    })
    return () => {
      ativo = false
    }
  }, [user?.id, isAdmin])

  return (
    <Link
      to="/frequencia"
      className="block bg-white rounded-2xl p-6 border border-[#E9E1D2] shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B87355]"
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#73574A]">
          Frequência
        </span>
        <div className="h-10 w-10 rounded-xl bg-[#EEF3F8] text-[#3B5B7A] border border-[#B9CBDD]/50 flex items-center justify-center transition-transform group-hover:scale-110">
          <BarChart3 className="h-5 w-5" />
        </div>
      </div>
      <div className="mt-4 flex items-baseline gap-2">
        <span className="text-3xl font-bold font-serif text-[#4A322A]">{total ?? '—'}</span>
        <span className="text-xs text-[#3B5B7A] font-semibold">Atendimentos no mês →</span>
      </div>
      <p className="text-xs text-gray-400 mt-1">
        {isAdmin
          ? 'Atendimentos realizados na clínica neste mês'
          : 'Atendimentos realizados por você neste mês'}
      </p>
    </Link>
  )
}
