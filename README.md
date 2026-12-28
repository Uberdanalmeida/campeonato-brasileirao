<!--
Imagem do projeto: salve uma captura em `docs/images/preview.png` e descomente a linha abaixo.
![Prévia do Brasileirão Série A 2027](./docs/images/preview.png)
-->

# Brasileirão Série A 2027

Aplicação web para acompanhar a classificação, os jogos por rodada e a artilharia do Campeonato Brasileiro Série A. A interface é responsiva e pode apresentar dados da API football-data.org ou, quando eles não estiverem disponíveis, os dados locais de apoio do projeto.

## Funcionalidades

- Classificação com pontos, vitórias, gols e saldo.
- Agenda de partidas organizada por rodada, com datas e horários no fuso de Brasília.
- Simulador de resultados para partidas ainda não realizadas, com classificação recalculada.
- Lista de artilheiros quando o serviço de dados disponibiliza essas informações.
- Interface adaptada para desktop e dispositivos móveis.
- Atualização periódica dos dados e uso de dados locais como alternativa quando a API não responde.

## Tecnologias

- **React 19** e **TypeScript** para a interface e a lógica do cliente.
- **Vite** para desenvolvimento e geração do build de produção.
- **Node.js** para a API e o servidor HTTP da aplicação.
- **CSS** para estilos e layout responsivo.
- **football-data.org API v4** como fonte externa de classificação, partidas e artilheiros.
- **ESLint** e **Node.js Test Runner** para análise estática e testes.

## Requisitos

- Node.js e npm em versões compatíveis com o Vite usado pelo projeto.
- Token da [football-data.org](https://www.football-data.org/client/register) para consultar dados ao vivo.

## Como executar localmente

1. Instale as dependências:

   ```sh
   npm install
   ```

2. Crie `.env.local` na raiz do projeto, copiando o arquivo `.env.example`, e configure seu token:

   ```env
   FOOTBALL_DATA_TOKEN=seu_token_aqui
   ```

   Não compartilhe nem envie o token ao Git. O arquivo `.env.local` é ignorado pelo repositório.

3. Inicie o frontend e o backend de desenvolvimento:

   ```sh
   npm run dev
   ```

O frontend usa o backend local para obter os dados; o token permanece no servidor e não é enviado ao navegador. Sem um token válido ou enquanto a API estiver indisponível, a interface mantém os dados locais de apoio.

## Scripts disponíveis

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Inicia o frontend Vite e o backend local. |
| `npm run build` | Verifica os tipos TypeScript e gera o build em `dist/`. |
| `npm run preview` | Faz uma prévia local do build do frontend. |
| `npm start` | Inicia o servidor de produção; execute `npm run build` antes. |
| `npm run lint` | Executa o ESLint. |
| `npm test` | Executa os testes do backend e do mapeamento dos dados. |
| `npm run deploy` | Publica o frontend estático no GitHub Pages. |

O deploy para GitHub Pages publica apenas o frontend estático. Para consultar a API e manter dados atualizados, execute também o backend em um serviço Node.js acessível pela aplicação.

## Configuração do servidor

Além de `FOOTBALL_DATA_TOKEN`, o servidor aceita:

| Variável | Finalidade | Padrão |
| --- | --- | --- |
| `FOOTBALL_DATA_SEASON` | Temporada consultada na API. | `2027` |
| `PORT` | Porta do servidor de produção. | `3001` |

O backend atualiza o cache dos dados a cada cinco minutos, e a interface consulta o backend a cada minuto. O endpoint `GET /api/health` informa se o servidor está ativo e se o token está configurado. A disponibilidade de placares e artilheiros depende da cobertura e do plano da API.

## Organização do projeto

```text
src/
  components/   Componentes da classificação e dos jogos
  data/         Dados locais de apoio
  types/        Tipos TypeScript
  utils/        Cálculos da classificação e simulação
  App.tsx       Página principal e integração com a API
  App.css       Estilos da aplicação
  index.css     Estilos globais
server/
  index.js          API, cache e servidor HTTP
  football-data.js  Integração e validação dos dados externos
```

Os dados externos são fornecidos pela [football-data.org](https://www.football-data.org/). Os dados locais de apoio ficam em `src/data/`.
