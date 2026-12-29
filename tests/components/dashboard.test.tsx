import "@testing-library/jest-dom";
import { afterEach, expect, test, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import GroupList from "@/app/dashboard/GroupList";
import CreateGroupForm from "@/app/dashboard/CreateGroupForm";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

afterEach(() => {
  vi.unstubAllGlobals();
});

test("GroupList renders a link per group name", () => {
  const groups = [
    { _id: "1", name: "Roommates", memberCount: 1 },
    { _id: "2", name: "Trip to Japan", memberCount: 3 },
  ];

  render(<GroupList groups={groups} />);

  const roommatesLink = screen.getByRole("link", { name: "Roommates" });
  expect(roommatesLink).toHaveAttribute("href", "/groups/1");

  const tripLink = screen.getByRole("link", { name: "Trip to Japan" });
  expect(tripLink).toHaveAttribute("href", "/groups/2");
});

test("CreateGroupForm submits the entered name and calls onCreated on success", async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ group: { _id: "abc", name: "New Group" } }),
  });
  vi.stubGlobal("fetch", fetchMock);
  const onCreated = vi.fn();

  render(<CreateGroupForm onCreated={onCreated} />);

  const input = screen.getByRole("textbox", { name: /group name/i });
  fireEvent.change(input, { target: { value: "New Group" } });
  fireEvent.click(screen.getByRole("button", { name: /create/i }));

  expect(fetchMock).toHaveBeenCalledWith("/api/groups", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "New Group" }),
  });

  await waitFor(() => expect(onCreated).toHaveBeenCalled());
  expect(input).toHaveValue("");
});

test("CreateGroupForm does not call onCreated when the request fails", async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: false,
    json: async () => ({ error: "Invalid" }),
  });
  vi.stubGlobal("fetch", fetchMock);
  const onCreated = vi.fn();

  render(<CreateGroupForm onCreated={onCreated} />);

  const input = screen.getByRole("textbox", { name: /group name/i });
  fireEvent.change(input, { target: { value: "New Group" } });
  fireEvent.click(screen.getByRole("button", { name: /create/i }));

  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  expect(onCreated).not.toHaveBeenCalled();
  expect(await screen.findByRole("alert")).toHaveTextContent("Invalid");
});

test("CreateGroupForm shows an error on a network failure and does not call onCreated", async () => {
  const fetchMock = vi.fn().mockRejectedValue(new Error("network down"));
  vi.stubGlobal("fetch", fetchMock);
  const onCreated = vi.fn();

  render(<CreateGroupForm onCreated={onCreated} />);

  const input = screen.getByRole("textbox", { name: /group name/i });
  fireEvent.change(input, { target: { value: "New Group" } });
  fireEvent.click(screen.getByRole("button", { name: /create/i }));

  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(onCreated).not.toHaveBeenCalled();
});
