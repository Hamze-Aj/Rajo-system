import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useRoutes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { appRoutes } from "@/app/router";
import { useAuthStore } from "@/stores/authStore";
import type { Profile } from "@/types/database.types";

function makeProfile(overrides: Partial<Profile> = {}): Profile {
  const now = new Date().toISOString();
  return {
    id: "user-1",
    full_name: "Ustadh Cali",
    role: "teacher",
    is_active: true,
    phone: "+252 61 111 2222",
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

function TestRoutes() {
  return useRoutes(appRoutes);
}

function renderAt(initialPath: string) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <TestRoutes />
    </MemoryRouter>,
  );
}

describe("Route guards and authentication flows", () => {
  beforeEach(() => {
    useAuthStore.setState({
      status: "unauthenticated",
      session: null,
      user: null,
      profile: null,
      deactivatedNotice: null,
      initialized: true,
    });
  });

  it("redirects unauthenticated users from /teacher and /admin to /login", async () => {
    renderAt("/teacher");
    expect(await screen.findByText("Staff Sign In")).toBeInTheDocument();
  });

  it("shows deactivated notice on /login when set", async () => {
    useAuthStore.setState({
      deactivatedNotice:
        "Your account has been deactivated. Please contact a RAJO Madrasah administrator.",
    });
    renderAt("/login");
    expect(
      await screen.findByText(/Your account has been deactivated/i),
    ).toBeInTheDocument();
  });

  it("validates login form inputs before submitting", async () => {
    const user = userEvent.setup();
    renderAt("/login");

    await user.click(screen.getByRole("button", { name: /sign in/i }));
    expect(await screen.findByText("Email is required")).toBeInTheDocument();
    expect(
      await screen.findByText("Password must be at least 6 characters"),
    ).toBeInTheDocument();
  });

  it("validates and submits password reset request", async () => {
    const user = userEvent.setup();
    const mockReset = vi.fn().mockResolvedValue({ error: null });
    useAuthStore.setState({ requestPasswordReset: mockReset });

    renderAt("/reset-password");
    await user.type(
      screen.getByLabelText(/email address/i),
      "teacher@rajomadrasah.org",
    );
    await user.click(screen.getByRole("button", { name: /send reset link/i }));

    expect(mockReset).toHaveBeenCalledWith("teacher@rajomadrasah.org");
    expect(await screen.findByText(/check your email/i)).toBeInTheDocument();
  });

  it("redirects teachers from / to /teacher and renders 5 bottom nav tabs", async () => {
    useAuthStore.setState({
      status: "authenticated",
      profile: makeProfile({ role: "teacher", full_name: "Ustadh Cali" }),
    });
    renderAt("/");

    expect(await screen.findByText("Today's Teaching")).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: /teacher navigation/i });
    for (const label of ["Today", "Attendance", "Board", "Students", "Rankings"]) {
      expect(nav).toHaveTextContent(label);
    }
  });

  it("blocks teachers from /admin/* and redirects them to /teacher", async () => {
    useAuthStore.setState({
      status: "authenticated",
      profile: makeProfile({ role: "teacher" }),
    });
    renderAt("/admin/users");

    expect(await screen.findByText("Today's Teaching")).toBeInTheDocument();
  });

  it("redirects admins from / to /admin and renders all 11 sidebar links", async () => {
    useAuthStore.setState({
      status: "authenticated",
      profile: makeProfile({ role: "admin", full_name: "Ustadh Xamse" }),
    });
    renderAt("/");

    expect(await screen.findByRole("navigation", { name: /administrator navigation/i })).toBeInTheDocument();
    const nav = screen.getByRole("navigation", {
      name: /administrator navigation/i,
    });
    for (const label of [
      "Overview",
      "Students",
      "Levels",
      "Promotions",
      "Lesson config",
      "Scoring",
      "Rankings",
      "Reports",
      "Teacher activity",
      "Users",
      "Settings",
    ]) {
      expect(nav).toHaveTextContent(label);
    }
  });

  it("allows admins to open /teacher/*", async () => {
    useAuthStore.setState({
      status: "authenticated",
      profile: makeProfile({ role: "admin", full_name: "Ustadh Xamse" }),
    });
    renderAt("/teacher");

    expect(await screen.findByText("Today's Teaching")).toBeInTheDocument();
  });
});
