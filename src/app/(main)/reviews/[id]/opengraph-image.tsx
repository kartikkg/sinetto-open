import { APP_NAME } from "@/lib/brand";
import { authorRating, loadVisibleReview } from "@/lib/social/reviews";
import { avatarSrc, Avatar, clip, genericCard, OG_SIZE, posterImages, renderCard } from "@/lib/social/og";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = `A review on ${APP_NAME}`;

/** The picture shown when a review link is shared. Spoiler reviews don't show their text. */
export default async function ReviewImage({ params }: { params: Promise<{ id: string }> }) {
  const review = await loadVisibleReview((await params).id, null);
  if (!review) return genericCard();
  const rating = await authorRating(review);
  const title = review.movie?.title ?? review.show?.name ?? "";
  const [poster] = await posterImages([review.movie?.posterPath ?? review.show?.posterPath]);

  return renderCard(
    <div style={{ display: "flex", width: "100%", alignItems: "center" }}>
      {poster && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={poster} width={290} height={435} alt="" style={{ borderRadius: 12, objectFit: "cover", marginRight: 56 }} />
      )}
      <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center" }}>
          <Avatar src={await avatarSrc(review.user)} name={review.user.name ?? review.user.username ?? "?"} size={56} />
          <span style={{ fontSize: 30, marginLeft: 16, color: "#e5e5e5" }}>@{review.user.username} reviewed</span>
        </div>
        <span style={{ fontSize: 58, fontWeight: 700, lineHeight: 1.1, marginTop: 16 }}>{clip(title, 50)}</span>
        {rating && (
          <div style={{ display: "flex", alignItems: "center", marginTop: 12 }}>
            <svg width="44" height="44" viewBox="0 0 24 24">
              <path fill="#faa819" d="M12 2l2.9 6.9 7.1.6-5.4 4.7 1.6 7.3L12 17.8 5.8 21.5l1.6-7.3L2 9.5l7.1-.6z" />
            </svg>
            <span style={{ fontSize: 44, color: "#faa819", marginLeft: 12 }}>{(rating / 2).toFixed(1)} / 5</span>
          </div>
        )}
        <span style={{ fontSize: 30, color: review.containsSpoilers ? "#fcd34d" : "#d4d4d4", marginTop: 20, lineHeight: 1.35 }}>
          {review.containsSpoilers ? "Contains spoilers" : `“${clip(review.content.replace(/\s+/g, " "), 170)}”`}
        </span>
      </div>
    </div>
  );
}
