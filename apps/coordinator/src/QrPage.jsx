import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Button } from "./components.jsx";

export default function QrPage({ event, onBack }) {
  const [image, setImage] = useState("");
  const [error, setError] = useState(false);
  const back = useRef(null);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  const url = new URL(window.location.href);
  url.hash = "";
  url.search = "";
  url.searchParams.set("participant", event.id);
  const joinUrl = url.toString();

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(joinUrl, {
      width: 1024,
      margin: 2,
      errorCorrectionLevel: "M",
    })
      .then((value) => {
        if (!cancelled) setImage(value);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [joinUrl]);
  useEffect(() => {
    back.current?.focus();
    const escape = (e) => {
      if (e.key === "Escape") onBackRef.current();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  return (
    <main className="qr-page">
      <header>
        <button ref={back} className="button secondary" onClick={onBack}>
          Back to event
        </button>
        <span>TERP LIGHT SHOW</span>
      </header>
      <div className="qr-page-content">
        <h1>{event.name}</h1>
        <p>Scan to join. Choose your seat.</p>
        {event.state !== "active" && (
          <p className="error-text">
            Activate the event before participants join.
          </p>
        )}
        {image ? (
          <img
            src={image}
            alt="Scan this QR code to open the event participant preview"
            width="1024"
            height="1024"
          />
        ) : (
          <p role={error ? "alert" : "status"}>
            {error
              ? "The QR code could not load. Return to the event and try again."
              : "Preparing QR code…"}
          </p>
        )}
        <small>
          Front-end demo · Opens the participant preview. Event data stays in
          this browser.
        </small>
      </div>
    </main>
  );
}
