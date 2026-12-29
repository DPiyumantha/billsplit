import "@testing-library/jest-dom";
import { expect, test, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { signIn } from "next-auth/react";
import SignInPage from "@/app/signin/page";

vi.mock("next-auth/react", () => ({ signIn: vi.fn() }));

test("renders a Sign in with Google button", () => {
  render(<SignInPage />);
  expect(screen.getByRole("button", { name: /sign in with google/i })).toBeInTheDocument();
});

test("clicking the button calls signIn with google", () => {
  render(<SignInPage />);
  fireEvent.click(screen.getByRole("button", { name: /sign in with google/i }));
  expect(signIn).toHaveBeenCalledWith("google", { redirectTo: "/dashboard" });
});
