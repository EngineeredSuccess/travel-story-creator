import { describe, expect, it, beforeEach } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import { getDb, createProject, getUserProjects, deleteProject } from "./db";

type AuthenticatedUser = NonNullable<TrpcContext["user"]>;

function createAuthContext(userId: number = 1): TrpcContext {
  const user: AuthenticatedUser = {
    id: userId,
    openId: "test-user-" + userId,
    email: "test@example.com",
    name: "Test User",
    loginMethod: "manus",
    role: "user",
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };

  const ctx: TrpcContext = {
    user,
    req: {
      protocol: "https",
      headers: {},
    } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };

  return ctx;
}

describe("Projects API", () => {
  it("should create a new project", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);

    const project = await caller.projects.create({
      title: "Test Vacation Project",
    });

    expect(project).toBeDefined();
    expect(project.title).toBe("Test Vacation Project");
    expect(project.userId).toBe(ctx.user!.id);
    expect(project.status).toBe("draft");

    // Cleanup
    await deleteProject(project.id);
  });

  it("should list user projects", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);

    // Create a test project
    const project = await createProject({
      userId: ctx.user!.id,
      title: "Test Project for List",
      status: "draft",
    });

    const projects = await caller.projects.list();

    expect(Array.isArray(projects)).toBe(true);
    expect(projects.length).toBeGreaterThan(0);
    expect(projects.some((p) => p.id === project.id)).toBe(true);

    // Cleanup
    await deleteProject(project.id);
  });

  it("should get project details", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);

    // Create a test project
    const project = await createProject({
      userId: ctx.user!.id,
      title: "Test Project Details",
      status: "draft",
    });

    const details = await caller.projects.get({ projectId: project.id });

    expect(details).toBeDefined();
    expect(details.project.id).toBe(project.id);
    expect(details.project.title).toBe("Test Project Details");
    expect(Array.isArray(details.mediaFiles)).toBe(true);

    // Cleanup
    await deleteProject(project.id);
  });

  it("should delete a project", async () => {
    const ctx = createAuthContext();
    const caller = appRouter.createCaller(ctx);

    // Create a test project
    const project = await createProject({
      userId: ctx.user!.id,
      title: "Test Project to Delete",
      status: "draft",
    });

    const result = await caller.projects.delete({ projectId: project.id });

    expect(result.success).toBe(true);

    // Verify deletion
    const projects = await getUserProjects(ctx.user!.id);
    expect(projects.some((p) => p.id === project.id)).toBe(false);
  });

  it("should not allow access to other user's projects", async () => {
    const ctx1 = createAuthContext(1);
    const ctx2 = createAuthContext(2);

    // Create project as user 1
    const project = await createProject({
      userId: ctx1.user!.id,
      title: "User 1 Project",
      status: "draft",
    });

    // Try to access as user 2
    const caller2 = appRouter.createCaller(ctx2);

    await expect(async () => {
      await caller2.projects.get({ projectId: project.id });
    }).rejects.toThrow();

    // Cleanup
    await deleteProject(project.id);
  });
});
