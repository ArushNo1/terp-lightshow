import { useCallback, useEffect, useState } from "react";

export function useToast() {
  const [toast, setToast] = useState("");
  const notify = useCallback((message) => setToast(message), []);
  const dismissToast = useCallback(() => setToast(""), []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(timer);
  }, [toast]);
  return { toast, notify, dismissToast };
}
