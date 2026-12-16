// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "./route";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "session-token" }) }),
}));

afterEach(() => vi.unstubAllGlobals());

describe("backend proxy with async route params", () => {
  it("forwards the path, query, and session to the backend", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ data: [] }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(
      new NextRequest("http://localhost/api/backend/projects?page=2"),
      { params: Promise.resolve({ path: ["projects"] }) },
    );

    expect(response.status).toBe(200);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8080/api/v1/projects?page=2");
    expect(options.headers.get("authorization")).toBe("Bearer session-token");
    expect(options.headers.has("cookie")).toBe(false);
    expect(options.cache).toBe("no-store");
  });

  it("keeps the login token in an HTTP-only cookie and out of the response body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          data: { access_token: "new-token", user: { id: "1" } },
        }),
      ),
    );

    const response = await POST(
      new NextRequest("http://localhost/api/backend/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: "owner@example.com",
          password: "secret",
        }),
      }),
      { params: Promise.resolve({ path: ["auth", "login"] }) },
    );

    expect(await response.json()).toEqual({ data: { user: { id: "1" } } });
    expect(response.cookies.get("tracklume_session")).toMatchObject({
      value: "new-token",
      httpOnly: true,
      sameSite: "lax",
    });
  });

  it("clears the session on logout without forwarding the request", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(
      new NextRequest("http://localhost/api/backend/auth/logout", {
        method: "POST",
      }),
      { params: Promise.resolve({ path: ["auth", "logout"] }) },
    );

    expect(response.status).toBe(200);
    expect(response.cookies.get("tracklume_session")?.value).toBe("");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
