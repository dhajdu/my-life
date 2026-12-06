import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

type Status = "loading" | "signedIn" | "signedOut";
const Ctx = createContext<{ status: Status; session: Session | null }>({ status: "loading", session: null });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  useEffect(() => {
    const auth = supabase().auth;
    auth.getSession().then(({ data }) => {
      setSession(data.session);
      setStatus(data.session ? "signedIn" : "signedOut");
    });
    const { data } = auth.onAuthStateChange((_e, s) => {
      setSession(s);
      setStatus(s ? "signedIn" : "signedOut");
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return <Ctx.Provider value={{ status, session }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
