export type NoteTemplate = {
  id: string;
  label: string;
  title: string;
  content: string;
  tags: string[];
};

export const noteTemplates: NoteTemplate[] = [
  {
    id: "class",
    label: "Apunte de clase",
    title: "Apunte de clase",
    tags: ["clase"],
    content:
      "## Tema\n\n\n\n## Ideas clave\n\n- \n\n## Desarrollo\n\n\n\n## Dudas\n\n- [ ] \n\n## Resumen en mis palabras\n",
  },
  {
    id: "concept",
    label: "Concepto",
    title: "Concepto nuevo",
    tags: ["concepto"],
    content:
      "## ¿Qué es?\n\n\n\n## ¿Para qué sirve?\n\n\n\n## Ejemplo\n\n\n\n## Se relaciona con\n\n- \n",
  },
  {
    id: "project",
    label: "Proyecto",
    title: "Proyecto nuevo",
    tags: ["proyecto"],
    content:
      "## Objetivo\n\n\n\n## Próximos pasos\n\n- [ ] \n\n## Decisiones\n\n- \n\n## Recursos\n\n- \n",
  },
  {
    id: "meeting",
    label: "Reunión",
    title: "Reunión",
    tags: ["reunión"],
    content:
      "**Participantes:** \n\n## Temas\n\n- \n\n## Acuerdos\n\n- \n\n## Pendientes\n\n- [ ] \n",
  },
];

/** `2026-12-25`, en la hora local de la persona. */
export const dailyTitle = (date = new Date()): string =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");

export const dailyNote = (date = new Date()) => ({
  title: dailyTitle(date),
  tags: ["diario"],
  content: `_${new Intl.DateTimeFormat("es-CL", { dateStyle: "full" }).format(date)}_\n\n## Hoy\n\n- [ ] \n\n## Notas\n`,
});
