# Proof: Amplify skill installed in the AWS Agent Toolkit

Captured 2026-12-07T13:43Z with `aws agent-toolkit list-installed-skills` (aws-amplify entries; home directory shortened to ~):

```json
{
  "skills": [
    {
      "agent": "Universal (Codex, Devin, Gemini CLI, OpenCode, Windsurf)",
      "name": "aws-amplify",
      "path": "~/.agents/skills/aws-amplify/SKILL.md"
    },
    {
      "agent": "Claude Code",
      "name": "aws-amplify",
      "path": "~/.claude/skills/aws-amplify/SKILL.md"
    },
    {
      "agent": "Cline",
      "name": "aws-amplify",
      "path": "~/.cline/skills/aws-amplify/SKILL.md"
    },
    {
      "agent": "Kiro",
      "name": "aws-amplify",
      "path": "~/.kiro/skills/aws-amplify/SKILL.md"
    }
  ]
}
```

The coding agent (Claude Code) loaded this skill to build and ship the app: `aws amplifygen3 deploy` (preview, then production), `aws amplifygen3 domain add wordblocks.karchner.com -e production` (Route 53 detected automatically), and `aws amplifygen3 domain verify --watch`. When the app was renamed SnapEssay, it added `snapessay.karchner.com` the same way and turned the old domain into a redirect with `aws amplifygen3 domain edit wordblocks.karchner.com --redirect-to snapessay.karchner.com`. The `aws amplifygen3 deploy` output itself recommends the skill: `aws agent-toolkit add-skill --skill-name aws-amplify`.
