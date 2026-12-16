import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  Check,
  Copy,
  KeyRound,
  LogOut,
  Trash2,
  UserCircle,
  Users,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { useDocumentTitle } from "@/components/layout/document-title";
import { Badge } from "@/components/ui/badge";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/lib/auth/auth-context";
import { formatTimeAgo } from "@/lib/format";
import { api } from "@/lib/graphql/api";
import type * as generated from "@/lib/graphql/generated";
import { copyToClipboard } from "@/lib/utils";
import { LoginPage } from "./login-page";

export function AccountPage() {
  const { t, i18n } = useTranslation();
  const auth = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useDocumentTitle([t("auth.account_title")]);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // API key form state
  const [newKeyName, setNewKeyName] = useState("");
  const [newKeyRole, setNewKeyRole] = useState<generated.AuthRole>("read_only");
  const [newlyCreatedToken, setNewlyCreatedToken] = useState<string | null>(
    null,
  );
  const [copiedToken, setCopiedToken] = useState(false);
  const [apiKeyError, setApiKeyError] = useState<string | null>(null);

  // User form state (admin)
  const [newUsername, setNewUsername] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [newUserRole, setNewUserRole] =
    useState<generated.AuthRole>("read_only");
  const [userError, setUserError] = useState<string | null>(null);

  const canLoadKeys =
    auth.enabled &&
    auth.authenticated &&
    (Boolean(auth.state.user) || auth.isAdmin);

  const apiKeysQuery = useQuery({
    queryKey: ["auth", "apiKeys", auth.isAdmin],
    queryFn: ({ signal }) => api.authAPIKeys(auth.isAdmin, signal),
    enabled: canLoadKeys,
  });

  const usersQuery = useQuery({
    queryKey: ["auth", "users"],
    queryFn: ({ signal }) => api.authUsers(signal),
    enabled: auth.enabled && auth.authenticated && auth.isAdmin,
  });

  const changePasswordMutation = useMutation({
    mutationFn: () => api.authChangePassword(currentPassword, newPassword),
    onSuccess: () => {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      setPasswordError(null);
      setPasswordMessage("ok");
    },
    onError: (err) => {
      setPasswordMessage(null);
      setPasswordError(err instanceof Error ? err.message : String(err));
    },
  });

  const createApiKeyMutation = useMutation({
    mutationFn: () =>
      api.authCreateAPIKey({
        name: newKeyName.trim(),
        role: auth.isAdmin ? newKeyRole : "read_only",
      }),
    onSuccess: (res) => {
      setApiKeyError(null);
      setNewKeyName("");
      setNewlyCreatedToken(res.token);
      setCopiedToken(false);
      void queryClient.invalidateQueries({ queryKey: ["auth", "apiKeys"] });
    },
    onError: (err) => {
      setApiKeyError(err instanceof Error ? err.message : String(err));
    },
  });

  const deleteApiKeyMutation = useMutation({
    mutationFn: (id: string) => api.authDeleteAPIKey(id),
    onSuccess: () => {
      setApiKeyError(null);
      void queryClient.invalidateQueries({ queryKey: ["auth", "apiKeys"] });
    },
    onError: (err) => {
      setApiKeyError(err instanceof Error ? err.message : String(err));
    },
  });

  const createUserMutation = useMutation({
    mutationFn: () =>
      api.authCreateUser({
        username: newUsername.trim(),
        password: newUserPassword,
        role: newUserRole,
      }),
    onSuccess: () => {
      setUserError(null);
      setNewUsername("");
      setNewUserPassword("");
      void queryClient.invalidateQueries({ queryKey: ["auth", "users"] });
    },
    onError: (err) => {
      setUserError(err instanceof Error ? err.message : String(err));
    },
  });

  const updateUserMutation = useMutation({
    mutationFn: (input: generated.AuthUpdateUserInput) =>
      api.authUpdateUser(input),
    onSuccess: () => {
      setUserError(null);
      void queryClient.invalidateQueries({ queryKey: ["auth", "users"] });
    },
    onError: (err) => {
      setUserError(err instanceof Error ? err.message : String(err));
    },
  });

  const deleteUserMutation = useMutation({
    mutationFn: (id: string) => api.authDeleteUser(id),
    onSuccess: () => {
      setUserError(null);
      void queryClient.invalidateQueries({ queryKey: ["auth", "users"] });
      void queryClient.invalidateQueries({ queryKey: ["auth", "apiKeys"] });
    },
    onError: (err) => {
      setUserError(err instanceof Error ? err.message : String(err));
    },
  });

  if (!auth.enabled) {
    return (
      <div className="mx-auto max-w-4xl p-4 sm:p-6">
        <Card>
          <CardHeader>
            <CardTitle>{t("auth.account_title")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              {t("auth.disabled_notice")}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!auth.authenticated) {
    return <LoginPage />;
  }

  const canChangePassword =
    !changePasswordMutation.isPending &&
    currentPassword.length > 0 &&
    newPassword.length >= 8 &&
    newPassword === confirmNewPassword;

  const handlePasswordSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canChangePassword) return;
    changePasswordMutation.mutate();
  };

  const handleCreateApiKey = (e: FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim() || newKeyName.trim().length > 100) return;
    createApiKeyMutation.mutate();
  };

  const handleCreateUser = (e: FormEvent) => {
    e.preventDefault();
    if (
      !newUsername.trim() ||
      newUsername.trim().length > 64 ||
      newUserPassword.length < 8
    ) {
      return;
    }
    createUserMutation.mutate();
  };

  const handleCopyToken = async () => {
    if (!newlyCreatedToken) return;
    const ok = await copyToClipboard(newlyCreatedToken);
    if (ok) {
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 2000);
    }
  };

  const handleSignOut = async () => {
    await auth.logout();
    await navigate({ to: "/torrents" });
  };

  const availableKeyRoles: generated.AuthRole[] = auth.isAdmin
    ? ["read_only", "admin"]
    : ["read_only"];

  const apiKeys = apiKeysQuery.data ?? [];
  const users = usersQuery.data ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      {/* Profile & Password */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <UserCircle className="h-8 w-8 text-muted-foreground" />
            <div>
              <CardTitle>{auth.displayName}</CardTitle>
              <CardDescription>
                {t(`auth.roles.${auth.state.role}`, {
                  defaultValue: auth.state.role,
                })}
              </CardDescription>
            </div>
          </div>
          {!auth.isProxyAuth ? (
            <Button variant="outline" size="sm" onClick={handleSignOut}>
              <LogOut className="h-4 w-4" />
              <span>{t("auth.sign_out")}</span>
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {auth.isProxyAuth ? (
            <p className="text-sm text-muted-foreground">
              {t("auth.proxy_managed_notice")}
            </p>
          ) : (
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <h4 className="text-sm font-semibold">
                {t("auth.change_password")}
              </h4>
              {passwordMessage ? (
                <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
                  {t("auth.password_updated")}
                </p>
              ) : null}
              {passwordError ? (
                <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {passwordError}
                </p>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="current-password">
                    {t("auth.current_password")}
                  </Label>
                  <Input
                    id="current-password"
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-password">{t("auth.new_password")}</Label>
                  <Input
                    id="new-password"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                  />
                  <p className="text-xs text-muted-foreground">
                    {t("auth.password_min_hint")}
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="confirm-new-password">
                    {t("auth.confirm_password")}
                  </Label>
                  <Input
                    id="confirm-new-password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    required
                  />
                </div>
              </div>
              <Button type="submit" disabled={!canChangePassword}>
                {t("auth.update_password")}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      {/* API Keys */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-4 w-4" />
            <span>{t("auth.api_keys_title")}</span>
          </CardTitle>
          <CardDescription>{t("auth.api_keys_subtitle")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {apiKeyError ? (
            <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {apiKeyError}
            </p>
          ) : null}

          {auth.state.user ? (
            <form
              onSubmit={handleCreateApiKey}
              className="flex flex-wrap items-end gap-3"
            >
              <div className="min-w-[200px] flex-1 space-y-1.5">
                <Label htmlFor="api-key-name">{t("auth.api_key_name")}</Label>
                <Input
                  id="api-key-name"
                  maxLength={100}
                  placeholder={t("auth.api_key_name_placeholder")}
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  required
                />
              </div>
              <div className="w-40 space-y-1.5">
                <Label>{t("auth.role")}</Label>
                <Select
                  value={newKeyRole}
                  onValueChange={(v) => setNewKeyRole(v as generated.AuthRole)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {availableKeyRoles.map((r) => (
                      <SelectItem key={r} value={r}>
                        {t(`auth.roles.${r}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="submit"
                disabled={createApiKeyMutation.isPending || !newKeyName.trim()}
              >
                {t("auth.create_api_key")}
              </Button>
            </form>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t("auth.proxy_api_keys_notice")}
            </p>
          )}

          {newlyCreatedToken ? (
            <div className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3">
              <p className="text-sm font-medium text-amber-800 dark:text-amber-300">
                {t("auth.copy_key_warning")}
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 break-all rounded bg-background px-2.5 py-1.5 font-mono text-xs">
                  {newlyCreatedToken}
                </code>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleCopyToken}
                  aria-label={t("auth.copy_token")}
                >
                  {copiedToken ? (
                    <Check className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>
          ) : null}

          {apiKeys.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("auth.no_api_keys")}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("auth.api_key_name")}</TableHead>
                  <TableHead>{t("auth.key_prefix")}</TableHead>
                  {auth.isAdmin ? (
                    <TableHead>{t("auth.username")}</TableHead>
                  ) : null}
                  <TableHead>{t("auth.role")}</TableHead>
                  <TableHead>{t("auth.last_used")}</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {apiKeys.map((k) => (
                  <TableRow key={k.id}>
                    <TableCell className="font-medium">{k.name}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {k.keyPrefix}...
                    </TableCell>
                    {auth.isAdmin ? <TableCell>{k.username}</TableCell> : null}
                    <TableCell>
                      <Badge variant="outline">
                        {t(`auth.roles.${k.role}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {k.lastUsedAt
                        ? formatTimeAgo(k.lastUsedAt, i18n.language)
                        : "—"}
                    </TableCell>
                    <TableCell>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={t("auth.delete_api_key")}
                        title={t("auth.delete_api_key")}
                        disabled={deleteApiKeyMutation.isPending}
                        onClick={() => deleteApiKeyMutation.mutate(k.id)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Users (Admin only) */}
      {auth.isAdmin ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-4 w-4" />
              <span>{t("auth.users_title")}</span>
            </CardTitle>
            <CardDescription>{t("auth.users_subtitle")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {userError ? (
              <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {userError}
              </p>
            ) : null}

            <form
              onSubmit={handleCreateUser}
              className="flex flex-wrap items-end gap-3"
            >
              <div className="min-w-[160px] flex-1 space-y-1.5">
                <Label htmlFor="new-username">{t("auth.username")}</Label>
                <Input
                  id="new-username"
                  maxLength={64}
                  autoCapitalize="none"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  required
                />
              </div>
              <div className="min-w-[180px] flex-1 space-y-1.5">
                <Label htmlFor="new-user-password">{t("auth.password")}</Label>
                <Input
                  id="new-user-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder={t("auth.password_min_hint")}
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  required
                />
              </div>
              <div className="w-40 space-y-1.5">
                <Label>{t("auth.role")}</Label>
                <Select
                  value={newUserRole}
                  onValueChange={(v) => setNewUserRole(v as generated.AuthRole)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="read_only">
                      {t("auth.roles.read_only")}
                    </SelectItem>
                    <SelectItem value="admin">
                      {t("auth.roles.admin")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="submit"
                disabled={
                  createUserMutation.isPending ||
                  !newUsername.trim() ||
                  newUserPassword.length < 8
                }
              >
                {t("auth.create_user")}
              </Button>
            </form>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("auth.username")}</TableHead>
                  <TableHead>{t("auth.role")}</TableHead>
                  <TableHead>{t("general.status")}</TableHead>
                  <TableHead>{t("torrents.published")}</TableHead>
                  <TableHead className="text-right">
                    {t("dashboard.feeds.actions")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium">{u.username}</TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {t(`auth.roles.${u.role}`)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={u.enabled ? "success" : "secondary"}>
                        {u.enabled
                          ? t("auth.user_enabled")
                          : t("auth.user_disabled")}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatTimeAgo(u.createdAt, i18n.language)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={updateUserMutation.isPending}
                          onClick={() =>
                            updateUserMutation.mutate({
                              id: u.id,
                              role: u.role === "admin" ? "read_only" : "admin",
                            })
                          }
                        >
                          {t("auth.toggle_role")}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={updateUserMutation.isPending}
                          onClick={() =>
                            updateUserMutation.mutate({
                              id: u.id,
                              enabled: !u.enabled,
                            })
                          }
                        >
                          {u.enabled
                            ? t("auth.disable_user")
                            : t("auth.enable_user")}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={t("auth.delete_user")}
                          title={t("auth.delete_user")}
                          disabled={deleteUserMutation.isPending}
                          onClick={() => deleteUserMutation.mutate(u.id)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
