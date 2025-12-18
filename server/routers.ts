import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { z } from "zod";
import {
  createProject,
  getUserProjects,
  getProjectById,
  updateProjectStatus,
  updateProjectLanguage,
  deleteProject,
  addMediaFile,
  getProjectMediaFiles,
  deleteMediaFile,
  upsertNarrative,
  getProjectNarrative,
  upsertVideo,
  getProjectVideo,
  deleteVideo,
} from "./db";
import { storagePut } from "./storage";
import { nanoid } from "nanoid";
import { getElevenLabsVoices, textToSpeech, generateSegmentedAudio } from "./elevenlabs";
import { generateTravelNarrative } from "./gemini";
import { generateSynchronizedVideo, generateVideo } from "./videoGenerator";
import { TRPCError } from "@trpc/server";

export const appRouter = router({
    // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  projects: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      return getUserProjects(ctx.user.id);
    }),

    create: protectedProcedure
      .input(
        z.object({
          title: z.string().min(1).max(255),
        })
      )
      .mutation(async ({ ctx, input }) => {
        return createProject({
          userId: ctx.user.id,
          title: input.title,
          status: "draft",
        });
      }),

    get: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId);
        if (!project) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
        }
        if (project.userId !== ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
        }

        const [mediaFiles, narrative, video] = await Promise.all([
          getProjectMediaFiles(input.projectId),
          getProjectNarrative(input.projectId),
          getProjectVideo(input.projectId),
        ]);

        return {
          project,
          mediaFiles,
          narrative,
          video,
        };
      }),

    delete: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId);
        if (!project) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
        }
        if (project.userId !== ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
        }

        await deleteProject(input.projectId);
        return { success: true };
      }),

    updateLanguage: protectedProcedure
      .input(z.object({ 
        projectId: z.number(),
        language: z.enum(["en", "pl"])
      }))
      .mutation(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId);
        if (!project) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
        }
        if (project.userId !== ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
        }

        await updateProjectLanguage(input.projectId, input.language);
        return { success: true };
      }),
  }),

  media: router({
    upload: protectedProcedure
      .input(
        z.object({
          projectId: z.number(),
          fileName: z.string(),
          fileType: z.enum(["image", "video"]),
          mimeType: z.string(),
          fileSize: z.number(),
          base64Data: z.string(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId);
        if (!project || project.userId !== ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
        }

        const buffer = Buffer.from(input.base64Data, "base64");
        const fileKey = `projects/${input.projectId}/media/${nanoid()}-${input.fileName}`;
        const { url } = await storagePut(fileKey, buffer, input.mimeType);

        const existingMedia = await getProjectMediaFiles(input.projectId);
        const maxOrder = existingMedia.length > 0 ? Math.max(...existingMedia.map((m) => m.displayOrder)) : -1;

        return addMediaFile({
          projectId: input.projectId,
          fileKey,
          fileUrl: url,
          fileType: input.fileType,
          mimeType: input.mimeType,
          fileSize: input.fileSize,
          displayOrder: maxOrder + 1,
        });
      }),

    delete: protectedProcedure
      .input(z.object({ mediaId: z.number(), projectId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId);
        if (!project || project.userId !== ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
        }

        await deleteMediaFile(input.mediaId);
        return { success: true };
      }),
  }),

  narrative: router({
    getVoices: protectedProcedure.query(async () => {
      return getElevenLabsVoices();
    }),

    generate: protectedProcedure
      .input(
        z.object({
          projectId: z.number(),
          narrationStyle: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId);
        if (!project || project.userId !== ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
        }

        const mediaFiles = await getProjectMediaFiles(input.projectId);
        if (mediaFiles.length === 0) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "No media files uploaded" });
        }

        await updateProjectStatus(input.projectId, "processing");

        try {
          const mediaUrls = mediaFiles.map((m) => m.fileUrl);
          const structuredNarrative = await generateTravelNarrative(mediaUrls, input.narrationStyle, project.language);

          const narrative = await upsertNarrative({
            projectId: input.projectId,
            generatedText: structuredNarrative.fullText,
            editedText: structuredNarrative.fullText,
            narrativeSegments: JSON.stringify(structuredNarrative.segments),
            narrationStyle: input.narrationStyle || null,
          });

          await updateProjectStatus(input.projectId, "draft");

          return narrative;
        } catch (error) {
          await updateProjectStatus(input.projectId, "error");
          throw error;
        }
      }),

    update: protectedProcedure
      .input(
        z.object({
          projectId: z.number(),
          editedText: z.string(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId);
        if (!project || project.userId !== ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
        }

        const existing = await getProjectNarrative(input.projectId);
        if (!existing) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Narrative not found" });
        }

        return upsertNarrative({
          projectId: input.projectId,
          generatedText: existing.generatedText,
          editedText: input.editedText,
          narrationStyle: existing.narrationStyle,
        });
      }),

    generateAudio: protectedProcedure
      .input(
        z.object({
          projectId: z.number(),
          voiceId: z.string(),
          voiceName: z.string(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId);
        if (!project || project.userId !== ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
        }

        const narrative = await getProjectNarrative(input.projectId);
        if (!narrative || !narrative.editedText) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "No narrative text available" });
        }

        await updateProjectStatus(input.projectId, "processing");

        try {
          const audioBuffer = await textToSpeech(narrative.editedText, input.voiceId, project.language);

          const audioKey = `projects/${input.projectId}/audio/${nanoid()}.mp3`;
          const { url: audioUrl } = await storagePut(audioKey, audioBuffer, "audio/mpeg");

          const updated = await upsertNarrative({
            projectId: input.projectId,
            generatedText: narrative.generatedText,
            editedText: narrative.editedText,
            narrationStyle: narrative.narrationStyle,
            voiceId: input.voiceId,
            voiceName: input.voiceName,
            audioKey,
            audioUrl,
          });

          await updateProjectStatus(input.projectId, "draft");

          return updated;
        } catch (error) {
          await updateProjectStatus(input.projectId, "error");
          throw error;
        }
      }),
  }),

  video: router({
    getDownloadUrl: protectedProcedure
      .input(z.object({ projectId: z.number() }))
      .query(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId);
        if (!project || project.userId !== ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
        }
        const video = await getProjectVideo(input.projectId);
        if (!video || !video.videoUrl) {
          throw new TRPCError({ code: "NOT_FOUND", message: "No video available" });
        }
        // Return the video URL - browser will handle download with Content-Disposition
        return {
          url: video.videoUrl,
          filename: `${project.title.replace(/[^a-zA-Z0-9]/g, '_')}_travel_story.mp4`
        };
      }),

    generate: protectedProcedure
      .input(z.object({ 
        projectId: z.number(),
        musicStyle: z.enum(['ambient', 'upbeat', 'cinematic', 'emotional', 'adventure']).optional().default('ambient'),
        musicVolume: z.number().min(0).max(1).optional().default(0.3)
      }))
      .mutation(async ({ ctx, input }) => {
        const project = await getProjectById(input.projectId);
        if (!project || project.userId !== ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
        }

        const [mediaFiles, narrative] = await Promise.all([
          getProjectMediaFiles(input.projectId),
          getProjectNarrative(input.projectId),
        ]);

        if (mediaFiles.length === 0) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "No media files" });
        }
        if (!narrative || !narrative.audioUrl) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "No audio generated" });
        }

        await updateProjectStatus(input.projectId, "processing");

        try {
          // Delete old video if exists
          const existingVideo = await getProjectVideo(input.projectId);
          if (existingVideo) {
            await deleteVideo(existingVideo.id, input.projectId);
          }

          const mediaItems = mediaFiles.map((m) => ({
            url: m.fileUrl,
            type: m.fileType,
          }));

          const tempOutputPath = `/tmp/video-${nanoid()}.mp4`;
          
          // Use synchronized video generation if narrative segments are available
          if (narrative.narrativeSegments && narrative.voiceId) {
            try {
              const segments = JSON.parse(narrative.narrativeSegments);
              
              // Update segment texts from editedText if it was modified
              const editedLines = narrative.editedText ? narrative.editedText.split('\n').filter(line => line.trim()) : [];
              if (editedLines.length === segments.length) {
                console.log("[VideoGen] Using edited narrative text for segments");
                segments.forEach((seg: any, idx: number) => {
                  seg.text = editedLines[idx];
                });
              } else {
                console.log("[VideoGen] Using original segment texts (line count mismatch)");
              }
              
              // Generate audio for each segment
              console.log("[VideoGen] Generating audio for", segments.length, "segments");
              const audioBuffers = await generateSegmentedAudio(segments, narrative.voiceId, project.language);
              
              await generateSynchronizedVideo(mediaItems, audioBuffers, segments, tempOutputPath, input.musicStyle, input.musicVolume);
            } catch (parseError) {
              console.warn("Failed to parse narrative segments or generate audio, falling back to equal duration:", parseError);
              await generateVideo(mediaItems, narrative.audioUrl, tempOutputPath, input.musicStyle, input.musicVolume);
            }
          } else {
            // Fallback to equal duration per media item
            await generateVideo(mediaItems, narrative.audioUrl, tempOutputPath, input.musicStyle, input.musicVolume);
          }

          const fs = await import("fs");
          const videoBuffer = await fs.promises.readFile(tempOutputPath);
          const videoKey = `projects/${input.projectId}/videos/${nanoid()}.mp4`;
          const { url: videoUrl } = await storagePut(videoKey, videoBuffer, "video/mp4");

          await fs.promises.unlink(tempOutputPath);

          const video = await upsertVideo({
            projectId: input.projectId,
            videoKey,
            videoUrl,
            status: "ready",
            fileSize: videoBuffer.length,
          });

          await updateProjectStatus(input.projectId, "ready");

          return video;
        } catch (error) {
          await updateProjectStatus(input.projectId, "error");
          throw error;
        }
      }),
  }),
});

export type AppRouter = typeof appRouter;
