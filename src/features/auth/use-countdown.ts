import { useEffect, useState } from "react";

export function useCountdown(initialSeconds = 60) {
  const [deadline, setDeadline] = useState(
    () => Date.now() + initialSeconds * 1000,
  );
  const [seconds, setSeconds] = useState(initialSeconds);

  useEffect(() => {
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSeconds(remaining);
      if (remaining === 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [deadline]);

  function restart() {
    setSeconds(initialSeconds);
    setDeadline(Date.now() + initialSeconds * 1000);
  }

  const formatted = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  return { seconds, formatted, restart };
}
