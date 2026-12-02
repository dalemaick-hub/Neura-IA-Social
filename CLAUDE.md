# Proyecto NEURA-SOCIAL (@taviis21)
- Las habilidades en `.claude/skills/` (`ig-reel`, `ig-caption`, `ig-human`, `ig-plan`, `ig-audit`, `ig-profile`) son archivos Markdown (`SKILL.md`), NO herramientas ejecutables.
- Para usar cualquiera, léela primero con `Read(".claude/skills/<nombre>/SKILL.md")`. Nunca llames a `ig-reel` ni `ig-human` como Tool.
- Mantén siempre el soporte local de Ollama, fechas dinámicas y validación con `npm run lint` y `npm run build`.
