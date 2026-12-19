import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { Section } from "../components/ui/Section";
import type { Me } from "../events/types";
import { call } from "../members/api";
import { AuthPanel } from "../members/Auth";
import { Dashboard } from "../members/Dashboard";

export function Members() {
  const [params, setParams] = useSearchParams();
  const notice = params.get("notice") ?? "";
  const resetToken = params.get("reset") ?? "";
  // undefined = still checking, null = logged out
  const [me, setMe] = useState<Me | null | undefined>(undefined);

  const refresh = useCallback(async () => {
    const r = await call<Me>("/api/members/me");
    setMe(r.ok ? r.data : null);
  }, []);

  useEffect(() => {
    document.title = "Members | Volition Workspaces";
    void refresh();
  }, [refresh]);

  const logout = async () => {
    await call("/api/members/logout", "POST");
    setMe(null);
  };

  return (
    <>
      <section className="bg-midnight py-14 text-ivory sm:py-20">
        <div className="container-page flex max-w-3xl flex-col gap-5">
          <p className="eyebrow text-coral">MEMBERS</p>
          <h1 className="heading-display">
            {me ? `Hello, ${me.name.split(" ")[0]}.` : "Members area."}
          </h1>
          <p className="body-lead text-mist">
            Book community rooms for your events and join the events other members are hosting.
          </p>
          {me && (
            <div>
              <Button variant="primary" onClick={() => void logout()}>
                Log out
              </Button>
            </div>
          )}
        </div>
      </section>
      <Section>
        {me === undefined ? (
          <p role="status">Loading…</p>
        ) : me ? (
          <Dashboard onChange={() => void refresh()} />
        ) : (
          <AuthPanel
            notice={notice}
            resetToken={resetToken}
            onResetDone={() => setParams({}, { replace: true })}
            onLoggedIn={() => {
              setParams({}, { replace: true });
              void refresh();
            }}
          />
        )}
      </Section>
    </>
  );
}
