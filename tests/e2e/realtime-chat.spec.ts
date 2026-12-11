// SPDX-License-Identifier: MIT
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, type Page, test } from "@playwright/test";

interface TestAccount {
  id: string;
  email: string;
  username: string;
  displayName: string;
  password: string;
}

function createAdminClient(): SupabaseClient {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!supabaseUrl || !secretKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set in the environment for E2E tests.",
    );
  }
  return createClient(supabaseUrl, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

async function createConfirmedUser(
  admin: SupabaseClient,
  params: {
    email: string;
    username: string;
    displayName: string;
    password: string;
  },
): Promise<TestAccount> {
  const { data, error } = await admin.auth.admin.createUser({
    email: params.email,
    password: params.password,
    email_confirm: true,
    user_metadata: {
      username: params.username,
      display_name: params.displayName,
    },
  });

  if (error || !data.user) {
    throw new Error(`Failed to create E2E user ${params.username}: ${error?.message}`);
  }

  return {
    id: data.user.id,
    email: params.email,
    username: params.username,
    displayName: params.displayName,
    password: params.password,
  };
}

async function loginViaUi(
  page: Page,
  identifier: string,
  password: string,
): Promise<void> {
  await page.goto("/login");
  await page.locator("#login-identifier").fill(identifier);
  await page.locator("#login-password").fill(password);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/chat$/, { timeout: 20_000 });
}

test.describe("2-account realtime chat flow", () => {
  test.setTimeout(120_000);

  const runId = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  let admin: SupabaseClient;
  let userA: TestAccount;
  let userB: TestAccount;
  let userC: TestAccount;
  let createdThreadId: string | null = null;

  test.beforeAll(async () => {
    admin = createAdminClient();
    const password = "E2eTestPassword#2026";

    userA = await createConfirmedUser(admin, {
      email: `e2e_a_${runId}@example.com`,
      username: `e2e_a_${runId}`,
      displayName: `E2E User A ${runId}`,
      password,
    });
    userB = await createConfirmedUser(admin, {
      email: `e2e_b_${runId}@example.com`,
      username: `e2e_b_${runId}`,
      displayName: `E2E User B ${runId}`,
      password,
    });
    userC = await createConfirmedUser(admin, {
      email: `e2e_c_${runId}@example.com`,
      username: `e2e_c_${runId}`,
      displayName: `E2E Outsider ${runId}`,
      password,
    });
  });

  test.afterAll(async () => {
    if (!admin) return;
    if (createdThreadId) {
      await admin.from("threads").delete().eq("id", createdThreadId);
    }
    for (const account of [userA, userB, userC]) {
      if (account?.id) {
        await admin.auth.admin.deleteUser(account.id);
      }
    }
  });

  test("Account A and B chat, react, unsend in realtime, and outsider C is blocked", async ({
    browser,
  }) => {
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    try {
      // 1. Both Account A and Account B log in cleanly
      await Promise.all([
        loginViaUi(pageA, userA.username, userA.password),
        loginViaUi(pageB, userB.username, userB.password),
      ]);

      // 2. Account A navigates to /chat/new, finds Account B by username, and starts 1-1 chat
      await pageA.goto("/chat/new");
      await pageA.getByLabel("Tìm người nhận", { exact: true }).fill(userB.username);
      const userBResult = pageA.getByRole("button", {
        name: new RegExp(userB.displayName),
      });
      await expect(userBResult).toBeVisible({ timeout: 15_000 });
      await userBResult.click();

      await pageA.getByRole("button", { name: "Bắt đầu trò chuyện" }).click();
      await expect(pageA).toHaveURL(/\/chat\/[0-9a-f-]{36}$/, { timeout: 20_000 });

      const threadMatch = pageA.url().match(/\/chat\/([0-9a-f-]{36})$/);
      expect(threadMatch?.[1]).toBeTruthy();
      createdThreadId = threadMatch![1]!;

      // 3. Account A sends a realtime message
      const msgFromA = `Xin chào realtime từ A (${runId})`;
      const composerA = pageA.getByLabel("Nội dung tin nhắn", { exact: true });
      await composerA.fill(msgFromA);
      await composerA.press("Enter");

      const rowAInPageA = pageA
        .locator('[id^="msg-"]')
        .filter({ hasText: msgFromA })
        .first();
      await expect(rowAInPageA).toBeVisible({ timeout: 15_000 });
      await expect(rowAInPageA).toContainText("Đã gửi", { timeout: 15_000 });

      // Account B sees the incoming thread under "Tin nhắn đang chờ" and opens it
      await pageB.getByRole("button", { name: "Menu tùy chọn" }).click();
      await pageB.getByRole("menuitem", { name: /Tin nhắn đang chờ/ }).click();

      const threadLinkForB = pageB.getByRole("link", {
        name: new RegExp(userA.displayName),
      });
      await expect(threadLinkForB).toBeVisible({ timeout: 20_000 });
      await threadLinkForB.click();
      await expect(pageB).toHaveURL(new RegExp(`/chat/${createdThreadId}$`), {
        timeout: 15_000,
      });

      const rowAInPageB = pageB
        .locator('[id^="msg-"]')
        .filter({ hasText: msgFromA })
        .first();
      await expect(rowAInPageB).toBeVisible({ timeout: 15_000 });

      // Account B accepts the pending message request
      const acceptButton = pageB.getByRole("button", { name: "Chấp nhận" });
      await expect(acceptButton).toBeVisible({ timeout: 10_000 });
      await acceptButton.click();
      await expect(acceptButton).toBeHidden({ timeout: 15_000 });

      // Account B replies with text and reacts with an emoji
      const msgFromB = `Chào A, đã nhận tin (${runId})`;
      const composerB = pageB.getByLabel("Nội dung tin nhắn", { exact: true });
      await composerB.fill(msgFromB);
      await composerB.press("Enter");

      await expect(
        pageB.locator('[id^="msg-"]').filter({ hasText: msgFromB }).first(),
      ).toBeVisible({ timeout: 15_000 });

      await rowAInPageB.hover();
      await rowAInPageB.getByRole("button", { name: "Thả cảm xúc" }).click();
      await rowAInPageB.getByRole("button", { name: "Thả cảm xúc ❤️" }).click();
      await expect(rowAInPageB.getByLabel("Xem danh sách cảm xúc")).toContainText("❤️", {
        timeout: 15_000,
      });

      // 4. Account A receives Account B's reply & reaction in realtime without reload
      await expect(
        pageA.locator('[id^="msg-"]').filter({ hasText: msgFromB }).first(),
      ).toBeVisible({ timeout: 20_000 });
      await expect(rowAInPageA.getByLabel("Xem danh sách cảm xúc")).toContainText("❤️", {
        timeout: 20_000,
      });

      // Account A unsends its own message and verifies unsent state on both sides
      await rowAInPageA.hover();
      await rowAInPageA
        .getByRole("button", { name: "Thao tác khác với tin nhắn" })
        .click();
      await pageA.getByRole("menuitem", { name: "Thu hồi với mọi người" }).click();

      await expect(
        pageA
          .locator('[id^="msg-"]')
          .filter({ hasText: "Bạn đã thu hồi một tin nhắn" })
          .first(),
      ).toBeVisible({ timeout: 15_000 });
      await expect(
        pageB
          .locator('[id^="msg-"]')
          .filter({ hasText: "Tin nhắn đã được thu hồi" })
          .first(),
      ).toBeVisible({ timeout: 20_000 });

      // 5. Account C (outsider) cannot read /chat/<threadId>
      const contextC = await browser.newContext();
      const pageC = await contextC.newPage();
      try {
        await loginViaUi(pageC, userC.username, userC.password);
        const response = await pageC.goto(`/chat/${createdThreadId}`);
        expect(response?.status()).toBe(404);
        await expect(pageC.getByText(msgFromB)).toBeHidden();
      } finally {
        await contextC.close();
      }
    } finally {
      await contextA.close();
      await contextB.close();
    }
  });
});
