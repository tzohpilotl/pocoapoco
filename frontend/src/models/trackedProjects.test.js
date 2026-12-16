import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("mithril", () => ({ default: { request: vi.fn() } }));
vi.mock("../config", () => ({ API_BASE_URL: "http://localhost:4000" }));

import m from "mithril";
import TrackedProjects from "./trackedProjects";

describe("TrackedProjects", () => {
  beforeEach(() => {
    TrackedProjects.list = [];
    vi.clearAllMocks();
  });

  it("starts with an empty list", () => {
    expect(TrackedProjects.list).toEqual([]);
  });

  it("loads projects from the API into list", async () => {
    const projects = [
      { id: "1", name: "Acme Corp", description: "Backend engineer role", projectStatusId: 2 },
    ];
    m.request.mockResolvedValue(projects);

    await TrackedProjects.load();

    expect(m.request).toHaveBeenCalledWith({
      method: "GET",
      url: "http://localhost:4000/projects",
      withCredentials: true,
    });
    expect(TrackedProjects.list).toEqual(projects);
  });

  it("propagates a request failure without mutating list", async () => {
    const error = new Error("network down");
    m.request.mockRejectedValue(error);

    await expect(TrackedProjects.load()).rejects.toThrow("network down");
    expect(TrackedProjects.list).toEqual([]);
  });

  it("rejects a non-array response without mutating list", async () => {
    m.request.mockResolvedValue({ not: "an array" });

    await expect(TrackedProjects.load()).rejects.toThrow("Invalid projects response");
    expect(TrackedProjects.list).toEqual([]);
  });

  it("rejects a response with malformed project entries", async () => {
    m.request.mockResolvedValue([{ id: "1" /* missing name */ }]);

    await expect(TrackedProjects.load()).rejects.toThrow("Invalid projects response");
    expect(TrackedProjects.list).toEqual([]);
  });

  it("creates a project with its available-status set then reloads the list", async () => {
    const created = { id: "9", name: "New Co", description: "Role", projectStatusId: "s1" };
    const reloaded = [{ id: "9", name: "New Co", description: "Role", projectStatusId: "s1" }];
    m.request.mockResolvedValueOnce(created); // POST /projects
    m.request.mockResolvedValueOnce(reloaded); // GET /projects reload

    await TrackedProjects.create({
      name: "New Co",
      description: "Role",
      projectStatusIds: ["s1", "s2"],
    });

    expect(m.request).toHaveBeenNthCalledWith(1, {
      method: "POST",
      url: "http://localhost:4000/projects",
      withCredentials: true,
      body: { name: "New Co", description: "Role", projectStatusIds: ["s1", "s2"] },
    });
    expect(m.request).toHaveBeenNthCalledWith(2, {
      method: "GET",
      url: "http://localhost:4000/projects",
      withCredentials: true,
    });
    expect(TrackedProjects.list).toEqual(reloaded);
  });

  it("does not reload the list if the create request fails", async () => {
    m.request.mockRejectedValueOnce(new Error("create failed"));

    await expect(
      TrackedProjects.create({ name: "New Co", projectStatusIds: ["s1"] }),
    ).rejects.toThrow("create failed");

    expect(m.request).toHaveBeenCalledTimes(1);
    expect(TrackedProjects.list).toEqual([]);
  });

  it("changes a project's current status then reloads the list", async () => {
    const reloaded = [{ id: "9", name: "New Co", projectStatusId: "s2" }];
    m.request.mockResolvedValueOnce({}); // PATCH /projects/9/status
    m.request.mockResolvedValueOnce(reloaded); // GET /projects reload

    await TrackedProjects.changeStatus("9", "s2");

    expect(m.request).toHaveBeenNthCalledWith(1, {
      method: "PATCH",
      url: "http://localhost:4000/projects/9/status",
      withCredentials: true,
      body: { projectStatusId: "s2" },
    });
    expect(m.request).toHaveBeenNthCalledWith(2, {
      method: "GET",
      url: "http://localhost:4000/projects",
      withCredentials: true,
    });
    expect(TrackedProjects.list).toEqual(reloaded);
  });

  it("does not reload the list if the status change fails", async () => {
    m.request.mockRejectedValueOnce(new Error("change failed"));

    await expect(TrackedProjects.changeStatus("9", "s2")).rejects.toThrow("change failed");

    expect(m.request).toHaveBeenCalledTimes(1);
    expect(TrackedProjects.list).toEqual([]);
  });

  it("deletes a project, then reloads the list", async () => {
    const reloaded = [{ id: "10", name: "Other" }];
    m.request.mockResolvedValueOnce(undefined).mockResolvedValueOnce(reloaded);

    await TrackedProjects.remove("9");

    expect(m.request).toHaveBeenNthCalledWith(1, {
      method: "DELETE",
      url: "http://localhost:4000/projects/9",
      withCredentials: true,
    });
    expect(m.request).toHaveBeenNthCalledWith(2, {
      method: "GET",
      url: "http://localhost:4000/projects",
      withCredentials: true,
    });
    expect(TrackedProjects.list).toEqual(reloaded);
  });

  it("does not reload the list if the delete fails", async () => {
    m.request.mockRejectedValueOnce(new Error("delete failed"));

    await expect(TrackedProjects.remove("9")).rejects.toThrow("delete failed");

    expect(m.request).toHaveBeenCalledTimes(1);
  });
});
