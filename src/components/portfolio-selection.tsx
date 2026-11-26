"use client";

import Image from "next/image";
import "./portfolio-selection.css";

type SelectionProps = {
  photos: readonly { id: string; src: string }[];
  selectedIds: readonly string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
  name?: "photoIds" | "retainedPhotoIds";
  labelPrefix?: string;
};

export function PortfolioSelection({
  photos,
  selectedIds,
  onChange,
  disabled,
  name = "photoIds",
  labelPrefix = "Кадр",
}: SelectionProps) {
  return (
    <div className="portfolio-picks">
      {photos.map((photo, index) => (
        <label className="portfolio-pick" key={photo.id}>
          <Image src={photo.src} alt="" fill sizes="140px" unoptimized />
          <input name={name} type="checkbox" aria-label={`${labelPrefix} ${index + 1}`} value={photo.id}
            checked={selectedIds.includes(photo.id)} disabled={disabled}
            onChange={event => onChange(event.target.checked
              ? [...selectedIds, photo.id]
              : selectedIds.filter(id => id !== photo.id))} />
        </label>
      ))}
    </div>
  );
}
