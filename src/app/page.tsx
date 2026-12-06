"use client";

import React, { useCallback, useEffect, useState } from "react";
import ParticleHeartScene from "@/components/heart/ParticleHeartScene";
import type { LoveEmojiSelection } from "@/components/heart/emojiSphere";
import type { ExperienceStage } from "@/components/heart/types";

export default function HomePage() {
  const [stage, setStage] = useState<ExperienceStage>("heart");
  const [pulseKey, setPulseKey] = useState(0);
  const [showLoveText, setShowLoveText] = useState(false);
  const [selectedLove, setSelectedLove] = useState<LoveEmojiSelection | null>(
    null
  );

  // Automatic smooth cinematic progression after a few seconds per stage
  useEffect(() => {
    const t1 = window.setTimeout(() => {
      setStage("i-love-you");
    }, 3600);

    const t2 = window.setTimeout(() => {
      setStage("multilingual-scatter");
    }, 7400);

    const t3 = window.setTimeout(() => {
      setStage("heart-finale");
    }, 12000);

    // Reveal clickable "Love from Heart" as the view finishes rotating into the heart
    const t4 = window.setTimeout(() => {
      setShowLoveText(true);
    }, 13600);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, []);

  const handleLoveFromHeartClick = useCallback(() => {
    setPulseKey((k) => k + 1);
    setShowLoveText(false);
    setStage("continued");
  }, []);

  const handleEmojiSelect = useCallback((selection: LoveEmojiSelection) => {
    setSelectedLove(selection);
  }, []);

  return (
    <main className="relative h-[100dvh] w-full overflow-hidden bg-[#2C1843] text-[#FFEA00]">
      <ParticleHeartScene
        stage={stage}
        pulseKey={pulseKey}
        onEmojiSelect={handleEmojiSelect}
      />

      {/* Stage 4: Interactive "Love from Heart" text to continue */}
      {stage === "heart-finale" && (
        <div
          className={`pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center justify-end pb-[max(2.25rem,env(safe-area-inset-bottom))] transition-all duration-1000 ease-out sm:pb-12 ${
            showLoveText
              ? "translate-y-0 opacity-100"
              : "translate-y-4 opacity-0"
          }`}
        >
          <button
            type="button"
            onClick={handleLoveFromHeartClick}
            className="love-cta-glow pointer-events-auto group cursor-pointer rounded-full border border-[#EB8322]/65 bg-[#2C1843]/80 px-8 py-3.5 backdrop-blur-md transition duration-300 hover:border-[#FFEA00]/85 hover:bg-[#3a2057]/85 active:scale-95 sm:px-10 sm:py-4"
          >
            <span className="font-display-serif block text-2xl font-semibold tracking-wide text-[#FFEA00] drop-shadow-[0_0_14px_rgba(235,131,34,0.9)] sm:text-3xl">
              Love from Heart
            </span>
          </button>
        </div>
      )}

      {/* Continued stage: Love text card revealed when any emoji on the 3D sphere is clicked */}
      {stage === "continued" && (
        <>
          <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex justify-center pt-[max(1.25rem,env(safe-area-inset-top))]">
            <p className="rounded-full border border-[#EB8322]/35 bg-[#2C1843]/70 px-4 py-1.5 text-[11px] font-medium tracking-[0.16em] text-[#FFEA00]/85 uppercase backdrop-blur-md">
              Tap any emoji • Drag to spin
            </p>
          </div>

          {selectedLove && (
            <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center px-4 pb-[max(1.75rem,env(safe-area-inset-bottom))] sm:pb-10">
              <div
                key={`${selectedLove.id}-${selectedLove.emoji}`}
                className="love-cta-glow pointer-events-auto flex max-w-sm items-center gap-3.5 rounded-2xl border border-[#EB8322]/60 bg-[#2C1843]/85 px-5 py-3.5 backdrop-blur-md sm:max-w-md sm:px-6 sm:py-4"
              >
                <span
                  aria-hidden="true"
                  className="shrink-0 text-3xl leading-none drop-shadow-[0_0_12px_rgba(255,234,0,0.6)] sm:text-4xl"
                >
                  {selectedLove.emoji}
                </span>
                <p className="font-display-serif text-lg leading-snug font-medium text-[#FFEA00] sm:text-xl">
                  {selectedLove.message}
                </p>
              </div>
            </div>
          )}
        </>
      )}
    </main>
  );
}
