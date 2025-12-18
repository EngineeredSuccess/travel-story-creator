import ffmpeg from "fluent-ffmpeg";
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { nanoid } from "nanoid";
import axios from "axios";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface MediaItem {
  url: string;
  type: "image" | "video";
  duration?: number;
}

export interface NarrativeSegment {
  imageIndex: number;
  text: string;
  duration: number;
}

export type MusicStyle = 'ambient' | 'upbeat' | 'cinematic' | 'emotional' | 'adventure';

// Transition duration in seconds
const TRANSITION_DURATION = 0.5;

/**
 * Fix image orientation using ImageMagick's auto-orient feature
 * This properly handles EXIF orientation tags (RightTop, LeftBottom, etc.)
 */
async function fixImageOrientation(inputPath: string): Promise<string> {
  const outputPath = inputPath.replace(/\.(jpg|jpeg|png)$/i, '_rotated.jpg');
  
  try {
    // Use ImageMagick's convert with -auto-orient to fix EXIF orientation
    // This is the most reliable way to handle EXIF rotation
    await execAsync(`convert "${inputPath}" -auto-orient "${outputPath}"`);
    console.log(`[ImageMagick] Image orientation fixed: ${outputPath}`);
    
    // Verify the output file exists
    await fs.access(outputPath);
    return outputPath;
  } catch (err) {
    console.warn(`[ImageMagick] Could not fix orientation, using original: ${(err as Error).message}`);
    return inputPath;
  }
}

/**
 * Get image dimensions after orientation fix
 */
async function getImageDimensions(imagePath: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(imagePath, (err, metadata) => {
      if (err) {
        reject(err);
      } else {
        const stream = metadata.streams.find(s => s.codec_type === 'video');
        if (stream && stream.width && stream.height) {
          resolve({ width: stream.width, height: stream.height });
        } else {
          resolve({ width: 1920, height: 1080 }); // Default fallback
        }
      }
    });
  });
}

/**
 * Generate a video from media files and audio narration with synchronized segments
 */
export async function generateSynchronizedVideo(
  mediaItems: MediaItem[],
  audioBuffers: Buffer[], // Changed from audioUrl to audioBuffers array
  narrativeSegments: NarrativeSegment[],
  outputPath: string,
  musicStyle: MusicStyle = 'ambient',
  musicVolume: number = 0.3
): Promise<string> {
  console.log("[VideoGen] Starting synchronized video generation");
  console.log("[VideoGen] Media items:", mediaItems.length);
  console.log("[VideoGen] Narrative segments:", narrativeSegments.length);
  console.log("[VideoGen] Music style:", musicStyle);
  
  const tempDir = `/tmp/video-gen-${nanoid()}`;
  await fs.mkdir(tempDir, { recursive: true });
  console.log("[VideoGen] Temp dir created:", tempDir);

  try {
    // Save audio buffers to temp files and measure durations
    console.log("[VideoGen] Saving audio segments and measuring durations...");
    const audioSegmentPaths: string[] = [];
    const measuredDurations: number[] = [];
    
    for (let i = 0; i < audioBuffers.length; i++) {
      const audioPath = path.join(tempDir, `audio-segment-${i}.mp3`);
      await fs.writeFile(audioPath, audioBuffers[i]);
      audioSegmentPaths.push(audioPath);
      
      // Measure actual audio duration using ffprobe
      const duration = await getAudioDuration(audioPath);
      measuredDurations.push(duration);
      console.log(`[VideoGen] Audio segment ${i}: ${duration.toFixed(2)}s`);
    }
    
    // Update narrative segments with measured durations
    for (let i = 0; i < narrativeSegments.length && i < measuredDurations.length; i++) {
      narrativeSegments[i].duration = measuredDurations[i];
    }
    
    console.log("[VideoGen] All audio segments saved with measured durations");

    // Download all media files and fix orientation
    console.log("[VideoGen] Downloading media files...");
    const mediaFiles: string[] = [];
    for (let i = 0; i < mediaItems.length; i++) {
      const item = mediaItems[i];
      const ext = item.type === "video" ? "mp4" : "jpg";
      const filePath = path.join(tempDir, `media-${i}.${ext}`);
      console.log(`[VideoGen] Downloading media ${i}: ${item.url}`);
      await downloadFile(item.url, filePath);
      
      // Fix orientation for images using ImageMagick
      if (item.type === "image") {
        const fixedPath = await fixImageOrientation(filePath);
        mediaFiles.push(fixedPath);
      } else {
        mediaFiles.push(filePath);
      }
    }
    console.log("[VideoGen] All media files downloaded and orientation fixed");

    // Create video segments based on narrative segments
    console.log("[VideoGen] Creating video segments with Ken Burns effect...");
    const segmentPaths: string[] = [];

    for (let idx = 0; idx < narrativeSegments.length; idx++) {
      const segment = narrativeSegments[idx];
      console.log(`[VideoGen] Processing segment ${idx}: imageIndex=${segment.imageIndex}, duration=${segment.duration}s`);
      const mediaFile = mediaFiles[segment.imageIndex];
      const item = mediaItems[segment.imageIndex];
      
      if (!mediaFile || !item) {
        console.warn(`[VideoGen] Media file not found for imageIndex ${segment.imageIndex}, skipping segment`);
        continue;
      }

      const segmentOutputPath = path.join(tempDir, `segment-${idx}.mp4`);

      if (item.type === "image") {
        // Create video from image with Ken Burns effect
        console.log(`[VideoGen] Creating video from image with Ken Burns: ${mediaFile}`);
        await createVideoFromImageWithKenBurns(mediaFile, segmentOutputPath, segment.duration, idx);
      } else {
        // Process video segment
        console.log(`[VideoGen] Processing video segment: ${mediaFile}`);
        await processVideoSegment(mediaFile, segmentOutputPath, segment.duration);
      }
      console.log(`[VideoGen] Segment ${idx} created: ${segmentOutputPath}`);

      segmentPaths.push(segmentOutputPath);
    }
    console.log("[VideoGen] All segments created");

    // Concatenate all segments with crossfade transitions
    console.log("[VideoGen] Concatenating segments with crossfade transitions...");
    const videoWithoutAudioPath = path.join(tempDir, "video-no-audio.mp4");
    await concatenateWithCrossfade(segmentPaths, videoWithoutAudioPath);
    console.log("[VideoGen] Segments concatenated with transitions");

    // Concatenate all audio segments into one file
    console.log("[VideoGen] Concatenating audio segments...");
    const finalAudioPath = path.join(tempDir, "final-audio.mp3");
    await concatenateAudioSegments(audioSegmentPaths, finalAudioPath);
    console.log("[VideoGen] Audio segments concatenated");
    
    // Add audio (narration + background music) to the final video
    const backgroundMusicPath = path.join(__dirname, "assets", `${musicStyle}-music.mp3`);
    console.log("[VideoGen] Adding audio. Background music:", backgroundMusicPath);
    await addAudioWithMusicToVideo(videoWithoutAudioPath, finalAudioPath, backgroundMusicPath, outputPath, musicVolume);
    console.log("[VideoGen] Audio added, video complete:", outputPath);

    // Cleanup temp directory
    await fs.rm(tempDir, { recursive: true, force: true });

    return outputPath;
  } catch (error) {
    // Cleanup on error
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    console.error("[VideoGen] Error generating synchronized video:", error);
    console.error("[VideoGen] Error stack:", (error as Error).stack);
    throw new Error(`Failed to generate synchronized video: ${(error as Error).message}`);
  }
}

/**
 * Legacy function for backward compatibility
 */
export async function generateVideo(
  mediaItems: MediaItem[],
  audioUrl: string,
  outputPath: string,
  musicStyle: MusicStyle = 'ambient',
  musicVolume: number = 0.3
): Promise<string> {
  const tempDir = `/tmp/video-gen-${nanoid()}`;
  await fs.mkdir(tempDir, { recursive: true });

  try {
    const audioPath = path.join(tempDir, "audio.mp3");
    await downloadFile(audioUrl, audioPath);
    const audioDuration = await getAudioDuration(audioPath);
    const durationPerItem = audioDuration / mediaItems.length;

    const mediaFiles: string[] = [];
    for (let i = 0; i < mediaItems.length; i++) {
      const item = mediaItems[i];
      const ext = item.type === "video" ? "mp4" : "jpg";
      const filePath = path.join(tempDir, `media-${i}.${ext}`);
      await downloadFile(item.url, filePath);
      
      if (item.type === "image") {
        const fixedPath = await fixImageOrientation(filePath);
        mediaFiles.push(fixedPath);
      } else {
        mediaFiles.push(filePath);
      }
    }

    const segmentPaths: string[] = [];
    for (let i = 0; i < mediaFiles.length; i++) {
      const mediaFile = mediaFiles[i];
      const item = mediaItems[i];
      const segmentPath = path.join(tempDir, `segment-${i}.mp4`);

      if (item.type === "image") {
        await createVideoFromImageWithKenBurns(mediaFile, segmentPath, durationPerItem, i);
      } else {
        await processVideoSegment(mediaFile, segmentPath, durationPerItem);
      }
      segmentPaths.push(segmentPath);
    }

    const videoWithoutAudioPath = path.join(tempDir, "video-no-audio.mp4");
    await concatenateWithCrossfade(segmentPaths, videoWithoutAudioPath);

    const backgroundMusicPath = path.join(__dirname, "assets", `${musicStyle}-music.mp3`);
    await addAudioWithMusicToVideo(videoWithoutAudioPath, audioPath, backgroundMusicPath, outputPath, musicVolume);

    await fs.rm(tempDir, { recursive: true, force: true });
    return outputPath;
  } catch (error) {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    console.error("Error generating video:", error);
    throw new Error("Failed to generate video");
  }
}

/**
 * Download a file from URL
 */
async function downloadFile(url: string, outputPath: string): Promise<void> {
  const response = await axios.get(url, { responseType: "arraybuffer" });
  await fs.writeFile(outputPath, response.data);
}

/**
 * Concatenate multiple audio files into one
 */
async function concatenateAudioSegments(
  audioSegmentPaths: string[],
  outputPath: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    // Create concat file list for FFmpeg
    const concatListPath = outputPath.replace('.mp3', '-concat-list.txt');
    const concatContent = audioSegmentPaths
      .map(p => `file '${p}'`)
      .join('\n');
    
    fs.writeFile(concatListPath, concatContent)
      .then(() => {
        // Use FFmpeg to concatenate audio files
        ffmpeg()
          .input(concatListPath)
          .inputOptions(['-f concat', '-safe 0'])
          .outputOptions(['-c copy']) // Copy codec without re-encoding
          .output(outputPath)
          .on('end', () => {
            fs.unlink(concatListPath).catch(() => {}); // Cleanup concat list
            resolve();
          })
          .on('error', (err) => {
            fs.unlink(concatListPath).catch(() => {}); // Cleanup concat list
            reject(err);
          })
          .run();
      })
      .catch(reject);
  });
}

/**
 * Get audio duration in seconds
 */
function getAudioDuration(audioPath: string): Promise<number> {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(audioPath, (err, metadata) => {
      if (err) {
        reject(err);
      } else {
        resolve(metadata.format.duration || 0);
      }
    });
  });
}

/**
 * Create a video from a static image with Ken Burns effect (zoom and pan)
 * Different segments get different zoom directions for variety
 * Handles both portrait and landscape images properly
 */
function createVideoFromImageWithKenBurns(
  imagePath: string,
  outputPath: string,
  duration: number,
  segmentIndex: number
): Promise<void> {
  return new Promise((resolve, reject) => {
    console.log(`[FFmpeg] Creating video with Ken Burns effect: ${imagePath}, duration: ${duration}s`);
    
    // Calculate total frames needed
    const totalFrames = Math.ceil(duration * 24);
    
    // Different Ken Burns effects based on segment index for variety
    // Using simpler zoompan that works better with various aspect ratios
    const effects = [
      // Zoom in from center
      `zoompan=z='min(zoom+0.0015,1.3)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=1920x1080:fps=24`,
      // Zoom out from center
      `zoompan=z='if(lte(zoom,1.0),1.3,max(1.001,zoom-0.0015))':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=1920x1080:fps=24`,
      // Slow zoom in
      `zoompan=z='min(zoom+0.001,1.2)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=1920x1080:fps=24`,
      // Slow zoom out
      `zoompan=z='if(lte(zoom,1.0),1.2,max(1.001,zoom-0.001))':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=1920x1080:fps=24`,
      // Zoom in on upper area
      `zoompan=z='min(zoom+0.0015,1.3)':x='iw/2-(iw/zoom/2)':y='ih/3-(ih/zoom/3)':d=${totalFrames}:s=1920x1080:fps=24`,
      // Zoom in on lower area
      `zoompan=z='min(zoom+0.0015,1.3)':x='iw/2-(iw/zoom/2)':y='2*ih/3-(ih/zoom/3)':d=${totalFrames}:s=1920x1080:fps=24`,
    ];
    
    const effectIndex = segmentIndex % effects.length;
    const kenBurnsFilter = effects[effectIndex];
    
    // First scale the image to fit 1920x1080 while maintaining aspect ratio and adding padding
    // Then apply Ken Burns effect
    const filterChain = `scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:black,${kenBurnsFilter}`;
    
    ffmpeg()
      .input(imagePath)
      .inputOptions(["-loop 1"])
      .outputOptions([
        "-c:v libx264",
        "-pix_fmt yuv420p",
        "-r 24",
        `-t ${duration}`,
        "-vf", filterChain,
      ])
      .output(outputPath)
      .on("end", () => {
        console.log(`[FFmpeg] Ken Burns video segment created: ${outputPath}`);
        resolve();
      })
      .on("error", (err) => {
        console.error(`[FFmpeg] Error with Ken Burns, falling back to simple scale:`, err.message);
        // Fallback to simple scaling without Ken Burns
        ffmpeg()
          .input(imagePath)
          .inputOptions(["-loop 1", `-t ${duration}`])
          .outputOptions([
            "-c:v libx264",
            "-pix_fmt yuv420p",
            "-r 24",
            "-vf", "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:black",
          ])
          .output(outputPath)
          .on("end", () => resolve())
          .on("error", (fallbackErr) => reject(fallbackErr))
          .run();
      })
      .run();
  });
}

/**
 * Process video segment (trim or loop to match duration)
 */
function processVideoSegment(
  videoPath: string,
  outputPath: string,
  duration: number
): Promise<void> {
  return new Promise((resolve, reject) => {
    ffmpeg()
      .input(videoPath)
      .outputOptions([
        `-t ${duration}`,
        "-c:v libx264",
        "-pix_fmt yuv420p",
        "-vf", "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:black",
      ])
      .output(outputPath)
      .on("end", () => resolve())
      .on("error", (err) => reject(err))
      .run();
  });
}

/**
 * Concatenate video segments with crossfade transitions
 */
async function concatenateWithCrossfade(
  segmentPaths: string[],
  outputPath: string
): Promise<void> {
  if (segmentPaths.length === 0) {
    throw new Error("No segments to concatenate");
  }

  if (segmentPaths.length === 1) {
    // Just copy the single segment
    await fs.copyFile(segmentPaths[0], outputPath);
    return;
  }

  // For multiple segments, use simple concatenation with fade in/out on each segment
  return simpleConcatenateWithFades(segmentPaths, outputPath);
}

/**
 * Simple concatenation with fade in/out on each segment
 */
async function simpleConcatenateWithFades(
  segmentPaths: string[],
  outputPath: string
): Promise<void> {
  const tempDir = path.dirname(segmentPaths[0]);
  const fadedSegments: string[] = [];

  // Add fade in/out to each segment
  for (let i = 0; i < segmentPaths.length; i++) {
    const fadedPath = path.join(tempDir, `faded-${i}.mp4`);
    await addFadeToSegment(segmentPaths[i], fadedPath, i === 0, i === segmentPaths.length - 1);
    fadedSegments.push(fadedPath);
  }

  // Create concat file
  const concatFilePath = path.join(tempDir, "concat-faded.txt");
  const concatContent = fadedSegments.map(p => `file '${p}'`).join("\n");
  await fs.writeFile(concatFilePath, concatContent);

  // Concatenate
  return new Promise((resolve, reject) => {
    ffmpeg()
      .input(concatFilePath)
      .inputOptions(["-f concat", "-safe 0"])
      .outputOptions(["-c:v libx264", "-pix_fmt yuv420p"])
      .output(outputPath)
      .on("end", () => resolve())
      .on("error", (err) => reject(err))
      .run();
  });
}

/**
 * Add fade in and/or fade out to a video segment
 */
function addFadeToSegment(
  inputPath: string,
  outputPath: string,
  isFirst: boolean,
  isLast: boolean
): Promise<void> {
  return new Promise((resolve, reject) => {
    // Get duration first
    ffmpeg.ffprobe(inputPath, (err, metadata) => {
      if (err) {
        reject(err);
        return;
      }

      const duration = metadata.format.duration || 5;
      const fadeInDuration = 0.3;
      const fadeOutDuration = 0.3;
      
      let fadeFilter = "";
      if (isFirst && isLast) {
        // Single segment - fade in and out
        fadeFilter = `fade=t=in:st=0:d=${fadeInDuration},fade=t=out:st=${duration - fadeOutDuration}:d=${fadeOutDuration}`;
      } else if (isFirst) {
        // First segment - fade in only
        fadeFilter = `fade=t=in:st=0:d=${fadeInDuration}`;
      } else if (isLast) {
        // Last segment - fade out only
        fadeFilter = `fade=t=out:st=${duration - fadeOutDuration}:d=${fadeOutDuration}`;
      } else {
        // Middle segment - no fade (crossfade handles transitions)
        fadeFilter = "null";
      }

      ffmpeg()
        .input(inputPath)
        .outputOptions([
          "-c:v libx264",
          "-pix_fmt yuv420p",
          "-vf", fadeFilter,
        ])
        .output(outputPath)
        .on("end", () => resolve())
        .on("error", (fadeErr) => {
          // If fade fails, just copy
          fs.copyFile(inputPath, outputPath).then(() => resolve()).catch(reject);
        })
        .run();
    });
  });
}

/**
 * Add audio to video (narration + background music)
 */
function addAudioWithMusicToVideo(
  videoPath: string,
  narrationPath: string,
  backgroundMusicPath: string,
  outputPath: string,
  musicVolume: number = 0.3
): Promise<void> {
  return new Promise((resolve, reject) => {
    ffmpeg()
      .input(videoPath)
      .input(narrationPath)
      .input(backgroundMusicPath)
      .complexFilter([
        // Loop background music if needed and adjust volume
        `[2:a]aloop=loop=-1:size=2e+09,volume=${musicVolume}[bg]`,
        // Mix narration (full volume) with background music
        "[1:a][bg]amix=inputs=2:duration=shortest:dropout_transition=2[audio]"
      ])
      .outputOptions([
        "-c:v copy",
        "-c:a aac",
        "-map 0:v:0",
        "-map [audio]",
        "-shortest",
      ])
      .output(outputPath)
      .on("end", () => resolve())
      .on("error", (err) => reject(err))
      .run();
  });
}
