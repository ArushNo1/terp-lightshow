import { useState } from "react";
import { Button, Field, Notice } from "./components.jsx";

/** Asks for the shared coordinator token (COORDINATOR_TOKEN on the server) once per browser. */
export default function TokenGate({ error, onSubmit }) {
  const [value, setValue] = useState("");
  return (
    <main className="participant-page">
      <form
        className="panel form-panel"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) onSubmit(value.trim());
        }}
      >
        <h1>Coordinator sign-in</h1>
        <p>Enter the coordinator token. It is saved in this browser.</p>
        {error && <Notice error>{error}</Notice>}
        <Field label="Coordinator token">
          <input type="password" autoFocus autoComplete="current-password" value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <Button variant="primary" type="submit" disabled={!value.trim()}>
          Continue
        </Button>
      </form>
    </main>
  );
}
