import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/lib/i18n";
import { LoginPage } from "./login-page";

const mockLogin = vi.fn();
const mockSetupAdmin = vi.fn();
const mockNavigate = vi.fn();

const mockAuthState = {
  state: {
    loaded: true,
    enabled: true,
    allowAnonymousRead: false,
    hasUsers: true,
    proxyEnabled: false,
    authenticated: false,
    authMethod: "none",
    role: "",
    username: "",
  },
  enabled: true,
  authenticated: false,
  isAdmin: false,
  isProxyAuth: false,
  displayName: "",
  canRead: false,
  requiresLogin: true,
  refresh: vi.fn(),
  login: mockLogin,
  setupInitialAdmin: mockSetupAdmin,
  logout: vi.fn(),
};

vi.mock("@/lib/auth/auth-context", () => ({
  useAuth: () => mockAuthState,
}));

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mockNavigate,
  useLocation: () => ({ pathname: "/login" }),
}));

describe("LoginPage", () => {
  beforeEach(() => {
    mockLogin.mockReset();
    mockSetupAdmin.mockReset();
    mockNavigate.mockReset();
    mockAuthState.state.hasUsers = true;
  });

  it("renders sign-in mode when users exist and submits credentials", async () => {
    mockLogin.mockResolvedValue(mockAuthState.state);
    render(
      <I18nextProvider i18n={i18n}>
        <LoginPage />
      </I18nextProvider>,
    );

    expect(screen.getByText("Sign in to bitmagnet-ng")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Username"), "alice");
    await userEvent.type(screen.getByLabelText("Password"), "secret123");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(mockLogin).toHaveBeenCalledWith("alice", "secret123");
    expect(mockNavigate).toHaveBeenCalledWith({ to: "/torrents" });
  });

  it("renders initial admin setup mode when no users exist and enforces password confirmation", async () => {
    mockAuthState.state.hasUsers = false;
    mockSetupAdmin.mockResolvedValue(mockAuthState.state);

    render(
      <I18nextProvider i18n={i18n}>
        <LoginPage />
      </I18nextProvider>,
    );

    expect(screen.getByText("Initial Admin Setup")).toBeInTheDocument();
    const submitBtn = screen.getByRole("button", {
      name: "Create admin account",
    });
    expect(submitBtn).toBeDisabled();

    await userEvent.type(screen.getByLabelText("Username"), "admin");
    await userEvent.type(screen.getByLabelText("Password"), "short");
    await userEvent.type(screen.getByLabelText("Confirm password"), "short");
    expect(submitBtn).toBeDisabled();

    await userEvent.clear(screen.getByLabelText("Password"));
    await userEvent.clear(screen.getByLabelText("Confirm password"));
    await userEvent.type(screen.getByLabelText("Password"), "strongpass123");
    await userEvent.type(
      screen.getByLabelText("Confirm password"),
      "strongpass123",
    );
    expect(submitBtn).toBeEnabled();

    await userEvent.click(submitBtn);
    expect(mockSetupAdmin).toHaveBeenCalledWith("admin", "strongpass123");
  });
});
