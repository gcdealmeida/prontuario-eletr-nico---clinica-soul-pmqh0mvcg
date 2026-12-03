/**
 * Traduz erros crus do backend (PocketBase) para mensagens claras em português,
 * sempre deixando explícito que o que foi digitado continua na tela.
 */
export function traduzirErroSalvamento(msgBruta: string, contexto: string): string {
  const msg = (msgBruta || '').toLowerCase()
  if (msg.includes('character') || msg.includes('caracter')) {
    return `Um dos campos excedeu o tamanho permitido pelo servidor. Reduza o texto mais extenso e tente novamente — o que você digitou em ${contexto} continua na tela.`
  }
  if (msg.includes('required') || msg.includes('obrigat')) {
    return `Existem campos obrigatórios não preenchidos. Revise o formulário e complete o que falta antes de salvar — nada do que você digitou em ${contexto} foi perdido.`
  }
  if (msg.includes('validation_not_null') || msg.includes('invalid value')) {
    return `Há valores inválidos em um ou mais campos. Revise o formulário e tente novamente — o que você digitou em ${contexto} continua na tela.`
  }
  if (msg.includes('failed to fetch') || msg.includes('network') || msg.includes('networkerror')) {
    return `Falha de conexão com o servidor. Verifique sua internet e tente salvar novamente — o que você digitou em ${contexto} continua preenchido.`
  }
  if (msg.includes('unauthorized') || msg.includes('401') || msg.includes('permission')) {
    return `Sua sessão expirou ou você não tem permissão para salvar em ${contexto}. Reconecte-se e tente novamente — o que você digitou continua na tela.`
  }
  return `Não foi possível salvar ${contexto} no servidor. O que você digitou continua preenchido no formulário; tente novamente e, se o problema persistir, contate o suporte.`
}
