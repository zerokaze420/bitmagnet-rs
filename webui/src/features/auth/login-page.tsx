import { useEffect, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { LogIn, UserPlus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useDocumentTitle } from "@/components/layout/document-title";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth/auth-context";
import { getAuthProvidersEndpoint, getOidcLoginEndpoint } from "@/lib/env";

export function LoginPage() {
  const { t } = useTranslation();
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [providers, setProviders] = useState<{
    oidcEnabled: boolean;
    localEnabled: boolean;
  }>({ oidcEnabled: false, localEnabled: true });

  useEffect(() => {
    let active = true;
    void fetch(getAuthProvidersEndpoint())
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setProviders({
          oidcEnabled: Boolean(data.oidcEnabled),
          localEnabled: data.localEnabled !== false,
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const isInitialSetup =
    auth.state.enabled && auth.state.loaded && !auth.state.hasUsers;

  useDocumentTitle([
    isInitialSetup ? t("auth.setup_admin_title") : t("auth.sign_in_title"),
  ]);

  const canSubmit =
    !submitting &&
    username.trim().length > 0 &&
    password.length > 0 &&
    (!isInitialSetup || (password.length >= 8 && password === confirmPassword));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) {
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    try {
      if (isInitialSetup) {
        await auth.setupInitialAdmin(username.trim(), password);
      } else {
        await auth.login(username.trim(), password);
      }
      if (location.pathname.endsWith("/login")) {
        await navigate({ to: "/torrents" });
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t("general.error"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-12">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">
            {isInitialSetup
              ? t("auth.setup_admin_title")
              : t("auth.sign_in_title")}
          </CardTitle>
          <CardDescription>
            {isInitialSetup
              ? t("auth.setup_admin_subtitle")
              : t("auth.sign_in_subtitle")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMessage ? (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {errorMessage}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="login-username">{t("auth.username")}</Label>
              <Input
                id="login-username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoCapitalize="none"
                autoComplete="username"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="login-password">{t("auth.password")}</Label>
              <Input
                id="login-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={
                  isInitialSetup ? "new-password" : "current-password"
                }
                required
              />
              {isInitialSetup ? (
                <p className="text-xs text-muted-foreground">
                  {t("auth.password_min_hint")}
                </p>
              ) : null}
            </div>

            {isInitialSetup ? (
              <div className="space-y-1.5">
                <Label htmlFor="login-confirm-password">
                  {t("auth.confirm_password")}
                </Label>
                <Input
                  id="login-confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                />
              </div>
            ) : null}

            <Button type="submit" className="w-full" disabled={!canSubmit}>
              {isInitialSetup ? (
                <UserPlus className="h-4 w-4" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              <span>
                {isInitialSetup
                  ? t("auth.create_admin_btn")
                  : t("auth.sign_in_btn")}
              </span>
            </Button>
          </form>
          {providers.oidcEnabled ? (
            <>
              <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                <span>or</span>
                <span className="h-px flex-1 bg-border" />
              </div>
              <Button asChild variant="outline" className="w-full">
                <a href={getOidcLoginEndpoint()}>
                  {t("auth.oidc_login", { defaultValue: "使用懒猫 OIDC 登录" })}
                </a>
              </Button>
            </>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
