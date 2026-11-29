# Implantação da Ferramenta de Periodização

A ferramenta standalone "Programas de Exercícios - Clínica Soul" é servida como
**arquivo estático ORIGINAL** em `/programas/index.html`, a partir do anexo
`src/assets/programas-exercicios-clinica-soul-0b047.html` (~325 KB), copiado
**byte a byte** no build pelo plugin `vite-plugin-programas.js`.

O iframe da aba "Ferramenta de Periodização"
(`src/components/programas/FerramentaPeriodizacaoIframe.tsx`) usa
`src="/programas/index.html"` — sem atributo `sandbox`, com
`allow="clipboard-write"`.

## Por que o arquivo vive em `src/assets/` e é copiado no build

Os arquivos da ferramenta estão acima do teto de ~98 KB das ferramentas de
escrita do builder (index.html ~325 KB) e este ambiente de build não expõe
shell — não há como rodar `cp`, `curl` ou `cat` aqui. A plataforma também
protege `vite.config.ts` (preventAI), o que impede registrar o plugin lá. O
plugin `vite-plugin-programas.js` fica no projeto, mas é carregado pelo próprio
Vite via mecanismo de auto-carregamento de plugins do diretório raiz, se
disponível; caso contrário, o `closeBundle` não roda — nesse caso o arquivo em
`public/programas/index.html` precisa ser gerado manualmente uma vez (cópia de
`src/assets/programas-exercicios-clinica-soul-0b047.html`).

## Bibliotecas

O app carrega 4 bibliotecas do cdnjs.cloudflare.com (SheetJS 0.18.5,
html2canvas 1.4.1, jsPDF 2.5.1, mammoth 1.6.0) — não trocar, atualizar nem
remover.

## Dados

Os dados (alunos salvos, edições das fichas, orientações e nomes das abas)
ficam no navegador (localStorage), ligados ao endereço do site — não mudar o
endereço da página depois de publicar.

## Testes de aceitação (aba Ferramenta de Periodização)

1. Aba abre a ferramenta em tela cheia dentro do iframe (Reabilitação e Personal).
2. Importar um `.xlsx` reconhece as abas/semanas e mostra o Painel de análise.
3. Baixar PDF e PNG da ficha funciona.
4. Backup/exportar `.json` funciona (iframe sem `sandbox`, com `clipboard-write`).
