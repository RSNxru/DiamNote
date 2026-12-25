import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "@/app/App";
import { ErrorScreen } from "@/components/common/ErrorScreen";
import "@/styles/app.css";
import "@/styles/knowledge.css";

const root = document.getElementById("root");
if (!root)
  throw new Error("No se encontró el contenedor principal de Diamnote.");

const reactRoot = createRoot(root);

const renderApplication = async () => {
  if (
    import.meta.env.DEV &&
    new URLSearchParams(window.location.search).has("editor-demo")
  ) {
    const { EditorDemo } = await import("@/dev/EditorDemo");
    reactRoot.render(
      <StrictMode>
        <EditorDemo />
      </StrictMode>,
    );
    return;
  }

  reactRoot.render(
    <StrictMode>
      <ErrorScreen>
        <App />
      </ErrorScreen>
    </StrictMode>,
  );
};

void renderApplication();
