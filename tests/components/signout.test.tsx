import { expect, test, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { signOut } from "next-auth/react";
import SignOutButton from "@/app/SignOutButton";

vi.mock("next-auth/react", () => ({ signOut: vi.fn() }));

test("clicking Sign out ends the session and returns to the sign-in page", () => {
  render(<SignOutButton />);
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(signOut).toHaveBeenCalledWith({ redirectTo: "/signin" });
});
