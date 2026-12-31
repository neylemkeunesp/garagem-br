# Garagem BR: Duelo de Clássicos

> 🎮 **Jogar online (GitHub Pages):** [https://neylemkeunesp.github.io/garagem-br/](https://neylemkeunesp.github.io/garagem-br/)


Jogo de cartas web para a família (2–4 jogadores, ideal para 4) sobre carros vendidos no Brasil entre 1970 e 1990. Inspirado no clima do **Super Trunfo** (Grow, 1977), mas com nome, identidade e regras próprias — sem vínculo com a marca ou com as montadoras.

Por padrão, **o Jogador 1 é humano (você)** e os demais jogadores são **IAs 🤖** que jogam sozinhas. Toda partida nova começa pelo primeiro jogador humano da mesa. Na montagem da mesa dá para alternar qualquer assento (2, 3, 4) entre 🤖 IA e 👤 Humano para partidas mistas; quando há mais de um humano, usa o modo **passa-e-joga** com cortina de privacidade entre turnos. Partida rápida (~15–25 minutos), sem backend, sem contas e sem anúncios.

## Como jogar

1. Cada jogador recebe **8 cartas** (baralho de 32: 8 grupos × A–D) e vê apenas a **carta do topo** do seu monte.
2. No turno, o jogador escolhe um dos 5 atributos da sua carta e compara com os demais jogadores ainda na partida:
   - ⚡ **Potência** (cv) — ▲ maior vence
   - 🏁 **Vel. máxima** (km/h) — ▲ maior vence
   - ⏱️ **0 a 100 km/h** (s) — ▼ menor vence
   - ⛽ **Consumo** (L/100 km, rodoviário) — ▼ menor vence (menos litros para rodar 100 km)
   - ⚖️ **Peso** (kg) — ▼ menor vence
3. Quem vence leva todas as cartas da rodada para o fundo do seu monte e **escolhe o próximo atributo**.
4. **TRUNFO** (`1D Dodge Charger R/T`): vence automaticamente qualquer carta B, C ou D. Perde apenas para cartas com letra **A** (todas as cartas `xA`). Se houver cartas A na mesa junto com o TRUNFO, o TRUNFO fica bloqueado e a disputa acontece entre as cartas A.
5. **Empate**: as cartas da rodada vão para um **monte de disputa** e somente os jogadores empatados disputam outro atributo. O desempate começa por quem já estava na vez (se estiver entre os empatados) ou pelo próximo empatado no sentido horário. Se um empatado ficar sem cartas, **reutiliza a última carta que jogou**, sem duplicar cartas no monte. O vencedor do desempate leva o monte inteiro.
6. Vence quem ficar com **todas as 32 cartas**.

Dentro de cada grupo, a letra **A** indica a carta relativamente mais forte, seguindo **B, C** e **D** — como no Super Trunfo clássico.

### Modo Nitro (opcional)

Ativado na montagem da mesa. Cada jogador pode usar **uma vez por partida** para inverter a direção (▲ ↔ ▼) do atributo escolhido naquela rodada. Cria viradas de jogo e reduz a vantagem de quem tem sempre o maior valor absoluto.

## Rodar localmente

```bash
cd /home/lemke/garagem-br
npm install
npm run dev        # servidor de desenvolvimento (Vite)
npm run build      # gera a versão estática em dist/
npm run preview    # prévia da build
npm test           # testes do motor de regras e dos dados (node:test)
npm run analyze    # análise estática 32×32 + simulação por estratégia
npm run simulate   # Monte Carlo de partidas com atributo aleatório
```

O projeto é estático (`base: './'` em `vite.config.js`): o conteúdo de `dist/` pode ser hospedado em qualquer servidor de arquivos ou GitHub Pages. O progresso da partida fica salvo em `localStorage` e pode ser retomado pela tela inicial.

## Estrutura

| Arquivo | Função |
| --- | --- |
| `src/data/cards.json` | 32 cartas, 5 atributos e fontes por carta |
| `src/game/rules.js` | Motor puro do jogo (distribuição, TRUNFO, empate, Nitro, fim de jogo) |
| `src/game/ai.js` | Heurística da IA (escolha de atributo por probabilidade de vitória e uso estratégico do Nitro) |
| `src/game/rules.test.js` / `src/game/ai.test.js` | 17 testes automatizados do motor, dados e IAs |
| `src/game/types.js` | JSDoc dos tipos |
| `src/main.js` | Fluxo da interface (setup → privacidade → escolha → revelação → fim) |
| `src/style.css` | Visual retrô responsivo |
| `scripts/analyze.py` | Matriz pareada 32×32, cartas dominantes/fracas e simulação por estratégia |
| `scripts/simulate.py` | Monte Carlo espelhando `rules.js`, com checagem de conservação das 32 cartas |
| `scripts/fetch_specs.py` | Coleta respeitosa (com rate limiting) de fichas da Ficha Completa |
| `scripts/apply_verified.py` | Aplica as fichas revisadas e metadados a `cards.json` |
| `scripts/verified_specs.json` | Ficha-fonte, URL e valores verificados de cada carta (rastreabilidade) |

## Fichas técnicas e fontes

Os valores foram conferidos em bases públicas de fichas técnicas e testes de época:

- **Ficha Completa** (`fichacompleta.com.br`) — fonte principal, usando **potência máxima**, **velocidade máxima**, **0 a 100 km/h**, **peso em ordem de marcha** e **consumo rodoviário** (convertido de km/l para L/100 km).
- **Carros na Web** (`carrosnaweb.com.br`) — usado para completar o Fiat Uno 1.5R 1987 (85 cv, 181 km/h, 10,5 s), cuja página na Ficha Completa tem campos incompletos.
- **Quatro Rodas** (`quatrorodas.abril.com.br`) — testes de época usados onde os dados de catálogo divergiam muito ou faltavam:
  - **VW Fusca 1300**: comparativo de época mediu ~112 km/h de máxima e 33,6 s no 0–100 (reflete a calibragem de época).
  - **Gurgel BR-800** (dez/1988): 0–100 em 43,5 s, máxima de 107 km/h e **18,6 km/l na estrada** — o campeão de economia do baralho, apesar de ser o mais lento. Potência de 30 cv conforme manual/líquido.
- **Dodge Charger R/T 1971** e **Opala SS 4.1 1976**: fichas de 215 cv e 171 cv brutos; o Opala SS 250-S realmente registrou ~190 km/h em teste da Quatro Rodas (o carro nacional mais rápido à época).

**Cuidados de leitura**: o consumo é sempre **rodoviário** para não misturar cidade e estrada, e é exibido em **L/100 km** (quanto menos litros gastar, melhor; a conversão usada é `100 ÷ km/l`). Algumas fichas de 1980–1988 disponíveis na Ficha Completa são versões a **álcool** — nesses casos isso está explícito no campo `version` da carta (ex.: `1.6 álcool`), porque rendimento e consumo diferem da gasolina. A URL exata de cada ficha está em `sourceUrl` em `cards.json` e em `scripts/verified_specs.json`. Pequenos typos da própria base (ex.: `o6 cv` no Passat TS e `924 cv` no Passat GTS) foram detectados e corrigidos por verificação cruzada com `peso/potência` e `potência específica × cilindrada`.

## Balanceamento

Resultados de `npm run analyze 3000` com o baralho verificado e as direções atuais (**peso: menor vence**, **consumo L/100 km: menor vence**):

- **Dominação total**: apenas **23 de 992 pares** (2,3%) têm uma carta que vence a outra nos 5 atributos ao mesmo tempo.
- **Taxa de vitória por atributo**: **31 das 32 cartas ficam entre 25% e 75%** — do Pampa 1.6 4x4 (25,8%) ao Monza 500 EF (68,7%). A exceção intencional é a carta estrela **VW Gol GTi 2.0 (78,1%)**.
- **Toda carta tem um nicho**: BR-800 ganha em consumo contra 100% do baralho (5,4 L/100 km), Fusca 1300 em peso contra 94%, Brasília em peso contra 68%, etc.
- **Simulação dinâmica** (4 jogadores, início aleatório, TRUNFO e regras de desempate implementadas):
  - Escolha estratégica (`smart`): média de **83,6 rodadas**, mínimo 8, **1 timeout em 3.000 partidas**, vitórias por posição **25,4% / 24,4% / 25,1% / 25,0%**.
  - Escolha aleatória (pior caso): média ~239 rodadas, 192 timeouts em 3.000 partidas (~6,4%) em 600 rodadas.

## Fotos das cartas

As 32 cartas usam **fotos reais** salvas localmente em `public/cars/<id>.jpg` (640×400 px, padrão uniforme, ~2,2 MB no total), então funcionam offline e no deploy estático.

- **Origem e licença**: todas provêm do **Wikimedia Commons**, sob licenças livres (Creative Commons BY / BY-SA, GFDL, FAL e domínio público).
- **Créditos**: o autor e a licença de cada foto aparecem logo abaixo da carta na tela de escolha e na lista **Créditos das fotos** (na tela inicial e em `? Regras`). A lista completa com links também está em [`PHOTO_CREDITS.md`](./PHOTO_CREDITS.md) e nos campos `photoCredit`/`photoUrl` de `cards.json`.
- **Precisão visual**: as fotos foram escolhidas e revisadas visualmente priorizando a versão brasileira exata. Algumas ilustram a mesma geração ou acabamento muito próximo (ex.: Fusca 1300 de 1972 para a carta 1970, Kadett GS para o hatch 1989, Uno 1.6 R para a linha Uno 1.5R, Passat GTS Pointer 1987 para 1984).

## Limitações conhecidas

- **Métodos de medição de época**: potências brutas SAE e líquidas ABNT coexistem em fichas antigas (anos 1970), e testes variam com pneus, combustível e piloto. Os valores são de referência por versão/ano-modelo, não absolutos homologados.

## Roadmap

- [x] MVP jogável (setup, privacidade, atributos, TRUNFO, empate, placar, fim de jogo)
- [x] Regra de desempate com reuso da última carta, sem duplicação e com ordem de mesa justa
- [x] Modo Nitro opcional, persistência `localStorage`, ajuda integrada e testes automatizados
- [x] Conferência de fichas técnicas com rastreabilidade por carta e balanceamento
- [x] Foto de cada carro nas cartas, com licença livre e créditos
- [ ] Efeitos sonoros e animações de revelação
