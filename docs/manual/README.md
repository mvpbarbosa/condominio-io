# Manual do usuário do Condomín.io

Este manual acompanha um condomínio do zero até o dia a dia: a plataforma abre o cliente, a
administradora monta a estrutura e os espaços, cadastra os moradores, e o morador entra, reserva o
salão e recupera a senha. Todas as telas e animações saíram do sistema de verdade, gravadas por um
roteiro automático (veja [como atualizar este manual](#como-atualizar-este-manual)).

O condomínio de exemplo é o **Residencial Jardim das Flores**, administrado pela **Ana Ribeiro**
(Administradora Horizonte), com o síndico **Roberto Lima** e o morador **Carlos Mendes**, da Torre A,
apartamento 101. Nomes, CPFs e emails são fictícios.

## Sumário

1. [Quem faz o quê](#1-quem-faz-o-quê)
2. [Entrar no sistema](#2-entrar-no-sistema)
3. [Plataforma: cliente, assinatura e condomínio](#3-plataforma-cliente-assinatura-e-condomínio)
4. [Primeiro acesso por convite](#4-primeiro-acesso-por-convite)
5. [Estrutura: blocos, unidades e vagas](#5-estrutura-blocos-unidades-e-vagas)
6. [Espaços reserváveis](#6-espaços-reserváveis)
7. [Moradores e convites](#7-moradores-e-convites)
8. [Comunicados](#8-comunicados)
9. [O dia a dia do morador](#9-o-dia-a-dia-do-morador)
10. [Aprovar reservas](#10-aprovar-reservas)
11. [Membros, papéis e auditoria](#11-membros-papéis-e-auditoria)
12. [Recuperar a senha](#12-recuperar-a-senha)
13. [No celular](#13-no-celular)
14. [Perguntas frequentes](#14-perguntas-frequentes)

## 1. Quem faz o quê

O menu mostra a cada pessoa só o que o papel dela permite.

| Perfil                  | O que faz                                                                                                 |
| ----------------------- | --------------------------------------------------------------------------------------------------------- |
| **Admin da plataforma** | Planos, clientes (as administradoras), assinaturas, condomínios e o convite do primeiro administrador.    |
| **Administrador**       | Tudo no condomínio, inclusive quem tem acesso e com que papel (Membros e Papéis).                         |
| **Síndico**             | Estrutura, moradores, espaços, reservas, comunicados, pedidos, convites e auditoria.                      |
| **Morador**             | Reservas, comunicados, notificações, veículos da própria unidade, pedidos de alteração e a própria conta. |

O administrador tem tudo o que o síndico tem, e mais a gestão de membros e papéis: quem decide os
acessos é a administração, que continua a mesma quando o síndico muda.

## 2. Entrar no sistema

A entrada pede email e senha. Quem esqueceu a senha usa **Esqueci minha senha** (seção 12).

![Tela de entrada](img/01-login.png)

Todo acesso nasce de um convite: não existe cadastro aberto. A pessoa recebe um link por email (ou de
quem a convidou), cria a senha e entra.

## 3. Plataforma: cliente, assinatura e condomínio

Esta parte é da equipe que opera o Condomín.io. O painel da plataforma mostra só o que é dela.

![Painel da plataforma](img/10-plataforma-painel.png)

1. Em **Planos**, crie o plano com o preço mensal de referência. A cobrança acontece fora do
   sistema.

   ![Planos](img/11-plataforma-planos.png)

2. Em **Clientes**, crie o cliente (a administradora), abra a assinatura no plano e registre a
   situação que o provedor de cobrança informar: em teste, ativa, em atraso ou cancelada.
3. Ainda no cliente, cadastre o condomínio com razão social, CNPJ, endereço e fuso horário.

   ![Cliente com assinatura e condomínio](img/12-plataforma-cliente.png)

4. No condomínio, **Convidar administrador** pede nome, email e CPF. O convite sai por email, e o
   link também aparece na tela, uma única vez, para quem preferir mandar por outro meio.

   ![Convidando a administradora](gif/convidar-administradora.gif)

A plataforma cria e convida, mas não entra no condomínio: quem passa a administrar é a pessoa
convidada. Nas capturas, os links apontam para o ambiente de testes onde o manual foi gravado.

## 4. Primeiro acesso por convite

O link do convite abre a tela de primeiro acesso. A pessoa cria a senha (de 10 a 128 caracteres) e
entra direto no painel do condomínio.

![Primeiro acesso](img/20-convite-aceite.png)

![Painel da administradora](img/21-painel-administradora.png)

O link vale por 72 horas e só uma vez. Se vencer, quem convidou manda outro convite.

## 5. Estrutura: blocos, unidades e vagas

Em **Estrutura** ficam os blocos, as unidades e as vagas de garagem.

**Blocos.** Crie um por torre. A partir do primeiro bloco, toda unidade precisa estar em um bloco; se
já existiam unidades sem bloco, o primeiro bloco fica com elas (o sistema avisa antes).

**Gerar unidades de uma vez.** O cartão **Gerar unidades** monta a grade inteira:

- **Por andar**: primeiro andar, último andar e unidades por andar. A numeração é o andar seguido da
  posição: 101, 102... 401, 402.
- **Numeração simples**: para casas e lojas, com prefixo opcional ("Casa 1", "Casa 2"...).
- **Copiar de um bloco**: repete o padrão de um bloco em outros.

Marque os blocos em **Criar nos blocos**, confira a prévia e clique em **Gerar unidades**. O que já
existe no bloco fica como está. Cabem até 1000 unidades por vez.

![Gerando as unidades das duas torres](gif/gerar-unidades.gif)

**Excluir unidades criadas por engano.** Em **Excluir unidades**, toque nas unidades (ou em
**Marcar todas** de um bloco) e confirme. Só sai a unidade que nunca teve morador, reserva, veículo,
vaga ou comunicado; as outras ficam, e a tela diz por quê. A exclusão não pode ser desfeita e fica
registrada na auditoria.

![Confirmação da exclusão](img/31-estrutura-excluir-confirmacao.png)

![Excluindo o quarto andar da Torre B](gif/excluir-unidades.gif)

**Mudar de bloco.** Uma unidade no bloco errado muda de bloco sem perder moradores, vagas nem
reservas.

**Vagas.** Crie cada vaga e ligue a uma unidade, ou deixe como do condomínio.

![Estrutura montada, com a vaga G-01 da unidade 101](img/30-estrutura.png)

## 6. Espaços reserváveis

Em **Espaços → Novo espaço**, cada espaço tem capacidade, limite de convidados (nunca acima da
capacidade), antecedência, regra de cancelamento, taxa de referência e o funcionamento da semana.

**Duração da reserva.** Escolha entre:

- **Blocos de horas** (1 hora, 2 horas, 4 horas...): os horários partem da abertura do dia. Ao trocar
  a duração, o fechamento se ajusta para não sobrar tempo sem horário, e a tela mostra os horários
  que cada dia vai oferecer.
- **Dia inteiro**: cada dia aberto vira uma reserva só. Sem horário próprio, o dia vai de 00:00 a
  24:00. Com **Horário próprio**, defina início e fim; fechamento antes da abertura termina no dia
  seguinte, como o salão de sábado do meio-dia às 2h de domingo.

![Criando o salão de festas de dia inteiro](gif/criar-espaco-dia-inteiro.gif)

![Churrasqueira em blocos de 4 horas](img/41-espaco-blocos.png)

![Espaços do condomínio](img/40-espacos.png)

Marque **Reserva precisa de aprovação da administração** quando a reserva deve esperar aprovação.
Na página de cada espaço também dá para fechar um dia (exceção) ou bloquear um período.

## 7. Moradores e convites

**Cadastrar morador.** Em **Moradores**, informe nome, unidade, relação (morador, proprietário,
inquilino ou dependente), CPF e telefone. Com o **Email para acesso ao app**, o convite sai junto,
como morador, ligado a este cadastro (o CPF passa a ser obrigatório). Sem email, a pessoa fica só no
cadastro.

![Cadastro do morador com convite](img/50-moradores-cadastro.png)

![Moradores do condomínio](img/51-moradores.png)

**Convites.** A tela **Convites** é para dar acesso a quem já está cadastrado ou a quem vai ajudar a
gerir o condomínio. Ao digitar o CPF de quem já está em Moradores, o nome se completa e o cadastro
encontrado aparece: o acesso fica ligado a ele, sem cadastro duplicado.

![CPF de quem já está em Moradores](img/60-convites-cpf-encontrado.png)

Convidar com um papel de gestão, como Síndico, pede confirmação antes do envio.

![Confirmação do papel](img/61-convites-confirmacao.png)

![Link do convite](img/62-convites-link.png)

Todo convite exige CPF, e cada pessoa tem um acesso só.

## 8. Comunicados

Em **Comunicados → Novo comunicado**, escreva o título e o texto e escolha quem recebe: o condomínio
inteiro, blocos ou unidades. O comunicado nasce como rascunho. No rascunho dá para anexar até 5
imagens (JPEG, PNG ou WebP; fotos grandes são reduzidas antes do envio). **Publicar** pede
confirmação: depois de publicado, o comunicado não muda mais, e quem está no público recebe a
notificação.

![Escrevendo e publicando um comunicado com imagem](gif/publicar-comunicado.gif)

## 9. O dia a dia do morador

**Painel.** O morador vê as próximas reservas, as notificações não lidas e os comunicados recentes.

![Painel do morador, com o comunicado novo](img/70-painel-morador.png)

**Comunicados.** Abrir um comunicado marca a notificação dele como lida, e o contador do menu
atualiza.

![Comunicado com imagem](img/71-comunicado-morador.png)

**Reservar.** Em **Reservas → Nova reserva**, escolha o espaço, a data, um dos horários livres, a
unidade e, se quiser, os convidados e os veículos de visitantes. Reserva de espaço com aprovação fica
aguardando a administração.

![Reservando o salão para a noite de sábado](gif/reservar-salao.gif)

**Notificações.** Reservas aprovadas ou recusadas e comunicados novos chegam aqui.

![Notificações](img/72-notificacoes.png)

**Veículos.** O morador cadastra e remove os veículos da própria unidade.

![Veículos](img/73-veiculos.png)

**Pedidos.** O morador não altera o próprio cadastro direto: pede, e a administração analisa.

![Pedido de alteração](img/74-pedidos.png)

**Minha conta.** Dados do acesso e troca de senha, que encerra as sessões abertas em outros
aparelhos.

![Minha conta](img/75-minha-conta.png)

## 10. Aprovar reservas

Em **Reservas**, a aba **Aguardando aprovação** lista o que espera decisão. Aprovar e recusar pedem
confirmação, e quem pediu recebe a notificação. Reserva pendente que ninguém decide vence sozinha
(em 24 horas, por padrão) e libera o horário.

![Fila de aprovação](img/80-reservas-aprovacao.png)

![Confirmando a aprovação](img/81-reservas-confirmar.png)

## 11. Membros, papéis e auditoria

**Membros** (só o administrador) mostra quem tem acesso e com que papéis: troque papéis, suspenda e
reative o acesso, ou mande o **link de nova senha** para quem não consegue entrar. O link vai para o
email do acesso da pessoa; a administração não vê o link nem a senha, e o envio fica na auditoria.

![Membros](img/90-membros.png)

![Enviar link de nova senha](img/91-membros-enviar-senha.png)

**Papéis** mostra os papéis padrão e cria papéis próprios com as permissões escolhidas.

![Papéis](img/92-papeis.png)

**Pedidos** reúne os pedidos de alteração dos moradores para aprovar ou recusar.

![Pedidos para análise](img/93-pedidos-analise.png)

**Auditoria** registra quem fez o quê e quando: reservas, membros, papéis, estrutura, comunicados,
links de senha e mais.

![Auditoria](img/94-auditoria.png)

O síndico entra pelo convite como qualquer pessoa e vê o menu do papel dele, sem Membros e Papéis.

![Painel do síndico](img/95-painel-sindico.png)

## 12. Recuperar a senha

Na entrada, **Esqueci minha senha** pede o email. Se ele tiver acesso, chega um link que vale por 60
minutos e funciona uma vez; a senha nova encerra as outras sessões e já entra no painel. Por
segurança, a tela responde igual exista ou não a conta, e cada conta recebe no máximo 3 links por
hora.

![Recuperando a senha pelo email](gif/recuperar-senha.gif)

Se o ambiente ainda não envia email, a tela avisa em vez de prometer um link, e a pessoa fala com a
administração do condomínio, que também pode mandar o link pela tela de Membros (seção 11).

## 13. No celular

As telas se ajustam ao celular: o menu vira uma faixa que rola para o lado.

<p>
  <img src="img/96-celular-painel.png" alt="Painel no celular" width="300">
  <img src="img/97-celular-reserva.png" alt="Nova reserva no celular" width="300">
</p>

## 14. Perguntas frequentes

**O convite venceu. E agora?** Quem convidou manda outro convite para o mesmo email, com um link
novo.

**Cadastrei a unidade errada.** Se ela nunca teve morador, reserva, veículo, vaga ou comunicado,
exclua em Estrutura. Se já tem histórico, ela fica: mude de bloco ou mantenha.

**Por que não consigo convidar alguém que já tem acesso?** Cada pessoa (CPF) tem um acesso só. Se ela
já entra com outro email, use esse.

**A reserva sumiu da fila de aprovação.** Pendente que ninguém decide vence e libera o horário; quem
pediu recebe a notificação.

**Quem vê os dados pessoais?** O CPF fica guardado de forma que não dá para ler de volta; as telas
mostram só os 4 últimos dígitos.

## Como atualizar este manual

As capturas e os GIFs saem do roteiro `apps/web/test/manual/manual.manual.ts`, que roda na mesma
pilha dos testes E2E e monta o condomínio de exemplo do zero:

```bash
npm run build --workspace @condominio/api
npm run build --workspace @condominio/web
npm run manual --workspace @condominio/web
```

As imagens vão para `docs/manual/img` e os GIFs para `docs/manual/gif`. Quando uma tela mudar, rode
de novo e revise o texto da seção correspondente.
