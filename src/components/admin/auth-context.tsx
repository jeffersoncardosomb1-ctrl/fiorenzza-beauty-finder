import { createContext, useContext } from "react";
import type { Auth } from "@/lib/admin";

type Ready = Extract<Auth, { state: "ready" }>;
const Context = createContext<Ready | null>(null);
export const AuthProvider = Context.Provider;

/** Perfil de quem está no painel. A interface usa isto só para orientar: quem impede é o RLS. */
export function useMe(): Ready {
  const value = useContext(Context);
  if (!value) throw new Error("useMe fora do painel");
  return value;
}
