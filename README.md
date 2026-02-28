# lgobatto/skills

Personal AI agent skills for Claude Code, Cursor, and Codex.

## Install

```bash
npx github:lgobatto/claude-skills
```

Interactive — mostra as skills disponíveis, detecta automaticamente quais ferramentas estão instaladas, e pergunta onde instalar.

### Instalar uma skill específica (sem interatividade)

```bash
npx github:lgobatto/claude-skills install roots-sage-lando
```

> Coming soon — por enquanto use o modo interativo.

## Skills disponíveis

| Skill | Descrição |
|---|---|
| `roots-sage-lando` | WordPress com Roots Sage + Acorn + Lando |

## Formatos por ferramenta

| Ferramenta | Destino | Formato |
|---|---|---|
| Claude Code | `~/.claude/skills/{name}/` | Diretório com `SKILL.md` |
| Codex CLI | `~/.agents/skills/{name}/` | Diretório com `SKILL.md` |
| Cursor | `~/.cursor/rules/{name}.mdc` | Arquivo `.mdc` com frontmatter adaptado |

## Adicionar uma skill

1. Crie `skills/{nome}/SKILL.md` com frontmatter `name` e `description`
2. Commit e push para `main`
3. A skill aparece automaticamente no instalador

## Desenvolvimento local

```bash
node bin/install.js
```
