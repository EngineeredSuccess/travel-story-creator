import { eq, desc } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  InsertUser,
  users,
  projects,
  InsertProject,
  Project,
  mediaFiles,
  InsertMediaFile,
  MediaFile,
  narratives,
  InsertNarrative,
  Narrative,
  videos,
  InsertVideo,
  Video,
} from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

// Project operations
export async function createProject(project: InsertProject): Promise<Project> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(projects).values(project);
  const insertedId = Number(result[0].insertId);

  const inserted = await db.select().from(projects).where(eq(projects.id, insertedId)).limit(1);
  return inserted[0]!;
}

export async function getUserProjects(userId: number): Promise<Project[]> {
  const db = await getDb();
  if (!db) return [];

  return db.select().from(projects).where(eq(projects.userId, userId)).orderBy(desc(projects.updatedAt));
}

export async function getProjectById(projectId: number): Promise<Project | undefined> {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  return result[0];
}

export async function updateProjectStatus(
  projectId: number,
  status: "draft" | "processing" | "ready" | "error"
): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.update(projects).set({ status, updatedAt: new Date() }).where(eq(projects.id, projectId));
}

export async function updateProjectLanguage(
  projectId: number,
  language: "en" | "pl"
): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.update(projects).set({ language, updatedAt: new Date() }).where(eq(projects.id, projectId));
}

export async function deleteProject(projectId: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.delete(mediaFiles).where(eq(mediaFiles.projectId, projectId));
  await db.delete(narratives).where(eq(narratives.projectId, projectId));
  await db.delete(videos).where(eq(videos.projectId, projectId));
  await db.delete(projects).where(eq(projects.id, projectId));
}

// Media file operations
export async function addMediaFile(media: InsertMediaFile): Promise<MediaFile> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const result = await db.insert(mediaFiles).values(media);
  const insertedId = Number(result[0].insertId);

  const inserted = await db.select().from(mediaFiles).where(eq(mediaFiles.id, insertedId)).limit(1);
  return inserted[0]!;
}

export async function getProjectMediaFiles(projectId: number): Promise<MediaFile[]> {
  const db = await getDb();
  if (!db) return [];

  return db.select().from(mediaFiles).where(eq(mediaFiles.projectId, projectId)).orderBy(mediaFiles.displayOrder);
}

export async function deleteMediaFile(mediaId: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.delete(mediaFiles).where(eq(mediaFiles.id, mediaId));
}

// Narrative operations
export async function upsertNarrative(narrative: InsertNarrative): Promise<Narrative> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db
    .insert(narratives)
    .values(narrative)
    .onDuplicateKeyUpdate({
      set: {
        generatedText: narrative.generatedText,
        editedText: narrative.editedText,
        narrationStyle: narrative.narrationStyle,
        voiceId: narrative.voiceId,
        voiceName: narrative.voiceName,
        audioKey: narrative.audioKey,
        audioUrl: narrative.audioUrl,
        updatedAt: new Date(),
      },
    });

  const result = await db.select().from(narratives).where(eq(narratives.projectId, narrative.projectId)).limit(1);
  return result[0]!;
}

export async function getProjectNarrative(projectId: number): Promise<Narrative | undefined> {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(narratives).where(eq(narratives.projectId, projectId)).limit(1);
  return result[0];
}

// Video operations
export async function upsertVideo(video: InsertVideo): Promise<Video> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db
    .insert(videos)
    .values(video)
    .onDuplicateKeyUpdate({
      set: {
        videoKey: video.videoKey,
        videoUrl: video.videoUrl,
        status: video.status,
        duration: video.duration,
        fileSize: video.fileSize,
        updatedAt: new Date(),
      },
    });

  const result = await db.select().from(videos).where(eq(videos.projectId, video.projectId)).limit(1);
  return result[0]!;
}

export async function getProjectVideo(projectId: number): Promise<Video | undefined> {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(videos).where(eq(videos.projectId, projectId)).limit(1);
  return result[0];
}

export async function deleteVideo(videoId: number, projectId: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  await db.delete(videos).where(eq(videos.id, videoId));
}
