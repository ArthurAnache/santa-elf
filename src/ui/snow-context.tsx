"use client";
// One snow layer per page, with its mode shared through context.

import { type ReactNode, createContext, useContext, useState } from "react";
import { SnowLayer } from "./components";
import type { SnowMode } from "./snow";

const SnowModeContext = createContext<{ mode: SnowMode; setMode: (m: SnowMode) => void }>({
  mode: "auto",
  setMode: () => {},
});

export function SnowProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<SnowMode>("auto");
  return (
    <SnowModeContext.Provider value={{ mode, setMode }}>
      <SnowLayer mode={mode} />
      {children}
    </SnowModeContext.Provider>
  );
}

export const useSnowMode = () => useContext(SnowModeContext);
