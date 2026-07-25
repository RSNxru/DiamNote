import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { RichTextEditor } from "@/components/editor/RichTextEditor";

const demoContent = `# Mi nota visual

Ahora escribes como en un procesador de texto: **negrita**, _cursiva_, ==destacado== y {{color=#b45309}}texto ámbar{{/color}} sin mirar los signos Markdown.

## Plan del día

- [ ] Probar una tarea pendiente
- [x] Marcar una tarea completada

:::callout=tip
Activa un formato, escribe todo lo que quieras y vuelve a pulsarlo para desactivarlo.
:::

:::align=center
Este párrafo está centrado.
:::

:::divider=amber
:::

## Resumen visual

:::table=blue
| Área | Estado | Próximo paso |
| --- | --- | --- |
| Editor | Completo | Verificar escritorio |
| Diseño | En revisión | Ajustar contraste |
:::

### Detalles

La hoja crece de forma natural a medida que agregas contenido. Los títulos se pueden plegar y el índice permite saltar directamente a cada sección.

Este párrafo adicional sirve para comprobar que el papel continúa hacia abajo sin que el contenido quede flotando fuera de sus límites.`;

export function EditorDemo() {
  const [content, setContent] = useState(demoContent);
  const [dark, setDark] = useState(
    () => new URLSearchParams(window.location.search).get("theme") === "dark",
  );

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    return () => document.documentElement.classList.remove("dark");
  }, [dark]);

  return (
    <main className="editor-demo">
      <header className="editor-demo-header">
        <div>
          <strong>Diamnote</strong>
          <span>Demostración visual del editor</span>
        </div>
        <button
          className="secondary-button"
          type="button"
          onClick={() => setDark((value) => !value)}
        >
          {dark ? <Sun size={16} /> : <Moon size={16} />}
          {dark ? "Modo claro" : "Modo oscuro"}
        </button>
      </header>
      <RichTextEditor
        content={content}
        disabled={false}
        isAddingImage={false}
        onChange={setContent}
        onAddImage={() => undefined}
      />
    </main>
  );
}
