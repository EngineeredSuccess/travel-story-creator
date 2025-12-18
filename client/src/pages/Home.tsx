import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { getLoginUrl } from "@/const";
import { useLocation } from "wouter";
import { Film, Sparkles, Upload, Mic, Video } from "lucide-react";
import { useEffect } from "react";

export default function Home() {
  const { isAuthenticated, loading } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!loading && isAuthenticated) {
      setLocation("/dashboard");
    }
  }, [loading, isAuthenticated, setLocation]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (isAuthenticated) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-blue-50 to-pink-50">
      <div className="container mx-auto px-4 py-16">
        <div className="text-center max-w-4xl mx-auto">
          <div className="flex justify-center mb-6">
            <div className="bg-gradient-to-r from-purple-600 to-pink-600 p-4 rounded-2xl">
              <Film className="w-16 h-16 text-white" />
            </div>
          </div>
          
          <h1 className="text-5xl md:text-6xl font-bold mb-6 bg-gradient-to-r from-purple-600 via-blue-600 to-pink-600 bg-clip-text text-transparent">
            Travel Story Creator
          </h1>
          
          <p className="text-xl md:text-2xl text-gray-700 mb-8 leading-relaxed">
            Transform your vacation photos and videos into captivating narrated stories with the power of AI
          </p>
          
          <Button
            size="lg"
            className="text-lg px-8 py-6 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700"
            onClick={() => window.location.href = getLoginUrl()}
          >
            Get Started - It's Free
          </Button>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8 mt-20 max-w-6xl mx-auto">
          <FeatureCard
            icon={<Upload className="w-8 h-8" />}
            title="Upload Media"
            description="Upload your vacation photos and videos from any device"
          />
          <FeatureCard
            icon={<Sparkles className="w-8 h-8" />}
            title="AI Analysis"
            description="Our AI analyzes your media and understands the story behind your journey"
          />
          <FeatureCard
            icon={<Mic className="w-8 h-8" />}
            title="Voice Narration"
            description="Choose from famous voices and narration styles to bring your story to life"
          />
          <FeatureCard
            icon={<Video className="w-8 h-8" />}
            title="Final Video"
            description="Get a professional video with your media and AI-generated narration"
          />
        </div>

        <div className="mt-24 max-w-4xl mx-auto">
          <h2 className="text-3xl md:text-4xl font-bold text-center mb-12 text-gray-800">
            How It Works
          </h2>
          
          <div className="space-y-8">
            <Step
              number="1"
              title="Upload Your Media"
              description="Select photos and videos from your vacation or trip. Our system supports all common image and video formats."
            />
            <Step
              number="2"
              title="Choose Narration Style"
              description="Pick a narration style that fits your story - from dramatic Jeremy Clarkson to documentary-style Krystyna Czubówna, or create your own style."
            />
            <Step
              number="3"
              title="AI Generates Story"
              description="Our AI analyzes your media and creates an engaging narrative that connects all your moments into a cohesive story."
            />
            <Step
              number="4"
              title="Edit & Customize"
              description="Review and edit the generated narrative. Choose from a library of professional voices to narrate your story."
            />
            <Step
              number="5"
              title="Generate Video"
              description="Click generate and watch as your photos, videos, and narration are combined into a beautiful final video."
            />
          </div>
        </div>

        <div className="mt-24 text-center bg-white rounded-3xl shadow-xl p-12 max-w-3xl mx-auto">
          <h2 className="text-3xl font-bold mb-4 text-gray-800">
            Ready to Create Your Story?
          </h2>
          <p className="text-lg text-gray-600 mb-8">
            Join thousands of travelers turning their memories into cinematic experiences
          </p>
          <Button
            size="lg"
            className="text-lg px-8 py-6 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700"
            onClick={() => window.location.href = getLoginUrl()}
          >
            Start Creating Now
          </Button>
        </div>
      </div>
    </div>
  );
}

function FeatureCard({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="bg-white rounded-2xl p-6 shadow-lg hover:shadow-xl transition-shadow">
      <div className="bg-gradient-to-br from-purple-100 to-pink-100 w-16 h-16 rounded-xl flex items-center justify-center mb-4 text-purple-600">
        {icon}
      </div>
      <h3 className="text-xl font-semibold mb-2 text-gray-800">{title}</h3>
      <p className="text-gray-600">{description}</p>
    </div>
  );
}

function Step({ number, title, description }: { number: string; title: string; description: string }) {
  return (
    <div className="flex gap-6 items-start">
      <div className="flex-shrink-0 w-12 h-12 bg-gradient-to-br from-purple-600 to-pink-600 rounded-full flex items-center justify-center text-white font-bold text-xl">
        {number}
      </div>
      <div>
        <h3 className="text-xl font-semibold mb-2 text-gray-800">{title}</h3>
        <p className="text-gray-600">{description}</p>
      </div>
    </div>
  );
}
