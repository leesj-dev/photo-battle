/* eslint-disable @next/next/no-img-element */

"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { imageVariantSrc, imageVariantSrcSet } from "@/lib/image-variants";
import type { GalleryPhoto } from "@/lib/types";

const GALLERY_IMAGE_BACKGROUND =
  "bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.08),transparent_40%),linear-gradient(135deg,#080808,#1a1a1a)]";

function shouldHandleGalleryNavigationKey(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return true;
  }

  return !target.closest(
    [
      "input",
      "textarea",
      "select",
      "[contenteditable='true']",
      "[role='listbox']",
      "[role='dialog']",
      "[data-slot='select-trigger']",
      "[data-slot='select-content']",
      "[data-slot='popover-content']",
    ].join(", "),
  );
}

export function PhotoGallery({
  photos,
  title = "전체 사진",
  description,
  emptyMessage,
}: {
  photos: GalleryPhoto[];
  title?: string;
  description?: string;
  emptyMessage?: string;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const activeIndexRef = useRef(0);
  const resolvedActiveIndex =
    photos.length === 0 ? 0 : Math.min(activeIndex, photos.length - 1);
  const activePhoto = photos[resolvedActiveIndex] ?? photos[0] ?? null;

  function focusPhoto(index: number) {
    setActiveIndex(index);
    activeIndexRef.current = index;

    const nextItem = stripRef.current?.children.item(index);
    if (nextItem instanceof HTMLElement) {
      nextItem.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  }

  function moveActive(direction: -1 | 1) {
    const nextIndex = resolvedActiveIndex + direction;
    if (nextIndex < 0 || nextIndex >= photos.length) {
      return;
    }

    focusPhoto(nextIndex);
  }

  useEffect(() => {
    activeIndexRef.current = resolvedActiveIndex;
  }, [resolvedActiveIndex]);

  useEffect(() => {
    function handleWindowKeyDown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }

      if (!shouldHandleGalleryNavigationKey(event.target) || photos.length <= 1) {
        return;
      }

      const direction =
        event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
      if (direction === 0) {
        return;
      }

      const nextIndex = activeIndexRef.current + direction;
      if (nextIndex < 0 || nextIndex >= photos.length) {
        return;
      }

      event.preventDefault();
      focusPhoto(nextIndex);
    }

    window.addEventListener("keydown", handleWindowKeyDown);
    return () => {
      window.removeEventListener("keydown", handleWindowKeyDown);
    };
  }, [photos.length]);

  if (photos.length === 0) {
    return emptyMessage ? (
      <section className="border border-white/10 bg-white/3 p-5 sm:p-8">
        <h2 className="text-3xl font-semibold text-white">{title}</h2>
        <p className="py-16 text-center text-sm text-white/50">{emptyMessage}</p>
      </section>
    ) : null;
  }

  return (
    <section className="border border-white/10 bg-white/3 p-5 sm:p-8">
      <div className="flex flex-col gap-3 border-b border-white/10 pb-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-3xl font-semibold text-white">{title}</h2>
            {description ? (
              <p className="mt-2 text-sm text-white/64">{description}</p>
            ) : null}
          </div>
        </div>
      </div>

      <article className="mt-6 overflow-hidden rounded-b-4xl border border-white/10 bg-white/3">
        <div className="bg-black">
          {activePhoto ? (
            <>
              <div
                className={`flex h-120 items-center justify-center sm:h-160 ${GALLERY_IMAGE_BACKGROUND}`}
              >
                <img
                  src={imageVariantSrc(activePhoto.imageSrc, 1280)}
                  srcSet={imageVariantSrcSet(activePhoto.imageSrc)}
                  sizes="(min-width: 640px) min(100vw, 960px), 100vw"
                  decoding="async"
                  alt={activePhoto.title}
                  className="h-full w-auto max-w-full object-contain"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/8 px-4 py-4 sm:px-6">
                <div>
                  <p className="text-sm text-white/62">
                    사진 {resolvedActiveIndex + 1} / {photos.length}
                  </p>
                  <p className="mt-1 text-xl font-medium text-white">
                    {activePhoto.photographerName}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-full text-white/72 hover:text-white"
                    onClick={() => moveActive(-1)}
                    disabled={resolvedActiveIndex === 0}
                  >
                    ←
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-full text-white/72 hover:text-white"
                    onClick={() => moveActive(1)}
                    disabled={resolvedActiveIndex === photos.length - 1}
                  >
                    →
                  </Button>
                </div>
              </div>
            </>
          ) : null}
        </div>

        <div className="border-t border-white/8 px-4 py-4 sm:px-6">
          <div
            ref={stripRef}
            className="flex min-w-0 gap-3 overflow-x-auto scroll-smooth"
          >
            {photos.map((photo, index) => {
              const isActive = index === resolvedActiveIndex;

              return (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => focusPhoto(index)}
                  className={`relative shrink-0 overflow-hidden rounded-[1.4rem] border text-left transition ${isActive ? "border-white/40" : "border-white/10"
                    }`}
                >
                  <img
                    src={imageVariantSrc(photo.imageSrc, 640)}
                    loading="lazy"
                    decoding="async"
                    alt={photo.title}
                    className="h-28 w-40 object-cover sm:h-32 sm:w-48"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/90 to-transparent px-3 py-2">
                    <p className="text-sm font-medium text-white">
                      {photo.photographerName}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </article>
    </section>
  );
}
