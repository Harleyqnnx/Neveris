# Neveris

Site do universo de RPG **Neveris**: a Terra que conhecemos, transformada pela magia.

- **Início**: entrada imersiva no universo
- **Escolhidos**: os personagens criados pela mesa para jogar
- **Galeria**: personagens, criaturas e entidades do mundo
- **Crônicas**: histórias, lore, ideias e diários de sessão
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

Para adicionar um admin: crie o usuário em Supabase → Authentication → Users → *Add user*, e depois:

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'email@exemplo.com';
```

## Publicação

Cada push na `main` publica no GitHub Pages. Em Settings → Secrets and variables → Actions → **Variables**,
defina `VITE_SUPABASE_URL` e `VITE_SUPABASE_KEY` (a chave pública/publishable).
