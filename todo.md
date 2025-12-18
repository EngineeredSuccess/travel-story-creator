# Travel Story Creator - TODO

## Database Schema
- [x] Create projects table (user_id, title, status, created_at, updated_at)
- [x] Create media_files table (project_id, file_key, file_url, file_type, order, created_at)
- [x] Create narratives table (project_id, generated_text, edited_text, narration_style, voice_id, audio_url, created_at)
- [x] Create videos table (project_id, video_url, video_key, status, created_at)

## Backend - API Endpoints
- [x] Upload media endpoint (photos/videos to S3)
- [x] Analyze media with Google Gemini (image/video analysis)
- [x] Generate narrative endpoint (with style selection)
- [x] Get ElevenLabs voices library
- [x] Convert text to speech with ElevenLabs
- [x] Generate video with FFmpeg (combine media + audio)
- [x] CRUD operations for projects
- [x] Get project details with all media and narrative
- [x] Update narrative text (edit before audio generation)
- [x] Delete project endpoint

## Frontend - User Interface
- [x] Landing page with app description and login
- [x] Dashboard with user's projects list
- [x] Create new project page
- [x] Upload media interface (drag & drop, multi-file)
- [x] Media preview gallery (reorder, delete)
- [x] Narration style selector (Jeremy Clarkson, Krystyna Czubówna, etc.)
- [x] Voice selector from ElevenLabs library
- [x] Generate narrative button
- [x] Narrative editor (edit generated text)
- [x] Generate audio button
- [x] Generate video button
- [x] Video player for final result
- [x] Download video button
- [x] Project status indicators (processing, ready, error)

## Integrations
- [x] Google Gemini API integration for image/video analysis
- [x] ElevenLabs API integration for text-to-speech
- [x] FFmpeg setup for video generation
- [x] S3 storage configuration for media and videos

## Testing
- [x] Test media upload and S3 storage
- [x] Test Gemini image analysis
- [x] Test narrative generation
- [x] Test ElevenLabs voice library fetch
- [x] Test text-to-speech conversion
- [x] Test video generation with FFmpeg
- [x] Test full workflow end-to-end

## Bugs to Fix
- [x] Fix login redirect issue - user returns to homepage instead of dashboard after Gmail login

- [x] Fix narrative generation error - "Failed to generate travel narrative"

## New Features to Add
- [x] Fix AI prompt - narrator reads music instructions (should only generate pure narration)
- [x] Add background music to generated videos

- [x] Fix: Delete old video before generating new one
- [x] Add more narration styles (10 recognizable voices: Makłowicz, Attenborough, Freeman, etc.)

- [x] Add Dariusz Szpakowski narration style (sports commentator)
- [x] Auto-suggest voice narrator based on selected narration style

- [x] Fix: "Suggested voice" hint shows always, should only show when voice was auto-suggested

- [x] Fix: "Suggested voice" hint doesn't show - auto-suggestion not working

## New Features - Image-Audio Synchronization
- [x] Add detailed voice descriptions (tempo, tone, accent) to help users choose
- [x] Rebuild narrative generation - analyze images in order and generate timestamped narrative
- [x] Rebuild video generation - synchronize images with corresponding narrative segments
- [x] Add support for pauses, speed changes between images
- [x] Ensure image appears when narrator talks about it

- [x] Fix: Narrative generation stopped working after synchronization changes

## New Features - User Requested
- [x] Add Polish language interface (translate all UI text)
- [x] Add download button for generated videos (already exists)
- [x] Add background music selection (3-5 different styles: ambient, upbeat, cinematic, etc.)
- [x] Add progress bar during narrative/audio/video generation (detailed loading messages with animations)

## Bugs
- [x] Fix error when opening or creating new project (React hooks order issue)
- [x] Fix video generation not working

## New Features - Video Enhancements
- [x] Fix image orientation based on EXIF metadata (auto-rotate)
- [x] Add Ken Burns effect (slow zoom/pan) on images for dynamic feel
- [x] Add crossfade/dissolve transitions between images

## Bugs - Video Generation
- [x] Fix video generation error after adding Ken Burns and fade effects
- [x] Fix EXIF orientation - portrait images displayed as landscape in video (using ImageMagick auto-orient)
- [x] Fix "The string did not match the expected pattern" error in video generation (resolved - was temporary)
- [x] Fix Download Video button - should download file instead of playing in browser (using fetch+blob)

## New Features - Language Support
- [x] Add language selection (Polish/English) to project settings
- [x] Store language preference in database (projects table)
- [x] Pass language to AI narrative generation
- [x] Pass language to audio generation (ElevenLabs)
- [x] Update UI to show language selector

## New Features - UI Translation
- [x] Create translation context/hook for managing UI language
- [x] Translate all UI labels, buttons, and descriptions to Polish
- [x] Translate toast notifications to Polish
- [x] Translate error messages to Polish
- [x] Update UI to use translations based on selected project language

## Bugs - Video Generation (After Translation)
- [x] Fix video generation error after adding UI translations (resolved - video generation works correctly)
- [x] Fix 'The string did not match the expected pattern' error when generating video (resolved - was caused by stuck 'processing' status)

## Bugs - Synchronization
- [x] Fix narrative-image synchronization - narration doesn't match displayed images

## New Features - Merge Audio + Video Generation
- [x] Merge Step 3 (Generate Audio) and Step 4 (Generate Video) into one step
- [x] Generate separate audio files for each narrative segment
- [x] Measure actual audio duration for each segment
- [x] Use measured durations for image display timing
- [x] Update UI to remove Step 3, keep only Step 3: Generate Final Video
- [x] Update backend to generate audio + video in single procedure

## Bugs - Audio Generation
- [x] Fix "Failed to prepare audio for video generation" error (simplified flow - auto-trigger video after audio)

## New Features - Music Volume Control
- [x] Add slider to control background music volume
- [x] Store music volume preference in project settings (passed to backend)
- [x] Apply volume adjustment during video generation (FFmpeg volume filter)

## Bugs - Audio Generation
- [x] Fix audio generation using old narrative instead of current edited text (now uses editedText to update segment texts)
