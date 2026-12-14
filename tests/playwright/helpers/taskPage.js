const moment = require("moment");

/**
 * Reusable init-script helper consolidating all 5 WebSocket stubs,
 * <meta name="request-id" content="1"> injection, and optional
 * window.Echo / window.PM4ConfigOverrides setup from tests/e2e/specs/Task.spec.js.
 */
async function setupTaskPageInitScript(
  page,
  {
    stubWebSocket = true,
    stubEcho = false,
    requestId = null,
    pm4ConfigOverrides = null
  } = {}
) {
  await page.addInitScript(
    ({ stubWebSocket, stubEcho, requestId, pm4ConfigOverrides }) => {
      if (stubWebSocket) {
        class MockWebSocket {
          constructor(url) {
            this.url = url;
            this.onclose = null;
            this.onopen = null;
          }
          close() {}
          send() {}
        }
        window.WebSocket = MockWebSocket;
      }

      if (stubEcho) {
        window.Echo = {};
      }

      if (pm4ConfigOverrides) {
        window.PM4ConfigOverrides = pm4ConfigOverrides;
      }

      if (requestId !== null) {
        const injectMeta = () => {
          if (
            document.head &&
            !document.head.querySelector('meta[name="request-id"]')
          ) {
            const meta = document.createElement("meta");
            meta.setAttribute("name", "request-id");
            meta.setAttribute("content", String(requestId));
            document.head.appendChild(meta);
          }
        };
        if (document.head) {
          injectMeta();
        } else {
          document.addEventListener("DOMContentLoaded", injectMeta, {
            once: true
          });
        }
      }
    },
    { stubWebSocket, stubEcho, requestId, pm4ConfigOverrides }
  );
}

async function initializeTaskAndScreenRoutes(page, method, url, response) {
  const taskUrl = url.replace(",screen,", ",").replace(",nested,", ",");
  const screenUrl = url.replace(/\?.*$/, "/screen?include=screen,nested");

  await page.route(taskUrl, async (route) => {
    if (route.request().method() !== method) {
      return route.fallback();
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(response)
    });
  });

  await page.route(screenUrl, async (route) => {
    if (route.request().method() !== method) {
      return route.fallback();
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(response.screen || {})
    });
  });
}

async function mockTask(page, url, responseData) {
  await initializeTaskAndScreenRoutes(page, "GET", url, {
    id: responseData.id,
    advanceStatus: "completed",
    component: "task-screen",
    status: responseData.status,
    allow_interstitial: responseData.allow_interstitial,
    interstitial_screen: responseData.interstitial_screen,
    screen: responseData.screen,
    process_request: {
      id: 1,
      parent_request_id: responseData.parent_request_id,
      status: responseData.status
    },
    user_request_permission: responseData.user_request_permission
  });
}

async function mockTasks(page, url, responseData = null) {
  const payload = responseData
    ? {
        data: [
          {
            id: responseData.taskId,
            advanceStatus: "open",
            process_id: 1,
            process_request_id: responseData.process_request_id,
            subprocess_request_id: 1,
            status: responseData.status,
            completed_at: null,
            due_at: moment().add(1, "day").toISOString(),
            due_notified: 0,
            process_request: {
              id: 1,
              status: responseData.status
            }
          }
        ]
      }
    : { data: [] };

  // Match prefix because src/components/task.vue:563 appends `&t=${Date.now()}` when !window.Cypress
  await page.route((reqUrl) => reqUrl.href.startsWith(url), async (route) => {
    if (route.request().method() !== "GET") {
      return route.fallback();
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(payload)
    });
  });
}

async function emitSocketEvent(page, event, body) {
  await page.evaluate(
    ([ev, payload]) => {
      window.Echo.eventMocks(ev, payload);
    },
    [event, body]
  );
}

async function emitSocketEventNext(page, event, body) {
  await page.evaluate(
    ([ev, payload]) => {
      window.Echo.eventMockNext(ev, payload);
    },
    [event, body]
  );
}

module.exports = {
  setupTaskPageInitScript,
  initializeTaskAndScreenRoutes,
  mockTask,
  mockTasks,
  emitSocketEvent,
  emitSocketEventNext
};
