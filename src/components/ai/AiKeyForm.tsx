import { useState } from "react";
import { ExternalLink, KeyRound } from "lucide-react";
import { errorMessage } from "@/domain/errors/domain-error";
import { aiRepository, vaultRepository } from "@/lib/repositories";
import { useAiStore } from "@/stores/ai-store";

const keyWorks = "La clave funciona. Ya puedes preguntar.";
const keysPage = "https://platform.claude.com/settings/keys";

export function AiKeyForm() {
  const hasKey = useAiStore((state) => state.hasKey);
  const { saveKey, removeKey } = useAiStore.getState();
  const [key, setKey] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [isWorking, setIsWorking] = useState(false);

  const run = async (action: () => Promise<string>) => {
    setIsWorking(true);
    setMessage(null);
    try {
      setMessage({ ok: true, text: await action() });
    } catch (error) {
      setMessage({ ok: false, text: errorMessage(error) });
    } finally {
      setIsWorking(false);
    }
  };
  const test = async () => {
    await aiRepository.testKey();
    return keyWorks;
  };

  return (
    <form
      className="ai-key-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!key.trim()) return;
        void run(async () => {
          await saveKey(key);
          setKey("");
          return keyWorks;
        });
      }}
    >
      {hasKey ? (
        <p className="ai-key-ready">
          <KeyRound size={15} /> Hay una clave guardada en Windows.
        </p>
      ) : (
        <p>
          Necesitas una clave de la API de Claude. Se crea en tu cuenta de
          Anthropic y el uso se cobra ahí, aparte de cualquier plan de
          claude.ai.
        </p>
      )}
      <label className="form-field">
        {hasKey ? "Reemplazar la clave" : "Clave de la API"}
        <input
          type="password"
          value={key}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setKey(event.target.value)}
          placeholder="sk-ant-…"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          className="primary-button"
          type="submit"
          disabled={!key.trim() || isWorking}
        >
          Guardar y probar
        </button>
        {hasKey ? (
          <>
            <button
              className="secondary-button"
              type="button"
              disabled={isWorking}
              onClick={() => void run(test)}
            >
              Probar
            </button>
            <button
              className="ghost-button danger-hover"
              type="button"
              disabled={isWorking}
              onClick={() =>
                void run(async () => {
                  await removeKey();
                  return "Clave eliminada de este equipo.";
                })
              }
            >
              Quitar
            </button>
          </>
        ) : (
          <button
            className="secondary-button"
            type="button"
            onClick={() =>
              void vaultRepository.openExternal(keysPage).catch(() => undefined)
            }
          >
            <ExternalLink size={15} /> Conseguir una clave
          </button>
        )}
      </div>
      {message && (
        <p role="status" className={message.ok ? "text-accent" : "text-danger"}>
          {message.text}
        </p>
      )}
    </form>
  );
}
