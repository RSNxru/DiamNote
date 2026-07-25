import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import { App } from "@/app/App";
import "@/styles/app.css";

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
      <HashRouter>
        <App />
      </HashRouter>
    </StrictMode>,
  );
};

void renderApplication();
