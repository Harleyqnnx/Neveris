# Neveris

Site do universo de RPG **Neveris**: a Terra que conhecemos, transformada pela magia.

- **Início**: entrada imersiva no universo
- **Escolhidos**: os personagens criados pela mesa para jogar
- **Bestiário**: personagens, criaturas e entidades do mundo
- **Crônicas**: histórias, rascunhos, ideias e diários de sessão
- **Mapas**: mapas do universo, com zoom e arraste
- **Tabletop**: trilha sonora sincronizada do YouTube Music (o mestre controla, todos ouvem juntos) e rolador de dados 3D
- **Celular** (só admins): app de mensagens em que o jogador escreve e o mestre responde como o personagem, em tempo real
- **Painel** (só admins): criar e editar tudo, subir imagens, marcar como público ou privado

Feito com React + Vite e Supabase (banco, login e imagens). Modo claro e escuro.

## Rodar localmente

```bash
npm install
cp .env.example .env.local   # preencha com a URL e a chave pública do Supabase
npm run dev
```

## Banco de dados

O esquema fica em `supabase/migrations/`. Visitantes só leem o que está marcado como público;
só usuários listados na tabela `admins` podem criar, editar e enviar imagens.

Para adicionar um admin, coloque o e-mail na lista de convites:

```sql
insert into public.admin_convites (email) values ('email@exemplo.com');
```

Depois crie o usuário em Supabase → Authentication → Users → *Add user*. Ele vira admin automaticamente.

## Publicação

Cada push na `main` publica no GitHub Pages (Settings → Pages → Source: GitHub Actions).
O endereço e a chave pública do Supabase já estão em `src/lib/supabase.js`.
