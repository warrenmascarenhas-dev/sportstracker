"use client";

import { useRef, useTransition } from "react";
import { saveLogo } from "./actions";
import { logoUrl } from "./logo";

const MAX_SIDE = 320;

/** The team name is always next to the logo, so the image itself needs no description. */
export function TeamLogo({ teamId, version, className = "size-12" }: { teamId: string; version: string; className?: string }) {
  return <img src={logoUrl(teamId, version)} alt="" className={`${className} shrink-0 rounded-md bg-white object-contain p-1`} />;
}

/** Shrinks the picture here, so big phone photos work and hidden details such as location are dropped. */
async function shrink(file: File): Promise<Blob | null> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const draw = canvas.getContext("2d")!;
  draw.imageSmoothingQuality = "high";
  draw.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((done) => canvas.toBlob(done, "image/png"));
}

/** The logo, or an empty spot for one. Selecting it picks a picture and saves it. */
export function LogoUpload({ teamId, version }: { teamId: string; version: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [saving, start] = useTransition();

  const choose = (file: File | undefined) => {
    if (!file) return;
    start(async () => {
      const small = await shrink(file).catch(() => null);
      if (!small) return alert("That file couldn't be read. Choose a PNG, JPG or WebP picture.");
      const form = new FormData();
      form.set("logo", small, "logo.png");
      const problem = await saveLogo(teamId, form).catch(() => "The logo couldn't be saved. Check your connection and try again.");
      if (problem) alert(problem);
    });
  };

  const label = version ? "Change team logo" : "Add team logo";
  return (
    <>
      <button type="button" onClick={() => input.current?.click()} disabled={saving} aria-label={saving ? "Saving team logo" : label} title={label}
        className={`relative grid size-12 shrink-0 cursor-pointer place-items-center rounded-md transition-opacity ${saving ? "opacity-50" : "hover:opacity-85"} ${version ? "" : "border-2 border-dashed border-current opacity-80"}`}>
        {version ? <TeamLogo teamId={teamId} version={version} /> : (
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 12.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h5.5M4 16l4.5-4.5L17 20M18 3v6M15 6h6" />
          </svg>
        )}
      </button>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" aria-hidden="true" tabIndex={-1}
        onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} />
    </>
  );
}
