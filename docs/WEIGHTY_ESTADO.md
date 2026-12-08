# Weighty: estado atual (8 de dezembro de 2026)

## 1. Estado geral
- Versão: 1.4.6 (versionCode 57 no Android, build 83 no iOS). Estes números ainda são os do openGym; nunca foram mudados para o Weighty.
- Repositório: github.com/rubensilva146/Open_Gym. Branch de trabalho `claude/nutricao`; cada envio vai também para `main`.
- Último commit: f8d6c943, 8 dez 2026 às 20:28, README do Weighty.
- Compila: os testes do GitHub passam no último commit e a APK android-21 foi construída sem erros. O ficheiro do iPhone do último envio ainda estava na fila do GitHub. Localmente passam 10 989 testes da app e 1136 do servidor.

## 2. Stack e build
- React 19.3, Vite 8.3, Capacitor 8.5.
- Plugins:
  - app, filesystem, notificações locais, partilha, splash screen;
  - armazenamento seguro, leitor de código de barras (ML Kit);
  - leaflet (mapas), jsqr e lean-qr (QR);
  - cerca de 25 módulos nativos próprios: Health Connect, widgets, relógios, descanso, backup em pasta, bloqueio, atualização web, entre outros.
- APK: o GitHub faz a build sozinho a cada envio para `main` e põe-na nas Releases. É uma build de teste (debug), a app final tem o id app.weighty (build release com chave fixa). Link fixo: github.com/rubensilva146/Open_Gym/releases/latest/download/Weighty.apk
- iPhone: o mesmo processo gera um .ipa sem assinatura, instalado com Sideloadly ou AltStore. Deixa de abrir ao fim de 7 dias.
- Atualizações sem reinstalar: configuradas. Cada build publica também um pacote web (cerca de 10 MB); a app descarrega-o e usa-o quando volta a abrir. Ainda não foram testadas num telemóvel.

## 3. Ecrãs e abas
- Barra inferior: Início, Começar e Perfil.
- Início:
  - Hoje, Musculação, Cardio, Nutrição e Alongamento;
  - checklist do dia, semana, peso, sequência, resumo, desafios, recuperação e check-in.
  - Tudo se pode reordenar (setas), recolher ou esconder, com o botão no topo ao lado da roda dentada.
- Musculação:
  - "Meus" (só os treinos do utilizador) e as divisões com os treinos prontos;
  - temporizador HIIT/WOD, treino rápido gerado e teste de força.
- Cardio:
  - corrida com GPS, planos de corrida clássicos e planos por zonas cardíacas;
  - os treinos do utilizador e os recordes.
- Nutrição:
  - 6 refeições, meta de água, suplementos e agenda;
  - receitas, plano semanal, lista de compras e metas.
- Alongamento: as rotinas do utilizador e a biblioteca com 466 alongamentos.
- Perfil:
  - estatísticas e progresso de força, Plano, corpo (peso, medidas, fotos);
  - ferramentas, diário e definições.

## 4. Estado dos itens
- ✅ Barra só com Início, Começar e Perfil: feito; o Plano passou para o Perfil.
- ✅ Sequência do Início: escolher o rigor já não abre o dia planeado por engano. O cartão "Hoje" continua a abrir o dia.
- ✅ "Todos" na Musculação: agora chama-se "Meus" e mostra só os treinos do utilizador.
- 🟡 Corrida sem intervalos, Hyrox e WOD; planos Garmin:
  - O temporizador já não aparece no Cardio, e há 4 planos por zonas com a FC máxima do utilizador e os bpm de cada zona.
  - A app não lê o batimento do relógio Garmin.
  - O Hyrox ainda existe como desporto e nos recordes.
- ✅ Meta de água e 6 refeições: a meta escolhe-se no cartão Água.
- ✅ Biblioteca de alongamentos: 466 alongamentos com textos de bases abertas. As imagens têm licença própria.
- ✅ Caixas do Início reordenáveis: com setas também no telemóvel.
- ✅ "Exercícios" fora do Perfil.
- 🟡 Atualizações sem reinstalar: o código está feito, mas não foi testado num telemóvel. Pode ainda ser preciso reinstalar uma vez (ver a assinatura no ponto 5).
- ✅ Health Connect e Apple Health: lê e escreve treinos, peso e passos.
- ✅ Backup automático em ficheiro: no Android, para uma pasta escolhida. Há também backup em ZIP e WebDAV.
- ✅ Código de barras, alimentos PT e refeições guardadas: Open Food Facts, 100 alimentos base com nomes em português (alguns da tabela portuguesa do INSA) e refeições favoritas.
- ✅ Tema segue o sistema: existe a opção, mas a app começa em escuro.
- ✅ Unidades: kg/lb, km/mi e cm/in.
- 🟡 Traduções PT/EN/ES/FR: a app tem 26 línguas, mas as frases novas do Weighty só estão traduzidas em PT e EN; em ES e FR aparecem em inglês.
- 🟡 Widgets: há widgets de treino e Live Activity, mas não há widget de calorias nem de água.
- ✅ Notificações: descanso, lembretes de treino, água, suplementos, proteína e refeições.
- ✅ Progressão de carga configurável: linear, dupla e tripla progressão, Greyskull e por tempo, com o passo por exercício.
- ✅ Temporizador de descanso manual.
- ✅ Peso, medidas e fotos: com comparação antes/depois.
- ✅ Partilha: imagem do treino e dos recordes; rotinas e planos por link, QR ou ficheiro.
- ✅ Onboarding: escolha inicial, visita guiada e pedidos de permissões.
- ❌ Ideias 101 a 118: não existem nos documentos. O próximo número livre é o 101. A Fase 7 está escolhida e por fazer: 71, 5, 9, 10, 11, 23, 25, 46, 47 e 92.

## 5. Bugs, TODOs e trabalho a meio
- Assinatura da APK: confirmado que até à android-21 cada build tinha uma chave nova (não instalava por cima). A build passa a usar uma chave fixa guardada no segredo ANDROID_DEBUG_KEYSTORE do GitHub. Sem esse segredo, a build avisa e volta ao comportamento antigo.
- A primeira APK com a chave fixa ainda pede desinstalar uma vez (cópia de segurança antes); daí em diante instala por cima.
- Atualizações sem reinstalar por testar num telemóvel a sério.
- iPhone: a build do último envio ainda estava na fila. O .ipa sem assinatura deixa de abrir ao fim de 7 dias.
- GitHub por arrumar:
  - 18 releases antigas, com mais de 4 GB;
  - 8 workflows do projeto original ainda ligados: CLA, CLA (issue), Mirror to GitLab, Publish Docker images, Release files, Release check, Weekly audit e iOS;
  - a descrição do repositório ainda é a do openGym.
  - Falta a autorização do dono (`/permissions`) ou fazê-lo à mão no site.
- TODOs no código: só há um ou dois antigos do openGym (modo treinador e relógio). Nada a meio do Weighty.
- Traduções das frases novas em falta nas outras 24 línguas.

## 6. O que falta para publicar nas lojas
- Imagens dos exercícios (o maior bloqueio): a licença da Gym visual é só para o openGym. O Weighty não pode publicá-las numa loja sem licença própria ou outras imagens, por exemplo de uma base livre.
- Identidade da app:
  - nome de pacote próprio (hoje é o do openGym);
  - versão e números de build próprios;
  - ícones e splash do Weighty, que ainda parecem ser os do openGym (falta confirmar).
- Assinatura:
  - Android: chave de release própria e build AAB para a Play Store;
  - iPhone: conta Apple Developer (99 €/ano), certificados e perfil.
- Contas: Google Play (25 € uma vez) e Apple Developer.
- Privacidade:
  - página com a política de privacidade (URL obrigatório);
  - Play: formulário "Segurança dos dados" (nenhum dado recolhido);
  - Apple: o ficheiro de privacidade já existe ("Data Not Collected"), mas falta confirmar se cobre o GPS e o Health.
- Permissões a justificar: localização (GPS e lembrete de ginásio), Health Connect / HealthKit, câmara (código de barras) e notificações. A Google pede uma declaração para a localização em segundo plano.
- Ficha da loja: descrição, capturas de ecrã, categoria Saúde e Fitness, classificação etária.
- Licença AGPL: cumprida se o código continuar público com os créditos ao openGym.
- Nomes de marcas: evitar "Garmin" nos textos da loja.

## Próximo passo recomendado
Confirmar que o segredo ANDROID_DEBUG_KEYSTORE está no GitHub e que a build mostra a chave fixa.
