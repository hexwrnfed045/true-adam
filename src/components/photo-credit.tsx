import type { ModelPhoto } from "@/data/models";

export function PhotoCredit({ photo }: { photo: ModelPhoto }) {
  return (
    <>
      <a href={photo.source}>{photo.shoot ? `${photo.shoot} · ${photo.author}` : photo.author}</a>
      {photo.license && photo.licenseUrl && <> · <a href={photo.licenseUrl}>{photo.license}</a></>}
    </>
  );
}
