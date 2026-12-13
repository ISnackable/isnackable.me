import type { ReactNode } from "react";
import { Toaster } from "./components/ui/toast";
import { TooltipProvider } from "./components/ui/tooltip";

export function DesignSystemProvider({ children }: { children: ReactNode }) {
  return (
    <Toaster>
      <TooltipProvider>{children}</TooltipProvider>
    </Toaster>
  );
}

export { useTheme } from "./client";
