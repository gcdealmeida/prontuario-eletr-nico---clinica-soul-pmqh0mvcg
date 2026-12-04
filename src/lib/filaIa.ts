/**
 * Fila SERIALIZADA de chamadas de IA do cliente.
 *
 * A plataforma limita o número de chamadas de IA em voo: disparar várias
 * análises em paralelo (uma por página/arquivo) devolve 429 e a análise falha
 * instantaneamente. Aqui TODAS as chamadas de IA do app passam por uma fila
 * única (uma por vez) e, dentro da fila, cada chamada tem retry automático em
 * 429 com backoff curto (2 tentativas: ~1,5 s e ~3 s).
 */

type Tarefa = () => Promise<void>

const fila: Tarefa[] = []
let executando = false

function drenar() {
  if (executando) return
  const proxima = fila.shift()
  if (!proxima) return
  executando = true
  void (async () => {
    try {
      await proxima()
    } catch {
      // O erro já foi tratado/devolvido pela própria tarefa (Promise rejeitada
      // é repassada ao chamador abaixo) — nada a fazer aqui.
    } finally {
      executando = false
      drenar()
    }
  })()
}

/** Executa a tarefa na fila: uma chamada de IA por vez, em todo o app. */
export function enfileirarChamadaIa<T>(tarefa: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    fila.push(() => tarefa().then(resolve, reject))
    drenar()
  })
}

const TENTATIVAS_429 = 2
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Reconhece erro de limite de chamadas (429) mesmo depois de traduzido. */
export function ehErro429(err: unknown): boolean {
  const msg = String((err as { message?: string } | null)?.message || err || '')
  return /\b429\b|too many requests|limite de chamadas/i.test(msg)
}

/** Retry automático em 429 com backoff curto (2 tentativas). */
export async function comRetryLimiteIa<T>(tarefa: () => Promise<T>): Promise<T> {
  let ultimo: unknown
  for (let tentativa = 0; tentativa <= TENTATIVAS_429; tentativa++) {
    try {
      return await tarefa()
    } catch (err) {
      ultimo = err
      if (!ehErro429(err) || tentativa === TENTATIVAS_429) break
      await espera(1500 * (tentativa + 1))
    }
  }
  throw ultimo
}

/** Atalho usado pelos serviços: fila + retry 429 numa chamada só. */
export function enfileirarComRetryIa<T>(tarefa: () => Promise<T>): Promise<T> {
  return enfileirarChamadaIa(() => comRetryLimiteIa(tarefa))
}
