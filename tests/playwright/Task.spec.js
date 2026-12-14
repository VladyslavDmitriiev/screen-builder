const { test, expect } = require("@playwright/test");
const moment = require("moment");
const Screens = require("../e2e/fixtures/webentry.json");
const SingleScreen = require("../e2e/fixtures/single_line_input.json");
const InterstitialScreen = require("../e2e/fixtures/interstitial_screen.json");
const {
  setupTaskPageInitScript,
  initializeTaskAndScreenRoutes,
  mockTask,
  mockTasks,
  emitSocketEvent,
  emitSocketEventNext
} = require("./helpers/taskPage");

const TASK_1_URL =
  "http://localhost:5173/api/1.1/tasks/1?include=data,user,draft,requestor,processRequest,component,screen,requestData,loopContext,bpmnTagName,interstitial,definition,nested,userRequestPermission,elementDestination";
const ACTIVE_TASKS_URL =
  "http://localhost:5173/api/1.1/tasks?user_id=1&status=ACTIVE&process_request_id=1&include_sub_tasks=1";

function baseOpenTask(overrides = {}) {
  return {
    id: 1,
    advanceStatus: "open",
    component: "task-screen",
    created_at: moment().toISOString(),
    completed_at: moment().toISOString(),
    due_at: moment().add(1, "day").toISOString(),
    user: {
      avatar: "",
      fullname: "Assigned User"
    },
    screen: Screens.screens[0],
    process_request: {
      id: 1,
      status: "ACTIVE",
      user: {
        avatar: "",
        fullname: "Requester User"
      }
    },
    process: {
      id: 1,
      name: "Process Name"
    },
    user_request_permission: [{ process_request_id: 1, allowed: true }],
    ...overrides
  };
}

function redirectOpenTask(overrides = {}) {
  return {
    id: 1,
    advanceStatus: "open",
    component: "task-screen",
    screen: SingleScreen.screens[0],
    process_request: {
      id: 1,
      status: "ACTIVE"
    },
    ...overrides
  };
}

/**
 * In standalone mode, window.ProcessMaker.apiClient.put() (src/main.js:290-298)
 * resolves in-memory without an HTTP PUT and triggers alert("Task Completed Successfully")
 * in TaskAssigned.vue:132 and TaskRedirect.vue:145. Waiting for and accepting the dialog
 * synchronizes submission deterministically.
 */
async function submitTaskAndAcceptAlert(page) {
  let alertMessage = null;
  const dialogHandled = new Promise((resolve) => {
    page.once("dialog", async (dialog) => {
      alertMessage = dialog.message();
      await dialog.accept();
      resolve();
    });
  });
  await page.getByRole("button", { name: "New Submit", exact: true }).click();
  await dialogHandled;
  expect(alertMessage).toBe("Task Completed Successfully");
}

test.describe("Task component", () => {
  test("In a webentry", async ({ page }) => {
    await setupTaskPageInitScript(page, {
      stubWebSocket: true,
      stubEcho: true
    });
    const res = await page.goto("/?scenario=WebEntry");
    expect(res.ok()).toBeTruthy();
  });

  test("Task inside a Request", async ({ page }) => {
    await initializeTaskAndScreenRoutes(page, "GET", TASK_1_URL, baseOpenTask());
    await setupTaskPageInitScript(page, {
      stubWebSocket: true,
      requestId: 1
    });

    await page.goto("/?scenario=TaskAssigned");

    await expect(page.locator("[data-cy=screen-field-firstname]")).toBeVisible();
    await expect(page.locator("[data-cy=screen-field-lastname]")).toBeVisible();
  });

  test("Completes the Task", async ({ page }) => {
    await initializeTaskAndScreenRoutes(
      page,
      "GET",
      TASK_1_URL,
      baseOpenTask({
        request_data: { firstname: "John", lastname: "Doe" }
      })
    );
    await setupTaskPageInitScript(page, {
      stubWebSocket: true,
      requestId: 1
    });

    await page.goto("/?scenario=TaskAssigned");
    await submitTaskAndAcceptAlert(page);

    await initializeTaskAndScreenRoutes(page, "GET", TASK_1_URL, {
      id: 1,
      advanceStatus: "completed",
      status: "CLOSED"
    });
    const reloadTaskRes = page.waitForResponse(
      (res) =>
        res.url().includes("/api/1.1/tasks/1") && res.request().method() === "GET"
    );
    await page.reload();
    await reloadTaskRes;

    await expect(page.locator("#tab-form > .card")).toContainText(
      "Task Completed"
    );
  });

  test("Progresses to the interstitial screen", async ({ page }) => {
    await initializeTaskAndScreenRoutes(
      page,
      "GET",
      TASK_1_URL,
      baseOpenTask({
        status: "ACTIVE",
        request_data: { firstname: "John", lastname: "Doe" },
        user_request_permission: undefined
      })
    );
    await setupTaskPageInitScript(page, {
      stubWebSocket: true,
      requestId: 1
    });

    await page.goto("/?scenario=TaskAssigned");
    await submitTaskAndAcceptAlert(page);

    const completedBodyRequest = {
      id: 1,
      advanceStatus: "completed",
      component: "task-screen",
      created_at: moment().toISOString(),
      completed_at: moment().toISOString(),
      due_at: moment().add(1, "day").toISOString(),
      status: "CLOSED",
      allow_interstitial: true,
      interstitial_screen: InterstitialScreen.screens[0],
      user: { avatar: "", fullname: "Assigned User" },
      data: [
        {
          id: 1,
          user_id: 1,
          process_id: 1,
          process_request_id: 1,
          subprocess_request_id: null,
          element_id: "node_4",
          element_type: "task",
          element_name: "Form Task",
          status: "ACTIVE",
          element_index: 0,
          subprocess_start_event_id: null,
          completed_at: null,
          due_at: "2023-02-18T17:54:15+00:00",
          due_notified: 0,
          initiated_at: null,
          riskchanges_at: "2023-02-17T19:54:15+00:00",
          created_at: "2023-02-15T17:54:15+00:00",
          updated_at: "2023-02-15T17:54:15+00:00",
          version_id: 3,
          version_type: "ProcessMaker\\Models\\ScreenVersion",
          advanceStatus: "open",
          process_request: {
            id: 1,
            process_id: 1,
            process_collaboration_id: null,
            user_id: 1,
            parent_request_id: null,
            participant_id: null,
            callable_id: "ProcessId",
            status: "ACTIVE",
            name: "simple",
            errors: null,
            completed_at: null,
            initiated_at: "2023-02-15T17:53:45+00:00",
            created_at: "2023-02-15T17:53:45+00:00",
            updated_at: "2023-02-15T17:54:15+00:00",
            process_version_id: 7,
            signal_events: []
          },
          user: {
            id: 1,
            email: "admin@processmaker.com",
            firstname: "Admin",
            lastname: "User",
            username: "admin",
            status: "ACTIVE",
            meta: null,
            is_administrator: true,
            active_at: "2023-02-15T17:54:05+00:00",
            created_at: "2023-02-10T14:03:26+00:00",
            updated_at: "2023-02-10T14:03:26+00:00",
            manager_id: null,
            fullname: "Admin User",
            avatar: ""
          }
        }
      ],
      screen: Screens.screens[0],
      process_request: {
        id: 1,
        status: "CLOSED",
        user: { avatar: "", fullname: "Requester User" }
      },
      process: { id: 1, name: "Process Name" },
      request_data: { firstname: "John", lastname: "Doe" }
    };

    await page.route("**/api/1.1/tasks**", async (route) => {
      if (route.request().method() !== "GET") {
        return route.fallback();
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(completedBodyRequest)
      });
    });
    await initializeTaskAndScreenRoutes(
      page,
      "GET",
      TASK_1_URL,
      completedBodyRequest
    );

    // Replaces cy.wait(2000) at Task.spec.js:328 with waitForResponse + auto-wait assertion
    const reloadTaskRes = page.waitForResponse(
      (res) =>
        res.url().includes("/api/1.1/tasks") && res.request().method() === "GET"
    );
    await page.reload();
    await reloadTaskRes;

    await expect(
      page.locator(".form-group > :nth-child(1) > div")
    ).toContainText("Please wait");
  });

  test("It updates the PM4ConfigOverrides", async ({ page }) => {
    await initializeTaskAndScreenRoutes(
      page,
      "GET",
      TASK_1_URL,
      baseOpenTask({
        status: "ACTIVE",
        request_data: { firstname: "John", lastname: "Doe" },
        user_request_permission: undefined
      })
    );
    await setupTaskPageInitScript(page, {
      stubWebSocket: true,
      requestId: 1,
      pm4ConfigOverrides: { getScreenEndpoint: "tasks/123/screens" }
    });

    await page.goto("/?scenario=TaskAssigned");

    await expect
      .poll(() =>
        page.evaluate(() => window.PM4ConfigOverrides.getScreenEndpoint)
      )
      .toBe("tasks/1/screens");
  });

  test("Task with display next assigned task checked with another pending task in same request should redirect to the next task of same request", async ({
    page
  }) => {
    await initializeTaskAndScreenRoutes(
      page,
      "GET",
      TASK_1_URL,
      redirectOpenTask()
    );

    await page.goto("/?scenario=TaskRedirect");
    await submitTaskAndAcceptAlert(page);

    await mockTask(page, TASK_1_URL, {
      status: "CLOSED",
      process_request_id: 2,
      id: 1,
      screen: SingleScreen.screens[0],
      allow_interstitial: true,
      interstitial_screen: InterstitialScreen.screens[0]
    });
    await mockTasks(page, ACTIVE_TASKS_URL, {
      status: "ACTIVE",
      taskId: 2,
      process_request_id: 2
    });
    await mockTask(
      page,
      "http://localhost:5173/api/1.1/tasks/2?include=data,user,draft,requestor,processRequest,component,screen,requestData,loopContext,bpmnTagName,interstitial,definition,nested,userRequestPermission,elementDestination",
      {
        status: "ACTIVE",
        process_request_id: 2,
        parent_request_id: 1,
        taskId: 2,
        screen: Screens.screens[0],
        allow_interstitial: false,
        interstitial_screen: null
      }
    );

    const task1Res = page.waitForResponse(
      (res) =>
        res.url().includes("/api/1.1/tasks/1") && res.request().method() === "GET"
    );
    await page.reload();
    await task1Res;
    await expect(page).toHaveURL("http://localhost:5173/tasks/2/edit");
  });

  test("Task with display next assigned task checked in subprocess and no pending task and status closed or open should redirect to parent requests", async ({
    page
  }) => {
    await initializeTaskAndScreenRoutes(
      page,
      "GET",
      TASK_1_URL,
      redirectOpenTask()
    );

    await page.goto("/?scenario=TaskRedirect");
    await submitTaskAndAcceptAlert(page);

    await mockTask(page, TASK_1_URL, {
      status: "CLOSED",
      process_request_id: 2,
      id: 1,
      screen: SingleScreen.screens[0],
      allow_interstitial: true,
      interstitial_screen: InterstitialScreen.screens[0],
      parent_request_id: 1
    });
    await mockTasks(page, ACTIVE_TASKS_URL, null);
    await mockTask(
      page,
      "http://localhost:5173/api/1.1/tasks/2?include=data,user,draft,requestor,processRequest,component,screen,requestData,loopContext,bpmnTagName,interstitial,definition,nested,userRequestPermission,elementDestination",
      {
        status: "ACTIVE",
        process_request_id: 2,
        taskId: 2,
        screen: Screens.screens[0],
        allow_interstitial: false,
        interstitial_screen: null
      }
    );

    // Replaces cy.wait(2000) at Task.spec.js:532 with waitForResponse + URL assertion
    const task1Res = page.waitForResponse(
      (res) =>
        res.url().includes("/api/1.1/tasks/1") && res.request().method() === "GET"
    );
    await page.reload();
    await task1Res;
    await expect(page).toHaveURL("http://localhost:5173/requests/1");
  });

  test("Task with display next assigned task checked in different process request should redirect to the next task of parent request", async ({
    page
  }) => {
    await initializeTaskAndScreenRoutes(
      page,
      "GET",
      TASK_1_URL,
      redirectOpenTask()
    );

    await page.goto("/?scenario=TaskRedirect");
    await submitTaskAndAcceptAlert(page);

    await mockTask(page, TASK_1_URL, {
      status: "CLOSED",
      process_request_id: 1,
      id: 1,
      screen: SingleScreen.screens[0],
      allow_interstitial: true,
      interstitial_screen: InterstitialScreen.screens[0]
    });
    await mockTasks(page, ACTIVE_TASKS_URL, {
      status: "ACTIVE",
      taskId: 2,
      process_request_id: 2
    });
    await mockTask(
      page,
      "http://localhost:5173/api/1.1/tasks/2?include=data,user,draft,requestor,processRequest,component,screen,requestData,loopContext,bpmnTagName,interstitial,definition,nested,userRequestPermission,elementDestination",
      {
        status: "ACTIVE",
        process_request_id: 1,
        taskId: 2,
        screen: Screens.screens[0],
        allow_interstitial: false,
        interstitial_screen: null
      }
    );

    const task1Res = page.waitForResponse(
      (res) =>
        res.url().includes("/api/1.1/tasks/1") && res.request().method() === "GET"
    );
    await page.reload();
    await task1Res;
    await expect(page).toHaveURL("http://localhost:5173/tasks/2/edit");
  });

  test("Task with display next assigned task unchecked should redirect to tasks list", async ({
    page
  }) => {
    await initializeTaskAndScreenRoutes(
      page,
      "GET",
      TASK_1_URL,
      redirectOpenTask()
    );

    await page.goto("/?scenario=TaskRedirect");
    await submitTaskAndAcceptAlert(page);

    await mockTask(page, TASK_1_URL, {
      status: "CLOSED",
      process_request_id: 1,
      id: 1,
      screen: SingleScreen.screens[0],
      allow_interstitial: false,
      interstitial_screen: null
    });

    await page.reload();
    await expect(page).toHaveURL("http://localhost:5173/tasks");
  });

  test("Process without pending task should redirect to request", async ({
    page
  }) => {
    await initializeTaskAndScreenRoutes(
      page,
      "GET",
      TASK_1_URL,
      redirectOpenTask()
    );

    await page.goto("/?scenario=TaskRedirect");
    await submitTaskAndAcceptAlert(page);

    await mockTask(page, TASK_1_URL, {
      status: "CLOSED",
      process_request_id: 1,
      id: 1,
      screen: SingleScreen.screens[0],
      allow_interstitial: true,
      interstitial_screen: InterstitialScreen.screens[0]
    });
    await mockTasks(page, ACTIVE_TASKS_URL);

    await emitSocketEvent(page, "ProcessMaker\\Events\\RedirectTo", {
      requestId: 1,
      event: "ACTIVITY_COMPLETED"
    });

    await expect(page).toHaveURL("http://localhost:5173/requests/1");
  });

  test("Subprocess without pending task should redirect to parent request", async ({
    page
  }) => {
    await initializeTaskAndScreenRoutes(
      page,
      "GET",
      TASK_1_URL,
      redirectOpenTask({
        process_request: {
          id: 2,
          status: "ACTIVE",
          parent_request_id: 1
        },
        user_request_permission: [{ process_request_id: 2, allowed: true }]
      })
    );

    await page.goto("/?scenario=TaskRedirect");
    await submitTaskAndAcceptAlert(page);

    await mockTask(page, TASK_1_URL, {
      status: "CLOSED",
      process_request_id: 2,
      parent_request_id: 3,
      id: 1,
      screen: SingleScreen.screens[0],
      allow_interstitial: true,
      interstitial_screen: InterstitialScreen.screens[0],
      user_request_permission: [
        { process_request_id: 3, allowed: true },
        { process_request_id: 2, allowed: true }
      ]
    });
    await mockTasks(page, ACTIVE_TASKS_URL);

    const task1Res = page.waitForResponse(
      (res) =>
        res.url().includes("/api/1.1/tasks/1") && res.request().method() === "GET"
    );
    await page.reload();
    await task1Res;
    await expect(page).toHaveURL("http://localhost:5173/requests/3");
  });

  test("Should display form fields and prevent redirect to next task when taskId is in activeTokens", async ({
    page
  }) => {
    await initializeTaskAndScreenRoutes(page, "GET", TASK_1_URL, baseOpenTask());
    await setupTaskPageInitScript(page, {
      stubWebSocket: false,
      requestId: 1
    });

    await page.goto("/?scenario=TaskAssigned");

    await expect(page.locator("[data-cy=screen-field-firstname]")).toBeVisible();
    await expect(page.locator("[data-cy=screen-field-lastname]")).toBeVisible();

    await emitSocketEventNext(page, "ProcessMaker\\Events\\RedirectTo", {
      params: {
        0: { nodeId: "node_2", tokenId: 2, userId: 1 },
        activeTokens: [1, 2, 3]
      },
      method: "redirectToTask"
    });

    await expect(page.locator("[data-cy=screen-field-firstname]")).toBeVisible();
    await expect(page.locator("[data-cy=screen-field-lastname]")).toBeVisible();
  });

  test("Should display form fields and prevent close subprocess task when taskId is in activeTokens", async ({
    page
  }) => {
    await initializeTaskAndScreenRoutes(page, "GET", TASK_1_URL, baseOpenTask());
    await setupTaskPageInitScript(page, {
      stubWebSocket: false,
      requestId: 1
    });

    await page.goto("/?scenario=TaskAssigned");

    await expect(page.locator("[data-cy=screen-field-firstname]")).toBeVisible();
    await expect(page.locator("[data-cy=screen-field-lastname]")).toBeVisible();

    await emitSocketEventNext(page, "ProcessMaker\\Events\\ProcessUpdated", {
      event: "ACTIVITY_COMPLETED",
      activeTokens: [1, 2, 3]
    });

    await expect(page.locator("[data-cy=screen-field-firstname]")).toBeVisible();
    await expect(page.locator("[data-cy=screen-field-lastname]")).toBeVisible();
  });

  test("Should display form fields and redirect to next task when taskId is not in activeTokens", async ({
    page
  }) => {
    await initializeTaskAndScreenRoutes(
      page,
      "GET",
      TASK_1_URL,
      baseOpenTask({
        user: { id: 1, avatar: "", fullname: "Assigned User" }
      })
    );
    await setupTaskPageInitScript(page, {
      stubWebSocket: false,
      requestId: 1
    });

    await page.goto("/?scenario=TaskAssigned");

    await expect(page.locator("[data-cy=screen-field-firstname]")).toBeVisible();
    await expect(page.locator("[data-cy=screen-field-lastname]")).toBeVisible();

    await emitSocketEventNext(page, "ProcessMaker\\Events\\RedirectTo", {
      params: {
        0: { nodeId: "node_2", tokenId: 2, userId: 1 },
        activeTokens: [2, 3]
      },
      method: "redirectToTask"
    });

    await expect(page.locator("[data-cy=screen-field-firstname]")).toHaveCount(
      0
    );
    await expect(page.locator("[data-cy=screen-field-lastname]")).toHaveCount(
      0
    );
  });
});
