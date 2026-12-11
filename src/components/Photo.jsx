import { UNSPLASH_URL, photoCreditUrl, photoSrc, photoSrcSet } from "../photos.js";

export function Photo({
  photo,
  className,
  sizes = "(max-width: 760px) 100vw, 50vw",
  width = 1200,
  loading = "lazy",
  fetchPriority,
  alt,
}) {
  return (
    <img
      className={className}
      src={photoSrc(photo, width)}
      srcSet={photoSrcSet(photo)}
      sizes={sizes}
      alt={alt ?? photo.alt}
      loading={loading}
      fetchPriority={fetchPriority}
      decoding="async"
    />
  );
}

// Dòng ghi nguồn gọn cho một nhóm ảnh, theo hướng dẫn ghi công của Unsplash.
export function PhotoCredits({ photos, className = "" }) {
  const unique = [...new Map(photos.map((photo) => [photo.username, photo])).values()];
  return (
    <p className={`photo-credits ${className}`.trim()}>
      Ảnh:{" "}
      {unique.map((photo, index) => (
        <span key={photo.username}>
          <a href={photoCreditUrl(photo)} target="_blank" rel="noreferrer">
            {photo.author}
          </a>
          {index < unique.length - 1 ? ", " : ""}
        </span>
      ))}{" "}
      trên{" "}
      <a href={UNSPLASH_URL} target="_blank" rel="noreferrer">
        Unsplash
      </a>
    </p>
  );
}
