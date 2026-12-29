import "@testing-library/jest-dom";
import { afterEach, expect, test, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import MembersPanel from "@/app/groups/[id]/MembersPanel";
import AddExpenseForm from "@/app/groups/[id]/AddExpenseForm";
import BalancesPanel from "@/app/groups/[id]/BalancesPanel";
import SettleUpForm from "@/app/groups/[id]/SettleUpForm";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

afterEach(() => {
  vi.unstubAllGlobals();
});

test("MembersPanel submits the entered email to the group's members endpoint", () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ group: {} }),
  });
  vi.stubGlobal("fetch", fetchMock);

  render(<MembersPanel groupId="g1" memberEmails={["alice@x.com"]} />);

  const input = screen.getByRole("textbox", { name: /email/i });
  fireEvent.change(input, { target: { value: "bob@x.com" } });
  fireEvent.click(screen.getByRole("button", { name: /add member/i }));

  expect(fetchMock).toHaveBeenCalledWith("/api/groups/g1/members", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "bob@x.com" }),
  });
});

test("AddExpenseForm shows a per-participant amount input when toggled to custom split", () => {
  render(<AddExpenseForm groupId="g1" currentUserEmail="alice@x.com" memberEmails={["alice@x.com", "bob@x.com"]} />);

  expect(screen.queryByLabelText("Amount for alice@x.com")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("radio", { name: /custom/i }));

  expect(screen.getByLabelText("Amount for alice@x.com")).toBeInTheDocument();
  expect(screen.getByLabelText("Amount for bob@x.com")).toBeInTheDocument();
});

test("AddExpenseForm submits splitType and customShares for a custom split", () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ expense: {} }),
  });
  vi.stubGlobal("fetch", fetchMock);

  render(<AddExpenseForm groupId="g1" currentUserEmail="alice@x.com" memberEmails={["alice@x.com", "bob@x.com"]} />);

  fireEvent.change(screen.getByLabelText(/description/i), { target: { value: "Dinner" } });
  fireEvent.change(screen.getByLabelText(/^amount$/i), { target: { value: "10.00" } });
  fireEvent.click(screen.getByRole("radio", { name: /custom/i }));

  fireEvent.change(screen.getByLabelText("Amount for alice@x.com"), { target: { value: "6.00" } });
  fireEvent.change(screen.getByLabelText("Amount for bob@x.com"), { target: { value: "4.00" } });

  fireEvent.click(screen.getByRole("button", { name: /add expense/i }));

  expect(fetchMock).toHaveBeenCalledWith("/api/groups/g1/expenses", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      description: "Dinner",
      amountCents: 1000,
      paidByEmail: "alice@x.com",
      splitType: "custom",
      participantEmails: ["alice@x.com", "bob@x.com"],
      customShares: { "alice@x.com": 600, "bob@x.com": 400 },
    }),
  });
});

test("AddExpenseForm omits customShares for an equal split", () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ expense: {} }),
  });
  vi.stubGlobal("fetch", fetchMock);

  render(<AddExpenseForm groupId="g1" currentUserEmail="alice@x.com" memberEmails={["alice@x.com", "bob@x.com"]} />);

  fireEvent.change(screen.getByLabelText(/description/i), { target: { value: "Lunch" } });
  fireEvent.change(screen.getByLabelText(/^amount$/i), { target: { value: "12.50" } });

  fireEvent.click(screen.getByRole("button", { name: /add expense/i }));

  expect(fetchMock).toHaveBeenCalledWith("/api/groups/g1/expenses", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      description: "Lunch",
      amountCents: 1250,
      paidByEmail: "alice@x.com",
      splitType: "equal",
      participantEmails: ["alice@x.com", "bob@x.com"],
    }),
  });
});

test("BalancesPanel renders each simplified debt as an owes line", () => {
  render(
    <BalancesPanel
      simplifiedDebts={[{ from: "alice@x.com", to: "bob@x.com", amountCents: 1234 }]}
    />,
  );

  expect(screen.getByRole("listitem")).toHaveTextContent("alice@x.com owes bob@x.com $12.34");
});

test("MembersPanel shows an error on a failed submission", async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: false,
    json: async () => ({ error: "Already a member" }),
  });
  vi.stubGlobal("fetch", fetchMock);

  render(<MembersPanel groupId="g1" memberEmails={["alice@x.com"]} />);

  fireEvent.change(screen.getByRole("textbox", { name: /email/i }), {
    target: { value: "alice@x.com" },
  });
  fireEvent.click(screen.getByRole("button", { name: /add member/i }));

  expect(await screen.findByRole("alert")).toHaveTextContent("Already a member");
});

test("MembersPanel shows an error when the request throws", async () => {
  const fetchMock = vi.fn().mockRejectedValue(new Error("network down"));
  vi.stubGlobal("fetch", fetchMock);

  render(<MembersPanel groupId="g1" memberEmails={["alice@x.com"]} />);

  fireEvent.change(screen.getByRole("textbox", { name: /email/i }), {
    target: { value: "bob@x.com" },
  });
  fireEvent.click(screen.getByRole("button", { name: /add member/i }));

  expect(await screen.findByRole("alert")).toBeInTheDocument();
});

test("AddExpenseForm defaults the payer to the current user, submits a chosen payer, then resets", async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ expense: {} }),
  });
  vi.stubGlobal("fetch", fetchMock);

  render(
    <AddExpenseForm
      groupId="g1"
      currentUserEmail="bob@x.com"
      memberEmails={["alice@x.com", "bob@x.com", "carol@x.com"]}
    />,
  );

  const payer = screen.getByLabelText(/^paid by$/i);
  expect(payer).toHaveValue("bob@x.com");

  fireEvent.change(payer, { target: { value: "carol@x.com" } });
  fireEvent.change(screen.getByLabelText(/^amount$/i), { target: { value: "9.00" } });
  fireEvent.click(screen.getByRole("button", { name: /add expense/i }));

  expect(JSON.parse(fetchMock.mock.calls[0][1].body).paidByEmail).toBe("carol@x.com");
  await waitFor(() => expect(payer).toHaveValue("bob@x.com"));
});

test("AddExpenseForm shows an error and does not submit when the amount is invalid", async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);

  render(<AddExpenseForm groupId="g1" currentUserEmail="alice@x.com" memberEmails={["alice@x.com", "bob@x.com"]} />);

  fireEvent.change(screen.getByLabelText(/description/i), { target: { value: "Dinner" } });
  fireEvent.change(screen.getByLabelText(/^amount$/i), { target: { value: "1,234.56" } });

  fireEvent.click(screen.getByRole("button", { name: /add expense/i }));

  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(fetchMock).not.toHaveBeenCalled();
});

test("AddExpenseForm shows an error on a failed submission", async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: false,
    json: async () => ({ error: "Too many requests" }),
  });
  vi.stubGlobal("fetch", fetchMock);

  render(<AddExpenseForm groupId="g1" currentUserEmail="alice@x.com" memberEmails={["alice@x.com", "bob@x.com"]} />);

  fireEvent.change(screen.getByLabelText(/description/i), { target: { value: "Dinner" } });
  fireEvent.change(screen.getByLabelText(/^amount$/i), { target: { value: "10.00" } });
  fireEvent.click(screen.getByRole("button", { name: /add expense/i }));

  expect(await screen.findByRole("alert")).toHaveTextContent("Too many requests");
});

test("AddExpenseForm treats a blank custom-share field as 0 cents instead of rejecting it", () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ expense: {} }),
  });
  vi.stubGlobal("fetch", fetchMock);

  render(<AddExpenseForm groupId="g1" currentUserEmail="alice@x.com" memberEmails={["alice@x.com", "bob@x.com"]} />);

  fireEvent.change(screen.getByLabelText(/description/i), { target: { value: "Dinner" } });
  fireEvent.change(screen.getByLabelText(/^amount$/i), { target: { value: "10.00" } });
  fireEvent.click(screen.getByRole("radio", { name: /custom/i }));

  fireEvent.change(screen.getByLabelText("Amount for alice@x.com"), { target: { value: "10.00" } });
  // Bob's field is left blank.

  fireEvent.click(screen.getByRole("button", { name: /add expense/i }));

  expect(fetchMock).toHaveBeenCalledWith("/api/groups/g1/expenses", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      description: "Dinner",
      amountCents: 1000,
      paidByEmail: "alice@x.com",
      splitType: "custom",
      participantEmails: ["alice@x.com", "bob@x.com"],
      customShares: { "alice@x.com": 1000, "bob@x.com": 0 },
    }),
  });
});

test("AddExpenseForm reflects a newly-added member's checkbox when remounted with fresh memberEmails (simulating the page.tsx key change)", () => {
  const { rerender } = render(
    <AddExpenseForm key="alice@x.com" groupId="g1" currentUserEmail="alice@x.com" memberEmails={["alice@x.com"]} />,
  );

  expect(screen.queryByText("bob@x.com")).not.toBeInTheDocument();

  rerender(
    <AddExpenseForm key="alice@x.com,bob@x.com" groupId="g1" currentUserEmail="alice@x.com" memberEmails={["alice@x.com", "bob@x.com"]} />,
  );

  const bobCheckbox = screen.getByRole("checkbox", { name: "bob@x.com" });
  expect(bobCheckbox).toBeInTheDocument();
  expect(bobCheckbox).toBeChecked();
});

test("SettleUpForm shows an error and does not submit when the amount is invalid", async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);

  render(<SettleUpForm groupId="g1" memberEmails={["alice@x.com", "bob@x.com"]} />);

  fireEvent.change(screen.getByLabelText(/^amount$/i), { target: { value: "12abc" } });
  fireEvent.click(screen.getByRole("button", { name: /settle up/i }));

  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(fetchMock).not.toHaveBeenCalled();
});

test("SettleUpForm shows an error on a failed submission", async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: false,
    json: async () => ({ error: "Cannot settle up with yourself" }),
  });
  vi.stubGlobal("fetch", fetchMock);

  render(<SettleUpForm groupId="g1" memberEmails={["alice@x.com", "bob@x.com"]} />);

  fireEvent.change(screen.getByLabelText(/^amount$/i), { target: { value: "25.00" } });
  fireEvent.click(screen.getByRole("button", { name: /settle up/i }));

  expect(await screen.findByRole("alert")).toHaveTextContent("Cannot settle up with yourself");
});

test("SettleUpForm submits fromEmail, toEmail, and amountCents", () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ settlement: {} }),
  });
  vi.stubGlobal("fetch", fetchMock);

  render(<SettleUpForm groupId="g1" memberEmails={["alice@x.com", "bob@x.com"]} />);

  fireEvent.change(screen.getByLabelText(/^from$/i), { target: { value: "bob@x.com" } });
  fireEvent.change(screen.getByLabelText(/^to$/i), { target: { value: "alice@x.com" } });
  fireEvent.change(screen.getByLabelText(/^amount$/i), { target: { value: "25.00" } });

  fireEvent.click(screen.getByRole("button", { name: /settle up/i }));

  expect(fetchMock).toHaveBeenCalledWith("/api/groups/g1/settlements", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ fromEmail: "bob@x.com", toEmail: "alice@x.com", amountCents: 2500 }),
  });
});

// Regression test for a bug the final whole-branch review's fix wave
// introduced and a re-review caught: app/groups/[id]/page.tsx renders
// AddExpenseForm and SettleUpForm as siblings under one parent, each keyed
// by the group's member list so a membership change remounts them with
// fresh state. Giving both siblings the *same* key string (even though
// they're different component types) breaks React's reconciliation of the
// children array — a stale AddExpenseForm is left mounted alongside the
// fresh one instead of being replaced. The fix is prefixing each sibling's
// key distinctly (`expense-${membersKey}` / `settle-${membersKey}`,
// matching page.tsx). This test reproduces the real sibling structure and
// proves a membership change leaves exactly one of each form, not two.
test("AddExpenseForm and SettleUpForm remount cleanly as keyed siblings when membership changes", () => {
  const membersKey1 = "alice@x.com";
  const membersKey2 = "alice@x.com,bob@x.com";

  const { rerender } = render(
    <>
      <AddExpenseForm
        key={`expense-${membersKey1}`}
        groupId="g1"
        currentUserEmail="alice@x.com"
        memberEmails={["alice@x.com"]}
      />
      <SettleUpForm key={`settle-${membersKey1}`} groupId="g1" memberEmails={["alice@x.com"]} />
    </>,
  );

  rerender(
    <>
      <AddExpenseForm
        key={`expense-${membersKey2}`}
        groupId="g1"
        currentUserEmail="alice@x.com"
        memberEmails={["alice@x.com", "bob@x.com"]}
      />
      <SettleUpForm
        key={`settle-${membersKey2}`}
        groupId="g1"
        memberEmails={["alice@x.com", "bob@x.com"]}
      />
    </>,
  );

  // Exactly one AddExpenseForm checkbox label and one payer <option> for bob,
  // and one <option> for bob in each of SettleUpForm's two selects (from/to)
  // — four total, not eight. A stale leftover form (the bug this guards against) would double
  // every one of these counts.
  expect(screen.getAllByText("bob@x.com")).toHaveLength(4);
  expect(screen.getAllByRole("button", { name: /add expense/i })).toHaveLength(1);
  expect(screen.getAllByRole("button", { name: /settle up/i })).toHaveLength(1);
});

test("group components show names, fall back to email, and still submit emails", () => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
  vi.stubGlobal("fetch", fetchMock);
  const memberEmails = ["alice@x.com", "bob@x.com"];
  const displayNames = { "alice@x.com": "Alice Perera" };

  const { unmount } = render(
    <>
      <MembersPanel groupId="g1" memberEmails={memberEmails} displayNames={displayNames} />
      <BalancesPanel
        simplifiedDebts={[{ from: "alice@x.com", to: "bob@x.com", amountCents: 500 }]}
        displayNames={displayNames}
      />
    </>,
  );
  expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
    "Alice Perera",
    "bob@x.com",
    "Alice Perera owes bob@x.com $5.00",
  ]);
  unmount();

  const form = render(
    <AddExpenseForm
      groupId="g1"
      currentUserEmail="alice@x.com"
      memberEmails={memberEmails}
      displayNames={displayNames}
    />,
  );
  expect(screen.getByRole("option", { name: "Alice Perera (you)" })).toBeInTheDocument();
  expect(screen.getByRole("checkbox", { name: "Alice Perera" })).toBeChecked();
  fireEvent.change(screen.getByLabelText(/^amount$/i), { target: { value: "5" } });
  fireEvent.click(screen.getByRole("button", { name: /add expense/i }));
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
    paidByEmail: "alice@x.com",
    participantEmails: memberEmails,
  });
  form.unmount();

  render(<SettleUpForm groupId="g1" memberEmails={memberEmails} displayNames={displayNames} />);
  expect(screen.getAllByRole("option", { name: "Alice Perera" })).toHaveLength(2);
  expect(screen.getByLabelText(/^from$/i)).toHaveValue("alice@x.com");
});
