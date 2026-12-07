import { useEffect, useRef, useState } from "react";
import { pages } from "../pages.js";

export function useHashRoute({ participantOnly }) {
  const [page, setPage] = useState(() =>
    location.hash === "#qr" ||
    pages.some((p) => p.id === location.hash.slice(1))
      ? location.hash.slice(1)
      : "dashboard",
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const qrReturnPage = useRef("dashboard");
  const qrWasOpen = useRef(false);
  const contentPage = page === "qr" ? qrReturnPage.current : page;

  useEffect(() => {
    const change = () => {
      const hash = location.hash.slice(1);
      if (!hash) setPage("dashboard");
      else if (hash === "schedule") {
        setPage("dashboard");
        location.hash = "dashboard";
      } else if (hash === "qr" || pages.some((p) => p.id === hash))
        setPage(hash);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    document.title = `${participantOnly ? "Participant preview" : page === "qr" ? "Event QR code" : pages.find((p) => p.id === page)?.label} · Terp Light Show`;
  }, [page, participantOnly]);
  useEffect(() => {
    if (page === "qr") qrWasOpen.current = true;
    else if (qrWasOpen.current) {
      document.getElementById("event-qr-button")?.focus();
      qrWasOpen.current = false;
    }
  }, [page]);

  function navigate(id) {
    setPage(id);
    location.hash = id;
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function openQr() {
    qrReturnPage.current = page;
    navigate("qr");
  }
  function closeQr() {
    navigate(qrReturnPage.current);
  }

  return {
    page,
    setPage,
    contentPage,
    mobileOpen,
    setMobileOpen,
    navigate,
    openQr,
    closeQr,
  };
}
