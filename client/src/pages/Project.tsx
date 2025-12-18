import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";
import { useLocation, useRoute } from "wouter";
import { ArrowLeft, Upload, Loader2, Sparkles, Mic, Video as VideoIcon, Download, Trash2, Play } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { useTranslation, type Language } from "@/lib/translations";

export default function Project() {
  const [, params] = useRoute("/project/:id");
  const projectId = params?.id ? parseInt(params.id) : 0;
  const [, setLocation] = useLocation();
  const { user, loading: authLoading } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedNarrationStyle, setSelectedNarrationStyle] = useState("");
  const [customStyle, setCustomStyle] = useState("");
  const [selectedVoice, setSelectedVoice] = useState<string>("");
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>("");
  const [isVoiceAutoSelected, setIsVoiceAutoSelected] = useState(false);
  const [isVoiceAutoSuggested, setIsVoiceAutoSuggested] = useState(false);
  const [selectedMusic, setSelectedMusic] = useState<string>("ambient");
  const [musicVolume, setMusicVolume] = useState<number>(0.3); // Default 30% volume
  const [isGeneratingVideo, setIsGeneratingVideo] = useState(false);
  const [editedNarrative, setEditedNarrative] = useState("");

  const { data, isLoading, refetch } = trpc.projects.get.useQuery({ projectId });
  const { data: voices } = trpc.narrative.getVoices.useQuery();
  
  const t = useTranslation((data?.project?.language as Language) || "en");

  // Load narration style from database when project loads
  useEffect(() => {
    if (data?.narrative?.narrationStyle) {
      setSelectedNarrationStyle(data.narrative.narrationStyle);
      if (data.narrative.editedText) {
        setEditedNarrative(data.narrative.editedText);
      }
    }
    if (data?.narrative?.voiceId) {
      setSelectedVoiceId(data.narrative.voiceId);
    }
  }, [data]);

  // Auto-suggest voice based on narration style
  useEffect(() => {
    if (!selectedNarrationStyle || !voices || selectedNarrationStyle === "custom") return;

    const voiceMap: Record<string, string[]> = {
      jeremy_clarkson: ["british", "male", "deep"],
      krystyna_czubowna: ["female", "calm", "authoritative"],
      robert_maklowicz: ["male", "warm", "elegant"],
      david_attenborough: ["british", "male", "calm", "old"],
      morgan_freeman: ["male", "deep", "calm"],
      anthony_bourdain: ["male", "raspy", "casual"],
      werner_herzog: ["male", "deep", "german"],
      steve_irwin: ["male", "energetic", "australian"],
      neil_degrasse_tyson: ["male", "clear", "authoritative"],
      gordon_ramsay: ["british", "male", "intense"],
      dariusz_szpakowski: ["male", "energetic", "dramatic"],
    };

    const keywords = voiceMap[selectedNarrationStyle] || [];
    
    // Find voice that matches the most keywords
    const matchedVoice = voices.reduce((best, voice) => {
      const voiceText = `${voice.name} ${voice.category}`.toLowerCase();
      const matches = keywords.filter(keyword => voiceText.includes(keyword)).length;
      
      if (matches > best.matches) {
        return { voice, matches };
      }
      return best;
    }, { voice: voices[0], matches: 0 });

    if (matchedVoice.voice && matchedVoice.matches > 0) {
      setSelectedVoiceId(matchedVoice.voice.voice_id);
      setIsVoiceAutoSuggested(true);
    }
  }, [selectedNarrationStyle, voices]);

  const updateLanguage = trpc.projects.updateLanguage.useMutation({
    onSuccess: () => {
      toast.success(t.toastLanguageUpdated);
      refetch();
    },
    onError: (error) => {
      toast.error(t.toastLanguageError + ": " + error.message);
    },
  });

  const uploadMedia = trpc.media.upload.useMutation({
    onSuccess: () => {
      toast.success(t.toastMediaUploaded);
      refetch();
    },
    onError: (error) => {
      toast.error(t.toastMediaError + ": " + error.message);
    },
  });

  const deleteMedia = trpc.media.delete.useMutation({
    onSuccess: () => {
      toast.success(t.toastMediaDeleted);
      refetch();
    },
  });

  const generateNarrative = trpc.narrative.generate.useMutation({
    onSuccess: (narrative) => {
      toast.success(t.toastNarrativeGenerated);
      setEditedNarrative(narrative.editedText || "");
      refetch();
    },
    onError: (error) => {
      toast.error(t.toastNarrativeError + ": " + error.message);
    },
  });

  const updateNarrative = trpc.narrative.update.useMutation({
    onSuccess: () => {
      toast.success(t.toastNarrativeSaved);
      refetch();
    },
  });

  const generateAudio = trpc.narrative.generateAudio.useMutation({
    onSuccess: () => {
      toast.success(t.toastAudioGenerated);
      refetch();
      
      // Auto-trigger video generation after audio is ready
      if (isGeneratingVideo) {
        generateVideo.mutate({ 
          projectId: Number(projectId),
          musicStyle: selectedMusic as 'ambient' | 'upbeat' | 'cinematic' | 'emotional' | 'adventure',
          musicVolume: musicVolume
        });
      }
    },
    onError: (error) => {
      toast.error(t.toastAudioError + ": " + error.message);
      setIsGeneratingVideo(false);
    },
  });

  const generateVideo = trpc.video.generate.useMutation({
    onSuccess: () => {
      toast.success(t.toastVideoGenerated);
      refetch();
    },
    onError: (error) => {
      toast.error(t.toastVideoError + ": " + error.message);
    },
  });

  if (authLoading || isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-12 h-12 animate-spin text-primary" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-gray-800 mb-4">Project not found</h2>
          <Button onClick={() => setLocation("/dashboard")}>Back to Dashboard</Button>
        </div>
      </div>
    );
  }

  const { project, mediaFiles, narrative, video } = data;

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    for (const file of Array.from(files)) {
      const reader = new FileReader();
      reader.onload = async (event) => {
        const base64Data = event.target?.result as string;
        const base64Content = base64Data.split(",")[1];

        const fileType = file.type.startsWith("image/") ? "image" : "video";

        uploadMedia.mutate({
          projectId,
          fileName: file.name,
          fileType,
          mimeType: file.type,
          fileSize: file.size,
          base64Data: base64Content,
        });
      };
      reader.readAsDataURL(file);
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleGenerateNarrative = () => {
    const style = selectedNarrationStyle === "custom" ? customStyle : selectedNarrationStyle;
    generateNarrative.mutate({
      projectId,
      narrationStyle: style || undefined,
    });
  };

  const handleSaveNarrative = () => {
    updateNarrative.mutate({
      projectId,
      editedText: editedNarrative,
    });
  };

  const handleGenerateAudio = () => {
    if (!selectedVoiceId) {
      toast.error(t.toastSelectVoice);
      return;
    }
    const voice = voices?.find((v) => v.voice_id === selectedVoiceId);
    generateAudio.mutate({
      projectId,
      voiceId: selectedVoiceId,
      voiceName: voice?.name || "Unknown",
    });
  };
  
  const handleGenerateVideo = async () => {
    // Check if voice is selected
    if (!selectedVoiceId) {
      toast.error("Please select a voice for narration");
      return;
    }
    
    // Set flag to trigger video generation after audio is ready
    setIsGeneratingVideo(true);
    
    // Save voice selection first, then generate video (triggered in onSuccess)
    const voice = voices?.find(v => v.voice_id === selectedVoiceId);
    await generateAudio.mutateAsync({
      projectId: Number(projectId),
      voiceId: selectedVoiceId,
      voiceName: voice?.name || "Unknown",
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-blue-50 to-pink-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="container mx-auto px-4 py-4">
          <Button variant="ghost" onClick={() => setLocation("/dashboard")} className="mb-2">
            <ArrowLeft className="w-4 h-4 mr-2" />
            {t.backToDashboard}
          </Button>
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-3xl font-bold text-gray-800">{project.title}</h1>
              <p className="text-gray-600 mt-1">
                {t.status}:{" "}
                <span className="font-medium">
                  {t[project.status as keyof typeof t] || project.status.charAt(0).toUpperCase() + project.status.slice(1)}
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8 space-y-8">
        {/* Language Selection */}
        <Card>
          <CardHeader>
            <CardTitle>{t.languageTitle}</CardTitle>
            <CardDescription>{t.languageDescription}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex gap-4">
              <Button
                variant={project.language === "en" ? "default" : "outline"}
                onClick={() => {
                  updateLanguage.mutate({ projectId, language: "en" });
                }}
                disabled={updateLanguage.isPending}
              >
                🇬🇧 English
              </Button>
              <Button
                variant={project.language === "pl" ? "default" : "outline"}
                onClick={() => {
                  updateLanguage.mutate({ projectId, language: "pl" });
                }}
                disabled={updateLanguage.isPending}
              >
                🇵🇱 Polski
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Step 1: Upload Media */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Upload className="w-5 h-5" />
              {t.step1Title}
            </CardTitle>
            <CardDescription>{t.step1Description}</CardDescription>
          </CardHeader>
          <CardContent>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              multiple
              onChange={handleFileSelect}
              className="hidden"
            />
            <Button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadMedia.isPending}
              className="mb-4"
            >
              {uploadMedia.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Uploading...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4 mr-2" />
                  {t.uploadFiles}
                </>
              )}
            </Button>

            {mediaFiles && mediaFiles.length > 0 && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4">
                {mediaFiles.map((media) => (
                  <div key={media.id} className="relative group">
                    {media.fileType === "image" ? (
                      <img
                        src={media.fileUrl}
                        alt="Media"
                        className="w-full h-32 object-cover rounded-lg"
                      />
                    ) : (
                      <video src={media.fileUrl} className="w-full h-32 object-cover rounded-lg" />
                    )}
                    <Button
                      variant="destructive"
                      size="icon"
                      className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={() => deleteMedia.mutate({ mediaId: media.id, projectId })}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Step 2: Generate Narrative */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="w-5 h-5" />
              {t.step2Title}
            </CardTitle>
            <CardDescription>{t.step2Description}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>{t.narrationStyle}</Label>
              <Select value={selectedNarrationStyle} onValueChange={setSelectedNarrationStyle}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a style" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="jeremy_clarkson">{t.styleJeremyClarkson}</SelectItem>
                  <SelectItem value="krystyna_czubowna">{t.styleKrystynaCzubowna}</SelectItem>
                  <SelectItem value="robert_maklowicz">{t.styleRobertMaklowicz}</SelectItem>
                  <SelectItem value="david_attenborough">{t.styleDavidAttenborough}</SelectItem>
                  <SelectItem value="morgan_freeman">{t.styleMorganFreeman}</SelectItem>
                  <SelectItem value="anthony_bourdain">{t.styleAnthonyBourdain}</SelectItem>
                  <SelectItem value="werner_herzog">{t.styleWernerHerzog}</SelectItem>
                  <SelectItem value="steve_irwin">{t.styleSteveIrwin}</SelectItem>
                  <SelectItem value="neil_degrasse_tyson">{t.styleNeilDeGrasseTyson}</SelectItem>
                  <SelectItem value="gordon_ramsay">{t.styleGordonRamsay}</SelectItem>
                  <SelectItem value="dariusz_szpakowski">{t.styleDariuszSzpakowski}</SelectItem>
                  <SelectItem value="custom">{t.styleCustom}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {selectedNarrationStyle === "custom" && (
              <div>
                <Label>{t.styleCustom}</Label>
                <Input
                  placeholder={t.customStylePlaceholder}
                  value={customStyle}
                  onChange={(e) => setCustomStyle(e.target.value)}
                />
              </div>
            )}

            <Button
              onClick={handleGenerateNarrative}
              disabled={!mediaFiles || mediaFiles.length === 0 || generateNarrative.isPending}
              className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700"
            >
              {generateNarrative.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Generowanie narracji... (Analizowanie zdjęć i tworzenie historii)
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 mr-2" />
                  {t.generateNarrative}
                </>
              )}
            </Button>

            {narrative && (
              <div className="mt-4">
                <Label>{t.editNarrative}</Label>
                <Textarea
                  value={editedNarrative}
                  onChange={(e) => setEditedNarrative(e.target.value)}
                  rows={8}
                  className="mt-2"
                />
                <Button onClick={handleSaveNarrative} className="mt-2" variant="outline">
                  {t.saveChanges}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Step 3: Generate Video (with automatic audio generation) */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <VideoIcon className="w-5 h-5" />
              {t.step3Title}
            </CardTitle>
            <CardDescription>{t.step3Description}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="music-select">{t.selectMusic}</Label>
              <Select value={selectedMusic} onValueChange={setSelectedMusic}>
                <SelectTrigger id="music-select">
                  <SelectValue placeholder="Wybierz muzykę" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ambient">{t.musicAmbient}</SelectItem>
                  <SelectItem value="upbeat">{t.musicUpbeat}</SelectItem>
                  <SelectItem value="cinematic">{t.musicCinematic}</SelectItem>
                  <SelectItem value="emotional">{t.musicEmotional}</SelectItem>
                  <SelectItem value="adventure">{t.musicAdventure}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="music-volume">{t.musicVolume}</Label>
              <div className="flex items-center gap-4">
                <input
                  id="music-volume"
                  type="range"
                  min="0"
                  max="100"
                  value={musicVolume * 100}
                  onChange={(e) => setMusicVolume(Number(e.target.value) / 100)}
                  className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer dark:bg-gray-700"
                />
                <span className="text-sm text-muted-foreground w-12 text-right">{Math.round(musicVolume * 100)}%</span>
              </div>
            </div>
            
            <div>
              <Label>{t.selectVoice}</Label>
              {isVoiceAutoSuggested && selectedVoiceId && selectedNarrationStyle && selectedNarrationStyle !== "custom" && (
                <p className="text-sm text-muted-foreground mb-2">
                  {t.suggestedVoice} {selectedNarrationStyle.replace("_", " ")}
                </p>
              )}
              <Select value={selectedVoiceId} onValueChange={(value) => {
                setSelectedVoiceId(value);
                setIsVoiceAutoSuggested(false);
              }}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a voice" />
                </SelectTrigger>
                <SelectContent>
                  {voices?.map((voice) => {
                    const labels = voice.labels || {};
                    const description = [
                      labels.gender,
                      labels.accent,
                      labels.age,
                      labels.descriptive
                    ].filter(Boolean).join(', ');
                    
                    return (
                      <SelectItem key={voice.voice_id} value={voice.voice_id}>
                        <div className="flex flex-col">
                          <span className="font-medium">{voice.name}</span>
                          {description && (
                            <span className="text-xs text-muted-foreground">
                              {description}
                            </span>
                          )}
                        </div>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
            
            <Button
              onClick={handleGenerateVideo}
              disabled={!narrative || !selectedVoiceId || generateVideo.isPending}
              className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700"
            >
              {generateVideo.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  {t.generatingVideo}
                </>
              ) : (
                <>
                  <VideoIcon className="w-4 h-4 mr-2" />
                  {t.generateVideo}
                </>
              )}
            </Button>

            {video && video.status === "ready" && (
              <div className="mt-4 space-y-4">
                <video controls src={video.videoUrl} className="w-full rounded-lg" />
                <Button onClick={async () => {
                  try {
                    toast.info(t.toastDownloadPreparing);
                    const response = await fetch(video.videoUrl);
                    const blob = await response.blob();
                    const url = window.URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${project.title.replace(/[^a-zA-Z0-9]/g, '_')}_travel_story.mp4`;
                    document.body.appendChild(a);
                    a.click();
                    window.URL.revokeObjectURL(url);
                    document.body.removeChild(a);
                    toast.success(t.toastDownloadStarted);
                  } catch (error) {
                    toast.error(t.toastDownloadError);
                  }
                }}>
                  <Download className="w-4 h-4 mr-2" />
                  {t.downloadVideo}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
