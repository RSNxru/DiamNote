import { Component, type ReactNode } from "react";

type Props = { children: ReactNode };

/** Si algo de la interfaz falla, ofrece volver en vez de dejar la ventana en blanco. */
export class ErrorScreen extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="welcome-panel" role="alert">
        <h2>Algo falló en la ventana</h2>
        <p>
          Tus notas guardadas están a salvo en tu equipo. Vuelve a cargar para
          seguir donde estabas.
        </p>
        <button
          className="primary-button"
          type="button"
          onClick={() => window.location.reload()}
        >
          Volver a cargar
        </button>
      </section>
    );
  }
}
