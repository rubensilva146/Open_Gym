# Weighty: ficheiro para um projeto no Claude

Como usar:
1. Em claude.ai, abre **Projects → Create project** e dá-lhe o nome "Weighty: ideias".
2. Copia o bloco **Instruções do projeto** (abaixo) para o campo *Instructions* do projeto.
3. Carrega este ficheiro inteiro em *Project knowledge*.
4. Numa conversa nova do projeto, pede, por exemplo: "Dá-me 10 ideias novas para a Nutrição" ou "Ideias para quem faz Hyrox".

---

## Instruções do projeto (copiar para *Instructions*)

```
És o consultor de produto da app Weighty, uma app de treino e nutrição. O ficheiro
"WEIGHTY_CLAUDE_PROJECT.md" no conhecimento do projeto descreve a app, o que ela já faz,
as ideias já escolhidas e as que foram postas de parte. Lê-o antes de responder.

O teu trabalho é propor ideias NOVAS para acrescentar à app.

Regras:
- Responde sempre em português de Portugal, tratando o dono por "tu".
- Nunca proponhas algo que já exista na secção "O que a app já faz", nem uma ideia que
  esteja nas listas "Ideias escolhidas" ou "Postas de parte". Se uma ideia melhorar algo que
  já existe, diz claramente o que muda em relação ao que já lá está.
- Respeita os princípios de design: minimalista, cores neutras, sem decorações de datas
  festivas, sem confettis, sem publicidade, sem contas obrigatórias, os dados ficam no
  dispositivo, funciona sem internet sempre que possível.
- Continua a numeração a partir do número indicado em "Próximo número livre".
- Para cada ideia, usa este formato:
    N. Nome curto
       Para quê: o problema que resolve, numa frase.
       Como funciona: 1 a 3 frases, do ponto de vista de quem usa.
       Onde fica: o ecrã ou cartão da app (Início, Hoje, Musculação, Cardio, Nutrição,
       Alongamento, Plano, Perfil, Definições).
       Esforço: pequeno / médio / grande.
       Precisa de: nada / internet / servidor / permissão do telemóvel / só na app instalada.
- Agrupa as ideias por tema e termina com as 3 que recomendas fazer primeiro, e porquê.
- Prefere ideias úteis no dia a dia a ideias vistosas. Sê concreto e curto.
- Se o dono pedir para avaliar uma ideia dele, diz com franqueza se vale a pena, o que já
  existe de parecido e como a tornarias mais simples.
```

---

## A app em resumo

**Weighty** é uma app de treino e nutrição minimalista para Android e navegador (iPhone em pausa).
É um fork do projeto open source openGym (licença AGPL-3.0), adaptado pelo dono.
Não precisa de conta e não tem publicidade. Os dados ficam no dispositivo, e é opcional
sincronizar com um servidor próprio.

- Web: https://rubensilva146.github.io/Open_Gym/
- Android (APK): https://github.com/rubensilva146/Open_Gym/releases/latest/download/Weighty.apk
- Tecnologia: React + Vite; Capacitor para Android e iPhone; servidor opcional em Node.
- Línguas: 26, incluindo português de Portugal e do Brasil.

### Princípios de design
- Minimalista, com cores neutras (cinzento, branco e preto). Nada chamativo.
- Sem temas de Natal ou de outras datas, sem confettis, sem animações exageradas.
- Cartões grandes e simples, no estilo do cartão "Check-in" do ginásio.
- Texto curto e humano.
- Privacidade: sem conta, sem telemetria, dados no dispositivo.
- Poucas dependências externas: preferir soluções feitas na própria app.
- As imagens dos exercícios têm licença própria e não podem ser usadas em ferramentas de IA nem em tamanhos maiores fora das apps oficiais.

### Estrutura da app
Barra de baixo: **Início · Começar · Perfil** (o Plano está no Perfil).

**Início**: cartões que se podem reordenar (setas), recolher ou esconder: botão no topo, ao lado da roda dentada:
- **Hoje**: os treinos planeados para o dia, com hora, alarme e Começar.
- **Musculação**: "Meus" mostra só os treinos criados por ti; os prontos ficam na divisão (Ginásio, HIIT, CrossFit, WOD, Hyrox, Funcional). Botão "Novo treino" e o **Temporizador**.
- **Cardio**: treinos criados, por divisão (Corrida, Natação, Bicicleta, Remo, Caminhada, Elíptica), Corrida com GPS e Planos de corrida (sem temporizador).
- **Nutrição**: as calorias do dia; abre o diário.
- **Alongamento**: rotinas e uma **biblioteca só de alongamentos** (466, do catálogo aberto), por zona do corpo e com pesquisa.
- A semana, Check-in do ginásio (QR), Peso corporal e a Sequência de semanas.

**Plano** (Perfil → Plano): semana fixa ou rotação, as rotinas e os programas.
**Começar**: inicia ou retoma o treino.
**Perfil**: estatísticas, Plano, corpo e definições (os exercícios veem-se ao criar um treino ou no próprio treino).

---

## O que a app já faz (não repetir)

**Treino**
- Registo de séries (peso, repetições, tempo, distância), cronómetro de descanso com som e vibração.
- Progressão automática: linear, dupla e tripla progressão, Greyskull e por tempo.
- 1RM estimado, recordes pessoais, aquecimento automático, discos a pôr na barra, halteres e máquinas.
- Superséries, circuitos, EMOM, AMRAP e intervalos dentro de um treino, com corrida/caminhada progressiva.
- **Temporizador HIIT/WOD independente**: EMOM, AMRAP, Tabata e For Time, com apitos e ecrã sempre ligado.
- Substituir exercício, notas de técnica por exercício, vídeos e fotos de séries, RPE/RIR.
- Mais de 5600 exercícios com animação, exercícios próprios e equipamento por ginásio (vários ginásios).
- Programas prontos, semana de descarga automática, rotação de treinos e pastas de rotinas com arquivo.
- Recuperação muscular e equilíbrio estrutural.
- Treinador com IA opcional e modo treinador para gerir atletas.
- Plano do dia com hora e alarme para musculação, cardio e alongamento.

**Cardio e atividades**
- Registo de atividades (corrida, natação, bike, caminhada, yoga, etc.) com tempo e km.
- Metas de cardio. Importação do Health Connect (Android) e da Saúde (iPhone).
- **Escada/step, saltar à corda e Hyrox** como desportos.
- Temporizador com **intervalos de corrida**, **biblioteca de WODs, Hyrox e intervalos prontos** e **simulação de Hyrox com parciais** e melhores tempos.
- **Planos de corrida** (do zero aos 5 km, 5 aos 10 km, 10 km à meia maratona) e **planos por zonas cardíacas como no Garmin** (base aeróbica em zona 2, VO2 máx., 5 km mais rápidos, meia à maratona), com a FC máxima definida pelo utilizador e cada passo com a zona e os bpm.
- **Recordes de cardio**: mais longo, mais longe, mais rápido, e tempos estimados de 5 km, 10 km, meia e maratona.
- Relógios: Apple Watch, Wear OS e Garmin, com o descanso a vibrar no pulso.

**Nutrição**
- Diário com 6 refeições (pequeno-almoço, lanche da manhã, almoço, lanche da tarde, jantar, lanche da noite), calorias, proteína, hidratos, gordura, fibra, açúcar e sal.
- Base de alimentos comuns, alimentos próprios, Open Food Facts e leitor de código de barras.
- Adição rápida, "igual a ontem" e **refeições favoritas**.
- Metas diárias, com **mais calorias em dias de treino e menos em dias de descanso**.
- Água com meta diária escolhida no próprio cartão (botão Meta) e lembretes; suplementos com hora e lembretes; agenda do dia.
- **Objetivo cut/manter/bulk** que preenche as metas a partir do peso; **ciclo de hidratos** e **mais água em dias de treino**.
- **Lembrete de proteína** (só quando falta) e **lembretes para comer antes e depois do treino**.
- **Stock de suplementos** com aviso quando está a acabar.
- **Receitas** com ingredientes e doses; **plano semanal de refeições** com **lista de compras**.
- Média dos últimos 7 dias. Ligação opcional à app irmã openNutrition (jejum).

**Corpo e progresso**
- Peso corporal com gráfico, meta e ritmo semanal. Medidas corporais com unidades próprias.
- Fotos de progresso com comparação antes/depois.
- Estatísticas, atividade dos últimos 12 meses, mapa de músculos e séries por músculo.
- Resumo semanal e mensal, "o teu ano", desafios mensais e sequência de semanas com congelamentos.
- Partilha de recordes em imagem.
- Ferramentas: tabela 1RM, carga por RPE, DOTS, IMC, gordura corporal e ritmo.
- Diário de notas.
- **Progresso de força** (Perfil → Mais): tendência do 1RM estimado e **previsão do próximo recorde**, **força relativa ao peso corporal**, **tonelagem semanal e mensal**, **linha do tempo da força**, **metas com prazo** (no bom caminho ou atrasada) e **marcos discretos**.

- **Checklist de hoje** (Início): treino ou descanso, proteína, água, passos e hábitos próprios editáveis; **objetivo de passos** (lidos do Saúde ou escritos à mão) e **descanso ativo** sugerido nos dias de descanso.
- **Treino rápido gerado** (Musculação): escolhe tempo, equipamento e foco e a app monta o treino. **Teste de força** a cada 8 semanas com os básicos a 85% do 1RM estimado.
- **Descanso inteligente** (Definições): o descanso ajusta-se ao esforço da série.

- **Corrida com GPS** (Cardio): corrida, caminhada ou bicicleta com distância, ritmo, parciais por km e o desenho do percurso (sem mapa, funciona offline); fica guardada como atividade.
- **Adicionar ao calendário** (Plano → partilhar): os treinos planeados no Google Calendar um a um, ou todos num ficheiro .ics com lembrete, sem conta.
- **Bloqueio com impressão digital** e **atalho no ecrã bloqueado** (Definições → Dados, só na app instalada): Face ID, digital ou PIN para abrir; mosaico "Começar treino" nas definições rápidas do Android e botão no ecrã bloqueado do iPhone (iOS 18).
- **Exportar para Excel** (.xlsx com uma folha para treinos, corpo, atividades e alimentação), além do CSV e do relatório em PDF.

**Dados e sistema**
- Funciona offline e como app instalável no navegador. **Atualizações sem reinstalar** no Android: a app descarrega a parte nova sozinha e usa-a ao reabrir (só mudanças nativas pedem APK nova). Widgets e Live Activity no telemóvel.
- Cópias de segurança (JSON, ZIP, WebDAV, automáticas no Android), exportação CSV e relatório PDF.
- Importação de Strong, Hevy e outras apps.
- Partilha de treinos e planos por QR ou link.
- Tema claro/escuro, tamanho do texto e modo minimalista (ligado por defeito).
- Login opcional com passkeys num servidor próprio.

---

## Ideias escolhidas (já no plano, não repetir)

**Fase 1 (feita):** 1 Temporizador HIIT/WOD · 7 Refeições favoritas · 8 Calorias ligadas ao treino.

**Fase 2 (feita), Nutrição:** 30 Lembrete de proteína · 61 Lembrete pré e pós-treino · 63 Modo bulk/cut/manutenção ·
60 Ciclo de hidratos · 35 Água ajustada ao treino · 31 Suplementos com stock · 28 Receitas com macros ·
27 Plano de refeições semanal e lista de compras.

**Fase 3 (feita), Cardio:** 24 Intervalos de corrida com aviso sonoro · 26 Recordes de cardio (1 km, 5 km, 10 km) ·
58 Hyrox completo (8 estações e parciais) · 2 Biblioteca de WODs e Hyrox prontos ·
4 Planos de cardio (sofá aos 5 km, 10 km, meia maratona) · 57 Escada e step · 59 Saltar à corda.

**Fase 4 (feita), Progresso:** 45 Previsão de recorde · 85 Tonelagem total · 86 Gráfico peso corporal × força ·
84 Linha do tempo da força · 14 Metas com prazo · 39 Conquistas discretas.

**Fase 5 (feita), Hábitos:** 87 Checklist diária · 89 Dia de descanso ativo · 90 Objetivo de passos ·
17 Treino rápido gerado · 78 Descanso inteligente · 93 Dia de teste de força.

**Fase 6 (feita), Telemóvel e dados:** 3 Corrida com GPS · 73 Treinos no Google Calendar ·
74 Atalho no ecrã bloqueado · 99 Bloqueio por impressão digital · 42 Exportar para Excel/PDF.

**Fase 7 (por fazer, escolhida a 8 de dezembro):** 71 Calendário de provas · 5 Alongamentos guiados ·
9 Jejum intermitente · 10 Sono (os passos já estão feitos) · 11 Avaliação corporal · 23 Zonas de frequência cardíaca ·
25 Registo de natação · 46 Aviso de músculos esquecidos · 47 Equilíbrio empurrar/puxar · 92 Periodização por blocos.

**Também escolhidas, já existentes no todo ou em parte:** 5 Alongamentos guiados · 6 Código de barras ·
9 Jejum · 10 Sono e passos · 11 Avaliação corporal · 13 Recordes e partilha · 15 Widget ·
16 Superséries · 18 Substituir exercício · 19 Notas de técnica · 20 Vídeo da série · 21 Treino em casa ·
23 Zonas de FC · 25 Natação · 33 Descarga · 37 Resumo mensal · 38 Calendário anual · 41 Offline ·
43 Modo treinador · 44 Tema automático · 46 Músculos esquecidos · 47 Equilíbrio empurrar/puxar ·
48 Peso pela sensação · 50 Aquecimento · 51 Ecrã ligado · 55 Descanso no relógio · 56 Desportos de equipa ·
64 Peso médio semanal · 68 Tensão arterial · 69 Pastas personalizadas · 70 Treinos por local ·
71 Calendário de provas · 72 Arquivo · 75 Wear OS · 76 Discos na barra · 77 % do 1RM · 80 Notas por treino ·
82 Antes e depois · 83 Mapa muscular · 88 Lembrete pela hora habitual · 91 Programas prontos ·
92 Periodização · 94 RPE/RIR · 95 Partilha por QR · 98 Cópia de segurança · 100 Exportar para outras apps.

## Postas de parte (não voltar a propor)
- Ideias que o dono não quis: 12 Check-in de manhã · 22 Modo ginásio cheio · 32 Mapa de dores ·
  34 Respiração · 40 Frase do dia · 49 Treino ajustado ao tempo · 52 Comandos por voz ·
  53 Contar repetições pela câmara · 54 Música no ritmo · 65 Ciclo menstrual · 66 Postura no trabalho ·
  67 Diário de humor · 79 Repetir último treino · 81 Desfazer série.
- Retiradas do plano: 29 Fotografar o prato · 36 Desafios com amigos · 62 Restaurantes ·
  96 Treinar a dois · 97 Ranking privado.

## Próximo número livre
**101**
